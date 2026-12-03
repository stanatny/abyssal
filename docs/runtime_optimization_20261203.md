# Runtime optimization candidate — 2026-12-03

This uncommitted candidate reduces immutable Amazon foliage transform work while preserving the accepted environment and gameplay. The completed baseline → candidate → baseline desktop comparison supports a **targeted render-CPU cost improvement**, with only small whole-frame changes. Overall FPS, GPU speed, phone/thermal behavior and global memory convergence are not established. The final build, compiled-public functional flows and scoped exact-byte checks pass.

## Frozen scope

Baseline: `386fbd073363c923fc382f967499926dbe02ac982676d746e43700cdc1f6e752`, 1,751 runtime/script inputs. Current candidate: `1b199991bbe5a6c20d07962ab0cebba20ff6969e448de072def1c5f704f12ed6`, **1,752 inputs**.

Only two runtime inputs differ: `src/amazon_foliage_habitat.js` changes and `src/static_scene_group.js` is added. The other 1,750 inputs remain identical. Model/texture assets, plant placement, ecological populations, AI and physics are untouched. The current scene retains **25,072 plants in 3,925 paired patches**, the same instance buffers, bounds, materials and GPU motion.

Do not import earlier 24a/4530 timing, resource-retirement counts or source acceptance into this candidate. The preceding [environment review](eight_map_environment_20261203.md) remains its own record.

## Implemented mechanism

The foliage constructor creates one privately owned `StaticSceneGroup` above its existing patch groups. Fixed patch and InstancedMesh local matrices are composed once and use `matrixAutoUpdate=false`. Their parent/world transform support remains; neither the whole ocean nor moving creatures are frozen.

The helper snapshots three matrices—its parent's world matrix, its own local matrix and its own world matrix—plus parent identity. When those snapshots and the explicit dirty state remain unchanged, it skips redundant descendant world propagation, including ancestor force-only traversals. This is a private immutable-subtree contract, not a replacement for every Three.js Group.

- Descendant local transforms, structure and instance data are fixed after construction. Visibility, near/far selection and GPU time uniforms may still change normally.
- Parent/local changes, own-world edits and explicit dirty state invalidate reuse. Identity-parent attachment, reparenting and detachment retain normal propagation.
- Direct `add`, `remove`, `clear` and `copy` invalidate snapshots. A same-count replacement is not mistaken for unchanged structure.
- Nested edits do not bubble structural events: the owner must update any required local matrices and call `invalidate()` before reuse. Do not place CPU animation, bones or arbitrarily mutable descendants under this helper.
- Manual local or manual world matrix modes fall back to the original Group update path. Inherited world queries and Box3 behavior remain available before the next renderer frame.
- A failed propagation leaves the cache invalid. Copies/clones start with fresh snapshots. The habitat's disposal calls `clear()` before removing the container, clearing the cached parent reference; normal instance/asset ownership remains responsible for release.

No rendering distance, LOD hysteresis, quality setting, collision sampling frequency or simulation clock changes. The foliage's existing 35/55 m near/far hysteresis remains independent of parent visibility, and the existing chunk loop continues to control that visibility. The shader clock and accepted motion bounds remain unchanged.

## Experiments and decisions

| Experiment                       | Actual evidence                                                                                                                                                                            | Current decision                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Grid union cache                 | Behavioral checks passed, but all four native desktop windows regressed.                                                                                                                   | Rejected; the original production grid was restored.                                                   |
| Nested numeric grid              | An ignored prototype passed the actual two-map query/motion/cast oracle. Microbenchmarks did not establish stable benefit.                                                                 | Rejected for production; retain the prototype and evidence separately.                                 |
| Fixed local matrices alone       | Removed repeated local TRS composition from immutable foliage nodes; no significant whole-frame gain was established.                                                                      | Not independently accepted as a performance improvement.                                               |
| Private static foliage container | The early pre-parent-release run had modest render-CPU changes without clear whole-frame benefit. Two later rounds on the exact final source show the bounded render-CPU reductions below. | Accepted as a targeted render-CPU cost candidate, not as a significant overall frame-rate improvement. |

