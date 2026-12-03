import * as THREE from "three";
import { bendAmazonRoot } from "./amazon_root_asset.js";
import {
  AMAZON_WORLD,
  AMAZON_LAYOUT,
  amazonWaterways,
  amazonCentralChannel,
  amazonIslandBounds,
  amazonIslandCeiling,
} from "./amazon_config.js";
import { AMAZON_BOSS_INSTANCES } from "./amazon_lords.js";
import { seedRunCourse } from "./amazon_seed_run.js";
import { bodyRadius, bodyOffsets, resolveMotion } from "./collision.js";
import { bodyTerrainFloor } from "./terrain_contact.js";
import { createStaticColliderGrid } from "./static_collider_grid.js";

const ROUTE_HALF_WIDTH = 26;
const seedPoints = [-1, 1].flatMap((side) =>
  [0, 1].flatMap((variant) => {
    const course = seedRunCourse(side, variant);
    return [course.source, course.plug, ...course.beds];
  }),
);

function channelAt(site, z) {
  return site.habitat === "root_gallery"
    ? amazonCentralChannel(z)
    : amazonWaterways(z).find(
        (channel) => !channel.tributary && channel.side === site.side,
      );
}

function candidates() {
  const gallery = [-450, -550, -1250, -1350, -1750, -1850, -1950, -2080].map(
    (z, i) => ({ habitat: "root_gallery", side: i % 2 ? 1 : -1, z }),
  );
  const arms = [
    -500, -650, -800, -1100, -1250, -1400, -1750, -1900, -2050, -2280,
  ].flatMap((z) => [-1, 1].map((side) => ({ habitat: "main_bend", side, z })));
  // 先交错上下游和根廊，少量拒绝也不会把成功站点全挤在上游。
  const order = [0, 6, 2, 7, 1, 5, 3, 4, 8, 9],
    result = [];
  for (const [i, index] of order.entries()) {
    if (gallery[i]) result.push(gallery[i]);
    result.push(arms[index * 2], arms[index * 2 + 1]);
  }
  return result;
}

function roof(x, z) {
  const island = amazonIslandBounds(z);
  return island && x > island.left && x < island.right
    ? amazonIslandCeiling(x, z)
    : AMAZON_WORLD.surfaceY;
}

