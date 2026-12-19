import * as T from "three";

// In the cave the pivot is under the neck. The swimmer turns about its centre.
export function swimmingPoint(x, y, z) {
  return [x * 0.49, (y - 0.098) * 0.455, (z + 0.52) / 1.553 - 0.5];
}

// Sockets fitted to both skull LODs. Each row stores lateral and longitudinal
// position, buried root height, cusp height and radius in thousandths of width.
// The mandibular row sits inside the upper arch when the mouth is shut.
const maxilla = [
  [8, -510, -31, -56, 6.1],
  [23, -507, -25, -57, 6.8],
  [36, -500, -20, -48, 5.1],
  [48, -489, -17, -58, 8.2],
  [55, -476, -16, -54, 5.9],
  [61, -463, -20, -47, 4.5],
  [64, -447, -20, -62, 7.6],
  [67, -431, -24, -55, 5.7],
  [69, -416, -27, -51, 5],
  [70, -401, -25, -58, 6.3],
  [72, -383, -18, -48, 6.9],
  [75, -366, -13, -35, 5.2],
  [80, -351, -10, -28, 4.6],
  [88, -335, -10, -24, 4],
  [93, -319, -13, -21, 3.6],
];
const mandible = [
  [14, -496, -71, -40, 5.8],
  [26, -485, -70, -45, 5.1],
  [32, -472, -69, -41, 5.5],
  [39, -457, -67, -27, 7.5],
  [43, -441, -67, -42, 4.2],
  [42, -426, -68, -37, 5.2],
  [46, -409, -72, -31, 7.1],
  [54, -392, -72, -42, 6.2],
  [62, -375, -64, -35, 5.3],
  [70, -357, -55, -30, 4.5],
  [77, -341, -47, -32, 4.2],
  [84, -324, -39, -31, 3.6],
];

export function appendTitanTeeth({ distant, swimming, vertex, triangle }) {
  const steps = distant ? 4 : 7,
    rings = distant ? 2 : 4;
  const ivory = new T.Color(0xffedcc),
    root = new T.Color(0x371920),
    dentin = new T.Color(0xb38458);
  for (const side of [-1, 1])
    for (const upper of [true, false]) {
      const dir = upper ? -1 : 1;
      const row = upper ? maxilla : mandible;
      row.forEach(([x, z, y, tip, radius], i) => {
        // Stagger wear and lean without consuming the simulation's random stream.
        const grain = i * 3.82 + side * 1.76 + dir,
          wear = Math.sin(grain),
          length = (tip - y) * (1 + 0.054 * wear),
          hook = Math.abs(length) * (0.22 + 0.064 * Math.cos(grain)),
          cant = 1.6 * Math.cos(2.3 * grain),
          breadth = radius * (1 - 0.07 * wear);
        let first;
        for (let j = 0; j <= rings; j++) {
          const t = j / rings,
            // Narrow root, rounded shoulder, compressed cutting edges and a
            // backward hook. Keep the LOD samples on the same profile.
            taper = [0.54, 1, 0.76, 0.42, 0.045][t * 4],
            r = breadth * taper,
            curl = hook * t * t,
            drift = cant * t - curl * 0.37,
            slope = [0, 0.38, 1.2, 1.52, 1.56][t * 4];
          for (let k = 0; k < steps; k++) {
            const a = (k * Math.PI * 2) / steps + 0.15 * wear,
              c = Math.cos(a),
              s = Math.sin(a);
            const pt = new T.Vector3(
              side * (x + drift) + r * c * 0.83,
              y + length * t,
              z + curl + r * s,
            ).multiplyScalar(0.001);
            // Differentiate the swept ellipse so the highlight follows the hook.
            const nx = c / 0.83;
            const n = new T.Vector3(
              nx,
              (breadth * slope -
                nx * side * (cant - 0.74 * hook * t) -
                s * 2 * hook * t) /
                length,
              s,
            );
            if (swimming) {
              pt.fromArray(swimmingPoint(pt.x, pt.y, pt.z));
              n.set(n.x / 0.49, n.y / 0.455, n.z * 1.553);
            }
            const color = root
              .clone()
              .lerp(dentin, T.MathUtils.smoothstep(t, 0.1, 0.52))
              .lerp(ivory, T.MathUtils.smoothstep(t, 0.36 + 0.05 * wear, 0.88))
              .multiplyScalar(
                0.85 + 0.09 * wear + 0.08 * Math.sin(3 * a + grain),
              );
            const id = vertex(pt, n.normalize(), color, upper ? 1 : 2);
            if (j === 0 && k === 0) first = id;
            if (j) {
              const next = id + (k + 1 === steps ? 1 - steps : 1);
              triangle(id - steps, id, next, dir);
              triangle(id - steps, next, next - steps, dir);
            }
          }
        }
        for (let j = 1; j < steps - 1; j++) {
          const last = first + rings * steps;
          triangle(first, first + j, first + j + 1, dir);
          triangle(last, last + j + 1, last + j, dir);
        }
      });
    }
}
