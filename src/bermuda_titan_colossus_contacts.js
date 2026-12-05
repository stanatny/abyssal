import * as T from "three";
import { createStaticColliderGrid } from "./static_collider_grid.js";
import { TITAN_JOINTS } from "./bermuda_titan_colossus_sculpt.js";

// Index each rigid island once in its bind space. Only touched triangles get refined, and
// the guarded paw gets sub-metre patches so collision skins leave the real jewel approach open.
export function colossusContacts(geometry, joints, width) {
  const a = geometry.attributes.position,
    ids = geometry.index.array,
    bones = geometry.attributes.skinIndex;
  const buckets = joints.map(() => []),
    cache = new Map(),
    vertex = Array.from({ length: a.count }, (_, i) =>
      new T.Vector3().fromBufferAttribute(a, i),
    );
  const makeBall = (v1, v2, v3) => {
    const center = v1
      .clone()
      .add(v2)
      .add(v3)
      .multiplyScalar(1 / 3);
    return {
      x: center.x,
      y: center.y,
      z: center.z,
      radius:
        Math.sqrt(
          Math.max(
            center.distanceToSquared(v1),
            center.distanceToSquared(v2),
            center.distanceToSquared(v3),
          ),
        ) + 0.000025,
      type: "sphere",
    };
  };
  for (let k = 0; k < ids.length; k += 3) {
    const face = k / 3,
      bone = bones.getX(ids[k]);
    const ball = makeBall(
      vertex[ids[k]],
      vertex[ids[k + 1]],
      vertex[ids[k + 2]],
    );
    buckets[bone].push({ ...ball, face, bone });
  }
  const grids = buckets.map((faces) =>
    createStaticColliderGrid(faces, { cellSize: 0.043 }),
  );
  function getPatches(row) {
    if (cache.has(row.face)) return cache.get(row.face);
    const out = [],
      face = row.face * 3,
      limit = (row.bone === TITAN_JOINTS.wrist ? 0.78 : 2.8) / width;
    const descend = (a, b, c, level) => {
      const length = [
        a.distanceToSquared(b),
        b.distanceToSquared(c),
        c.distanceToSquared(a),
      ];
      const i = length.indexOf(Math.max(...length)),
        p = [a, b, c],
        j = (i + 1) % 3,
        k = (i + 2) % 3;
      if (length[i] > limit * limit && level < 14) {
        const mid = p[i].clone().lerp(p[j], 0.5);
        descend(p[i], mid, p[k], level + 1);
        descend(mid, p[j], p[k], level + 1);
      } else {
        const ball = makeBall(a, b, c);
        ball.index = row.face * 32768 + out.length;
        ball.id = "bermuda_caldera_skin_" + ball.index;
        ball.titanGuardArm = row.bone === TITAN_JOINTS.wrist;
        ball.dynamic = row.bone !== 0;
        out.push(ball);
      }
    };
    descend(vertex[ids[face]], vertex[ids[face + 1]], vertex[ids[face + 2]], 0);
    cache.set(row.face, out);
    return out;
  }
  const inv = new T.Matrix4(),
    s = new T.Vector3(),
    e = new T.Vector3(),
    corner = new T.Vector3(),
    box = new T.Box3(),
    c = new T.Vector3();
  const worldBox = geometry.boundingBox.clone().expandByScalar(0.19),
    perBoneBoxes = buckets.map((rows) => {
      const box = new T.Box3();
      for (const r of rows) {
        c.set(r.x, r.y, r.z);
        box.expandByPoint(corner.copy(c).addScalar(r.radius));
        box.expandByPoint(corner.copy(c).addScalar(-r.radius));
      }
      return box;
    });
  // The large paw stays stationary through most of a visit. Preserve immutable fitted spheres
  // for each individual joint until that joint actually moves. Jaw or eye motion does not
  // invalidate thousands of nearby palm contacts.
  const poses = joints.map(() => ({ matrix: null, balls: new WeakMap() }));
  function query(
    start,
    end = start,
    { radius = 0, padding = 0, segment = true } = {},
  ) {
    const result = [],
      finite = Number.isFinite(start.y) && Number.isFinite(end.y),
      margin = padding + Math.sqrt(3) * radius;
    for (let j = 0; j < joints.length; j++) {
      inv.copy(joints[j]).invert();
      const joint = joints[j],
        pose = poses[j];
      if (!pose.matrix?.equals(joint)) {
        pose.matrix = joint.clone();
        pose.balls = new WeakMap();
      }
      const scale = joint.getMaxScaleOnAxis();
      const precise = segment && finite;
      if (precise) {
        s.copy(start).applyMatrix4(inv);
        e.copy(end).applyMatrix4(inv);
        box.setFromPoints([s, e]);
      } else {
        box.makeEmpty();
        for (const x of [start.x, end.x])
          for (const y of finite
            ? [start.y, end.y]
            : [worldBox.min.y, worldBox.max.y])
            for (const z of [start.z, end.z])
              box.expandByPoint(corner.set(x, y, z).applyMatrix4(inv));
        s.copy(box.min);
        e.copy(box.max);
      }
      box.expandByScalar(margin + 1e-7);
      if (!box.intersectsBox(perBoneBoxes[j])) continue;
      const faces = grids[j].query(s, e, { padding: margin, segment: precise });
      for (const face of faces)
        for (const ball of getPatches(face)) {
          c.set(ball.x, ball.y, ball.z);
          const rr = ball.radius;
          if (
            c.x + rr < box.min.x ||
            c.x - rr > box.max.x ||
            c.y + rr < box.min.y ||
            c.y - rr > box.max.y ||
            c.z + rr < box.min.z ||
            c.z - rr > box.max.z
          )
            continue;
          let sphere = pose.balls.get(ball);
          if (!sphere) {
            c.applyMatrix4(joint);
            sphere = {
              ...ball,
              x: c.x,
              y: c.y,
              z: c.z,
              radius: ball.radius * scale,
            };
            pose.balls.set(ball, sphere);
          }
          result.push(sphere);
        }
    }
    return result;
  }
  return {
    bounds: worldBox,
    query,
    dispose() {
      cache.clear();
    },
  };
}
