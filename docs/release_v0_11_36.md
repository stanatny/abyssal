# v0.11.36 — Living environments and clearer lord encounters

A fuller Amazon flood forest, weathered ruins and clearer lord territories bring more detail to the eight expeditions. This update combines the visual, contact, encounter-placement and runtime improvements reviewed since v0.11.35.

## Across all eight maps

- **Remembered lord markers.** Once you actually engage a lord, its location remains marked on the radar. Discovered and defeated locations have different shapes as well as colors. Each encounter has its own record, including repeated species; new expeditions reset the markers.
- **Clearer travel and battle spaces.** Lord territories have more neutral space where needed. Three Bermuda guardian territories move clear of the current lanes. Odyssey's giant watches its western cliff without also covering the crab arena and return passage. Europa's reception station and final approach sit clear of the surviving Weaver's territory. Deliberately engaged lords and already-launched attacks retain their normal rules.
- **Visual and contact fixes.** Corrected the reported Mapinguari waterline glare/black rectangles, its bank contact and takeoff continuity, and Charybdis's gate-pillar embedding. Core scenes and representative large predators were checked; the linked review records their scope.

## Amazon River

- More feeding groups and deep-water meals fill out previously sparse layers. Ordinary Rootback Colossus recovery now finds a reachable direction after difficult slope contact while respecting its movement budget.
- Six genuine Hugging Face plant communities form low growth, tall stands and bank vegetation. Moving fish can pass through and be partly hidden by the foliage. Thirteen solid giant-root formations add submerged arches, root plates and fallen-root shapes, with tested openings or adjacent routes.
- Plants move slowly with rooted, bounded sway. Density, near detail, food, combat and seed-run rules remain intact. The cross-river seed challenge and four-lord expedition introduced in [v0.11.35](release_v0_11_35.md) continue here.

[Amazon habitat and radar review](amazon_living_basin_20261202.md) · [HF foliage and physical-root review](amazon_hf_foliage_20261202.md).

## Regional detail

| Region   | What changes                                                                                                                                                                                        |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Atlantis | Worn stone, eroded grain and localized marine growth on masonry and static carved architecture. Ritual blue stone, bronze, quest cues and animated Poseidon retain their distinct appearance.       |
| Penglai  | Small fitted waterplant pockets around wet rocks and lotus approaches, plus HF rock and meadow textures across the six floating islands. Existing routes, trees and island contact geometry remain. |
| Europa   | Three small low-colony transition bands connect parts of the existing alien landscape. They preserve the research ship, reception, complete escort/interception routes and lord spaces.             |

Hawaii, Bermuda, Mariana and Odyssey retain their natural bare sand/rock where appropriate. The review adds targeted transitions rather than covering every biome in forest plants. [Environment details and source credits](eight_map_environment_20261203.md).

## Runtime work and limits

Bermuda keeps its existing light slots stable to avoid unnecessary first-use shader changes. Exact immutable-floor reuse, posed contact-query bounds and ordinary-body eligibility checks remove selected repeated work while preserving collision results and simulation frequency.

Amazon's static foliage transforms now avoid redundant scene propagation. Short matched desktop comparisons measure roughly **11–17% lower render-main-thread cost**, with only **1–5% lower whole-frame means**. Live scene state and draw totals vary, and each case has two windows per side. This is a targeted CPU improvement, not evidence of a large overall FPS gain, GPU acceleration or physical-phone/thermal performance. Plant density, detail, sway and ecology remain. [Measurements, rejected experiments and limits](runtime_optimization_20261203.md).

The [progression audit](eight_map_acceptance_20261202.md), [visual/contact review](eight_map_visual_collision_20261202.md) and [lord-distribution review](lord_distribution_20261202.md) retain their exact test and staging boundaries. Technical quest settlement and sampled routes were checked; eight unaided natural survival playthroughs and exhaustive visual coverage are not claimed.

## Verification snapshot

Before this release commit, the complete local test suite reports **3,405 passing tests, zero failures and one existing Bermuda lava TODO** (3,406 total). Formatting and the production build pass. The accepted environment/runtime source is preserved; only the four existing version-bearing files change for v0.11.36. The English README screenshot comes from the actual versioned game.

This is the pre-push verification record. Deployment status for the exact main commit is available in the [Pages workflow](https://github.com/stanatny/abyssal/actions/workflows/pages.yml). The release handoff separately checks the deployed CI artifact and native bilingual High/Smooth flows at the [official game](https://stanatny.github.io/abyssal/); candidate preview evidence does not establish production deployment by itself.
