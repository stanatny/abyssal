# Eight-map runtime performance follow-up — 2026-12-02

This review starts from the delivered, uncommitted lord-distribution candidate `376c32411b7146c9` over main `0197981` / v0.11.35. All preceding rendering, collision, progression and distribution work is preserved. This is a local review, without a commit, push, version change or formal release.

## Diagnosis and retained changes

The first eight-map survey separates steady play, close lord combat, cave hazards and preparation. Ordinary desktop samples are generally close to the display's 60 Hz ceiling. Amazon has the largest sustained CPU cost; its dense population repeatedly traverses the same immutable collision-grid buckets. Bermuda's lighting variants can stall first use; its active lava also repeatedly samples the same immutable terrain under fixed sheet cells, while its first fit can still cause a long task.

- **Bermuda light slots:** keep the existing three point-light slots present, and use zero intensity outside each original activation distance. Changing the number of visible lights previously selected new shader variants during play. A cold cave survey recorded 419/127/242 ms long tasks, with a 411 ms render call and first-use program/uniform initialization dominating the profile. Slot identity, source selection, effective intensity, color, position, distance and decay remain; the fixed layout is prepared before play, as in the existing Europa approach.
- **Bermuda floor cells:** only the completed Bermuda environment opts into immutable-floor memoization. Store the original exact two-metre terrain-sampling result for an unchanged complete lava cell, using its existing unrounded vertex key and landing mode. Static cover and the current moving guard-arm contacts are checked before consulting this terrain-only result. The FIFO holds at most 2,048 cells and clears on reset/disposal. Generic mutable-floor fixtures retain live sampling. This does not defer an attack or remove its first-fit work.
- **Mapinguari lens clearance:** build 64-triangle XZ envelopes from the complete current posed closed shell, once per existing pose stamp. Reject unrelated blocks before the original exact vertical-ray/paired-shell query. Keep triangle order, crossings, sorting, padding and the original five rays. The 2,796-triangle shell needs 44 envelopes / 1,408 bytes; no ray result or pose is reused across stamps.
- **Ordinary body presence:** a Boolean decision no longer updates all nearby posed colliders before immediately asking the real solver to update them again. Eligibility, swept broad-phase limits and the subsequent exact collision query remain unchanged. The operation-count regression goes from 448 skin reads / one world update to zero for that decision. Moving frames may short-circuit before this branch, so this is not a general FPS claim.

The remaining tour hint now describes Mariana's existing pirate hoard in both languages, matching the accepted art replacement.

Population, food, movement/AI frequency, gameplay clocks, combat timing and rewards, accepted meshes, rendering resolution, bloom and quality defaults are unchanged. No new frame cap is introduced.

## Trials that were not retained

A per-bone conservative contact bound passed geometric/contact equivalence, including weight sums, changing binds, instances, negative scale and mutable-attribute fallbacks. Native combat did not establish a gain: Mapinguari's sampled exact-contact cost stayed approximately 2.9 ms/frame. Its helper and integration were removed; the frozen trial and proof remain in the evidence folder.

An 8,192-point exact floor memo improved a synthetic repeated-floor fixture but did not improve the real cave window. It was replaced by the bounded complete-cell terrain memo above. Preserve the failed hypotheses and their measurements; do not relabel them as successful final results.

A bounded integer-grid candidate-range cache matched 42,000 old queries and 348 exact casts, but native gains were not consistent across the dense Amazon and lord-fight windows. It was also removed, restoring the complete original static grid byte for byte. The retained changes do not add this global cache.

## Measurement protocol

Evidence is under ignored `.local/qa/runtime_performance_20261202/`. The baseline and each trial have separate immutable source snapshots and loopback Vite origins using the same installed dependencies. Runtime manifests record the source bytes before/after sampling. Browsers run serially, without concurrent benchmarks or full-suite workers.

`bench.mjs` extends the existing populated runtime protocol: headed Chrome, desktop 1280×780 / DPR1, seed71523, native Slow swim, one staged initial position/size and a disclosed initial 120-second observation protection. The normal camera, creatures, AI, audio, HUD, collisions and world clock continue. Both High and Smooth are sampled. Short survey windows use 1.5 seconds of warmup and 180 frames; the cave and two Mapinguari stations also have 900-frame windows, observing water/crossing/bank states in the final native near-lens windows. The separate complete-pose fixture also covers branch states.

CDP sampling provides inclusive/self CPU profiles. WebGL timer queries cover the complete HDR/interior/silhouette render where available; whole-render draw totals are captured after the native pipeline resets them. Component times are nested and must not be added as independent whole-frame costs. Frame p50/p95/p99, maxima, long tasks, GPU timings, renderer resource counts, heap, native positions and phases are retained. Profiling overhead, stochastic native timing and host variation remain limitations.

The earlier three-scene triage uses the unchanged historical protocol (including its different viewport/DPR); it is diagnostic context, not a directly matched row in the new survey.

