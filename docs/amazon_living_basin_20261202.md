# Amazon living basin and remembered lord territories

This local revision addresses the reported stuck 27m Rootback Colossus, sparse Amazon feeding layers and bare riverbed, plus remembered lord markers in all eight regions. It preserves the preceding uncommitted navigation, lord-spacing and performance work. No commit, push, version change or formal release is part of this task.

## Ordinary crocodile recovery

The reported creature is the ordinary Rootback Colossus, not the Rootjaw lord. A slope could project its proposed step almost vertically. The existing forward-facing gate correctly rejected that step, but then remembered its direction as the next avoidance heading. That heading exceeded the animal's pitch limit: it could never face the requested tangent, so each following step was rejected again. A related projection could occasionally move it farther upward than its swimming-speed budget.

The final ordinary wide-body gate now rejects those over-budget projections. When its terrain-derived avoidance pitch is unreachable, the recovery uses a reachable intended direction, or a retreat/climb direction for a target directly above. Actual terrain, static and dynamic collision checks, forward-facing checks, predator contact anatomy and update frequency remain in place. Land, flying and bottom-bound motion retain their existing path; committed hunter attacks keep their own direction.

The actual main-loop movement excerpt reproduces the old zero-displacement failure and checks recovery at20/30/60Hz, above-slope targets, a closed four-wall fixture, Purussaurus/Titanoboa controls and committed phases. A separate headed native run stages one legal Rootback at `[-620,-423.1586,-1490]` and a30m Mechanical Shark61.19 world units away. The ordinary simulation then runs continuously for7.96s: after an initial0.69s turn, the predator travels92.20 units and reaches22.08 units from the swimmer. Minimum floor clearance stays positive; the maximum measured step speed is25m/s and travel follows the nose. No static contact is present at the start and no browser error is recorded. This recording demonstrates recovery and pursuit; it does not attribute every loss of player health to that creature or demonstrate its special attack phase.

## Remembered lord territories

Actual combat discovery records a fixed copy of an encounter's home position. A crown marks a discovered lord; an outlined circle and check mark a defeated lord. The geometry and color both change. Records use unique encounter ids, including repeated kinds. They do not provide distant live tracking. Ordinary proximity, a locked lord, temporary sonar, or an unengaged ink disorientation does not create persistent discovery.

Discovery uses actual hunt/windup/attack/recover phases, attack/hit evidence or defeat while playing. Existing records synchronize defeat during pause/settlement. New expedition, region switch, pooled state replacement and disposal clear the appropriate memory. Reset-time sonar/radar refresh now follows encounter reset, so it cannot rediscover the previous expedition's old combat state. Existing mission waypoints and deliberate temporary sonar echoes retain their rules.

The native eight-map matrix stages one approach per map and observes actual hunt transitions, persistent markers without sonar, pause retention and zero markers after restart. Its defeated visual state is explicitly staged. A separate Amazon run feeds three valid impacts through the real `encounters.torpedoHit` settlement while the lord's normal phases and AI continue; the third at21.41s defeats Thunderbarbel and the radar changes to the checked state. These are controlled impact tests, not a full expedition or a claim about manual projectile accuracy. English390/320px and Chinese320px actual HUD captures cover narrow presentation.

## Feeding layers and riverbed

The ordinary population rises from1,828 to2,052:66 new schools containing224 existing nonpredatory fish. Silver arowana adds16, pacu28, arapaima48, redtail catfish12 and flood arapaima120. All139 ordinary hunters,170 nursery fish, existing school slots/profiles and the separate rare resident are retained. Shared nutrition, predation, hunger and18s replenishment rules remain unchanged. No new species or creature asset is introduced.

An independent survey samples3,322 legal stations on eight depth planes with actual terrain/colliders, line of sight, a76-unit distance and27-unit vertical tolerance. Stations with at least three visible, same-layer nonpredatory fish of at least1m increase from1,002 to1,538 (30.16% to46.30%). Completely empty eligible-food stations fall from2,179 to1,633. This establishes an improvement, not guaranteed prey in every view. The new slots also pass legal initial placement and normal replenishment checks at three random conditions. In a separate native run, a staged25m orca approaches a new moving flood-arapaima school, consumes a real slot through normal mouth contact and food settlement, and observes that slot return18 active seconds later in its original116–134 depth band. No consumption or replenishment call is forced. This is a spatial and rules audit, not a natural survival-duration measurement.

Previously, much of the small riverbed vegetation was inside the successful-rock-placement branch. A steep slope or battle reservation could therefore omit both rocks and plants. The new soft understory is independently laid out along both river arms, the covered root gallery, side pools and all three deep-basin margins. Broad leaves use the accepted freshwater leaf geometry and vein shading, subtle current motion, per-instance color and spatial batching. Full transformed leaf footprints are checked at rest and both motion extremes against the rendered bed triangles. Reduced-motion mode stops the plant clock. Small soft leaves add no hard barriers.

HF buttress/hanging-root and driftwood relief now occupies204 stations across the water network, including interleaved inner and outer deep-basin margins. The accepted textured assets, surface-fit approach and shallow embedded relief are reused; no new generated asset or provider is substituted. Adult crossings, central travel lanes, existing hard-wood contacts and lord combat rules remain. New construction follows the map's yielding preparation transaction, shared resources and idempotent disposal.

The visual direction draws on seasonally flooded freshwater forest habitat, where fishes use forest resources and disperse seeds. See [Correa et al., 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC11761662/). Extending lush plants into this game's exceptionally deep basins is a fantasy adaptation, not a portrayal of natural photosynthetic vegetation in a900m river.

