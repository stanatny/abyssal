# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "numpy==2.5.5", "scipy==1.18.1", "scikit-image==0.26.0", "numba==0.68.1",
#   "fast-simplification==0.2.0", "trimesh==5.2.2", "pillow==13.0.0",
# ]
# ///
"""Rebuild the Bermuda titan from reviewed TRELLIS.2 exports and its fitted base."""

import argparse
import base64
import hashlib
import json
from pathlib import Path

import fast_simplification
import numpy as np
import trimesh
from numba import njit
from PIL import Image
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import (
    binary_closing,
    binary_fill_holes,
    distance_transform_edt,
    gaussian_filter,
    label,
)
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes


# 丢弃游离碎片，保留贴图接缝处位置相同、UV 不同的顶点。
def source(path):
    m = max(
        trimesh.load(path, force="scene", process=False).geometry.values(),
        key=lambda a: len(a.faces),
    )
    p = np.array(m.vertices)
    f = np.array(m.faces)
    _, inv = np.unique(p.round(5), axis=0, return_inverse=True)
    e = inv[f[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2)]
    _, c = connected_components(
        coo_matrix(
            (np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(inv.max() + 1,) * 2
        ).tocsr(),
        directed=False,
    )
    c = c[inv]
    k = c == np.bincount(c).argmax()
    return m, p, f[k[f].all(1)], k


@njit
def draw(P, F, uv, tex, axis, sgn, size):
    im = np.zeros((size, size, 4), np.uint8)
    depth = np.full((size, size), -5.0, np.float32)
    if axis == 0:
        a, b = 2, 1
    elif axis == 1:
        a, b = 0, 2
    else:
        a, b = 0, 1
    for face in F:
        i, j, k = face[0], face[1], face[2]
        x0 = P[i, a] * (size - 1)
        x1 = P[j, a] * (size - 1)
        x2 = P[k, a] * (size - 1)
        y0 = (1 - P[i, b]) * (size - 1)
        y1 = (1 - P[j, b]) * (size - 1)
        y2 = (1 - P[k, b]) * (size - 1)
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 0.00001:
            continue
        for row in range(
            max(0, int(np.floor(min(y0, y1, y2)))),
            min(size - 1, int(np.ceil(max(y0, y1, y2)))) + 1,
        ):
            for col in range(
                max(0, int(np.floor(min(x0, x1, x2)))),
                min(size - 1, int(np.ceil(max(x0, x1, x2)))) + 1,
            ):
                b0 = ((y1 - y2) * (col - x2) + (x2 - x1) * (row - y2)) / den
                b1 = ((y2 - y0) * (col - x2) + (x0 - x2) * (row - y2)) / den
                b2 = 1 - b0 - b1
                if b0 < 0 or b1 < 0 or b2 < 0:
                    continue
                h = (P[i, axis] * b0 + P[j, axis] * b1 + P[k, axis] * b2) * sgn + (
                    1 if sgn < 0 else 0
                )
                if h < depth[row, col]:
                    continue
                depth[row, col] = h
                u = (uv[i, 0] * b0 + uv[j, 0] * b1 + uv[k, 0] * b2) * (tex.shape[1] - 1)
                v = (1 - uv[i, 1] * b0 - uv[j, 1] * b1 - uv[k, 1] * b2) * (
                    tex.shape[0] - 1
                )
                x3 = min(tex.shape[1] - 2, max(0, int(u)))
                y3 = min(tex.shape[0] - 2, max(0, int(v)))
                fx = u - x3
                fy = v - y3
                for cc in range(3):
                    im[row, col, cc] = (
                        (1 - fx) * (1 - fy) * tex[y3, x3, cc]
                        + fx * (1 - fy) * tex[y3, x3 + 1, cc]
                        + (1 - fx) * fy * tex[y3 + 1, x3, cc]
                        + fx * fy * tex[y3 + 1, x3 + 1, cc]
                    )
                im[row, col, 3] = max(1, min(255, int(h * 247 + 5)))
    return im


@njit
def raster(pts, faces, dim, depth, u, v):
    # 沿深度轴记录最靠近负半轴的表面，用于重建对称颅骨。
    lower = np.full((dim[u], dim[v]), 1e8)
    for f in faces:
        a, b, c = pts[f[0]], pts[f[1]], pts[f[2]]
        dx1, dy1 = b[u] - a[u], b[v] - a[v]
        dx2, dy2 = c[u] - a[u], c[v] - a[v]
        det = dx1 * dy2 - dy1 * dx2
        if abs(det) < 1.0e-9:
            continue
        for i in range(
            int(np.ceil(min(a[u], b[u], c[u]))),
            int(np.floor(max(a[u], b[u], c[u]))) + 1,
        ):
            for j in range(
                int(np.ceil(min(a[v], b[v], c[v]))),
                int(np.floor(max(a[v], b[v], c[v]))) + 1,
            ):
                w1 = ((i - a[u]) * dy2 - (j - a[v]) * dx2) / det
                w2 = (dx1 * (j - a[v]) - dy1 * (i - a[u])) / det
                if min(w1, w2, 1 - w1 - w2) >= -1.0e-6:
                    z = (
                        a[depth]
                        + (b[depth] - a[depth]) * w1
                        + (c[depth] - a[depth]) * w2
                    )
                    lower[i, j] = min(lower[i, j], z)
    return lower


def normalize(n):
    return n / np.maximum(1e-9, np.linalg.norm(n, axis=1, keepdims=True))


def unpack(part, key, dt):
    return np.frombuffer(base64.b64decode(part[key]), dt).reshape(-1, 3)


def pack(v, dt):
    r = np.rint(v)
    assert r.min() >= np.iinfo(dt).min and r.max() <= np.iinfo(dt).max
    return base64.b64encode(r.astype(dt).tobytes()).decode()


def smooth(x):
    a = np.clip(x, 0, 1)
    return a * a * (3 - 2 * a)


# 每个主轴从正反两个方向烘焙颜色，透明通道保存最前面的深度。
def bake(m, q, faces, tex, size, file):
    uv = np.ascontiguousarray(m.visual.uv)
    out = Image.new("RGBA", (3 * size, 2 * size))
    for row, sign in enumerate([1, -1]):
        for axis in range(3):
            im = draw(q, faces, uv, tex, axis, sign, size)
            empty = im[:, :, 3] == 0
            idx = distance_transform_edt(
                empty, return_distances=False, return_indices=True
            )
            im[empty] = im[tuple(idx[:, empty])]
            out.paste(Image.fromarray(im), (axis * size, row * size))
    out.save(file, "WEBP", quality=92, method=5, exact=True, alpha_quality=100)


def get_scan(path):
    m, p, f, k = source(path)
    tex = np.asarray(m.visual.material.baseColorTexture.convert("RGB"))
    assert tex.shape[:2] == (4096, 4096)
    low = p[k].min(0)
    span = np.ptp(p[k], axis=0)
    q = np.clip((p - low) / span, 0, 1)
    uv = m.visual.uv
    rgb = tex[
        np.rint((1 - uv[:, 1]) * (len(tex) - 1)).astype(int),
        np.rint(uv[:, 0] * (tex.shape[1] - 1)).astype(int),
    ].astype(float)
    return m, p, f, k, tex, q, rgb


def register(part, q, rgb):
    tree = cKDTree(q)
    sample = unpack(part, "sourcePos", "<u2") / 65535
    d, i = tree.query(sample, k=12)
    w = np.exp(-(d - d[:, :1]) / 0.009)
    w /= w.sum(axis=1, keepdims=True)
    part["sourceColor"] = pack((rgb[i] * w[:, :, None]).sum(1), "u1")
    print("registration", part["tag"], np.percentile(d[:, 0], [50, 95, 100]))


# 下列参数对应已核对的头部扫描坐标，X 指向鼻尖，Y 向上，Z 为左右。
def section(qx, qz):
    # 唇线从颊角向上弯曲，再沿着喙尖下折。中央内缩，保留熔流通道。
    y = PchipInterpolator(
        [0, 0.48, 0.54, 0.60, 0.68, 0.744, 0.82, 0.88, 0.91, 0.965, 1],
        [0.415, 0.435, 0.488, 0.53, 0.551, 0.541, 0.491, 0.426, 0.449, 0.507, 0.48],
    )(qx.clip(0, 1))
    return (
        y
        - 0.016 * smooth((0.32 - abs(qz - 0.5)) / 0.23)
        - 0.080 * smooth((qx - 0.915) / 0.08) * smooth((0.25 - abs(qz - 0.5)) / 0.15)
    )


def segment(volume, budget):
    solid = binary_fill_holes(binary_closing(volume, iterations=2))
    ids, _ = label(solid)
    solid = ids == np.argmax(np.bincount(ids.ravel())[1:]) + 1
    verts, faces, _, _ = marching_cubes(
        gaussian_filter(solid.astype("f"), 1.32), 0.50, allow_degenerate=False
    )
    mesh = trimesh.Trimesh(verts, faces, process=True)
    mesh.fix_normals()
    mesh = max(mesh.split(only_watertight=True), key=lambda x: x.volume)
    for target in budget:
        v, f = fast_simplification.simplify(
            np.array(mesh.vertices),
            np.array(mesh.faces, dtype=np.int32),
            target_count=target,
            agg=7,
        )
        m = trimesh.Trimesh(v, f, process=True)
        m.fix_normals()
        assert m.is_volume and m.euler_number == 2, "Check the simplified jaw surface"
        # 松弛细长三角形，使厘米量化不在下唇的平面上折叠。
        trimesh.smoothing.filter_taubin(m, lamb=0.42, nu=0.4, iterations=6)
        yield np.array(m.vertices), np.array(m.faces)


def build_head(q, faces, rgb):
    span = np.array([270, 190, 126])
    dims = span + 13
    grid = q * span + 6.0
    # 侧面扫描更完整，沿中线镜像复原缺失的半边头甲。
    lo = raster(grid, faces, dims, 2, 0, 1)
    X, Y, Z = [
        (x.astype("f") - 6) / span[i]
        for i, x in enumerate(np.ogrid[tuple(slice(n) for n in dims)])
    ]
    side = gaussian_filter(np.clip((span[2] / 2 + 6 - lo) / span[2], 0, 0.5), 0.92)
    body = (np.abs(Z - 0.5) < side[:, :, None]) & (Y > 0.136)
    # 拱形的鼻梁跨过模型尖端的凹坑。
    body |= ((X - 0.888) / 0.104) ** 2 + ((Y - 0.494) / 0.173) ** 2 + (
        (Z - 0.5) / 0.304
    ) ** 2 < 1.0
    body |= ((X - 0.793) / 0.17) ** 2 + ((Y - 0.402) / 0.161) ** 2 + (
        (Z - 0.5) / 0.277
    ) ** 2 < 1.0
    # 前后与上下颚分开封闭，舌面下的咽壁始终接合。
    cut = section(X, Z)

    palate = (
        smooth((X - 0.44) / 0.15)
        * smooth((0.99 - X) / 0.16)
        * smooth((0.335 - abs(Z - 0.5)) / 0.158)
    )
    throat = (
        ((X - 0.562) / 0.155) ** 2
        + ((Y - 0.498) / 0.174) ** 2
        + ((Z - 0.5) / 0.239) ** 2
    ) < 1.0
    body |= ((X - 0.466) / 0.148) ** 2 + ((Y - 0.428) / 0.195) ** 2 + (
        (Z - 0.5) / 0.352
    ) ** 2 < 1.0
    body |= ((X - 0.806) / 0.164) ** 2 + ((Y - 0.364) / 0.119) ** 2 + (
        (Z - 0.5) / 0.29
    ) ** 2 < 1.0
    body &= ~throat
    # 后颌逐渐收拢，保留咽喉两侧厚度，去除原扫描下方的薄片。
    body &= (X < 0.39) | (Y > 0.247 - 0.084 * smooth((0.54 - X) / 0.15))
    tip = abs(Z - 0.5)
    lip = np.maximum(0, 1.0 - ((tip - 0.253) / 0.056) ** 2)
    teeth = np.zeros_like(X)
    for x0, h in [(0.618, 0.042), (0.696, 0.06), (0.784, 0.052), (0.858, 0.046)]:
        teeth += h * np.maximum(0, 1 - abs(X - x0) / 0.03)
    cut -= teeth * lip
    # 去掉下颚后缘的孤立薄片，并在颏尖给角质鞘留出厚度。
    lower = (X > 0.512) & (Y > 0.235 + 0.098 * smooth((0.623 - X) / 0.10))
    lower = lower & (tip < 0.405 - 0.133 * smooth((0.68 - X) / 0.17))
    lower = lower & (Y < np.maximum(0.351, cut - 0.119 * palate + 0.004))
    upper = (X < 0.518) | (Y > cut + 0.176 * palate - 0.004)
    # 关节处留足实体厚度；下颌两侧沿着铰链收束，在最大张角时仍连接着后颊。
    t = smooth((X - 0.325) / 0.252)
    hinge = (
        ((tip - (0.191 + 0.098 * t)) / 0.099) ** 2
        + ((Y - (0.561 - 0.173 * t)) / 0.122) ** 2
        + (np.maximum(0.32 - X, 0) / 0.063) ** 2
        + (np.maximum(X - 0.548, 0) / 0.092) ** 2
    ) < 1.0
    skull = (
        body
        & upper
        & (
            (tip < 0.342 + 0.149 * smooth((Y - 0.334) / 0.18))
            | (X < 0.38)
            | (X > 0.596)
        )
    )
    mandible = (body & lower) | hinge

    for joint, mask, limits in [(1, skull, (13700, 2950)), (2, mandible, (5040, 1100))]:
        layers = []
        offset = 0
        indices = []
        for v, f in segment(mask, limits):
            r = ((v - 6) / span).clip(0, 1)
            x, y, z = r.T
            back = smooth((0.40 - x) / 0.36)
            xx = (z - 0.5) * 73.3 * (1 + 0.25 * back)
            zz = -145.1 + (1 - x) * 88 + 21 * back
            yy = PchipInterpolator(
                [0, 0.16, 0.245, 0.33, 0.41, 0.49, 0.559, 0.727, 1],
                [-26.0, -24.07, -23.1, -21.4, -15.35, -10.75, -7.15, 7.9, 38.1],
            )(y)
            yy += 7.6 * back + 7.8 * smooth((abs(xx) - 22) / 8) * smooth(
                (zz + 106) / 11
            ) * smooth((-8 - yy) / 11)
            yy += 3.0 * smooth((x - 0.895) / 0.091) * smooth((0.42 - y) / 0.11)
            p = np.stack([xx, yy, zz], 1)
            mid = section(x, z)
            inside = smooth((0.321 - abs(z - 0.5)) / 0.119) * smooth(
                (x - 0.329) / 0.087
            )
            lining = (1 - smooth((abs(y - mid) - 0.155) / 0.065)) * inside
            lining *= smooth((0.995 - x) / 0.049)
            if joint == 1:
                lining *= 1 - smooth((y - mid - 0.095) / 0.103)
            else:
                lining *= 1 - smooth((mid - y - 0.113) / 0.046)
            ystart = 0.24 + 0.073 * smooth((x - 0.84) / 0.16)
            lining *= smooth((y - ystart) / 0.088)
            lining *= smooth((1.0 - x) / 0.079)
            gill = (
                smooth((0.53 - x) / 0.078)
                * smooth((x - 0.23) / 0.081)
                * smooth((0.67 - y) / 0.085)
                * smooth((y - 0.19) / 0.127)
            )
            signals = np.stack(
                [
                    (x - 0.661) / 0.049,
                    (y - 0.713 + (x - 0.661) * 0.51) / 0.032,
                    (gill if joint == 1 else 0) * (1 - lining) - lining,
                ],
                1,
            ).clip(-5, 5)
            rest = r.copy()
            rest[:, 2] = 0.5 - abs(z - 0.5)
            scan = trimesh.Trimesh(v, f, process=False).vertex_normals.copy()
            scan[z > 0.5, 2] *= -1
            quant = np.rint(p * 100)
            mesh = trimesh.Trimesh(quant, f, process=False)
            assert mesh.area_faces.min() > 0
            n = np.array(mesh.vertex_normals)
            layers.append((quant, n, rest, scan, signals))
            indices.append(pack(f + offset, "<u2"))
            offset += len(v)
        p, n, rest, scan, signals = [np.vstack(k) for k in zip(*layers)]
        part = dict(
            tag="head",
            joint=joint,
            pos=pack(p, "<i2"),
            normal=pack(n * 127, "i1"),
            sourcePos=pack(rest * 65535, "<u2"),
            sourceNormal=pack(scan * 127, "i1"),
            signals=pack(signals * 24, "i1"),
            near=indices[0],
            far=indices[1],
        )
        register(part, q, rgb)
        yield part


def resurface(part):
    # 保留已验证的支撑面，法线只在网格相邻且朝向相近的顶点之间混合。
    n = unpack(part, "normal", "i1") / 127.0
    triangles = np.vstack([unpack(part, lod, "<u2") for lod in ["near", "far"]])
    i, j = triangles[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2).T
    w = np.maximum(0, (n[i] * n[j]).sum(1))
    A = coo_matrix((w, (i, j)), shape=(len(n), len(n))).tocsr()
    weight = np.maximum(1, np.array(A.sum(axis=1)))
    for _ in range(2):
        n = normalize(0.57 * n + 0.43 * (A @ n) / weight)
    part["normal"] = pack(n * 127, "i1")
    c = unpack(part, "sourceColor", "u1").astype(float)
    part["sourceColor"] = pack(0.40 * c + 0.60 * (A @ c) / weight, "u1")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument(
        "--base", required=True, type=Path, help="Fitted skin JSON at 21f6028"
    )
    cli.add_argument("--output", required=True, type=Path, help="Output directory")
    for tag in ["head", "body"]:
        cli.add_argument(
            "--" + tag,
            required=True,
            type=Path,
            help="TRELLIS.2 export directory with receipt.json",
        )
    args = cli.parse_args()
    raw = args.base.read_bytes()
    if (
        hashlib.sha256(raw).hexdigest()
        != "87537a48b58b4b5e37bacf12c9351d8f4312c3a5f79ee7e869794a5dd9ef481a"
    ):
        cli.error("Wrong base skin. Do not smooth a previously packed skin twice.")
    skin = json.loads(raw)
    args.output.mkdir(exist_ok=True, parents=True)
    for entry in skin["sources"]:
        tag = entry["tag"]
        if tag == "paw":
            # 保留已验证的腕部贴图与指爪接触面，减轻高光的折面感。
            resurface(next(p for p in skin["parts"] if p["tag"] == tag))
            continue
        path = getattr(args, tag)
        receipt = json.loads((path / "receipt.json").read_text())
        glb = path / "bermuda_colossus_raw.glb"
        digest = hashlib.sha256(glb.read_bytes()).hexdigest()
        params = receipt["params"]
        if not (
            receipt["raw"]["sha256"] == digest
            and receipt["referenceSha256"] == entry["input"]
            and receipt["modelInfo"]["revision"] == entry["revision"]
            and params["seed"] == entry["seed"]
            and params["resolution"] == "1536"
        ):
            cli.error("Unmatched scan or reference for " + tag)
        m, _, f, k, tex, q, rgb = get_scan(glb)
        assert tex.shape[0] == params["texture_size"]
        if tag == "head":
            skin["parts"][1:3] = list(build_head(q, f, rgb))
        else:
            entry["supportMeshSource"] = entry["source"]
            part = next(p for p in skin["parts"] if p["tag"] == tag)
            register(part, q[k], rgb[k])
            resurface(part)
        entry.update(
            source=digest,
            resolution=int(params["resolution"]),
            texture=params["texture_size"],
        )
        bake(
            m,
            q,
            f,
            tex,
            640 if tag == "head" else 512,
            args.output / f"bermuda_caldera_hf_{tag}.webp",
        )
    (args.output / "bermuda_caldera_hf_skin.json").write_text(
        json.dumps(skin, indent=2) + "\n"
    )


if __name__ == "__main__":
    main()
