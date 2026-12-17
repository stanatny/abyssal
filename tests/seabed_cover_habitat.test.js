import test from "node:test";
import assert from "node:assert/strict";
import { selectSeabedCoverHabitat } from "../src/seabed_cover_habitat.js";
import {
  EUROPA_LAYOUT_HABITATS,
  europaSeabedHeight,
  europaWorldPoint,
} from "../src/europa_config.js";

const slopeAt = (degrees) => Math.tan((degrees * Math.PI) / 180);
const select = (changes = {}) =>
  selectSeabedCoverHabitat({
    region: "hawaii",
    x: 0,
    y: -267.663,
    z: -375,
    slope: slopeAt(20),
    ...changes,
  });

test("Earth habitat bands use HUD metres and never introduce green photosynthetic groundcover", () => {
  for (const region of [
    "hawaii",
    "atlantis",
    "bermuda",
    "mariana",
    "penglai",
    "odyssey",
  ]) {
    assert.equal(select({ region, y: -24.999 }).kind, null);
    assert.ok(["sponge", "fan"].includes(select({ region, y: -25 }).kind));
    assert.ok(["sponge", "fan"].includes(select({ region, y: -1000 }).kind));
    const hadal = select({ region, y: -1000.001 });
    assert.equal(hadal.kind, null);
    assert.equal(hadal.density, 0);
    assert.ok(hadal.stoneDensity > 0);
  }
  assert.equal(
    select({ y: -267.663 }).kind,
    "sponge",
    "1071 m Hawaii remains animal benthos",
  );
  assert.equal(
    select({ region: "penglai", y: -45 }).kind,
    "sponge",
    "180 m Penglai is not pondweed",
  );
  const mariana = select({ region: "mariana", y: -2767.1759 });
  assert.equal(mariana.kind, null);
  assert.equal(mariana.density, 0);
  assert.ok(mariana.stoneDensity >= 0.7);
});

test("stable rocky slopes support filter animals while flat sediment remains debris dominated", () => {
  for (const region of [
    "hawaii",
    "atlantis",
    "bermuda",
    "mariana",
    "penglai",
    "odyssey",
  ]) {
    const flat = select({ region, slope: 0 });
    assert.equal(flat.kind, "sponge");
    assert.ok(flat.density >= 0.1 && flat.density <= 0.2);
    assert.ok(flat.stoneDensity > flat.density);
    const rock = select({ region, slope: slopeAt(8) });
    assert.ok(rock.density >= 0.5 && rock.density <= 0.75);
    assert.ok(["sponge", "fan"].includes(rock.kind));
    assert.ok(
      ["sponge", "fan"].includes(select({ region, slope: slopeAt(40) }).kind),
    );
    assert.equal(select({ region, slope: slopeAt(40.01) }).kind, null);
    assert.equal(select({ region, slope: slopeAt(7.99) }).kind, "sponge");
  }
  assert.equal(select({ region: "bermuda", y: -30 }).kind, "sponge");
  assert.equal(select({ region: "bermuda", y: -50 }).kind, "fan");
  assert.equal(select({ region: "penglai", y: -50 }).kind, "sponge");
  assert.equal(select({ region: "penglai", y: -75 }).kind, "fan");
  assert.equal(select({ region: "penglai", y: -75, slope: 0 }).kind, "sponge");
});

test("Europa siphons remain near actual expanded vent sites and never colonise the whole ice ocean", () => {
  const basin = EUROPA_LAYOUT_HABITATS.find(
    (habitat) => habitat.id === "basin",
  );
  const [x, , z] = europaWorldPoint([basin.anchor[0] + 70, 0, basin.anchor[2]]);
  const y = europaSeabedHeight(x, z);
  assert.equal(
    select({ region: "europa", x, y, z, slope: slopeAt(15) }).kind,
    "siphon",
  );
  assert.equal(
    select({ region: "europa", x: x + 10, y, z: z + 10, slope: 0 }).kind,
    "siphon",
  );
  assert.equal(select({ region: "europa", x, y: y + 61, z }).kind, null);
  assert.equal(select({ region: "europa", x, y, z, slope: 1.3501 }).kind, null);
  assert.equal(
    select({ region: "europa", x, y, z, slope: 1.35 }).kind,
    "siphon",
  );
  const [vx, , vz] = europaWorldPoint([
    basin.anchor[0] + Math.cos(2.399) * 85,
    0,
    basin.anchor[2] + Math.sin(2.399) * 70,
  ]);
  const vy = europaSeabedHeight(vx, vz);
  const gradient = Math.hypot(
    (europaSeabedHeight(vx + 1, vz) - europaSeabedHeight(vx - 1, vz)) / 2,
    (europaSeabedHeight(vx, vz + 1) - europaSeabedHeight(vx, vz - 1)) / 2,
  );
  assert.ok(gradient > slopeAt(40) && gradient <= 1.35);
  assert.equal(
    select({ region: "europa", x: vx, y: vy, z: vz, slope: gradient }).kind,
    "siphon",
  );
  assert.equal(select({ region: "europa", x: 0, y: -195, z: -235 }).kind, null);
  assert.equal(
    select({ region: "europa", x: 400, y: -900, z: -1500 }).kind,
    null,
  );
  assert.notEqual(
    x,
    basin.anchor[0] + 70,
    "layout coordinates must be expanded before habitat tests",
  );
});

test("universal nursery, dry/shallow guards and invalid inputs return harmless immutable profiles", () => {
  for (const input of [
    null,
    undefined,
    {},
    42,
    { region: "unknown", x: 0, y: -50, z: -300, slope: 0 },
  ])
    assert.equal(selectSeabedCoverHabitat(input).kind, null);
  for (const changes of [
    { z: -159.99 },
    { y: -17.99 },
    { x: NaN },
    { y: Infinity },
    { z: -Infinity },
    { slope: NaN },
    { slope: -1 },
    { region: "amazon" },
    { region: "__proto__" },
    { region: "constructor" },
    { region: "toString" },
    { region: {} },
  ]) {
    const result = select(changes);
    assert.equal(result.kind, null);
    assert.equal(result.density, 0);
    assert.equal(result.stoneDensity, 0);
  }
  assert.equal(select({ z: -160, y: -25 }).kind, "sponge");
  const a = select(),
    b = select({ x: 45, z: -500 });
  assert.equal(a, b, "equivalent habitats reuse a shared frozen profile");
  assert.equal(Object.isFrozen(a), true);
  for (const region of [
    "hawaii",
    "atlantis",
    "bermuda",
    "mariana",
    "europa",
    "penglai",
    "odyssey",
  ])
    for (const slope of [0, slopeAt(15), slopeAt(45)]) {
      const result = select({ region, slope });
      assert.ok(result.density >= 0 && result.density <= 1);
      assert.ok(result.stoneDensity >= 0 && result.stoneDensity <= 1);
      assert.ok(result.scale >= 0.5 && result.scale <= 1.1);
      assert.equal(Object.isFrozen(result), true);
    }
});