## Verification and limits

The ignored QA directory `amazon_living_basin_20261202` retains the immutable preceding runtime baseline, this task's pre-edit diff/status/files, source snapshots, failed fixtures and corrected tests. Subdirectories `ordinary_motion`, `minimap`, `ecology`, `native_radar_retry` and `native_impact` separate numerical, native visual and controlled-state evidence. The first radar fixture used30m and reached Hawaii's normal win screen; its interrupted attempt remains separate from the corrected25m matrix. Two old species-count assertions exposed by the first full run were updated to the explicitly authorized new population; species lengths, speeds and assets were unchanged.

The final populated-scene and source-matched preview receipts are recorded below. Desktop and emulated narrow viewports do not establish physical-phone performance, multitouch feel, thermals or complete unaided expedition pacing.

### Integrated checks and desktop cost

The integrated shared-logic/initial-art snapshot completed the full3,324-test suite:3,323 pass,0 fail and the one pre-existing Bermuda direct-lava coverage TODO. The subsequent art-only deeper planting bands and fitted wall curtains passed43 affected attachment, lifecycle, ecology, crossing and seed-route checks. The complete suite was not repeated after that bounded art refinement; no combat, collision or ecology-rule source changed in that refinement. Formatting and the final production build pass.

The final frozen runtime is `a68ac86298b592f3` (1,713 source inputs;1,021 build artifacts). Its matching preview is https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=a68ac86298b592f3 . A public byte check matches the HTML, bootstrap, affected JavaScript/CSS and representative textures:9 objects totaling2.70MB. No development globals are present in the production JavaScript. Raw source/build/byte manifests remain in the ignored QA directory.

Chrome158.0.8127.89 on ANGLE Metal/AppleM6,1280×780,DPR1, uses live AI, exact contacts, normal simulation and all actual render passes. Each of four staged views runs180 frames after1.5s warmup, at both High and Smooth. Benchmark browsers are serialized and run after CPU-heavy tests/builds. Baseline, candidate and repeated-baseline windows are retained; two initial baseline views were much slower than the repeat, so those differences are not claimed as a causal optimization. The following comparison uses the repeated baseline and the final delivered source.

| Scene    | Quality | Baseline mean / P95 ms | Delivered mean / P95 ms | Draw calls before → after | Triangles before → after |
| -------- | ------- | ---------------------- | ----------------------- | ------------------------- | ------------------------ |
| west_bed | high    | 16.56 / 18.7           | 16.61 / 18.6            | 69 → 85                   | 0.30M → 0.33M            |
| west_bed | smooth  | 16.62 / 18.6           | 16.72 / 19.1            | 58 → 71                   | 0.28M → 0.33M            |
| mid_bank | high    | 16.56 / 18.6           | 16.67 / 18.7            | 117 → 121                 | 0.74M → 0.76M            |
| mid_bank | smooth  | 16.93 / 19.0           | 16.58 / 18.5            | 103 → 107                 | 0.75M → 0.77M            |
| gallery  | high    | 16.59 / 18.7           | 16.59 / 18.4            | 185 → 189                 | 1.74M → 1.76M            |
| gallery  | smooth  | 16.96 / 19.7           | 16.55 / 18.3            | 124 → 129                 | 1.50M → 1.52M            |
| deep_bed | high    | 17.88 / 21.8           | 16.59 / 18.9            | 59 → 70                   | 0.25M → 0.32M            |
| deep_bed | smooth  | 17.25 / 21.7           | 16.57 / 18.5            | 45 → 53                   | 0.25M → 0.29M            |

The delivered windows average16.55–16.72ms, with P95 at18.3–19.1ms and no runtime/shader error. They show no sustained new desktop stall in those views. Geometry and some draw counts increase with the added living environment; the display cap does not prove zero cost. This is not a physical-phone, thermal, whole-map combat or cold-loading benchmark. Existing large first-load downloads remain a separate limitation.

The first static plant-fit test missed motion-extreme penetration; a failing dynamic-footprint witness led to fitting both sway extremes. Final instanced root attachment permits0.3mm numerical error: a new deep edge produced0.218mm of Float32 transform rounding against the double-precision bed sampler, rather than a visually floating root. The earlier1m culling-sphere padding already bounds the full shader sway. A broad buttress fan on a high wall was replaced by slimmer fitted hanging-root curtains after actual scene review. Those changes preserve prior failed captures and receipts instead of presenting them as the delivered appearance.

All code remains uncommitted. Existing main, services, other worktrees and archives are retained. The preview exposes only the compiled runtime; it is not a GitHub Pages release. Public browser admission and final attachment receipts are retained separately.

### Compiled public admission

The delivered public URL completed8 actual flows: Amazon and Hawaii, each in English/Chinese and High/Smooth, with start, input-driven descent, pause/resume and Return Home. No JavaScript/shader, HTTP resource or request-failure event was recorded in this run. The public interface exposes no development global. The other six regions' new radar transitions were exercised in the controlled native eight-map matrix rather than claimed as public manual boss playthroughs.

This fresh public browser reached initial interactivity after81.58s and observed249 resource entries totaling about119MB of encoded response bodies; transferSize did not provide a reliable wire-byte total. It is evidence that cold loading remains substantial, not a claimed startup optimization relative to an earlier network run. The link was revisited from this host through public HTTPS; the user's own external device/network is not independently verified.
