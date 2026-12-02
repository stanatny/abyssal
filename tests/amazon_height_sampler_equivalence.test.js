import test from "node:test";
import assert from "node:assert/strict";
import {
  amazonAnchor,
  amazonCentralChannel,
  amazonChannels,
  amazonIslandBounds,
  amazonIslandCeiling,
  amazonSeabedHeight,
  amazonSurfaceHeight,
  amazonWaterways,
} from "../src/amazon_config.js";

test("Amazon public channel queries retain independent mutable result ownership", () => {
  for (const z of [75, -155, -155.000001, -250, -900, -1040, -1680, -2265]) {
    for (const query of [amazonChannels, amazonWaterways]) {
      const first = query(z);
      const expected = structuredClone(first);
      const second = query(z);
      assert.notStrictEqual(first, second);
      for (let i = 0; i < first.length; i++) {
        assert.notStrictEqual(first[i], second[i]);
        first[i].center += 10000;
        first[i].halfWidth = -1;
      }
      first.reverse();
      first.push({ id: "caller-owned", center: 0, halfWidth: 1 });
      assert.deepEqual(second, expected);
      assert.deepEqual(query(z), expected);
      assert.deepEqual(query(z - 0.25), query(z - 0.25));
      assert.deepEqual(query(z), expected);
    }

    for (const query of [amazonCentralChannel, amazonIslandBounds]) {
      const first = query(z);
      const expected = structuredClone(first);
      if (first) {
        assert.notStrictEqual(first, query(z));
        for (const key of Object.keys(first)) first[key] = -99999;
      }
      assert.deepEqual(query(z), expected);
    }

    const anchor = amazonAnchor(-1, z);
    const expected = [...anchor];
    anchor.fill(-99999);
    assert.deepEqual(amazonAnchor(-1, z), expected);
  }
});

test("Amazon height samples are unaffected by interleaved calls and mutated query results", () => {
  let state = 0x23a9f12;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const points = Array.from({ length: 1024 }, () => [
    -800 + random() * 1600,
    -2400 + random() * 2600,
  ]);
  const sample = ([x, z]) => [
    amazonSurfaceHeight(x, z),
    amazonSeabedHeight(x, z),
    amazonIslandCeiling(x, z),
  ];
  const expected = points.map(sample);
  for (let i = points.length - 1; i >= 0; i--) {
    const [x, z] = points[i];
    const waterways = amazonWaterways(z);
    waterways.sort((a, b) => b.center - a.center);
    waterways[0].center = x;
    const channels = amazonChannels(z + 0.125);
    channels[0].halfWidth = 0;
    sample([x + 1.25, z - 2.5]);
    assert.deepEqual(sample(points[i]), expected[i]);
  }
});

// 从未优化的扩充河道采样器a522fea0aa840bc5独立记录这些地形、过渡、战区、
// 穿越点和牛轭湖数值；容差仅用于不同平台的Math运算差异。
test("Amazon terrain outside regraded floodplain reaches retains independently recorded heights", () => {
  const samples = [
    [-720, -2350, 14.011411360057988, 14.011411360057988],
    [0, -2280, -255, -255],
    [0, -2240, -79.64204931834604, -79.64204931834604],
    [0, -2239.999999, -79.64204147925031, -79.64204147925065],
    [545, -2265, -786.9898732688362, -786.9898732688362],
    [-340, -2200, 20.434797334604156, 20.434797334604156],
    [-500, -1040, -98.18451970421074, -98.18451970421074],
    [-416.0123414330615, -1500, -647.7656015399373, -647.7656015399373],
    [367.4795396354455, -2050, -787.4031040570328, -787.4031040570328],
    [0, -900, 15.503368274942295, -350],
    [0, -155.000001, 14.768063406158976, 12.81878522186509],
    [0, -155.001, 14.76815745449985, 12.818124561494752],
    [0, -200, 17.97339802761272, -95.47087382707136],
    [-250, -250, 15.90188019913357, -61.656295255147654],
    [250, -300, -74.44244084434706, -74.44244084434706],
    [-400, -330, -73.60556442939982, -139.31096021522984],
    [400, -330.000001, 23.20122038347384, 23.20122038347384],
    [-300, -370, 24.25475360144247, -142.90558051250636],
    [0, -370, 20.534625430329626, -140.5326390421755],
    [300, -370, -75.60433756569323, -75.60433756569323],
    [0, -970, 20.898258942475866, -350],
    [400, -970, -139.32335134183342, -150.73211427809898],
    [-400, -1570, -650.6039462077084, -650.6039462077084],
    [0, -1570, 13.000443572459343, -222.536310471938],
    [400, -1570, -196.70141560376206, -196.70141560376206],
    [-500, -1250, -642.6710891989762, -642.6710891989762],
    [500, -1470, 20.97096361749035, 20.97096361749035],
    [-600, -1040, 18.269028882745268, 18.269028882745268],
    [600, -1680, 20.21693366724423, 20.21693366724423],
    [-100, -110, 2.4896609952439905, 2.4896609952439905],
    [100, -110.000001, -3.208498134731041, -3.208498134731041],
  ];
  for (const [x, z, surface, bed] of samples) {
    assert.ok(
      Math.abs(amazonSurfaceHeight(x, z) - surface) < 1e-9,
      `surface at [${x}, ${z}]`,
    );
    assert.ok(
      Math.abs(amazonSeabedHeight(x, z) - bed) < 1e-9,
      `bed at [${x}, ${z}]`,
    );
  }
});

test("The inner oxbow at the cross-cut retains a gradual settled sand shoulder", () => {
  const baseline = -189.00670374684887;
  const rise = amazonSeabedHeight(-400, -970) - baseline;
  assert.ok(rise > 2 && rise < 3);
  assert.equal(amazonSeabedHeight(-400, -970), amazonSurfaceHeight(-400, -970));
});
