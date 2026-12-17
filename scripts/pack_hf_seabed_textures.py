# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==13.0.0", "scipy==1.18.1"]
# ///
"""Pack reviewed HF color images into periodic seabed color/microheight maps."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

FAMILIES = ("carbonate", "silt", "limestone", "basalt")


def periodic(image):
    # 周期加平滑分解移除边界亮度跳变，不添加新的图像内容。
    h, w, _ = image.shape
    v = np.zeros_like(image)
    v[0] = image[-1] - image[0]
    v[-1] = -v[0]
    v[:, 0] += image[:, -1] - image[:, 0]
    v[:, -1] -= image[:, -1] - image[:, 0]
    denominator = 2 * np.cos(2 * np.pi * np.arange(h) / h)[:, None] + 2 * np.cos(2 * np.pi * np.arange(w) / w)[None, :] - 4
    denominator[0, 0] = 1
    smooth = np.fft.fft2(v, axes=(0, 1)) / denominator[:, :, None]
    smooth[0, 0] = 0
    return np.clip(image - np.fft.ifft2(smooth, axes=(0, 1)).real, 0, 1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    result = []
    for family in FAMILIES:
        folder = args.source / family
        receipt = json.loads((folder / "receipt.json").read_text())
        assert receipt["status"] == "downloaded"
        source = folder / "source.png"
        source_hash = hashlib.sha256(source.read_bytes()).hexdigest()
        assert source_hash == receipt["output"]["sha256"]
        image = Image.open(source).convert("RGB")
        assert image.size == (1024, 1024)
        color = periodic(np.asarray(image, dtype=float) / 255)
        linear = np.where(color <= .04045, color / 12.92, ((color + .055) / 1.055) ** 2.4)
        luminance = linear @ np.array([.2126, .7152, .0722])
        # 透明通道是从颜色推导的弱微表面高度，不是生成模型给出的真实位移。
        detail = gaussian_filter(luminance, 1.8, mode="wrap") - gaussian_filter(luminance, 14, mode="wrap")
        detail /= max(float(np.std(detail)), .0001)
        height = np.clip(.5 + .085 * detail, .22, .78)
        rgba = np.dstack([np.rint(color * 255), np.rint(height * 255)]).astype("uint8")
        target = args.output / f"seabed_{family}_color_height.webp"
        Image.fromarray(rgba).save(target, "WEBP", quality=92, alpha_quality=100, method=6, exact=True)
        decoded = np.asarray(Image.open(target).convert("RGBA"), dtype=float) / 255
        inner = np.concatenate([np.abs(np.diff(decoded[:, :, :3], axis=0)).ravel(), np.abs(np.diff(decoded[:, :, :3], axis=1)).ravel()])
        edges = np.concatenate([np.abs(decoded[0, :, :3] - decoded[-1, :, :3]).ravel(), np.abs(decoded[:, 0, :3] - decoded[:, -1, :3]).ravel()])
        result.append(dict(family=family, model=receipt["model"], modelRevision=receipt["modelRevision"], modelLicense=receipt["modelLicense"], space=receipt["space"], spaceRevision=receipt["spaceRevision"], prompt=receipt["prompt"], seed=receipt["seed"], inferenceSteps=50, sourceSha256=source_hash, colorProcessing="Periodic-plus-smooth boundary correction, retained source RGB detail", heightChannel="Linear 8-bit alpha; weak band-pass luminance-derived microheight, not model-generated PBR displacement or opacity", linearMedianLuma=round(float(np.median(luminance)), 6), output=target.name, sha256=hashlib.sha256(target.read_bytes()).hexdigest(), bytes=target.stat().st_size, size=[1024, 1024], decodedSeamMean=round(float(edges.mean()), 6), decodedAdjacentMean=round(float(inner.mean()), 6)))
    (args.output / "seabed_sources.json").write_text(json.dumps(dict(provider="Hugging Face", generation="Official ZeroGPU Space, included daily allowance, text-to-image", modelLicenseUrl="https://huggingface.co/black-forest-labs/FLUX.2-klein-base-4B/blob/main/LICENSE.md", sources=result), indent=2) + "\n")
    print(json.dumps([{k: v for k, v in item.items() if k in ("family", "bytes", "linearMedianLuma", "decodedSeamMean", "decodedAdjacentMean")} for item in result], indent=2))


if __name__ == "__main__":
    main()
