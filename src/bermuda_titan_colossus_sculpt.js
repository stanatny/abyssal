// Three newly reconstructed HF surfaces share one nine-joint animation skeleton.
// The independent lower jaw and its inner mouth can open without stretching a texture.
import * as T from "three";
import skin from "./assets/models/bermuda_caldera_hf_skin.json" with { type: "json" };
import lining from "./assets/models/bermuda_caldera_mouth_rig.json" with { type: "json" };

export const TITAN_JOINTS = Object.freeze({
  body: 0,
  neck: 1,
  jaw: 2,
  wrist: 3,
  throat: 4,
  leftUpper: 5,
  leftLower: 6,
  rightUpper: 7,
  rightLower: 8,
});
export const TITAN_MATS = Object.freeze({
  hide: 0,
  basalt: 1,
  horn: 2,
  gum: 3,
  gill: 4,
  eye: 5,
  palatal: 6,
  body: 7,
  head: 8,
  paw: 9,
});

function unpack(text, Type) {
  let bytes;
  if (typeof Uint8Array.fromBase64 === "function") {
    bytes = Uint8Array.fromBase64(text);
  } else {
    const raw = atob(text);
    bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  }
  return new Type(bytes.buffer);
}

export function sculptTitan({ distant = false } = {}) {
  const p = [],
    n = [],
    colors = [],
    uv = [],
    si = [],
    weights = [],
    signals = [],
    samplePos = [],
    sampleNormal = [],
    sampleColor = [],
    ids = [];
  const g = new T.BufferGeometry();
  const linear = Array.from({ length: 256 }, (_, i) => {
    const c = i / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  function append(part, reflected = false) {
    const generated = !!part.tag;
    const index = unpack((distant && part.far) || part.near, Uint16Array);
    const points = unpack(part.pos, Int16Array),
      normals = unpack(part.normal, Int8Array);
    const coords = generated ? null : unpack(part.uv, Float32Array);
    const originalP = part.sourcePos
      ? unpack(part.sourcePos, Uint16Array)
      : null;
    const originalN = part.sourceNormal
      ? unpack(part.sourceNormal, Int8Array)
      : null;
    const originalC = part.sourceColor
      ? unpack(part.sourceColor, Uint8Array)
      : null;
    const tint = part.color ? unpack(part.color, Uint8Array) : null;
    const units = part.signals ? unpack(part.signals, Int8Array) : null;
    const remap = new Int32Array(points.length / 3).fill(-1);
    const joint = reflected ? TITAN_JOINTS.body : part.joint;
    const start = ids.length;
    for (let k = 0; k < index.length; k++) {
      const s = index[reflected ? k - (k % 3) + (2 - (k % 3)) : k];
      if (remap[s] === -1) {
        remap[s] = p.length / 3;
        for (let a = 0; a < 3; a++) {
          const sign = a === 0 && reflected ? -1 : 1;
          p.push((points[3 * s + a] * sign) / 28000);
          n.push((normals[3 * s + a] * sign) / 127);
          colors.push(tint ? tint[3 * s + a] / 255 : 1);
          samplePos.push(originalP ? originalP[3 * s + a] / 65535 : 0);
          sampleNormal.push(originalN ? originalN[3 * s + a] / 127 : 0);
          sampleColor.push(originalC ? linear[originalC[3 * s + a]] : 0);
          signals.push(units ? units[3 * s + a] / 24 : 0);
        }
        uv.push(coords ? coords[2 * s] : 0, coords ? coords[2 * s + 1] : 0);
        si.push(joint, 0, 0, 0);
        weights.push(1, 0, 0, 0);
      }
      ids.push(remap[s]);
    }
    g.addGroup(
      start,
      ids.length - start,
      generated ? TITAN_MATS[part.tag] : part.mat,
    );
  }
  for (const part of skin.parts) {
    append(part);
    if (part.tag === "paw") append(part, true);
  }
  for (const part of lining) append(part);
  for (const [name, data, size] of [
    ["position", p, 3],
    ["normal", n, 3],
    ["color", colors, 3],
    ["uv", uv, 2],
    ["titanAnatomy", signals, 3],
    ["titanScan", samplePos, 3],
    ["titanScanNormal", sampleNormal, 3],
    ["titanScanTint", sampleColor, 3],
    ["skinWeight", weights, 4],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(data, size));
  g.setAttribute("skinIndex", new T.Uint16BufferAttribute(si, 4));
  g.setIndex(ids);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
