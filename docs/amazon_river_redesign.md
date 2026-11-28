# Amazon river redesign — 2026-11-23

## Production brief

Status: implemented local preview candidate from published v0.11.32 / `48355ee`. The player requests a larger, deeper, winding and dangerous rainforest river, with room for the three lords and no reduction in fish density. This is implementation and preview authorization, without a new commit, push or version bump. Preserve the Bermuda release, existing preview processes and runtime archives.

The defining experience is a legible, food-rich water-lily nursery opening into braided channels, flooded buttress roots and sediment-laden bends. Narrower side routes reconnect through four cross-cuts and two oxbows; a winding under-island route retains actual forest roofs. Descend gradually to three separated, wide-bottom lord basins rather than dropping into narrow Gaussian pits. Dark tannin backwaters and turbid suspended-silt pockets provide concealment, with visible nearby bank geometry and readable warning effects. The river is a fantasy adaptation: its enormous animals, marine playable characters and unusually deep water are not a claim about the real Amazon.

### Scale and measurable acceptance

| Measure                  | Published baseline                             | Candidate target                                                                          |
| ------------------------ | ---------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Horizontal bounds        | X −450…450, Z −1350…140                        | X −720…720, Z −2350…140                                                                   |
| Bounding footprint       | 1.341 km²                                      | 3.5856 km², 2.674× baseline                                                               |
| Configured depth ceiling | 550 world units                                | 900 world units                                                                           |
| Measured lowest bed      | about 443 m on a 10 m grid                     | approximately 790 m in the deepest broad basin                                            |
| Wet area                 | about 0.977 km² on the same grid               | measured after terrain completion; density uses this denominator                          |
| Ordinary inventory       | 409, plus one unique rare                      | target around 1,100 ordinary residents; final legal density must equal or exceed baseline |
| Safe nursery             | 170 residents in the protected initial habitat | same original stock, homes and protection                                                 |
| Lord territories         | radii 78 / 88 / 93 m                           | radii 170 / 180 / 185 m in actual wide-bottom basins                                      |

World depth and horizontal units follow the existing game convention; the HUD depth remains four times world depth. Adult routes must accommodate all four supported 30 m playable bodies with real terrain, forest caps and final prop contacts. Preserve the existing 25 m attack gate, three separated hits, three persistent lords plus 30 m completion, shared nutrition, hunger, skills and survival clocks. No marine fleets or human activity are introduced.

### Shared layout contract

`amazon_config.js` owns `AMAZON_LAYOUT`, `AMAZON_LORD_SITES`, the two major `amazonChannels()` profiles, all navigable `amazonWaterways()`, the surface and lowest-floor samplers, and island boundaries/ceilings. Four crossings lie at Z −370 / −970 / −1570 / −2200. Western and eastern oxbows center around Z −1040 / −1680. Thunderbarbel occupies the central root vault around Z −900; Yacumama the western pool around −1500; Rootjaw the eastern basin around −2050. Their broad bottoms and long gradual approaches must clear posed animals and ordinary player approaches rather than merely increasing metadata radii.

Regional foliage, rewards, hazards, rare homes, radar paths, fog and ecology consume these coordinates. Land-placement height is distinct from the underwater lowest-floor sampler. Banks extend to the actual expanded bed; rendered floors, roofs, cross-cuts and their colliders must agree. Existing accepted HF animals, roots, timber, canopy trees, palms, flowers and water-lilies remain the art reference and source assets. Reuse the accepted Amazon exploration/chase/lord score; this task does not replace audio or creature anatomy.

### Ownership and integration

The root agent owns integration, project records, shared callers, localization, region presentation, rare/hazard placements, native browser and preview/build processes. Same-model child agents use explicitly disjoint files in `feat/amazon-river-redesign`; they return unstaged diffs and evidence. No child stages, commits, pushes or changes services.

- Terrain: `amazon_config.js`, `amazon_ocean.js`, `amazon_island.js`, new terrain-specific tests.
- Ecology: `amazon_species.js`, `amazon_lords.js`, new `amazon_ecology.js` and focused ecology tests.
- Scene: `amazon_forest.js`, `amazon_canopy.js`, `amazon_waterlilies.js`, `amazon_surface_wood.js`, `amazon_water_surface.js`, `amazon_riverbed.js`, `amazon_arboreal.js`, new `amazon_atmosphere.js` and focused scene tests.
- Root: all integration files outside those assignments; any discovered shared requirement is reported before editing.

