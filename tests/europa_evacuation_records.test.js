import test from "node:test";
import assert from "node:assert/strict";
import {
  createRunRecordStore,
  runRuleset,
  RUN_RECORD_KEY,
} from "../src/run_records.js";
test("fixed-route escort scores separate from old free-follow rescues without deleting either old generation", () => {
  let saved = JSON.stringify({
    version: 1,
    rows: ["expedition-2026-10-14", "europa-crew-rescue-2026-11-28"].map(
      (ruleset, i) => ({
        id: "old" + i,
        region: "europa",
        character: "orca",
        ruleset,
        timeMs: 90000,
        at: 1,
        name: "Earlier clear",
      }),
    ),
  });
  const store = createRunRecordStore(
    { getItem: () => saved, setItem: (_, value) => (saved = value) },
    ["europa"],
  );
  assert.equal(runRuleset("europa"), "europa-fixed-evacuation-2026-11-30");
  assert.deepEqual(store.list("europa"), []);
  store.record({
    id: "fixed",
    region: "europa",
    character: "orca",
    seconds: 150,
    won: true,
  });
  assert.equal(store.list("europa").length, 1);
  assert.equal(JSON.parse(saved).rows.length, 3);
  assert.equal(RUN_RECORD_KEY, "abyssal-runs-v1");
});