function segmentDistanceSq(p, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z;
  const t = THREE.MathUtils.clamp(
    ((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) /
      (dx * dx + dy * dy + dz * dz),
    0,
    1,
  );
  return (
    (p.x - a.x - t * dx) ** 2 +
    (p.y - a.y - t * dy) ** 2 +
    (p.z - a.z - t * dz) ** 2
  );
}

// 每个真实三角形的三个点同属一个凸胶囊，整面因此也在该胶囊里；不把整群空洞封成盒子。
function rootContacts(geometry, curve, data) {
  const count = 9,
    p = geometry.attributes.position,
    index = geometry.index;
  const contacts = Array.from({ length: count }, (_, segment) => ({
    type: "capsule",
    kind: "amazon_root_landform",
    a: curve.getPoint(Math.max(0, (segment - 0.35) / count)),
    b: curve.getPoint(Math.min(1, (segment + 1.65) / count)),
    radius: 0.05,
    userData: { ...data, segment },
  }));
  const vertices = [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ];
  for (let i = 0; i < index.count; i += 3) {
    vertices.forEach((v, j) => v.fromBufferAttribute(p, index.getX(i + j)));
    let chosen = null,
      radiusSq = Infinity;
    for (const contact of contacts) {
      const needed = Math.max(
        ...vertices.map((v) => segmentDistanceSq(v, contact.a, contact.b)),
      );
      if (needed < radiusSq) {
        chosen = contact;
        radiusSq = needed;
      }
    }
    chosen.radius = Math.max(chosen.radius, Math.sqrt(radiusSq) + 0.06);
  }
  return contacts;
}

function routeClear(contacts) {
  for (const contact of contacts) {
    if (contact.radius > 8) return false;
    for (let i = 0; i <= 12; i++) {
      const p = new THREE.Vector3().lerpVectors(contact.a, contact.b, i / 12);
      if (
        p.x - contact.radius < AMAZON_WORLD.minX + 4 ||
        p.x + contact.radius > AMAZON_WORLD.maxX - 4 ||
        p.z - contact.radius < AMAZON_WORLD.minZ + 4
      )
        return false;
      if (
        AMAZON_LAYOUT.crossings.some(
          (z) => Math.abs(p.z - z) < 25 + contact.radius,
        )
      )
        return false;
      if (
        AMAZON_BOSS_INSTANCES.some(
          (boss) =>
            Math.hypot(p.x - boss.home[0], p.z - boss.home[2]) <
            boss.radius + 36 + contact.radius,
        )
      )
        return false;
      if (
        seedPoints.some(
          (seed) =>
            Math.sqrt(segmentDistanceSq(seed, contact.a, contact.b)) <
            30 + contact.radius,
        )
      )
        return false;
      const channels = amazonWaterways(p.z).filter(
        (channel) => !channel.tributary,
      );
      if (amazonIslandBounds(p.z)) channels.push(amazonCentralChannel(p.z));
      if (
        channels.some(
          (channel) =>
            Math.abs(p.x - channel.center) < ROUTE_HALF_WIDTH + contact.radius,
        )
      )
        return false;
    }
  }
  return true;
}

function makeRoot(asset, site, index, sample, landformId, form) {
  const plate = form === "root_plate";
  const span =
    (plate ? (index ? 56 : 72) : index ? 78 : 88) +
    ((index + Math.round(-site.z)) % 3) * 4;
  const height =
    (plate ? (index ? 26 : 35) : index ? 35 : 37) +
    (Math.round(-site.z / 50) % 3) * 2;
  const nominalRadius = index ? 2.6 : 3.7;
  const band = site.habitat === "root_gallery" ? 0.72 : 0.49;
  const rootZ = site.z + (index ? 10 : -3);
  const point = (z, raised, outward = 0) => {
    const channel = channelAt(site, z),
      x = channel.center + site.side * (channel.halfWidth * band + outward);
    return new THREE.Vector3(x, sample(x, z, {}).y + raised, z);
  };
  const curve = new THREE.CatmullRomCurve3([
    point(rootZ - span * 0.5, 0.5, index ? 9 : 0),
    point(rootZ - span * 0.09, height, index ? 5 : -2),
    point(rootZ + span * 0.44, plate ? (index ? 12 : 20) : 0.8, index ? 12 : 4),
  ]);
  const geometry = bendAmazonRoot(asset.geometry, curve, nominalRadius),
    p = geometry.attributes.position;
  let lowest = Infinity;
  for (let i = 0; i < p.count; i++)
    lowest = Math.min(lowest, p.getY(i) - sample(p.getX(i), p.getZ(i), {}).y);
  const lift = Math.max(0, -nominalRadius * 0.48 - lowest);
  if (lift > 6) {
    geometry.dispose();
    return null;
  }
  if (lift) {
    geometry.translate(0, lift, 0);
    curve.points.forEach((v) => (v.y += lift));
  }
  let maximum = -Infinity,
    floorSafe = true,
    ceilingClearance = Infinity;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      above = y - sample(x, z, {}).y;
    maximum = Math.max(maximum, above);
    ceilingClearance = Math.min(ceilingClearance, roof(x, z) - y);
    floorSafe &&= above >= -nominalRadius * 0.49;
  }
  if (!floorSafe || maximum < 20 || maximum > 45 || ceilingClearance < 2) {
    geometry.dispose();
    return null;
  }
  const contacts = rootContacts(geometry, curve, {
    landformId,
    form,
    rootIndex: index,
  });
  if (!routeClear(contacts)) {
    geometry.dispose();
    return null;
  }
  return {
    geometry,
    material: asset.material,
    contacts,
    maximum,
    ceilingClearance,
    curve,
  };
}

function opening(
  site,
  parts,
  existing,
  sample,
  bodyLength = 30,
  bypass = false,
) {
  const radius = bodyRadius(bodyLength),
    physicalLength = (bodyLength * 0.52) / 0.42,
    contacts = [...existing, ...parts.flatMap((part) => part.contacts)],
    grid = createStaticColliderGrid(contacts),
    channel = channelAt(site, site.z),
    band = site.habitat === "root_gallery" ? 0.72 : 0.49,
    x = channel.center + (bypass ? 0 : site.side * channel.halfWidth * band),
    anchor = sample(x, site.z, {}),
    heightAt = (px, pz) => sample(px, pz, {}).y;
  for (const [dx, dz] of bypass
    ? [
        [0, 1],
        [0.12, 1],
        [-0.12, 1],
      ]
    : [
        [1, 0],
        [1, -0.16],
        [1, 0.16],
        [0.55, 1],
        [0.55, -1],
        [0.3, 1],
        [0.3, -1],
      ]) {
    const forward = new THREE.Vector3(dx, 0, dz).normalize(),
      start = new THREE.Vector3(x, 0, site.z).addScaledVector(forward, -15),
      end = new THREE.Vector3(x, 0, site.z).addScaledVector(forward, 15),
      floorHeight = (px, pz) =>
        bodyTerrainFloor(px, pz, {
          heightAt,
          radius,
          length: physicalLength,
          forward,
          margin: 0.5,
        });
    let floor = -Infinity,
      ceiling = Infinity;
    for (let i = 0; i <= 24; i++) {
      const point = start.clone().lerp(end, i / 24);
      floor = Math.max(floor, floorHeight(point.x, point.z));
      for (const offset of bodyOffsets({
        radius,
        length: physicalLength,
        forward,
      }))
        ceiling = Math.min(
          ceiling,
          roof(point.x + offset.x, point.z + offset.z) - radius - 0.5,
        );
    }
    const y = Math.max(floor + 0.8, anchor.y + 11);
    if (y > ceiling || y > anchor.y + 24) continue;
    start.y = end.y = y;
    const result = resolveMotion(start, end, {
      radius,
      length: physicalLength,
      forward,
      floorHeight,
      colliders: (a, b, dimensions) => grid.query(a, b, dimensions),
    });
    if (
      result.contacts.length ||
      new THREE.Vector3().copy(result.position).distanceTo(end) > 1e-5
    )
      continue;
    return {
      start: start.toArray(),
      end: end.toArray(),
      type: bypass ? "bypass" : "through",
      length: bodyLength,
      radius,
      physicalLength,
      floorClearance: y - floor,
      roofClearance: ceiling - y,
    };
  }
  return null;
}

