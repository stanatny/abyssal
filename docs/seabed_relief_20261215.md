# Local seabed relief and deposition — 2026-12-15

The user requested natural floor variation beyond the accepted HF textures. This candidate adds localized real terrain, irregular material patches and low embedded stone deposits to the seven non-Amazon regions. The earlier material-only constraint is superseded for this scope. The accepted HF source images, Bermuda titan art and Amazon sources are retained. Work remains uncommitted on the existing review branch; no main-branch publication is authorized.

## Terrain and regional contracts

`seabed_relief.js` defines deterministic local fields containing curved sand ridges, elongated shallow scours and asymmetric deposit lenses. Their elliptical envelopes reach zero height and slope at the boundary, leaving open ground between fields. Ridge wavelengths are 54–82 m, suitable for the existing floor grids; small surface detail still comes from the HF materials. Regional masks retain complete support footprints and fade smoothly outside them.

| Region   | Changed floor                                    | Protected support and access                                                |
| -------- | ------------------------------------------------ | --------------------------------------------------------------------------- |
| Hawaii   | Local sand/deposit fields below the nursery      | Shore, arches, landmarks, volcanic pools and fixed support beds             |
| Atlantis | Modest exterior-floor variation                  | Entire city paving, nursery, excavations, stairs and trenches               |
| Bermuda  | Local current-scoured floors and sediment ridges | Liner bed, nursery, arenas, titan supports, jaw hollow and entry            |
| Mariana  | Sparse lowest-basin deposits and scours          | Entrance, steep pit rim, upper ledges, gates and refuge approach            |
| Europa   | Low mineral/sediment relief in world coordinates | Wreck, arches, complete mineral root/stencil footprints and rescue supports |
| Penglai  | Submerged-floor variation                        | Dry land, shores, mountain paths and guardian support                       |
| Odyssey  | Deep-water fields outside existing foundations   | Original coast/nursery, guardian homes, task, return and current lanes      |

Representative analytic height changes are +1.772/−1.572 m in Hawaii, +1.871/−1.574 m in Bermuda, +1.221/−1.204 m in Mariana, +1.186/−0.854 m in Europa and +1.931 m in an open Odyssey field. Atlantis changes remain smaller because paving occupies most of its central floor. These are local examples, not a uniform whole-map amplitude.

The authoritative regional height functions feed mesh construction and existing ecology. Hawaii and Europa now expose their final triangle samplers; Bermuda exposes its existing exact lowest-floor index while retaining the separate composed titan contact floor. Player contact continues to use final triangles. Fixed Europa wreck/mineral art retains its accepted analytic placement contract inside preserved footprints. No narrow ripple is added to a coarse mesh, and no solid is added to a protected passage.

Floor triangle counts remain unchanged in six regions. Bermuda's existing adaptive mesher adds 573 triangles in response to the new curvature, from 318,875 to 319,448 marked floor triangles. There is no whole-map grid-density increase.

## Material and embedded deposits

The four accepted HF color/microheight images and their explicit straight-alpha decoding are unchanged. Irregular exposed-rock patches blend with the existing sediment pairs. These surface layers complement the actual mesh relief.

`seabed_deposits.js` creates one static merged mesh per region. Actual scenes contain 7–10 separated clusters and 64–131 irregular fragments, totaling 5,568–10,836 triangles per map. Clusters use broad filled lenses and broken fans rather than a regular ring. Every fragment fits the final floor, its outline embeds below it, and its visible height stays below 0.24 m. These are decorative surface fragments below the player's existing floor-clearance margin, not additional blocking obstacles. Nursery, shallow, steep, collider and reserved-paving footprints are rejected.

Six factories reuse an existing exact floor callback. Atlantis builds a temporary index of only its marked HF floor, fits the deposits and releases that CPU index before returning. The deposits share the floor's two HF texture slots and existing resource owner; they add no animation, per-frame allocation or private update loop.

## Verification and corrected assumptions

All **139 focused checks pass**, covering field/mask behavior, actual triangle sampling, embedded-fragment fitting, shared texture ownership, cancellation/disposal, grown-body passage/return routes, caves, refuge, arch feet, guardian foundations and indexed collision.

Two historical assertions needed scope-specific treatment. The Bermuda expansion regression now checks the unchanged expansion base separately from the nursery/liner guards and new bounded relief. The Atlantis excavation regression compares excavation against its own independent natural bed, while separate tests keep paving and fixed excavations exact.

The Europa preservation failure exposed a real integration issue. Passing a new triangle callback into previously accepted fixed art changed foot and crystal orientations. Restoring the fixed-art callback and preserving complete mineral footprints removes all horizontal/rotation/shape changes. An isolated historical factory first reproduces the original 822-solid hash. The final comparison permits only 21 grounded-fold vertical shifts, maximum 0.684 m; restoring their recorded elevations reproduces that same complete historical hash. All other elevations, shapes and poses remain locked, with explicit algebra checks for all 51 arch colliders. The test was not weakened to accept arbitrary new transforms.

Twenty-one fixed observer views cover all eight regions, including the Amazon control and Penglai land. All seven requested floor meshes actually change; Amazon's floor remains identical. Seven additional near-ground views inspect the actual deposit clusters, with final supplemental side views. These are staged, populated-game art captures with fixed cameras and time, not a natural full expedition.

The final compiled public flow enters Bermuda, Atlantis, Hawaii, Mariana, Europa, Penglai, Odyssey and Bermuda again, exercises start/key input/pause/resume/menu and refresh, and records zero page/shader or HTTP failures. It uses a warm copied browser cache and Smooth; the source-matched art views use High. This is not a physical-phone FPS or cold-start benchmark.

A standalone Node CPU diagnostic samples 10,000 floors per batch. Exact world samplers take median 0.134 ms in Hawaii, 10.073 ms in Bermuda and 0.797 ms in Europa on the test host. Bermuda reuses the index already required by player contact, without an additional retained index. These results characterize sampling only, not live whole-game performance.

The preview entry is `de04288d5aaa0827`; all 1,094 installed artifacts match the compiled manifest. The current review is available at [the existing preview URL](https://abyssal-preview-8dcbe8ff.stanatbj.cn/?candidate=de04288d5aaa0827). Previous entries, failed integration logs, exact historical references, source manifests and raw captures remain in the ignored QA archive. No existing origin or tunnel service is stopped or replaced.
