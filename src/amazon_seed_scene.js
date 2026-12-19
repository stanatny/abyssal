import * as THREE from "three";
import { createMaterialPreparation } from "./material_loading.js";
import { acquireAmazonCanopy } from "./amazon_canopy_asset.js";
import { acquireAmazonDriftwood } from "./amazon_driftwood_asset.js";
import { amazonSeabedHeight, AMAZON_WORLD } from "./amazon_config.js";
import { createAmazonSeedRun, SEED_RUN_RULES } from "./amazon_seed_run.js";
import { createMapinguariLeaves } from "./mapinguari_leaf_warning.js";

/** 河岸落果使用独立透明素材。泥床水纹逐点贴合河床，萌芽复用雨林的实体植被。 */
export function createAmazonSeedScene(parent, resources) {
  const run = createAmazonSeedRun();
  const group = new THREE.Group();
  group.name = "amazon_flood_forest_seed_run";
  parent.add(group);
  const keep = (r) => (resources.add(r), r);
  const fruitMat = keep(
    new THREE.SpriteMaterial({
      transparent: true,
      depthWrite: false,
      visible: false,
    }),
  );
  const seedMat = keep(
    new THREE.MeshStandardMaterial({
      roughness: 0.75,
      vertexColors: true,
      emissive: 0x502407,
      emissiveIntensity: 0.65,
    }),
  );
  const seedMaterials = [seedMat];
  const prepare = createMaterialPreparation(
    [
      {
        name: "fruit",
        url: new URL(
          "./assets/textures/amazon_flood_fruit_hf.webp",
          import.meta.url,
        ),
        colorSpace: THREE.SRGBColorSpace,
        apply(texture) {
          texture.repeat.y = -1;
          texture.offset.y = 1;
          fruitMat.map = texture;
          for (const material of seedMaterials) {
            material.map = texture;
            material.needsUpdate = true;
          }
          fruitMat.needsUpdate = true;
          fruitMat.visible = true;
        },
      },
    ],
    () => {},
  );
  keep({ dispose: prepare.dispose });
  const young = acquireAmazonCanopy("palm");
  const wood = acquireAmazonDriftwood();
  keep({ dispose: young.release });
  keep({ dispose: wood.release });
  group.userData.prepareMaterials = (opts) =>
    Promise.all([prepare(opts), young.prepare(opts), wood.prepare(opts)]);
  void group.userData.prepareMaterials();
  const fruit = new THREE.Sprite(fruitMat);
  fruit.name = "flood_fruit_cluster_hf";
  fruit.scale.set(6, 6, 1);
  group.add(fruit);
  const rippleMat = keep(
    new THREE.LineBasicMaterial({
      color: 0xffcf80,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
  );
  function ring(material, radius, samples) {
    const geometry = keep(new THREE.BufferGeometry());
    const coordinates = new Float32Array(samples * 3);
    for (let i = 0; i < samples; i++) {
      const angle = (2 * Math.PI * i) / samples;
      coordinates[3 * i] = Math.cos(angle) * radius;
      coordinates[3 * i + 2] = Math.sin(angle) * radius;
    }
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(coordinates, 3),
    );
    const loop = new THREE.LineLoop(geometry, material);
    group.add(loop);
    return loop;
  }
  const ripple = ring(rippleMat, 8, 48);
  // 两处泥床共用一圈柔边水纹。只有真正播下种子才扩散，稳住第二粒时不抢绿环的信号。
  const pulseGeo = keep(new THREE.RingGeometry(0.81, 1, 48, 4));
  pulseGeo.rotateX(-Math.PI / 2);
  const colors = [];
  for (const alpha of [0, 0.32, 1, 0.42, 0]) {
    for (let i = 0; i <= pulseGeo.parameters.thetaSegments; i++)
      colors.push(0.66, 0.94, 1, alpha);
  }
  pulseGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
  const pulse = new THREE.Mesh(
    pulseGeo,
    keep(
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    ),
  );
  pulse.material.forceSinglePass = true;
  pulse.name = "seed_sowing_ripple";
  pulse.visible = false;
  group.add(pulse);
  // 复用落果果皮上的斑点。收尖的种仁上留一道浅色种脐，让它和树上的整簇果实容易区分。
  const kernel = keep(new THREE.SphereGeometry(1, 24, 16));
  const { position: skin, uv } = kernel.attributes;
  const pigments = [];
  const husk = new THREE.Color(0xb57e54);
  const hilum = new THREE.Color(0xffe3aa);
  for (let i = 0; i < skin.count; i++) {
    const x = skin.getX(i),
      y = skin.getY(i),
      z = skin.getZ(i);
    const taper = 1 - 0.24 * y;
    const seam = Math.abs(x) < 0.19 && z > 0.3 && Math.abs(y) < 0.74;
    skin.setXYZ(i, 1.24 * x * taper, 2 * y, 0.86 * z * taper);
    uv.setXY(i, 0.51 + 0.105 * uv.getX(i), 0.47 + 0.105 * uv.getY(i));
    (seam ? hilum : husk).toArray(pigments, i * 3);
  }
  kernel.setAttribute("color", new THREE.Float32BufferAttribute(pigments, 3));
  kernel.computeVertexNormals();
  const dropped = new THREE.Group();
  dropped.name = "amazon_dropped_seeds";
  group.add(dropped);
  const kernels = [0, 1].map((i) => {
    const mesh = new THREE.Mesh(kernel, seedMat);
    mesh.rotation.set(0.22, i ? -0.6 : 0.65, i ? -0.58 : 0.44);
    dropped.add(mesh);
    return mesh;
  });
  const halo = ring(rippleMat, 4.8, 40);
  halo.rotation.x = 0.32;
  dropped.add(halo);
  // 水纹有实际宽度；每一对内外缘顶点单独贴床，斜坡上也能看清流向。
  function mudRibbon(name, winding, radius = 13.8) {
    const position = [],
      index = [];
    const arms = winding ? 3 : 1,
      steps = winding ? 24 : 128;
    for (let arm = 0; arm < arms; arm++) {
      const offset = position.length / 3;
      for (let j = 0; j <= steps; j++) {
        const t = j / steps;
        const angle = (arm / arms + t * (winding ? 0.42 : 1)) * 2 * Math.PI;
        const r = winding ? 7 + 8 * t : radius;
        const width = winding ? 0.76 * Math.sin(Math.PI * t) : 0.46;
        for (const delta of [-width, width]) {
          position.push(
            Math.cos(angle) * (r + delta),
            0,
            Math.sin(angle) * (r + delta),
          );
        }
        const k = offset + j * 2;
        if (j < steps) index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(position, 3),
    );
    geometry.setIndex(index);
    const material = keep(
      new THREE.MeshBasicMaterial({
        color: 0xd1e68c,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    material.forceSinglePass = true;
    const ribbon = new THREE.Mesh(geometry, material);
    ribbon.name = name;
    ribbon.userData.unfitted = new Float32Array(position);
    group.add(ribbon);
    return ribbon;
  }
  function fitRibbon(mesh, target, reach = Infinity) {
    mesh.position.set(target.x, 0, target.z);
    const p = mesh.geometry.attributes.position,
      original = mesh.userData.unfitted;
    let outer = Infinity;
    if (Number.isFinite(reach)) {
      outer = Math.hypot(original[3], original[5]);
      const limit = (reach - 0.35) ** 2;
      // 全方位取合法的保守外缘，再统一内缩保留带宽，避免内外两缘压成同一条线。
      for (let direction = 0; direction < 256; direction++) {
        const angle = (direction / 256) * Math.PI * 2,
          dx = Math.cos(angle),
          dz = Math.sin(angle);
        let low = 0,
          high = outer;
        for (let radius = 0.25; radius <= outer + 0.25; radius += 0.25) {
          const r = Math.min(radius, outer),
            y =
              amazonSeabedHeight(target.x + dx * r, target.z + dz * r) +
              0.8 -
              target.y;
          if (r * r + y * y > limit) {
            high = r;
            break;
          }
          low = r;
          if (r === outer) {
            high = low;
            break;
          }
        }
        for (let step = 0; step < 18; step++) {
          const r = (low + high) * 0.5,
            y =
              amazonSeabedHeight(target.x + dx * r, target.z + dz * r) +
              0.8 -
              target.y;
          if (r * r + y * y <= limit) low = r;
          else high = r;
        }
        outer = Math.min(outer, low);
      }
      outer = Math.max(0, outer - 0.45);
    }
    for (let j = 0; j < p.count; j++) {
      const x = original[j * 3],
        z = original[j * 3 + 2],
        fraction = Number.isFinite(outer)
          ? (j % 2 ? outer : Math.max(0, outer - 0.85)) / Math.hypot(x, z)
          : 1,
        y =
          amazonSeabedHeight(target.x + x * fraction, target.z + z * fraction) +
          0.8;
      p.setXYZ(j, x * fraction, y, z * fraction);
    }
    p.needsUpdate = true;
    mesh.geometry.computeBoundingSphere();
  }
  // 标志使用闭合薄叶与有体积的种仁，不用始终朝向镜头的卡片或穿墙光柱。
  const markerLeaf = keep(new THREE.SphereGeometry(1, 14, 10)),
    leafVertices = markerLeaf.attributes.position;
  for (let i = 0; i < leafVertices.count; i++) {
    const x = leafVertices.getX(i),
      y = leafVertices.getY(i),
      z = leafVertices.getZ(i);
    leafVertices.setXYZ(
      i,
      x * 2.35,
      (y + 1) * 3.55,
      z * 0.23 + 1.15 * (1 - y * y),
    );
  }
  markerLeaf.computeVertexNormals();
  markerLeaf.computeBoundingSphere();
  const markerLeafMat = keep(
      new THREE.MeshStandardMaterial({
        color: 0xa8cf68,
        roughness: 0.88,
        emissive: 0x263c0d,
        emissiveIntensity: 0.2,
      }),
    ),
    markerStem = keep(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0.45, 2, 0.16),
          new THREE.Vector3(0, 4, 0),
        ]),
        12,
        0.35,
        6,
        false,
      ),
    ),
    numberRing = keep(new THREE.TorusGeometry(1.35, 0.24, 6, 24));
  function destination(index) {
    const marker = new THREE.Group();
    marker.name = `amazon_seed_destination_${index + 1}`;
    marker.userData.bedNumber = index + 1;
    const frame = keep(
      new THREE.InstancedMesh(wood.geometry, wood.material, 3),
    );
    frame.name = "amazon_seed_destination_root_frame";
    marker.add(frame);
    const material = keep(seedMat.clone());
    material.emissive.setHex(0x73532a);
    material.emissiveIntensity = 0.2;
    seedMaterials.push(material);
    const sign = new THREE.Mesh(kernel, material);
    sign.name = "amazon_seed_destination_kernel";
    sign.position.y = 28;
    sign.scale.setScalar(2.1);
    marker.add(sign);
    const bandMaterial = keep(
      new THREE.MeshStandardMaterial({
        color: 0xf0d895,
        roughness: 0.85,
        emissive: 0x5c4217,
        emissiveIntensity: 0.23,
      }),
    );
    for (let i = 0; i <= index; i++) {
      const ring = new THREE.Mesh(numberRing, bandMaterial);
      ring.name = "amazon_seed_destination_number_ring";
      ring.position.set(index ? (i ? 2.1 : -2.1) : 0, 20, 0);
      ring.scale.y = 1.4;
      ring.rotation.y = i ? -0.35 : 0.35;
      marker.add(ring);
    }
    const growth = new THREE.Group();
    growth.name = "amazon_seed_destination_growth";
    growth.position.y = 31.2;
    growth.visible = false;
    growth.add(new THREE.Mesh(markerStem, markerLeafMat));
    const leaves = [-1, 1].map((side) => {
      const leaf = new THREE.Mesh(markerLeaf, markerLeafMat);
      leaf.name = "amazon_seed_destination_leaf";
      leaf.position.set(0, 3.5, 0);
      leaf.rotation.set(0.12, side * 0.35, side * 0.76);
      growth.add(leaf);
      return leaf;
    });
    marker.add(growth);
    marker.visible = false;
    group.add(marker);
    return { marker, frame, sign, growth, leaves, bandMaterial };
  }
  const beds = [0, 1].map((i) => {
    const rim = mudRibbon(
      i ? "seed_eddy_calm_ring" : "seed_cleared_mud_rim",
      false,
      i ? 20.8 : 14.7,
    );
    const sprout = new THREE.Mesh(young.geometry, young.material);
    sprout.name = "germinating_floodplain_seed";
    group.add(sprout);
    return { rim, sprout, rootedAt: null, ...destination(i) };
  });
  const current = mudRibbon("seed_eddy_current_streaks", true);
  const leaves = createMapinguariLeaves("amazon_seed_leaf_plug");
  keep(leaves);
  keep(leaves.material);
  keep(leaves.geometry);
  group.add(leaves);
  // 两根冲积枝从河床斜伸出来，软叶挂在中间，冲散后留下可辨认的空隙。
  const snag = keep(new THREE.InstancedMesh(wood.geometry, wood.material, 2));
  snag.name = "amazon_seed_caught_branches";
  group.add(snag);
  const leafPose = new THREE.Object3D();
  const downstream = new THREE.Vector3();
  let previous = null,
    openedAt = null;
  function fitBeds(state) {
    openedAt = null;
    for (let i = 0; i < beds.length; i++) {
      const { rim, sprout, marker, frame } = beds[i],
        target = state.beds[i];
      beds[i].rootedAt = null;
      fitRibbon(
        rim,
        target,
        i ? SEED_RUN_RULES.eddyRadius : SEED_RUN_RULES.plantRadius,
      );
      const floor = amazonSeabedHeight(target.x, target.z);
      marker.position.set(target.x, floor, target.z);
      const branchPose = new THREE.Object3D(),
        base = new THREE.Vector3(),
        tip = new THREE.Vector3(),
        axis = new THREE.Vector3(0, 0, 1);
      for (let side = 0; side < 3; side++) {
        if (side < 2) {
          const sign = side ? 1 : -1;
          base.set(
            sign * 9,
            amazonSeabedHeight(target.x + sign * 9, target.z) - floor - 0.3,
            0,
          );
          tip.set(sign * 0.6, 24.2, 0);
        } else {
          base.set(-3.5, 20, 0);
          tip.set(3.5, 20, 0);
        }
        branchPose.position.lerpVectors(base, tip, 0.5);
        const length = tip.sub(base).length();
        branchPose.quaternion.setFromUnitVectors(axis, tip.normalize());
        branchPose.scale.set(
          side === 2 ? 0.15 : 0.32,
          side === 2 ? 0.15 : 0.32,
          length / 14,
        );
        branchPose.updateMatrix();
        frame.setMatrixAt(side, branchPose.matrix);
      }
      frame.instanceMatrix.needsUpdate = true;
      frame.computeBoundingSphere();
      sprout.position.set(
        target.x,
        amazonSeabedHeight(target.x, target.z) - 0.18,
        target.z,
      );
      sprout.rotation.y = i * 1.8;
    }
    fitRibbon(current, state.beds[1]);
    leaves.position.copy(state.plug);
    downstream.subVectors(state.beds[0], state.plug);
    leaves.rotation.y = Math.atan2(downstream.x, downstream.z);
    leaves.boundingSphere.radius = downstream.length() + 24;
    leaves.boundingSphere.center.set(0, 0, 0);
    const sideX = Math.cos(leaves.rotation.y),
      sideZ = -Math.sin(leaves.rotation.y);
    const base = new THREE.Vector3(),
      tip = new THREE.Vector3();
    const branch = new THREE.Object3D(),
      forward = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i < snag.count; i++) {
      const side = i ? 1 : -1;
      base.set(
        state.plug.x + side * sideX * 11,
        0,
        state.plug.z + side * sideZ * 11,
      );
      base.y = amazonSeabedHeight(base.x, base.z) - 0.8;
      tip.copy(state.plug);
      tip.x += side * sideX * 5;
      tip.z += side * sideZ * 5;
      tip.y -= 2;
      branch.position.lerpVectors(base, tip, 0.5);
      const length = tip.sub(base).length();
      branch.quaternion.setFromUnitVectors(forward, tip.normalize());
      branch.scale.set(0.65, 0.65, length / 14);
      branch.updateMatrix();
      snag.setMatrixAt(i, branch.matrix);
    }
    snag.instanceMatrix.needsUpdate = true;
    snag.computeBoundingSphere();
  }
  function updatePlug(state, time, position, reducedMotion) {
    if (state.plugCleared && openedAt === null) openedAt = time;
    const age = openedAt === null ? 0 : time - openedAt;
    snag.visible =
      (state.phase === "plant" || state.phase === "complete") &&
      position.distanceToSquared(state.plug) < 150 ** 2;
    leaves.visible =
      state.phase === "plant" &&
      state.planted === 0 &&
      position.distanceToSquared(state.plug) < 185 ** 2 &&
      (!state.plugCleared || (!reducedMotion && age < 1.6));
    if (!leaves.visible) return;
    const spread = THREE.MathUtils.smoothstep(age, 0, 1.6);
    const wave = reducedMotion ? 0 : time;
    const travel = Math.hypot(downstream.x, downstream.z) * spread;
    for (let i = 0; i < leaves.count; i++) {
      const column = i % 5,
        row = Math.floor(i / 5);
      const a = 2.4 * i;
      const flutter = reducedMotion ? 0 : Math.sin(wave * 2 + a);
      leafPose.position.set(
        (column - 2) * (3.2 - row * 0.3) + Math.cos(a) * (1.2 + 4 * spread),
        -5 +
          row * 2.6 +
          0.7 * Math.sin(a) +
          downstream.y * spread +
          5 * Math.sin(spread * Math.PI),
        (row - 1.5) * 0.9 + Math.sin(a) + travel * (0.75 + 0.25 * Math.cos(a)),
      );
      leafPose.rotation.set(
        0.24 + flutter * 0.08 + spread * 3,
        a * 0.2 + spread * 2,
        (column - 2) * -0.35 + Math.sin(a) * 0.4,
      );
      leafPose.scale.set(2.5, 2.1, 1.4).multiplyScalar(1 - spread);
      leafPose.updateMatrix();
      leaves.setMatrixAt(i, leafPose.matrix);
    }
    leaves.instanceMatrix.needsUpdate = true;
  }
  function update(time, position, reducedMotion) {
    const state = run.state;
    group.visible = !!state;
    if (!state) return;
    const newRun = previous !== state;
    if (newRun) {
      previous = state;
      fitBeds(state);
    }
    const seeking =
      state.phase === "seek" ||
      state.phase === "warning" ||
      state.phase === "drift";
    const nearFruit = position.distanceToSquared(state.source) < 190 ** 2;
    fruit.visible = seeking && nearFruit;
    ripple.visible = seeking && nearFruit;
    if (ripple.visible) {
      ripple.position.set(
        state.source.x,
        AMAZON_WORLD.surfaceY - 0.45,
        state.source.z,
      );
      const amplitude = state.phase === "warning" ? 0.22 : 0.07;
      ripple.scale.setScalar(
        reducedMotion ? 1 : 1 + amplitude * Math.sin(time * 3),
      );
      fruit.position.copy(state.phase === "drift" ? run.fruit : state.source);
      if (state.phase !== "drift")
        fruit.position.y = state.phase === "warning" ? 1.75 : 1.3;
      fruit.material.rotation = reducedMotion
        ? 0
        : 0.12 * Math.sin(time * (state.phase === "warning" ? 5 : 1.2));
    }
    dropped.visible = state.phase === "dropped";
    if (dropped.visible) {
      dropped.position.copy(run.target);
      const bob = reducedMotion ? 0 : Math.sin(time * 2) * 0.23;
      const pair = state.planted === 0;
      kernels[0].position.set(pair ? -1.65 : 0, 0.5 + bob, 0);
      kernels[1].visible = pair;
      kernels[1].position.set(1.65, 0.92 - bob, -0.35);
      halo.position.y = -0.3;
      halo.scale.setScalar(1 + bob * 0.35);
    }
    updatePlug(state, time, position, reducedMotion);
    const calm = run.calm,
      retry = state.retryFlash > 0;
    current.visible =
      state.phase === "plant" &&
      state.planted === 1 &&
      (!calm || retry) &&
      position.distanceToSquared(state.beds[1]) < 185 ** 2;
    if (current.visible) {
      const crest = reducedMotion
        ? 0.5
        : 0.5 +
          0.5 *
            Math.sin((2 * Math.PI * state.pulse) / SEED_RUN_RULES.pulseSeconds);
      current.position.y = 0.6 + crest;
      current.material.color.setHex(retry ? 0xff9670 : 0xe9c07a);
      current.material.opacity = calm
        ? 0.45 * Math.min(1, state.retryFlash * 2)
        : 0.7 + 0.22 * crest;
    }
    pulse.visible = false;
    for (let i = 0; i < beds.length; i++) {
      const bed = beds[i],
        {
          rim,
          sprout,
          marker,
          sign,
          growth: highGrowth,
          leaves: markerLeaves,
        } = bed;
      const distanceSq = position.distanceToSquared(state.beds[i]),
        near = distanceSq < 185 ** 2;
      const rooted = i < state.planted;
      if (rooted && bed.rootedAt === null)
        bed.rootedAt = newRun ? -Infinity : time;
      const rootAge = rooted ? time - bed.rootedAt : Infinity;
      if (!reducedMotion && near && rootAge >= 0 && rootAge < 0.9) {
        const age = rootAge / 0.9;
        pulse.visible = true;
        pulse.position.copy(state.beds[i]);
        pulse.position.y += age * 1.5;
        pulse.scale.setScalar(1.5 + 11 * age * (2 - age));
        pulse.material.opacity = 0.94 * (1 - age * age);
      }
      const active = !seeking && state.planted === i;
      marker.visible = distanceSq < 310 ** 2 && (active || rooted);
      highGrowth.visible = rooted;
      marker.userData.completed = rooted;
      const growth = reducedMotion
        ? 1
        : THREE.MathUtils.smoothstep(rootAge, 0, 1.35);
      highGrowth.scale.setScalar(rooted ? growth : 1);
      sign.rotation.y =
        i * 0.6 + (reducedMotion ? 0 : Math.sin(time * 0.45 + i) * 0.07);
      for (let j = 0; j < markerLeaves.length; j++) {
        const side = j ? 1 : -1;
        markerLeaves[j].rotation.z =
          side * 0.76 +
          (reducedMotion ? 0 : Math.sin(time * 0.65 + i + j * 0.5) * 0.025);
      }
      bed.bandMaterial.color.setHex(rooted ? 0xa8e3a2 : 0xf0d895);
      rim.visible = near && (active || rooted);
      if (rim.visible) {
        // 回流泥床始终可见；只有当前真实可松手播种时才转绿，与HUD共用判定。
        const ready =
          i === 1 &&
          run.nearBed &&
          calm &&
          state.hold >= SEED_RUN_RULES.steadySeconds;
        rim.material.color.setHex(
          rooted ? 0xc1f395 : i ? (ready ? 0x96edab : 0xe9c07a) : 0xe3d590,
        );
        rim.material.opacity = rooted ? 0.9 : 0.87;
        rim.position.y = 0;
      }
      sprout.visible = near && rooted;
      if (sprout.visible) {
        sprout.scale.setScalar(0.06 + 0.34 * growth);
      }
    }
  }
  group.visible = false;
  return { run, update };
}
