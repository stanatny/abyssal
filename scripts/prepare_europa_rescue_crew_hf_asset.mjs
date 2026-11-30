/** 新营救船员只使用实测 T 姿网格；先烘焙最终 UV，再按实际关节生成连续蒙皮。 */
import { createRequire } from "node:module";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import * as THREE from "three";

const KIND = "europa_rescue_crew";
export const CREW_BONES = Object.freeze([
  ["pelvis", -1],
  ["chest", 0],
  ["head", 1],
  ["left_shoulder", 1],
  ["left_elbow", 3],
  ["left_wrist", 4],
  ["right_shoulder", 1],
  ["right_elbow", 6],
  ["right_wrist", 7],
  ["left_hip", 0],
  ["left_knee", 9],
  ["left_ankle", 10],
  ["right_hip", 0],
  ["right_knee", 12],
  ["right_ankle", 13],
]);
const smooth = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);

/** 空间分区以新网格上测得的腋窝、髋部和关节为准，不继承潜水员脚蹼的旧阈值。 */
export function crewSkinWeights(point, rig) {
  const side = point.x < rig.pelvis[0] ? -1 : 1,
    prefix = side < 0 ? "left" : "right",
    arm = side < 0 ? 3 : 6,
    leg = side < 0 ? 9 : 12;
  const shoulder = rig[`${prefix}_shoulder`],
    elbow = rig[`${prefix}_elbow`],
    wrist = rig[`${prefix}_wrist`];
  const hip = rig[`${prefix}_hip`],
    knee = rig[`${prefix}_knee`],
    ankle = rig[`${prefix}_ankle`];
  const ids = [0, 1, 2, 0],
    weights = [1, 0, 0, 0];
  const chest = smooth(-point.z, -rig.pelvis[2] - 0.025, -rig.chest[2] + 0.035);
  const head = smooth(-point.z, -rig.head[2] - 0.035, -rig.head[2] + 0.035);
  weights[0] = 1 - chest;
  weights[1] = chest * (1 - head);
  weights[2] = chest * head;
  const lateral = Math.abs(point.x - rig.pelvis[0]);
  const shoulderX = Math.abs(shoulder[0] - rig.pelvis[0]);
  const armBlend =
    smooth(lateral, shoulderX - 0.035, shoulderX + 0.055) *
    (1 -
      smooth(
        Math.abs(point.z - shoulder[2]),
        rig.armHalfDepth * 0.65,
        rig.armHalfDepth,
      ));
  if (armBlend > 0) {
    const upper = smooth(
      lateral,
      Math.abs(elbow[0]) - 0.035,
      Math.abs(elbow[0]) + 0.035,
    );
    const hand = smooth(
      lateral,
      Math.abs(wrist[0]) - 0.02,
      Math.abs(wrist[0]) + 0.025,
    );
    ids.splice(0, 4, 1, arm, arm + 1, arm + 2);
    weights.splice(
      0,
      4,
      1 - armBlend,
      armBlend * (1 - upper),
      armBlend * upper * (1 - hand),
      armBlend * upper * hand,
    );
  } else if (point.z > hip[2] - 0.035) {
    const blend = smooth(point.z, hip[2] - 0.035, hip[2] + 0.04);
    const bend = smooth(point.z, knee[2] - 0.035, knee[2] + 0.035);
    const boot = smooth(point.z, ankle[2] - 0.022, ankle[2] + 0.022);
    ids.splice(0, 4, 0, leg, leg + 1, leg + 2);
    weights.splice(
      0,
      4,
      1 - blend,
      blend * (1 - bend),
      blend * bend * (1 - boot),
      blend * bend * boot,
    );
  }
  return { ids, weights };
}

