# Exact Node navigation variants — 2026-12-05

The first v0.11.37 main workflow, [47364362971](https://github.com/stanatny/abyssal/actions/runs/47364362971), passed 3,715 tests but failed two strict Amazon cache-adoption tests; one unrelated Bermuda lava TODO remained. Deployment was skipped. The same two failures reproduce with the official macOS arm64 Node 22.23.5 binary, while the original local Node 24 suite passes.

## Cause and correction

The actual terrain signature agrees across these environments. The static collider signature differs between Node 24 on macOS, Node 22 on macOS and Node 22 on Linux. Captured Mac/Linux Node 22 worlds have identical 273 terrain records and 3,614 collider structures; seven numeric collider fields differ by at most 1.11e-16. Exact signatures correctly reject another environment's cache and retain live full-body preparation.

Two independently generated Node 22 graphs are appended to the existing package. Each uses the original production generator on its actual world, at **60 m length and 25.2 m radius**, with **1,000 nodes and 4,590 edges**. The completed graphs share the existing graph hash but retain separate exact world identities and genuine generation evidence. Their typed provenance distinguishes a Linux workflow from local Mac execution.

Every historical primary/browser value remains unchanged. The loader, signatures, collision solver, monster dimensions, swimming, pursuit, cover, damage and other gameplay rules are unchanged. Unknown signatures still fall back safely; no rounding, signature substitution, radius reduction or test skipping is introduced.

## Actual checks and limits

- The Linux physical snapshot is restored and its terrain/collider/graph identities match the generated data. All 22 generator source hashes agree with the accepted main source. The unmodified loader accepts the exact restored world.
- Static validation checks all **9,180 directional edge sweeps**, **18,360 actual-heading endpoint poses** and a valid incident heading for all **1,000 nodes**, retaining the full conservative body. All pass. This is static graph evidence, not dynamic encounter or player survival acceptance.
- Actual Mac Node 22 generation, snapshot restoration and both original integration test files pass **6/6**. The final merged cache and provenance checks pass **19/19** on local Node 22 and Node 24. The same original integration/provenance files also pass **19/19** in the [isolated Linux validation](https://github.com/stanatny/abyssal/actions/runs/47374796453), selecting the genuine Linux cache; its separate deployment guard then stops the diagnostic workflow.
- Historical browser provenance and solver-source checks remain. The added Node contract requires actual runtime, source, generation, snapshot and audit identities; it does not invent browser fields for Node captures.

The original generator passage audit remains **20/22**. Both west-oxbow failures have no valid player baseline even without the monster: the fixed straight approach starts inside the bank. These failures are preserved. After 20 bounded trials at the original location, a supplemental test selects the directly adjacent graph node `west_oxbow:98`, **30.061 m** away, with a clear actual connecting segment. Both original monster headings pass there using a legal local-tangent approach, the unchanged 30 m player and 60 m giant. Each independent Linux-snapshot and Mac-snapshot check replays an 81-pose baseline and monster-present curved path with zero solver displacement. Straight baseline contact is clear; the giant blocks the straight route; the tested curve bypasses it. These are **two new selected cases**, not a claim that the original 22 cases all pass or that every position has been exhausted.

## Reproduction and publication boundary

Generation uses `node scripts/prepare_amazon_stalker_navigation.mjs --radius 25.2` in an isolated checkout with Node 22.23.5. Preserve the original packaged graph first: this command creates a primary graph. A packaged variant must retain the original source manifest, dimensions, exact signatures and original audit result, restore the actual physical snapshot, and pass strict adoption before appending. The production JSON records raw payload, original audit, supplemental audit and restored-validation SHA-256 identities for the new variants.

The Linux [capture workflow](https://github.com/stanatny/abyssal/actions/runs/47370428963) intentionally cannot deploy. Its raw generator succeeds, then its additional audit gate records the original 20/22 result. A prior shallow-checkout failure is separately preserved. Transport, snapshot and source identities are verified before the supplemental checks; raw failed fixtures are not relabeled as successes. Local packaging also caught and repaired a missing snapshot-reference field before publication, retaining its failed 18/19 receipts.

The exact corrective main commit must complete the normal [Pages workflow](https://github.com/stanatny/abyssal/actions/workflows/pages.yml) and compiled-public verification. Diagnostic branch results alone do not establish deployment. Main publication retains v0.11.37 because its first deployment did not complete. Physical-device performance and natural whole-expedition coverage remain outside these checks.

## Test-runner stack portability

A subsequent complete Mac Node 22 run reports 3,716 passing tests, one failing legacy Troy geometry test and one existing TODO. The failing assertion spreads the complete large index buffer into `Math.max`, exceeding this runtime's argument stack; the same geometry assertion passes in Node 24 and the earlier Linux 22 run. Its test-only correction computes the identical maximum through an iterative typed-array reduction, preserving the index-range comparison and every game source byte. The original failure receipt remains. Final exact-main checks are required after this correction.