The final source additionally clears the cached parent reference through the owner's disposal path. Earlier static-container numbers predate that correction and must not be presented as final-source acceptance.

## Focused checks

The combined focused run passes **23 checks: 15 habitat and 8 helper**. Following the parent-reference cleanup, the 8 helper checks pass again. These runs overlap and are not 31 independent tests. A separate 20-check geometry set covering foliage assets, plant surfaces and root landforms also passes; it is reported separately, without adding overlapping reruns.

Checks cover original plant/instance/bounds preservation, GPU clock and LOD behavior, parent transforms and identity remounts, manual matrix fallback, direct/nested structural changes, clone/copy, interrupted propagation, world queries and ownership. They do not establish FPS, memory convergence or visual quality by themselves.

## Final paired desktop observations

The serial desktop method uses seed 71523, 1280×780 at DPR 1, original High/Smooth settings and live AI, physics, audio and native K movement. Initial pose/body-size and health/hunger protection are disclosed staging. Full render totals include the existing multipass pipeline. Render-main-thread time is wall time around `visuals.render`, including any driver waits; Profiler instrumentation adds overhead. It is not an isolated process CPU counter.

Final order is **baseline_b → static_candidate_1 → static_candidate_2 → baseline_c**, with all four stages carrying sample wall bounds. Baselines use exact 386f and candidates exact 1b; every case/quality has **n=2 baseline and n=2 candidate windows, 180 frames/window**. The same configuration and seed are used, but true dynamic scene state and draw totals vary slightly. Baseline_a and matrix-only are exploratory history, excluded from pairing; the early pre-parent-release container has a different identity and is also excluded.

| Case / quality  | Render CPU median ms, baseline → candidate | Change | Whole-frame mean median ms | Frame p95 median ms |
| --------------- | ------------------------------------------ | -----: | -------------------------- | ------------------- |
| Thicket High    | 5.554 → 4.941                              | -11.0% | 22.425 → 22.175 (-1.1%)    | 25.65 → 24.65       |
| Thicket Smooth  | 5.532 → 4.709                              | -14.9% | 22.453 → 21.308 (-5.1%)    | 26.85 → 23.10       |
| Deep bed High   | 6.155 → 5.083                              | -17.4% | 25.024 → 24.421 (-2.4%)    | 27.75 → 27.20       |
| Deep bed Smooth | 5.733 → 4.878                              | -14.9% | 23.482 → 23.114 (-1.6%)    | 25.75 → 25.05       |

The render-CPU component decreases 11.0–17.4% in these short desktop/Profiler windows. Whole-frame means decrease only 1.1–5.1%; GPU benefit is not confirmed. With n=2 per side and small dynamic visibility/draw differences, these results are descriptive, not statistical significance, a global speedup or 60 FPS acceptance. Inclusive CPU components overlap and must not be added as whole-frame costs.

### Sample-aligned host bounds

`summary.json` brackets each available `wallBeforeSample`/`wallAfterSample` with the nearest enclosing host counter observations. The table reports **swap-in MiB over those host brackets**; all reported swap-out deltas are zero. These are not exact in-window totals: the explicit before/after padding is included, with no interpolation or whole-phase substitution.

| Run                | Thicket High | Thicket Smooth | Deep High | Deep Smooth | Host bracket seconds, range | Before / after padding seconds, ranges |
| ------------------ | -----------: | -------------: | --------: | ----------: | --------------------------- | -------------------------------------- |
| baseline_b         |        0.625 |         0.1875 |     0.875 |      0.1875 | 6.224–8.583                 | 0.397–1.705 / 0.250–1.628              |
| static_candidate_1 |      4.35938 |              1 |     0.375 |      0.4375 | 6.432–8.453                 | 0.767–1.941 / 0.899–2.145              |
| static_candidate_2 |            1 |              0 |      0.75 |      0.1875 | 6.342–6.450                 | 0.656–1.676 / 0.242–1.502              |
| baseline_c         |       0.0625 |         0.9375 |         0 |      0.0625 | 4.285–8.572                 | 0.097–1.802 / 0.134–1.923              |

