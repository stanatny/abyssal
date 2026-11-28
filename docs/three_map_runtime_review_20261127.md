# Three-map runtime review — 2026-11-27

## Scope and source

The player requests an overall anomaly and performance review of Odyssey, Amazon and Bermuda, particularly stuttering inside Bermuda's titan cave. This is an uncommitted review candidate on `fix/three-map-runtime`, based on formal v0.11.33 / `e28d326`. It combines the complete delivered Amazon expansion with the latest forward-only Scylla correction before applying the performance changes. Comparing against formal main's smaller Amazon would give an invalid performance baseline.

The separate Amazon and Scylla checkouts, their uncommitted work, formal main, original public services and rollback archives are preserved. No commit, push, version change or formal publication is authorized or performed. Ignored evidence is under `.local/three_map_runtime_20261127/` in the parent repository; the isolated implementation is its `worktree/` child.

The verified combined preview is https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=815c33fc79dc0397. Select any of the three destinations from its home screen. All 1,631 production/script inputs, including untracked runtime modules, and all 1,012 installed build artifacts are fingerprinted. Fourteen public resource samples match, private paths remain unavailable, and same-address live refresh passes. The old runtime is archived before the entry document is atomically replaced; its immutable hashed assets and original server/tunnel/awake processes remain. The separate Amazon preview index and all 45 original Amazon / 11 original Scylla working files match their pre-task hashes.

## Findings and changes

### Bermuda

The whole titan has 74,658 exact contact patches, including 32,298 moving wrist patches. The previous broad phase refitted all moving contacts and rebuilt their grid whenever wrist motion exceeded its reference tolerance. Local queries could therefore trigger a large synchronous computation.

The new broad phase indexes the complete wrist arc once at placement. Analytic coordinate extrema include the actual Float32 dual skin weights and their non-unit sum, with conservative fitting and roundoff bounds. Queries still use the unchanged exact posed-sphere fitter, final current-pose filtering, original contact order and full-height semantics. Physical sphere radii, skin, wrist motion, treasure and collision responses remain unchanged. Placement refresh rebuilds the index; disposal releases it.

Profiling also finds repeated lava topology construction, both during first-path fitting and while updating travelling flow and cooling pools. A bounded immutable connectivity template removes repeated internal-face hashing and sorting. Actual vertices, tetrahedron signs, external winding, cell bounds, public array ownership and final boundary order are still computed or emitted exactly as before. Unusual dimensions or a modified legacy public tetrahedron list use the original algorithm. The cache has at most 24 templates, each at most 512 cells.

This does not reduce lava width, fitting attempts, sites, collision checks, damage, effects, lights or update frequency. The existing behind-mouth direct-lava coverage TODO remains separate.

The lava floor-volume sampler also now computes each triangle's two edge vectors once and reuses a local sample vector. Every height callback, its order and its Float64 coordinates remain identical. An independent old-quest comparison covers 180 steps and 1,063,150 height calls; the sampled clone count drops from about 531,500 to 7,700 per case. This allocation count is not an FPS or thermal result.

### Amazon

River height queries repeatedly reconstructed the same channel/profile data within one call. They now share these local intermediates without changing operation order or output. The original island-presence predicate no longer computes unused bounds. There is no cross-call terrain cache, rounding or shared mutable public result.

Against the frozen expanded-river implementation, 110,534 points produce 331,686 identical scalar results using `Object.is`; 24,272 public structure calls and 1,071 naturally derived ecology-anchor configurations also match. The original expanded terrain, rainforest, drifting wood, murk, currents and lord basins remain intact.

### Odyssey

The accepted forward-only Scylla controller and full-body clearance are retained. The review finds a possible repeated player collision solve, but a contact-producing solve is not idempotent: repeating an angled slide can change the final position and collision response. No speculative shortcut is applied. Existing monument masonry caching and region cleanup are retained.

## Population and gameplay invariants

| Map     | Ordinary residents | Registered rare | Total population | Nursery residents |
| ------- | -----------------: | --------------: | ---------------: | ----------------: |
| Bermuda |              1,082 |               1 |            1,083 | Preserved exactly |
| Amazon  |              1,129 |               1 |            1,130 |               170 |
| Odyssey |                677 |               1 |              678 |               144 |

