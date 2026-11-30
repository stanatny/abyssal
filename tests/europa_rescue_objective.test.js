import test from "node:test";
import assert from "node:assert/strict";
import { getExpedition } from "../src/expedition_config.js";
import {
  createExpeditionObjective,
  advanceExpeditionObjective,
} from "../src/expedition_objectives.js";
import { createPlayer } from "../src/simulation.js";
import {
  createRunRecordStore,
  runRuleset,
  RUN_RECORD_KEY,
} from "../src/run_records.js";

function fixture() {
  const region = getExpedition("europa").region;
  const objective = createExpeditionObjective(region);
  const player = createPlayer();
  player.length = 30;
  const bosses = region.bossInstances.map((b) => ({
    id: b.id,
    enabled: true,
    state: { defeated: true },
  }));
  return {
    objective,
    player,
    bosses,
    step: (status) =>
      advanceExpeditionObjective(objective, player, bosses, {
        europaRescue: status,
      }),
  };
}
const delivered = {
  regionId: "europa",
  phase: "rescued",
  rescued: true,
  failed: false,
};

test("Europa victory requires adult growth, every guardian and actual completed rescue together", () => {
  const f = fixture();
  assert.equal(f.step().won, false);
  assert.equal(
    f.step({ ...delivered, phase: "escort", rescued: false }).won,
    false,
  );
  f.player.length = 29.99;
  assert.equal(f.step(delivered).won, false);
  f.player.length = 30;
  assert.equal(f.step(delivered).won, true);
  const missing = fixture();
  missing.bosses[0].state.defeated = false;
  assert.equal(missing.step(delivered).won, false);
});

test("Failed or foreign rescue cannot later be converted into a successful Europa expedition", () => {
  const f = fixture();
  assert.equal(f.step({ ...delivered, regionId: "atlantis" }).won, false);
  f.step({ regionId: "europa", phase: "failed", failed: true });
  assert.equal(f.objective.crewRescueFailed, true);
  assert.equal(f.step(delivered).won, false);
  assert.equal(f.player.expeditionComplete, false);
  const dead = fixture();
  dead.player.dead = true;
  assert.equal(dead.step(delivered).won, false);
  assert.equal(dead.objective.crewRescued, false);
});

test("Europa rescue records use a fresh bucket and retain old records without presenting them as rescued runs", () => {
  let saved = JSON.stringify({
    version: 1,
    rows: [
      {
        id: "old-europa",
        region: "europa",
        character: "orca",
        timeMs: 60000,
        at: 1,
        name: "Earlier expedition",
        ruleset: "expedition-2026-10-14",
      },
    ],
  });
  const storage = {
    getItem: () => saved,
    setItem: (_, v) => {
      saved = v;
    },
  };
  const records = createRunRecordStore(storage, ["europa"]);
  assert.equal(runRuleset("europa"), "europa-fixed-evacuation-2026-11-30");
  assert.deepEqual(records.list("europa"), []);
  records.record({
    id: "rescued",
    region: "europa",
    character: "orca",
    seconds: 120,
    won: true,
  });
  assert.equal(records.list("europa").length, 1);
  assert.equal(JSON.parse(saved).rows.length, 2);
  assert.equal(RUN_RECORD_KEY, "abyssal-runs-v1");
});