Actual host: Apple M6 / 32 GB, Chrome 158.0.8127.89, Node 24.22.3, Three.js 0.180.0. Final survey:24 completed windows, no page/console errors. Representative native windows are shown below; these are different staged locations/body sizes, not a map difficulty or phone ranking.

| Scene    | High P95 (ms) | Smooth P95 (ms) |
| -------- | ------------: | --------------: |
| hawaii   |          18.8 |            18.3 |
| atlantis |          17.8 |            18.6 |
| bermuda  |          18.4 |            18.1 |
| mariana  |          18.5 |            17.9 |
| amazon   |          18.6 |            18.4 |
| europa   |          18.7 |            18.8 |
| penglai  |          18.4 |            18.4 |
| odyssey  |          18.7 |            19.2 |

Matched 900-frame cave windows retain baseline A and return-to-baseline B, and one final window per quality. P99 is the slow-tail threshold, not the maximum or mean FPS.

| Cave quality | Baseline A / B P99 (ms) | Final P99 (ms) | Final maximum (ms) |
| ------------ | ----------------------: | -------------: | -----------------: |
| high         |             23.7 / 24.4 |           20.6 |               86.4 |
| smooth       |             25.1 / 24.8 |           19.6 |              106.9 |

The separate final short cave survey still reaches119.2ms total-frame maximum. Final short/long render maxima are20.1ms/16.3ms in High; the exploratory411ms synchronous render outlier is not reproduced. Program counts remain229 in the sampled High window and287 after the Smooth switch. First exact lava fitting remains a visible outlier. Amazon lord combat remains CPU-heavy: the final short Mapinguari High window has P95 23.3ms. No uniform all-map FPS increase is established.

## Correctness and lifecycle

The existing three Bermuda light objects retain their effective output across 48 actual-world phase/quality/location observations, including the original distance boundaries. Dark slots have zero intensity, without disappearing from shader-light enumeration.

The static grid is unchanged from the accepted baseline. Its rejected cache trial retains its 42,000-query / 348-cast differential evidence separately; those checks do not establish a final runtime benefit.

The lens implementation matches 7,632 isolated full-pose queries and a further 315 moving/deforming three-radius test queries exactly. Its isolated complete-pose/lens fixture is approximately 54–59 ms versus 263–293 ms for the old scan; that is component CPU evidence, not a browser FPS measurement.

Three seeded lava cycles compare every event, state, damage event and complete hazard geometry against live original terrain sampling. Tests retain changed static/dynamic cover, mutable-floor fallback, sub-nanometre coordinate distinctions, reset/dispose and FIFO eviction. In that fixture the final cell memo performs approximately 27.2% of the original floor reads.

Final full suite: 3,297 passed, zero failures, one pre-existing Bermuda direct-lava coverage TODO (3,298 total). Formatting and production build pass.

Three eight-map tours complete 24 native entry/pause/Home/resource stops. Per-map population is stable and disabled lord meshes remain detached. Between the last two tours, GPU geometry counts and external backing-store samples are equal at matching stops; the post-GC JS heap still varies upward by approximately 1.45–2.59MB. Hawaii draws different random lord pairs across tours, so these are not identical retained-material inventories.

The original strict GPU-texture total assertion fails on a one-texture Bermuda variation (428→427); preserve that receipt. A separate bounded allocation classifier completes the original pause/resize/quality/Guide/rollback checks,12 switches, and context loss/restoration with native resume. Its own one-texture variation is entirely a lazily allocated bone texture (Atlantis466→465, bone delta−1, non-bone delta0); population, geometry and non-bone GPU counts remain exactly equal. This explains a class of allocation-counter variation, not the identity of the original Bermuda texture or proof of no leaks. The first classifier run lost its report because of a test-finalizer scope error; the corrected fresh headed receipt is separate.

The compiled public build completes all 32 bilingual High/Smooth start/dive/pause/resume/Home flows, with no page/GL errors and no production debug API. Its strict all-request-success assertion does not pass:11 texture requests report cancellation in the run that rapidly changes maps. The original aborts remain recorded; all11 files are subsequently fetched and matched byte-for-byte to the installed artifact. These retries prove availability, not that the original cancelled requests completed.

## Remaining limits

This is desktop, staged-scene acceptance. It does not prove natural whole-expedition completion, physical-phone FPS, battery, temperature or thermal throttling. Initial scene construction/shader work and the first exact lava fit can still create long tasks; steady-play improvements must not be described as eliminating all loading or first-use stalls. High remains more expensive than Smooth, and refresh-capped windows cannot establish a uniform all-map FPS increase.

A fresh public session took196.8 seconds to reach the interactive menu. Its251 recorded resource bodies total approximately 119 MB; the timing counters do not establish wire-transfer bytes. Cold public startup remains unresolved, separately from play-time frame cost.

Candidate `5b10e3aa17223751`: https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=5b10e3aa17223751. All 1,710 runtime inputs and1,021 installed artifacts match the frozen final source/build; nine public HTML/core-script hashes match. The preview includes the preceding uncommitted reviews. Main remains v0.11.35 and no commit/push/formal release was performed.