async function prepare(args) {
  const [
    input,
    baseTools,
    bakeTools,
    rigFile,
    yawArg = "3.141592653589793",
    pitchArg = "1.5707963267948966",
    output = "src/assets/models",
  ] = args;
  if (!input || !baseTools || !bakeTools || !rigFile)
    throw Error(
      "Usage: raw.glb base-tools bake-tools measured-rig.json|--measure [yaw] [pitch] [output-directory]",
    );
  const require = createRequire(join(resolve(baseTools), "package.json"));
  const { NodeIO } = await import(
    pathToFileURL(require.resolve("@gltf-transform/core")).href
  );
  const { ALL_EXTENSIONS } = await import(
    pathToFileURL(require.resolve("@gltf-transform/extensions")).href
  );
  const { weld, compactPrimitive } = await import(
    pathToFileURL(require.resolve("@gltf-transform/functions")).href
  );
  const { MeshoptSimplifier } = await import(
    pathToFileURL(require.resolve("meshoptimizer")).href
  );
  const rawBytes = await readFile(input);
  if (
    rawBytes.subarray(0, 4).toString() !== "glTF" ||
    rawBytes.readUInt32LE(8) !== rawBytes.length
  )
    throw Error("Incomplete crew GLB");
  const doc = await new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .read(resolve(input));
  if (
    doc.getRoot().listMeshes().length !== 1 ||
    doc.getRoot().listMeshes()[0].listPrimitives().length !== 1
  )
    throw Error("Crew preparation requires one complete source primitive");
  const raw = doc.getRoot().listMeshes()[0].listPrimitives()[0],
    rawTriangles = raw.getIndices().getCount() / 3;
  const rotation = new THREE.Matrix4()
    .makeRotationY(Number(yawArg))
    .multiply(new THREE.Matrix4().makeRotationX(Number(pitchArg)));
  const sourcePositions = raw.getAttribute("POSITION").getArray(),
    v = new THREE.Vector3(),
    bounds = new THREE.Box3();
  for (let i = 0; i < sourcePositions.length; i += 3)
    bounds.expandByPoint(
      v.fromArray(sourcePositions, i).applyMatrix4(rotation),
    );
  const center = bounds.getCenter(new THREE.Vector3()),
    scale = 1 / (bounds.max.z - bounds.min.z);
  const orient = (values, i) =>
    v
      .fromArray(values, i)
      .applyMatrix4(rotation)
      .sub(center)
      .multiplyScalar(scale);
  if (rigFile === "--measure") {
    const rows = [];
    for (let z = -0.48; z < 0.5; z += 0.025) {
      const band = new THREE.Box3();
      let count = 0;
      for (let i = 0; i < sourcePositions.length; i += 3) {
        orient(sourcePositions, i);
        if (Math.abs(v.z - z) < 0.0125) {
          band.expandByPoint(v);
          count++;
        }
      }
      rows.push({
        z: Number(z.toFixed(3)),
        count,
        min: band.min.toArray(),
        max: band.max.toArray(),
      });
    }
    console.log(
      JSON.stringify(
        {
          yaw: Number(yawArg),
          pitch: Number(pitchArg),
          rawTriangles,
          sourceBounds: {
            min: bounds.min.toArray(),
            max: bounds.max.toArray(),
          },
          sourceNormalization: { center: center.toArray(), scale },
          rows,
        },
        null,
        2,
      ),
    );
    return;
  }
  const rig = JSON.parse(await readFile(rigFile, "utf8"));
  for (const [name] of CREW_BONES)
    if (
      !Array.isArray(rig[name]) ||
      rig[name].length !== 3 ||
      !rig[name].every(Number.isFinite)
    )
      throw Error(`Missing measured crew joint: ${name}`);
  if (!(rig.armHalfDepth > 0)) throw Error("Measured crew arm depth required");
  await MeshoptSimplifier.ready;
  await doc.transform(weld({}));
  const p = raw.getAttribute("POSITION").getArray(),
    n = raw.getAttribute("NORMAL").getArray(),
    uv = raw.getAttribute("TEXCOORD_0").getArray();
  const attrs = new Float32Array((p.length / 3) * 5);
  for (let i = 0; i < p.length / 3; i++)
    attrs.set(
      [...n.slice(i * 3, i * 3 + 3), ...uv.slice(i * 2, i * 2 + 2)],
      i * 5,
    );
  const [indices, error] = MeshoptSimplifier.simplifyWithAttributes(
    new Uint32Array(raw.getIndices().getArray()),
    p,
    3,
    attrs,
    5,
    [0.7, 0.7, 0.7, 1, 1],
    null,
    6500 * 3,
    0.02,
    ["Permissive"],
  );
  raw.getIndices().setArray(indices);
  compactPrimitive(raw);
  if (indices.length / 3 > 6500)
    throw Error(
      "Crew silhouette cannot meet the requested6500-triangle budget without review",
    );
  const lowP = raw.getAttribute("POSITION").getArray(),
    lowN = raw.getAttribute("NORMAL").getArray(),
    positions = new Float32Array(lowP.length),
    normals = new Int16Array(lowN.length),
    packedUV = new Uint16Array(
      raw.getAttribute("TEXCOORD_0").getArray().length,
    );
  bounds.makeEmpty();
  for (let i = 0; i < lowP.length; i += 3) {
    orient(lowP, i).toArray(positions, i);
    bounds.expandByPoint(v);
    v.fromArray(lowN, i).transformDirection(rotation).normalize();
    for (let k = 0; k < 3; k++)
      normals[i + k] = Math.round(v.getComponent(k) * 32767);
  }
  const min = bounds.min.toArray(),
    max = bounds.max.toArray(),
    packedP = new Uint16Array(positions.length),
    lowUV = raw.getAttribute("TEXCOORD_0").getArray();
  for (let i = 0; i < positions.length; i++)
    packedP[i] = Math.round(
      ((positions[i] - min[i % 3]) / (max[i % 3] - min[i % 3])) * 65535,
    );
  for (let i = 0; i < lowUV.length; i++)
    packedUV[i] = Math.round(lowUV[i] * 65535);
  const b64 = (a) =>
    Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
  const asset = {
    format: 1,
    kind: KIND,
    source: "Microsoft TRELLIS.2-4B",
    sourceSha256: createHash("sha256").update(rawBytes).digest("hex"),
    yaw: Number(yawArg),
    pitch: Number(pitchArg),
    sourceNormalization: { center: center.toArray(), scale },
    coordinateConvention:
      "Unit original standing height; anatomical head -Z, back +Y; runtime origin measured pelvis",
    vertices: positions.length / 3,
    triangles: raw.getIndices().getCount() / 3,
    min,
    max,
    position: b64(packedP),
    normal: b64(normals),
    uv: b64(packedUV),
    index: b64(new Uint16Array(raw.getIndices().getArray())),
    rig,
    simplificationError: error,
    rawTriangles,
  };
  const out = resolve(output),
    filename = join(out, `${KIND}_hf_mesh.json`);
  await mkdir(out, { recursive: true });
  await writeFile(filename, JSON.stringify(asset) + "\n");
  execFileSync(
    process.execPath,
    [
      "scripts/rebake_hawaii_batch11_hf_asset.mjs",
      resolve(input),
      filename,
      resolve(baseTools),
      resolve(bakeTools),
      out,
    ],
    { stdio: "inherit" },
  );
  await rename(
    join(out, `${KIND}_bake_report.json`),
    join(out, `${KIND}_hf_bake_report.json`),
  );
  const baked = JSON.parse(await readFile(filename, "utf8"));
  const q = new Uint16Array(
      Uint8Array.from(Buffer.from(baked.position, "base64")).buffer,
    ),
    skinIndex = new Uint16Array(baked.vertices * 4),
    skinWeight = new Uint16Array(baked.vertices * 4);
  for (let i = 0; i < baked.vertices; i++) {
    for (let k = 0; k < 3; k++)
      v.setComponent(
        k,
        baked.min[k] + (q[i * 3 + k] / 65535) * (baked.max[k] - baked.min[k]),
      );
    const skin = crewSkinWeights(v, rig);
    let total = 0;
    for (let k = 0; k < 3; k++) {
      skinIndex[i * 4 + k] = skin.ids[k];
      skinWeight[i * 4 + k] = Math.round(skin.weights[k] * 65535);
      total += skinWeight[i * 4 + k];
    }
    skinIndex[i * 4 + 3] = skin.ids[3];
    skinWeight[i * 4 + 3] = Math.max(0, 65535 - total);
  }
  baked.skinIndex = b64(skinIndex);
  baked.skinWeight = b64(skinWeight);
  baked.textureBake.runtimeResolution = 1024;
  baked.textureBake.rigPose = "Separated T-pose; measured pressure-suit joints";
  baked.weightMethod =
    "Measured continuous T-pose torso/arms/legs, fitted short boots; final UV copies share identical point weights";
  await writeFile(filename, JSON.stringify(baked) + "\n");
  console.log(
    JSON.stringify({
      kind: KIND,
      rawTriangles,
      triangles: baked.triangles,
      vertices: baked.vertices,
      sourceSha256: baked.sourceSha256,
      rig,
      output: filename,
    }),
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
)
  await prepare(process.argv.slice(2));
