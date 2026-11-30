# Guide landmark symbols and Giant Squid passive — 2026-11-30

The player requested a local checkpoint before refining all wonder identifiers and merging the Squid's flexible-turning and arm-capture advantages into one passive description. Checkpoint `de620a9` stores the preceding accepted Europa rescue/art/ship/skin and Sprint work. The following presentation changes live uncommitted on `feat/guide-landmark-symbols-20261130`; they do not authorize a push or release.

## Distinct shapes in the actual Guide

The old Guide intentionally rendered all hazard records through its static reward-style preview; this was not a failed creature-model load. Three Bermuda caves shared the same arch glyph, eight hazards shared a heat glyph, and Mariana reused diamond/down-arrow symbols. The sidebar used identical dots. Twelve hazard records also had no `effect`, leaving an empty preview caption.

A static SVG registry now covers all **30 hazard/wonder records**, across all eight regions and 37 region memberships. The same silhouette appears in the list and detail preview. Cave claws, sponge crowns, fossil ribs, opposed current arrows, torn sailing masts, raised derricks, crystals, pressure plates and other subject features provide identity independently of color. The existing archive palette, selection background, names and keyboard/touch controls remain.

The registry is keyed by **record ID**, so the Atlantis key/chest and mural path remain distinct despite sharing a model kind. SVG instances contain no DOM IDs, gradients or linked definitions, and decorative paths cannot take focus or intercept the row button. Hazard accessibility labels describe wonders/dangers rather than rewards. Preview captions fall back from `effect` to `ability` or the existing role. Repeated selection and returning from a model/reward/empty search reuse the real markup cache correctly instead of clearing a cached icon.

| Guide record                              | Stable record ID        | Recognizable shape                                                                                |
| ----------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------- |
| Cloudsea Squall                           | aetherwind_corridor     | Three long wind ribbons with a wedge-shaped leading edge; no cloud or lightning                   |
| Conch Key & Temple Chest                  | atlantis_key_chest      | Conch key above an open-lid chest; keyhole is the negative-space focus                            |
| Mural path                                | atlantis_mural_path     | Three upright engraved tablets connected by a dotted stepping route; not a key/chest              |
| The Flying Dutchman                       | bermuda_ghost           | Torn three-mast sail silhouette and low skull cabin light                                         |
| Offshore platform                         | bermuda_rig             | Four raised legs, a deck and triangular derrick                                                   |
| Waterspout                                | bermuda_spout           | Tapered helical funnel joining a cloud cap to a foam ring                                         |
| The lost ocean liner                      | bermuda_wreck           | Canted four-funnel hull with a clearly broken side opening                                        |
| Brine Fracture                            | brine_fracture          | Two angular salt spires split by a horizontal mist jet                                            |
| Cavern Blowhole                           | cavern_blowhole         | Shell-edged round rock aperture with an upward jet and one tide arc                               |
| Drifting Thunderstorm                     | celestial_thundercloud  | Broad storm cloud, zigzag bolt and short rain strokes                                             |
| Deep thermal surges                       | deep_thermal_vents      | Low chimney stack and three rising heat plumes                                                    |
| Chemical-Energy Habitat                   | europa_chemical_habitat | Layered mineral chimneys with a soft dot plume; no hazardous burst rays                           |
| Crew rescue                               | europa_crew_rescue      | Distinct capsule hull with a rescue cross and short dotted evacuation trail                       |
| Salt-Mineral Clusters                     | europa_mineral_crystals | Three unequal angular mineral prisms rooted in rock                                               |
| Crashed Research Lander                   | europa_research_wreck   | Low research hull with open bay, offset antenna and a damaged support                             |
| Deep Fossil Passage                       | fossil_passage          | Paired segmented ribs over a central spine/path; open at both ends                                |
| Titan Slumber Lair                        | kaiju_lair              | Heavy jagged cave mouth, three claw marks and a small protected gem                               |
| Luminous Sponge Grotto                    | luminous_grotto         | Asymmetric open tunnel with porous sponge crowns and two small sparkles                           |
| Four canyons, murals & strange landscapes | mariana_realms          | Four offset rock ledges with separate mural markings                                              |
| The deepest refuge                        | mariana_refuge          | Clustered gabled/domed houses under one warm star; no danger or reward pickup cue                 |
| Ocean survey & cliff habitats             | mariana_survey          | Research vessel or instrument buoy next to a striated cliff section                               |
| Layered hunger & giant hunters            | mariana_survival        | Depth scale beside a simple empty-stomach/food gauge; informational card                          |
| Guardians & pressure seals                | mariana_thresholds      | Four descending steps with one barred pressure membrane; downward direction clear                 |
| Conch Waterlock                           | ruin_waterlock          | Small stone gate with a spoked control wheel and directed outlet                                  |
| Silt Gas Pocket                           | silt_gas_pocket         | Low muddy crater, rising unequal bubbles and irregular sediment skirt                             |
| Submerged Resonance Stone                 | submerged_resonance     | One submerged standing stone with concentric lateral resonance arcs                               |
| Ocean current lanes                       | surface_ocean_currents  | Two distinct flowing lanes with opposite arrowheads; separate from the collectible boost chevrons |
| Trench Pressure Fault                     | trench_pressure_fault   | Two offset layered rock faces and inward compression arrows                                       |
| Volcanic Fissure                          | volcanic_fissure        | Jagged split in rock with a small flame tongue and outward heat rays                              |
| Wreck Pressure Seam                       | wreck_pressure_seam     | Split riveted hull plate with a directed bubble stream                                            |