### Verification and cost

The immutable baseline is `48355ee`; ignored task evidence is under `.local/amazon_redesign_20261123/`. Before-candidate captures use the same Chrome, low graphics, viewport and native selected region, with staged scene placements explicitly labelled. The baseline contains 2,162 static contacts, 13 floating contacts, 1,524 canopy trees and 230 water-lilies. These are comparison evidence, not required universal counts.

Required candidate evidence: matching terrain/solid and continuous adult routes; legal actual population, school formations, all 20 ordinary kinds and unique rare; food coverage through 3/6/10/16/25/30 m stages and all lord outskirts; actual feeding/normal replenishment and threat contact; genuine lord movement/attacks without body penetration or stalled recovery; nursery, side-route and deep-basin views; English/Chinese desktop and narrow selection/Guide/HUD; pause/restart/map-switch cleanup; focused tests, formatting and build; exact-source restricted public preview plus native public start/movement/pause/refresh. Measure a populated running scene and compare render/resource costs. A short staged run is not a natural full expedition or proof of physical-phone temperature, battery or sustained frame rate.

## Reference basis

The terrain language takes inspiration from the [Juruá's sinuous meanders and oxbows](https://science.nasa.gov/earth/earth-observatory/the-many-meanders-of-the-jurua-145819/) and [seasonally flooded forests around Manaus](https://science.nasa.gov/earth/earth-observatory/flooding-near-manaus-brazil-39359/). The [Amazon Waters flooded-forest overview](https://en.aguasamazonicas.org/wetlands/wetlands-types/flooded-forests) distinguishes whitewater várzea from blackwater floodplains. These inform environmental variation; the designed depth, guardians, routes and biological scale remain game adaptations.

## Verification record

The candidate is implemented and its compiled public entry is verified. Player review of the new atmosphere/difficulty remains open; this is not a new main release.

### Integrated result

- Footprint is 3.5856 km², 2.674 times the published bounding area. A matching 10 m endpoint grid measures 2,418,900 m² of wet area versus 976,500 m² before, and a maximum bed depth of 793.67 versus about 443.37 world units. This is a fantasy depth convention; displayed depth remains four times world depth.
- There are 1,129 ordinary residents across the same 20 kinds and one unique rare. The original 170 nursery residents and their homes remain unchanged. Inventory per sampled wet area is about 11% higher. Five successive outer-river sections hold 163 / 180 / 190 / 270 / 156 residents. Oxbows, the central under-island route and each lord's outskirts have ordinary food rather than decorative-only schools.
- Lord radii are 170 / 180 / 185 m, with broad bottoms, long approach slopes and separate geographical homes. Combat damage, speeds, warnings, recovery, eligibility, health and rewards retain their independent published baseline. Three controlled 40-second encounter runs complete real hunt/windup/attack/recovery cycles; sampled actual HF skin clears bed, roofs and final static props. They are not natural player victories.
- The final scene includes dense accepted canopy assets throughout the extended river, 408 lilies distributed across six longitudinal sections, 28 floating logs, 98 fitted bed logs, 44 tall drowned timber forms and hanging/buttress root galleries. The accepted HF source meshes and textures are byte-identical to the baseline. Spatial blackwater, silt and canopy shade use the existing frame loop and light pool; close prey and attack warnings retain a readable silhouette.

### Defects found during integration

The initial channel morph mixed heights from two different centerlines, creating a shallow obstruction. It now evaluates the shared morphed route consistently; 10,860 nursery grid points remain exactly unchanged. A southern lake transition that cut through the fourth forest cap is delayed until south of that crossing. Main, branch, central and all four crossing routes pass continuous multi-sphere movement in both directions with the final contacts and the actual whole-body terrain support margin.

The first visual slice left mid-water too empty. Accepted HF drowned timber is now floor-supported along selected banks and oxbows, with full matching contact envelopes. Geometry inspection also exposed a legacy axis-only log-fit defect: side vertices could penetrate a steep bank by 14.4 m in the candidate (9.2 m in the published baseline). Fitting now checks the complete transformed HF surface, limits natural embedding to 0.85 times instance scale, rejects floating placement and searches bounded alternatives. Final maximum burial is 1.083 m, normalized maximum 0.8492; all 98 trunks rest on the bed. A 20 m downward mutation must fail the support test. The conservative visible-width contacts are retained, and fitting yields during asynchronous construction.

### Checks actually completed

- The 16-file Amazon/HF/ecology regression group passes 96/96. The integrated terrain/region/presentation batch passes 52/52; shared rare, hazard, objective, minimap and localization regressions pass 67/67. These batches overlap and are not added into a unique-test total. Formatting and the production build pass.
- Legacy route, count and scenery expectations now describe the authored expanded map. All full-skin/attachment, terrain-ray, physical route, normal/UV, lifecycle and cancellation assertions remain. Float32 instance matrix positions compare with the exact representable value. Six uninvolved region registries retain their complete independent pre-density records; Amazon is now covered by its own frozen 20-kind rule/nursery baseline and new expansion checks rather than the superseded pre-Bermuda Amazon layout.
- In headed Chrome, all four registered 30 m characters complete separately started outward and return native-keyboard journeys across a real root-vault crossing and perform an endpoint turn. No per-frame position, facing, food or vital corrections are used; each direction begins a fresh round with one staged adult placement and damage protection. Every leg ends alive with health 100 and hunger above 42, and pause freezes active clocks. This is geometry/control acceptance, not an unassisted growth run or a food-free continuous round trip.
- A live outer-river Pacu school at Z about −767.5 is approached and consumed through native movement. Hunger rises from 35 to 57.16 with the normal 22.95-nutrition meal; after the ordinary 18-second timer it replenishes at the same school, in a legal position with total stock 1,130 unchanged. Pause freezes its replenishment timer. Only the initial approach and damage protection are staged; prey movement, capture, rewards and replenishment are ordinary runtime behavior.
- Populated desktop and 390 px scene views, bilingual home/HUD text and the exact compiled public home, Amazon choice, start/dive, pause/resume, return-home and same-URL refresh pass without page, console or request errors. The public build exposes no development interface. Eleven sampled public resources match the recorded build byte-for-byte; five private paths return 404. All 1,003 current build artifacts match the installed restricted runtime. The preceding runtime and hashed dependencies are preserved; preview/tunnel processes are unchanged.

### Measured cost and limits

Short, serial headed Chrome samples on the host Apple M6, 1440×900, compare the same active nursery with 410 versus 1,130 live residents. Low and High both show about 16.7 ms median and 18 ms p95 frame intervals in this host sample. This refresh-capped result does not imply unchanged cost: over 4.5 seconds, sampled main-thread task time rises from about 1.16–1.17 to 2.86–2.89 seconds, with more scene objects and a larger resident inventory. No lower power or temperature claim is made.

The initial headless continuous adult round trip exhausted food; it is retained as a failed, confounded fixture, not counted as route or survival acceptance. The final headed tests use separately started directions and ordinary hunger. Natural whole-round pacing, winning all three fights, every possible off-route journey, sustained heat and physical-phone performance remain unverified. The expanded world intentionally increases CPU work. Cold public startup in this host callback takes about 65 seconds; a same-URL refresh takes about 10 seconds and uses the registered runtime cache. These are network/host samples, not user-network guarantees.

Evidence: `baseline_native/`, `terrain_audit/`, `ecology_audit/`, `scene_audit/`, `final_scene_native/`, `native_routes_one_way/`, `native_food/`, `headed_profile/`, `headed_profile_high/`, `public_browser/`, `public_verify_report.json`, source/artifact fingerprints and logs under the ignored task evidence directory. `amazon_layout_comparison.png` is a same-scale terrain diagram; it is explicitly not an in-game camera view. Runtime captures use the ordinary scene with the stated controlled initial placements. No commit, push or version bump has been performed.

## Requested preview video — 2026-11-24

The requested visual tour is a 65.16-second silent H.264 MP4: four seconds of the labelled, same-scale terrain diagram, then six original-speed game sections covering the outer river, oxbow, under-island crossing approach and all three lord habitats. Chinese chapter captions sit below the unchanged HUD. Each section uses one staged initial position/size and damage protection; real keyboard movement, ordinary AI, capture and encounter phases continue. This is an edited visual guide rather than a natural complete expedition or victory. The unchanged nursery recording is retained in raw evidence and omitted from the final edit.

The final recording reports no page/console errors or product-source changes. All selected scenes retain 1,130 live residents; normal capture occurs during the oxbow section. Full MP4 decoding, source/artifact identity, exact current public entry and the cover are checked. The task-owned recording browser and QA server are closed; the existing public preview and rollback archives remain. Evidence is in the ignored `video_tour/` subdirectory: `report.json`, `encode_owned_receipt.json`, `review_receipt.json`, raw recording, final movie and cover.
