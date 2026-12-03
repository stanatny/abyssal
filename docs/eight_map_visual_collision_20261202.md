# Eight-map visual and creature-wall review — 2026-12-02

This follows the [progression review](eight_map_acceptance_20261202.md). The additional request covers flicker, black rectangular occlusion and large actors becoming embedded in scenery. New changes remain an uncommitted review candidate; the accepted main release is still v0.11.35.

## Confirmed defects and corrections

- **Amazon / Mapinguari:** during water-to-bank travel, the root and feet could clear their own ground samples while the forehead and chest entered the rising bank. A 60-second posed-skin witness measured up to 33.86 m of forecore penetration. Full-body follow-up also found leg/tail penetration up to 11.64 m in the initial forecore-only correction. The bank transition now builds a bounded lower support envelope from its actual registered posed core, legs and tail and checks both the destination and current turning orientation. It anticipates the slope while retaining the original 5.4-second distance-parameterized crossing. HF source geometry, phase timings, damage and water-only counter rules are unchanged.
- **Odyssey / Charybdis:** its initial armored body could overlap a vortex-gate pillar, and pursuit did not use world-body navigation. It now waits 20 m farther behind the gate at the actual seabed-derived height, with full armor sections and an animation margin used for navigation. Shared swimming obstacle recovery remains active during pursuit. The annular mouth's real hit geometry stays open. Existing finite recovery meals, threat distances, gate access and attack parameters are retained.

## Runtime coverage

| Region   | Visual viewpoints and effects                                                            | Physical checks                                                                                 |
| -------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Hawaii   | Surface, nursery, reef and active random lords in High/Smooth                            | Actual lord cores plus megalodon and ichthyotitan movement/skin samples                         |
| Mariana  | Entrance, four sealed curtains and bottom treasure in High/Smooth                        | Four guardians, sampled large predators and their real terrain/static bodies                    |
| Atlantis | Temple, archive, treasure, gate and underways in High/Smooth; narrow viewport            | All three guardian instances, constrained approaches and sampled large predators                |
| Penglai  | Surface, monastery, ward, Bixi and four guardians in High/Smooth; narrow viewport        | Flying/swimming guardian body samples, extended White Tiger pursuit and sampled large predators |
| Bermuda  | Storm surface, wreck, cave mouth, four guardians and active titan effects in High/Smooth | Actual guardian skins and ordinary large predators against nearby scenery                       |
| Europa   | Ice, wreck gallery, capsule and three guardians in High/Smooth                           | Actual guardian skins and ordinary large creatures; native capsule departure effects            |
| Amazon   | Floodplain, underwater, bank, branch and all four guardian attack phases in High/Smooth  | Complete repeated Mapinguari climbs plus actual guardian core/terrain samples                   |
| Odyssey  | Four guardian attacks and gate surroundings in High/Smooth                               | Actual guardian skin samples; repeated Charybdis gate pursuit/turns                             |

The sampled core scenes did not reproduce propagating black/white rectangles or a WebGL/page error. Dynamic frames, paired quality captures and visual inspection are used together: a pixel threshold alone cannot distinguish a valid silhouette, dark cave or foreground limb from a rendering defect.

Penglai also produced two initial Kui lower-edge vertex contacts with a slope (one vertex each, up to 1.92 m), followed by normal continued movement; the sampled torso was not trapped. A White Tiger rear paw touched its landmark plinth. Three 60-second holds showed 335–414 m of travel per run, repeated attack cycles and renewed pursuit after the target moved. The sampled head/torso stayed clear, so this is treated as foot support rather than a trapped guardian; no navigation change was made for it.

## Validation and evidence

Final validation: **3,274 tests pass, zero fail**, with the existing **one Bermuda direct-lava coverage TODO** (3,275 total), on the final frozen source. Production build, repository-wide formatting and independent review pass. The affected Mapinguari suite passes all 16 checks. At 20/30/60 Hz its two climbs each include all 10,152 registered body vertices, sole support, the first half-second after bank landing, unchanged movement limits and a separate exact-start continuity assertion. These runs inspect about 3.64 million real posed points, with zero measured terrain penetration. Original real attacks, three-hit defeat and foot contacts remain valid.

Final Mapinguari High/Smooth native observations last 62.209/61.976 seconds of active game time and cover water, bank, branch, repeated transitions and all four combat phases. Page/console/GL/context-loss errors are zero. Charybdis receives final 20 m-position native High/Smooth combat witnesses. Other regional evidence includes 1,227 frame samples across 22 Hawaii/Mariana scenes, 192 Atlantis/Penglai temporal/paired/narrow screenshots and 5,502 rendered frames across 28 Bermuda/Europa follow-camera scenes. These different methods are not added into a universal coverage score. Scylla's supplementary Smooth sample shows continued navigation under occlusion rather than a complete attack cycle; High separately covers its full attack/recovery.

The once-per-climb support preparation costs approximately 10–12 ms in the independent Node witness; steady climb update averages 0.469 ms. No new per-frame full-skin scan was introduced. This is a scoped CPU observation, not an FPS or phone-performance claim.

The source-matched final candidate is `ae19a4395dae654f` with 1,021 verified installed artifacts. Five public entry/JavaScript resource hashes match the build, and eight public Amazon/Odyssey bilingual High/Smooth start, dive, pause, resume and home flows pass with no resource/page errors. The previous runtime is archived. Earlier forecore-only/intermediate candidates are retained as rejected partial evidence, not final acceptance.

Preview: https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=ae19a4395dae654f

Ignored evidence lives under `.local/qa/eight_map_visual_collision_20261202/`, with separate region-pair receipts, original before captures, real posed-skin witnesses, final regression logs, independent review and source/artifact identities. The Charybdis regression checks its actual animated armored core against the real gate pillars for 60 seconds at both 30/60 Hz while retaining movement and attack/recovery assertions.

## Scope boundaries

These are native desktop browser checks with staged legal viewpoints/body sizes and observation protection. Encounter AI, attacks, animation, materials and the original render pipeline run normally. Some captures use an observer camera, alongside ordinary follow-camera captures. The tests are not eight unaided survival playthroughs, exhaustive actor trajectories, physical-phone GPU/thermal acceptance or a performance benchmark.

NPCs are identified by species **and** population index because indices repeat across species. Earlier mis-targeted or missing ordinary-actor QA rows are retained as rejected driver evidence and excluded from acceptance. Decorative limb contact is reviewed separately from torso embedding. Existing known Bermuda direct-lava coverage TODO remains separate from this review.