Only the Guide's static identifiers and associated layout change. Real collectible rewards retain their original orb/glyph, effects and world labels. Mini-map task dots, current-route arrows, crew-escort markers and all world models retain their existing operational meaning. No render loop, WebGL model, gameplay state or animation is added by the SVG identifiers. Unknown future identifiers keep their existing text-symbol fallback while the actual-catalog coverage check flags missing mappings during development.

## One truthful Squid passive description

The existing passive ID `agility` and name remain. The shared description now combines flexible non-sprinting horizontal/vertical turns with contact capture at the leading end and trailing arms, including smaller edible creatures approaching from the sides or rear. It preserves sprint turning and released-direction steering facts and explicitly retains obstacle occlusion.

The menu ability detail and Guide skill card consume that one localized data source. English and Simplified Chinese are synchronized. This describes the existing two capture regions; it does not add body-wide damage, automatic retaliation, a new attack input, eligibility exceptions or damage through cover. Creature geometry, motion, movement values, ordinary prey size rules, armor and lord counter/eye requirements are unchanged.

## Verification

Final candidate **`28bcd5aa4e50190e`** is source-bound to **1,674 runtime/script inputs and 1,026 built artifacts**. The build is stable against the source manifest. Forty relevant checks pass: 11 new registry/actual-catalog checks, 15 existing Guide/creature-skill checks and 14 character/localization checks. Formatting and whitespace checks pass. A separate read-only execution of the actual selection/no-result paths with the real markup cache passes 12 bilingual transition groups; this is execution evidence rather than browser visual acceptance.

Actual compiled-browser review on the first `2857c46e79ca62b8` candidate covered all 30 identifiers in English and Simplified Chinese at 1440×900 and true 390×667 CSS/coarse viewports, dark-theme samples, search/reselection, region changes, ordinary rewards and creature/human preview recovery. Every actual rendered icon was visually reviewed, including the cave, pressure/thermal, ship and current pairs. The 30-icon contact sheets are real Guide preview crops from that candidate, not a separate SVG fixture. An additional readability pass used real wheel/touch scrolling, final-sentence Range geometry and hit tests; both menu and Guide paragraphs and the expedition action remain reachable in both languages.

Review of the complete desktop interface then caught a real English-only layout fault: the older language-specific rule allocated only 5px to the new 28px list marker. The final candidate raises the landmark grid selector's specificity. Its independent five-group compiled-browser follow-up verifies 10px separation between actual marker and text rectangles, complete English/Chinese desktop and 390px layouts, reward/model/reselect/no-result round trips, and an 844×390 landscape sample. All icon registry paths, bilingual passive data and other runtime inputs are hash-identical to the first candidate; only this CSS selector changes. Rejected driver evidence for an incorrectly positioned readability scroll and the pre-fix list screenshots are preserved as historical QA evidence.

**[Play the verified local candidate](https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=28bcd5aa4e50190e)**. Existing preview services are reused. The preceding runtime is archived before an atomic index-last update; all 1,026 installed artifact hashes match the accepted build. Eighteen sampled public HTTPS files match byte-for-byte, private source/configuration paths remain blocked, a harmless same-URL update/refresh succeeds, and the separate Amazon preview index remains unchanged. A 5-group actual compiled-public browser admission confirms the affected Guide and Squid flows, including 390px revisit/refresh. A nominal 320×568 capture retained an actual 390px CSS viewport, so it is explicitly excluded from true 320px layout acceptance. This is host-side access through the public URL, not another physical device or the player's network.

The first fresh public-mobile readiness check exceeded its 90-second wait without preserving a loader/network snapshot, so its cause remains unknown. A separate 35-second observation stopped while the sequential seven-layer prefetch was still advancing. A final phase-aware run reached ready at 39.292 seconds; the entry request started only at 38.566 seconds and received its service-worker response about 0.703 seconds later. Same-context refresh reached ready in 1.802 seconds. These are individual browser-emulation observations, not a startup-speed improvement or a physical-phone benchmark. The startup/cache sources are byte-identical to the checkpoint; rejected and incomplete observations remain preserved.

Evidence names are `candidate_2857_native/report.json`, `readability_2857_2/report.json`, `candidate_28bc_scoped/report.json`, `public_28bc/report.json`, `public_bytes.json` and `preservation_size_audit.json`. The complete source/diff/document review bundle includes matching actual screenshots. Sampled canvas/marker lifecycle counts do not replace a whole-game resource profile. There is no new whole-project regression, natural expedition, physical-phone, sustained-performance or thermal claim for this presentation-only change.

## Checkpoint and preservation

The checkpoint preceded these edits, as requested. Main remains `e28d326` / v0.11.33; no push, version bump or formal deployment is performed. All earlier assets, populations, physics, combat, quest clocks, other worktrees, preview archives and failed test evidence remain. See [the local checkpoint record](europa_rescue_checkpoint_20261130.md) and the earlier implementation reviews for their own original acceptance scopes.