AI and swimming frequency, game clocks, feeding and replenishment, combat rules, exact contacts, environmental art and High/Smooth presentation are preserved. Source fingerprints compare the candidate with an immutable integrated baseline, including untracked runtime modules rather than only Git's tracked files.

## Measurement method

Serial headed Chrome samples use the reported Metal renderer, a 1280×800 viewport, DPR 1, seed 71523 and both High and Smooth. One body and station are staged at sample start; ordinary population, AI, game clocks and native Slow-swim input then run normally. Bermuda uses 25 m at the titan waiting point and includes wrist opening, charging and a real lava cycle. Amazon uses the ordinary 3 m nursery and a 25 m Rootjaw-basin station; Odyssey uses a 25 m Scylla approach. Each case has an equal 2.5 s warmup. Before/candidate/return-before runs use the same harness, with no competing test or browser benchmark.

CDP's inclusive `frame` cost per observed frame is main-thread CPU work, not the displayed frame interval. GPU timers, frame percentiles, long tasks, scene resources and heap are recorded separately. Profiling adds matched overhead. A capped desktop frame rate cannot establish phone FPS, temperature or power savings. Native functional/resource checks are separate from timing benchmarks.

## Measured results

The browser reports Chrome 158 with the ANGLE Metal Apple M6 renderer. Amazon's before values average the bracketing baseline runs; its sampler source is identical in the final delivered build. The final Bermuda pair adds the same phase/fit telemetry to both versions. All samples retain their complete populations.

| Station / quality             | Before CPU ms/frame | Candidate CPU ms/frame | Change |
| ----------------------------- | ------------------: | ---------------------: | -----: |
| Amazon nursery / High         |               11.14 |                   8.76 | −21.3% |
| Amazon nursery / Smooth       |               10.11 |                   7.19 | −28.9% |
| Amazon Rootjaw basin / High   |               11.03 |                   9.61 | −12.9% |
| Amazon Rootjaw basin / Smooth |               10.85 |                   8.61 | −20.6% |
| Bermuda wait / High           |               11.22 |                  11.03 |  −1.7% |
| Bermuda wait / Smooth         |               10.12 |                  10.89 |  +7.6% |

Bermuda's clearest benefit is removal of the wrist-rebuild spikes: maximum wrapped contact-query time changes from 16.6 / 15.4 ms to 1.3 / 1.1 ms in High / Smooth. Final frame-interval p95 changes from 23.8 / 22.0 ms to 21.4 / 20.5 ms; p99 changes from 36.7 / 35.9 to 35.5 / 34.7 ms. GPU means remain in approximately the same 4.6–4.9 / 1.7 ms bands. Steady main-thread CPU results are mixed, so this is **not** an across-the-board CPU or heat reduction claim for Bermuda.

First-lava work remains synchronous and visible: the final candidate has 83.9 / 77.5 ms maximum frame intervals and 78 / 71 ms long tasks, against 85.6 / 97.2 ms maxima in the final baseline. An intermediate candidate also had a 170.6 ms frame; that failed spike experiment is retained. Phase telemetry shows native positions and fit work differ slightly between live runs (the final High pair each makes three fitting attempts, while Smooth makes twelve versus six). Do not attribute a precise first-fit speedup to these differing workloads or claim that cave stuttering is completely eliminated.

Odyssey's unchanged controller samples remain about 3.3–3.7 ms of inclusive main-loop CPU, within these short-run variations. No speculative collision shortcut or simulation throttling is introduced. The native turning/attack and resource checks supply the relevant functional evidence.

The swept index has a loading/memory tradeoff: its separate Node construction observation is about 100–113 ms; creating a duplicate index beside a live actor retains about 18.18 MB, released after disposal and a task yield. This is **not** the net full-scene browser memory delta. Actual browser lifecycle/resource plateaus are reported below. Physical-device temperatures, power and sustained play remain unmeasured.

## Validation and delivery