Actual sample wall intervals span 4.053–5.321 s. Enclosing host counters record small but nonzero swap-in amounts, with no observed swap-out increase over these brackets. This is not a claim of a completely swap-free host. Baseline_a's missing alignment remains unavailable, not zero, and is excluded; unrelated earlier host measurements are not used.

## Native cache/lifecycle check

Both High and Smooth native cases pass their functional checks: matrix/world propagation, plant clock and LOD, pause/resume, switching to Penglai and back to Amazon, and actual WebGL context loss/restoration. Source identities remain unchanged; there are no unexpected console errors. Manual review of four actual start/swim/restored screenshots passes within that sampled scope, without a reproduced black rectangle or missing foliage.

The original native report retains `functionalPassed=true`, **`strictResourcesPassed=false` and `passed=false`**: High navigation recorded five `ERR_ABORTED` resource transfers. The original failures are not erased. `resource_reconciliation.json` separately records all five resources successfully fetched with HTTP 200 and exact local/remote SHA256 matches. That independent retry result does not retroactively turn the original strict-resource run green or establish a global memory plateau.

## Remaining acceptance

- **Final build and compiled-public admission: PASS.** All 16 normal UI flows across Amazon, Atlantis, Penglai and Europa × English/Chinese × High/Smooth complete start, more than 2 m native diving, pause, resume and Home. The compiled debug hook is absent; JS, console and resource error arrays are empty. All 1,068 installed artifacts and 23 selected actual HTTPS objects, including 15 atlases and the new static-foliage code marker, match exact bytes (5,843,625 transferred bytes). Eight supplementary English entry windows are not dense-scene performance acceptance. Observed cold first interaction is 29,919 ms; no loading-time improvement is claimed.
- Overall FPS/GPU benefit, physical-phone/thermal behavior and long-session/global resource convergence remain unverified. Native context restoration is a bounded lifecycle check, not a complete memory or flicker audit.

`summarize.py` extracts only summary metrics from saved runs, preserving source IDs and per-metric baseline/candidate n. It compares medians within matching case/config/quality groups; incomplete/error windows are excluded. Missing functions from top-only CPU profiles are unavailable, not zero. Its output does not automatically accept performance.

Short desktop samples cannot establish physical-phone frame rates, temperature, battery life or thermal stability. Host interference, cold loading and steady-play costs must remain separate. Reject or roll back the isolated experiment if matched measurements do not justify its maintenance cost or any gameplay/art boundary regresses.

## Rollback and evidence

The frozen baseline copy, starting diff and earlier work are preserved under the ignored `.local/qa/runtime_optimization_20261203/` evidence root. Rollback should remove only this isolated habitat/static-helper experiment, preserving the accepted environment, assets and every unrelated dirty change. No commit, push, version bump or release is authorized.

Evidence names are relative to that root:

- `baseline_inputs.json`, `final_inputs.json`, `starting_diff.patch`, `brief.md`.
- `amazon_static_matrices/` contains `red.log`, `green.log`, `static_group_red.log`, `static_group_green.log`, `static_container_focused.log` and `static_container_freeze_manifest.json`. The evidence root separately contains `static_parent_release_green.log` and `related_geometry_green.log`.
- `grid_candidate/`, `rejected_grid_union.md`, `equivalence_nested/`, `equivalence_nested.log` and `nested_grid_micro.json` retain rejected experiments.
- `baseline_a/` (exploratory), `matrix_candidate/`, `baseline_b/`, `baseline_c/` and `static_candidate_pre_parent_release/` retain distinct measurement stages. Final `static_candidate_1/`/`static_candidate_2/` and their matching `_host.jsonl` files remain separately named.
- `summarize.py` prepares concise JSON/Markdown aggregation without raw sample-array dumps. `summary.json`/`summary.md` preserve the final median calculations and aligned host bounds; `native_cache_review/report.json`, `visual_review.json` and `resource_reconciliation.json` preserve the separate functional, visual and resource outcomes. `build.log` records the final passing build; `public/receipt.json` and `public/bytes_receipt.json` record the final compiled-public outcomes. `baseline_server_stop.json` verifies that only this task's frozen-baseline listener was stopped and its port released; the playable services remain available.

No temporary preview URL or absolute developer path is part of this permanent record.