/** 借用既有HF根材质，场景只拥有弯曲副本；逐站让出，不改基础高度函数或生态。 */
export function* createAmazonRootLandforms(
  root,
  resources,
  chunks,
  colliders,
  { assets, surface, maxSites = 16 },
) {
  const sample =
    typeof surface === "function" ? surface : surface.sample.bind(surface);
  const stats = {
    count: 0,
    rootCount: 0,
    colliderCount: 0,
    records: [],
    rejected: [],
  };
  for (const [index, site] of candidates().entries()) {
    if (stats.count >= Math.min(18, maxSites)) break;
    const channel = channelAt(site, site.z),
      x =
        channel.center +
        site.side *
          channel.halfWidth *
          (site.habitat === "root_gallery" ? 0.72 : 0.49),
      at = sample(x, site.z, {}),
      id = `amazon_root_landform_${index}`,
      form =
        site.habitat === "root_gallery"
          ? "root_plate"
          : index % 2
            ? "fallen_root_vault"
            : "buttress_arch";
    if (
      at.y > -55 ||
      Math.hypot(at.dx, at.dz) > 0.7 ||
      roof(x, site.z) - at.y < 58 ||
      stats.records.some(
        (r) => Math.hypot(r.bedAnchor[0] - x, r.bedAnchor[2] - site.z) < 85,
      )
    ) {
      stats.rejected.push({ id, reason: "support_or_spacing" });
      yield "root-landform-site";
      continue;
    }
    const parts = [];
    try {
      for (let rootIndex = 0; rootIndex < 2; rootIndex++) {
        const part = makeRoot(
          rootIndex ? assets.hanging : assets.buttress,
          site,
          rootIndex,
          sample,
          id,
          form,
        );
        if (!part) break;
        parts.push(part);
      }
      const witness =
        parts.length === 2
          ? opening(site, parts, colliders, sample, 30, form === "root_plate")
          : null;
      const innerWitness =
        parts.length === 2 && form === "root_plate"
          ? opening(site, parts, colliders, sample, 12)
          : null;
      if (!witness || (form === "root_plate" && !innerWitness)) {
        stats.rejected.push({
          id,
          reason: parts.length === 2 ? "opening" : "full_root_fit",
        });
        yield "root-landform-site";
        continue;
      }
      const group = new THREE.Group();
      group.name = id;
      group.userData = {
        landformId: id,
        form,
        bedAnchor: [x, at.y, site.z],
        openingWitness: witness,
        innerWitness,
      };
      const bounds = new THREE.Box3();
      for (const [rootIndex, part] of parts.entries()) {
        const mesh = new THREE.Mesh(part.geometry, part.material);
        mesh.name = `${id}_${rootIndex ? "hanging" : "buttress"}`;
        mesh.userData = { landformId: id, form, rootIndex };
        resources.add(part.geometry);
        group.add(mesh);
        bounds.union(part.geometry.boundingBox);
        colliders.push(...part.contacts);
      }
      const record = {
        id,
        form,
        habitat: site.habitat,
        side: site.side,
        bedAnchor: [x, at.y, site.z],
        openingWitness: witness,
        innerWitness,
        maxAboveBed: Math.max(...parts.map((part) => part.maximum)),
        capsuleCount: parts.reduce(
          (sum, part) => sum + part.contacts.length,
          0,
        ),
      };
      stats.records.push(record);
      stats.count++;
      stats.rootCount += parts.length;
      stats.colliderCount += record.capsuleCount;
      const sphere = bounds.getBoundingSphere(new THREE.Sphere());
      chunks.push({
        group,
        x: sphere.center.x,
        y: sphere.center.y,
        z: sphere.center.z,
        range: 275 + sphere.radius,
      });
      root.add(group);
      parts.length = 0;
    } finally {
      for (const part of parts) part.geometry.dispose();
    }
    yield "root-landform-site";
  }
  return stats;
}
