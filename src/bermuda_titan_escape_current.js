import {
  BufferGeometry,
  Float32BufferAttribute,
  LineSegments,
  MathUtils,
  ShaderMaterial,
  Vector3,
} from "three";

// Water displaced by the rising lava drains up the winding north passage.
// Work in the cross-section of each straight reach so the current turns with the cave.
export function createTitanEscapeCurrent(points) {
  const reaches = [];
  for (let i = 1; i < points.length; i++) {
    const start = points[i - 1];
    const tangent = new Vector3().subVectors(points[i], start);
    const length = tangent.length();
    if (length > 0.01)
      reaches.push({ start, tangent: tangent.divideScalar(length), length });
  }
  const offset = new Vector3();
  return function downstreamStrength(position, heading) {
    let strength = 0;
    for (const { start, tangent, length } of reaches) {
      const alignment = heading.dot(tangent);
      if (alignment <= 0.15) continue;
      offset.subVectors(position, start);
      const along = MathUtils.clamp(offset.dot(tangent), 0, length);
      const distance = offset.addScaledVector(tangent, -along).length();
      const weight =
        (1 - MathUtils.smoothstep(distance, 22, 52)) *
        MathUtils.smoothstep(alignment, 0.15, 0.81);
      strength = Math.max(strength, weight);
    }
    return strength;
  };
}

// The escape timer measures active real time. Keep swimming with the current
// consistent on slower frames and cap a single advance before collision sweeping.
export function titanCurrentTravel(strength, swimSpeed, dt, activeDt) {
  const travelDt = Math.min(0.16, Math.max(0, activeDt));
  return strength * (8 * travelDt + swimSpeed * Math.max(0, travelDt - dt));
}

// Suspended silt makes the outgoing current visible where the channel climbs.
export function createTitanCurrentSilt(parent, points) {
  const positions = [],
    directions = [],
    movement = [];
  for (let i = 1; i < points.length; i++) {
    const start = points[i - 1],
      axis = new Vector3().subVectors(points[i], start);
    const length = axis.length();
    if (length < 2) continue;
    axis.divideScalar(length);
    const side = new Vector3(axis.z, 0, -axis.x).normalize();
    const up = new Vector3().crossVectors(side, axis).normalize();
    const count = Math.ceil(length * 0.65);
    for (let j = 0; j < count; j++) {
      const k = positions.length / 6 + 1;
      const angle = k * 2.39996;
      const spread = 3 + 19 * ((k * 0.618034) % 1);
      const center = start
        .clone()
        .addScaledVector(side, Math.cos(angle) * spread)
        .addScaledVector(up, Math.sin(angle) * spread);
      for (const tip of [0, 1]) {
        positions.push(center.x, center.y, center.z);
        directions.push(axis.x, axis.y, axis.z);
        movement.push(length, (j + 0.5) / count, tip, 7 + ((k * 0.37) % 3));
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geo.setAttribute("tangentDir", new Float32BufferAttribute(directions, 3));
  geo.setAttribute("motion", new Float32BufferAttribute(movement, 4));
  const mat = new ShaderMaterial({
    uniforms: { clock: { value: 0 }, strength: { value: 1 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec3 tangentDir;
      attribute vec4 motion;
      uniform float clock;
      uniform float strength;
      varying float opacity;
      void main() {
        float t=fract(motion.y+clock*motion.w/motion.x);
        float streak=mix(0.25,1.35,strength);
        vec3 p=position+tangentDir*max(0.0,t*motion.x-(1.0-motion.z)*streak);
        vec4 eye=modelViewMatrix*vec4(p,1.0);
        opacity=(0.09+0.32*motion.z)*smoothstep(0.0,0.08,t)*(1.0-smoothstep(0.92,1.0,t))*(1.0-smoothstep(45.0,120.0,length(eye.xyz)));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying float opacity;
      void main(){
        gl_FragColor=vec4(0.48,0.69,0.67,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new LineSegments(geo, mat);
  mesh.name = "titan_outgoing_current_silt";
  mesh.frustumCulled = false;
  mesh.visible = false;
  parent.add(mesh);
  return {
    update(state, reducedMotion) {
      mesh.visible = state.escaping;
      if (mesh.visible) {
        mat.uniforms.clock.value =
          state.wakeElapsed * (reducedMotion ? 0.4 : 1);
        mat.uniforms.strength.value = reducedMotion ? 0 : 1;
      }
    },
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      mat.dispose();
    },
  };
}