Final broad regression passes **2,990 tests with zero failures and one pre-existing Bermuda TODO** (2,991 total, 244.18 seconds with eight workers). The initial run retained five failures: each reproduces against the immutable integrated pre-optimization baseline. They are outdated cross-map fixtures: Amazon's accepted stock is 1,129 rather than 409, its river boundary is 900 m rather than the ocean's 740 m, its three new arenas each have two outer guards, and a stationary player in Rootjaw's expanded basin can receive one legitimate 42-point hit in each of two attacks. Tests now enforce the actual expanded contract while retaining the old requirements for other maps, strict per-cycle damage, dodging, occlusion and adult food-path checks. Runtime rules and ecology are not changed to satisfy those assertions. The original failures and independent reproductions remain in the evidence.

Initial integration passes 45 focused checks. The new wrist tests pass 6/6, and the full titan-focused batch passes 234 with one pre-existing TODO. Lava-focused checks pass 44/44; independent old-module comparisons match 20 sheets, 165 clips, 104 pools, 216 controller steps and all corresponding physical callback traces, including an actual full-cave warning case. The final sampling-vector batch passes 47 with the same existing TODO. Formatting and the production build are verified separately; the existing large-chunk/build-timing notices remain advisory.

The source-matched compiled public build passes native ordinary 3 m start, dive, frozen pause, resume and Home in all three maps. English/Chinese 390 px menus and Guide, plus exact-candidate URL reloads, pass. The successful run has no page, console, failed-request or HTTP errors. An initial harness switched destinations before three old wreck texture requests settled, recording `ERR_ABORTED`; that failed report is preserved. Waiting for pending resources before native transitions resolves the harness issue without filtering errors or changing runtime. Public host verification does not establish availability on the player's other network or a physical phone.

The first lifecycle attempt completes nine native map selections/start/move/steer/pause/resume/Home cycles without browser errors. Its strict texture-count equality fails because culled animal skeletons upload bone textures only when first drawn. Both the failed original and a material-only diagnostic are retained. A separate four-cycle diagnostic explicitly uploads all current material and skeleton textures, records every GL creation/deletion and actual resource UUID, and passes strict last-two-cycle geometry, scene, bone, texture and GL-live plateau checks. Final warmed counts are Bermuda 255 geometries / 2,071 textures, Amazon 288 / 2,473 and Odyssey 587 / 2,049. These deliberately fully warmed diagnostic counts include offscreen skeletons and the existing single inactive population; they are not normal visible-scene texture budgets. Post-GC heap rises by less than 1 MB per map between the last two cycles. Twenty-six constant engine/unassigned GL references are separately recorded, rather than incorrectly attributed entirely to postprocessing. Four cycles establish a bounded observation, not a proof against every long-session leak.

An 18-second native Scylla observation travels 250.66 m, with a minimum sampled velocity/body-forward dot of 0.9917 and normal hunt, windup, attack and recovery phases. A controlled 30 m Orca run physically collects the relic, consumes an ordinary meal, exits and triggers the real cave closure with health 46.58 and 31.59 escape seconds remaining at the outside station. Only the adult body/station and three-seal/open-window prerequisite are staged once; subsequent movement, hunger, damage and clocks are native. Separate observations cover closed/open/closing wrist motion, charging, first lava and cooling. This is not an unassisted seal-puzzle or four-lord clear. Initial pause-obscured and inside-solid observer images are excluded and retained; corrected paused fixed observers are labelled separately from actual traversal.

## Limits

This is bounded desktop profiling and controlled functional verification, not an unassisted three-map clear or a physical-phone thermal test. The pre-existing Bermuda behind-mouth lava pocket remains open. No claimed improvement may depend on reducing ecology, visual quality, simulation frequency or collision accuracy. The new swept index trades bounded placement-time construction and memory for avoiding wrist-motion rebuilds; final live-scene resource evidence must be read separately from the earlier duplicate-index Node experiment.

## Accepted local checkpoint — 2026-11-28

The player authorizes a local commit of the delivered combined candidate before starting Europa rescue development. All 1,631 runtime/script inputs and 1,012 artifacts match the delivery fingerprint before these documentation-only checkpoint notes. The preceding regression, native, public and performance evidence retains its recorded scope; no new gameplay, build, version or preview mutation is performed for this checkpoint. Commit identity is recorded in Git history and ignored checkpoint receipts. The independent Amazon/Scylla worktrees, main and all services/archives remain intact. No push or formal release is authorized. The new Europa feature begins separately after this commit.
