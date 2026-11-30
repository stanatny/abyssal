# Europa research vessel: impact damage and worn interior

Status: completed uncommitted local review `503b69aac4df7b11` on 2026-11-28, following delivered candidate `b354914b6a4f2ec4`. The player finds the walls and cabinets too smooth and glossy for a crashed ship. This supersedes any assumption that the previous interior finish was visually accepted. Preserve the delivered HF pressure skin, bridge/analyzers, capsule/crew/bay, current gameplay, main, other worktrees, public services and archives. No new commit, push, version bump or formal release is authorized.

## Baseline and concrete production targets

A separate2,516-file turn-start snapshot contains1,664 runtime/script inputs,367 documents and485 tests. Source-before/source-after/copied bytes match, with no hardlinks. Snapshot SHA256 is`225ff293ac2baf2c4dd082b31207057658615863e0c67aa29fb07c86dff3b392`. The corresponding b354 preview and all earlier work remain available until this refinement passes its own checks.

The largest pristine surfaces are legacy authored parts: broad ceramic bulkhead covers and aligned cupboard doors. Their old shared materials use only weak diffuse variation, with ceramic metalness0.28/roughness0.7 and blue radiator metalness0.45/roughness0.5; the latter is also incorrectly used on bedding. The generated six-part pressure skin and older generated analyzer already have real source PBR and are not the same problem.

- Use dull chipped protective coatings, rough exposed dark metal, worn markings and restrained settled grime. Keep enough contrast to read panel layers under the unchanged normal lighting; do not hide defects through exposure/fog changes or uniform blackening.
- Give selected impact sites actual irregular thick covers: a broken ceramic panel at the laboratory/living boundary, additional varied wall impact sites, one laboratory locker drawer, one living cupboard and a hangar drawer. Less damaged surfaces retain light wear; avoid copying the same catastrophic crack onto every door.
- Expose continuous opaque backing through shallow cover fractures, with real cut edges and dents. Keep the original structural core and cabinet body. Do not make apparent deep passageways over intact collision volumes.
- Keep hinges/handles/supports attached and all replacement surfaces inside the old decorative envelopes. No loose debris enters the gallery or escape path. The existing wall cover-to-backing reveal is about0.235 local; cupboard fronts have about0.19–0.2 local before the solid body. These are shallow damage layers, not new enterable cavities.
- Give bedding a separate opaque nonmetallic rough fabric material, retaining its physical support/footprint and existing pads.

The current vessel is261,912 triangles/60 draw slots. Aim for fewer than10,000 added triangles and at most64 slots, with final counts and measured cost reviewed independently. The previous task's250k target exception does not grant unlimited new detail. Reuse static batch resources and shaders; no new lights, animation loop, map, hosted3D inference, audio, ecology, survival, combat, timer or input change is planned.

## Required verification

Compare actual b354 and new wall/cabinet close and ordinary-distance views at locked cameras, with exterior/bay-foot controls. Retain original atmosphere, all fixtures/NPCs and full materials. Check temporal stability, opaque backing and normal response, rather than relying on screenshots or roughness constants alone.

Preserve all443 world contacts and438 local solids exactly, all old routes and support feet, the two genuinely open ends, side breach, staggered main doors and high service loop. Run relevant geometry/material/lifecycle checks, normal full-body route casts and affected native adult/escort flows. Measure serialized populated High/Smooth samples at the new representative wall/cabinet views against this turn's b354 baseline. Verify build/source/artifact identity and public compiled admission, and deliver actual comparison images/video plus the corresponding playable URL.

Native staged growth, guardian state, supplies and observer cameras must be labelled separately from natural play. Desktop short windows do not prove physical-phone temperature or global engine resource convergence. Existing unrelated failures/limits and all prior work remain recorded.

## First prototype and revised surface approach

The first prototype records262,392 triangles/61 slots and passes its focused geometry/material checks, but actual matched pictures are not accepted: the broad parallel zigzag wall gaps resemble designed decoration, large painted areas remain too new and a cabinet dent exposes faceted triangle shading. A real living-cupboard handle loses9–13cm of contact after the dent. The first drift driver also records zero frames while paused, so that recording does not prove temporal stability. All first-prototype sources, frames, reports and the explicit drift failure remain retained.

The revision changes panel damage to a fine edge crack that widens into a local asymmetric peeled opening and ends above a retained lower mounting section. Cabinet cracks stay in a side band, clear of the centre and horizontal handle anchors. Actual front geometry is slope-bounded and uses compatible front-only normals; true cut/back faces receive dark steel vertex colors, with white coating fronts. A pair of short standoffs connects the living-cupboard handle to the actual dented plate, inside its prior visual envelope and without new contacts.

A new original flat diffuse/albedo coating adds broad irregular paint delamination, exposed primer/steel, abrasion and restrained residue. It is created with the built-in image generation tool, not a new HF reconstruction or an externally sourced photograph. The actual original is1254×1254; only square resizing and WebP encoding produce the1024×1024 runtime image(391,818bytes). Original PNG SHA256 is`39d4fa9b280ace9155a543e034c6905366f57efa63107246e89f6292bc0166bf`; runtime WebP is`cd268aaf118df9418b247b403433f9a6ec251ec869cc3422de63f7bb8d5ab7c6`. The full original prompt and tool distinction are in`europa_wreck_worn_coating_sources.json`, with the original/prompt retained in the task texture archive.

One private material-preparation owner supplies this map to the authored ceramic material. Deterministic per-part secondary UV crops stay inside the image, avoiding wrapped borders and identical whole-map repetition; original UVs remain available for manufactured edge wear. The original HF pressure skin/analyzer textures, factors and geometry remain unchanged. The new raster does not pretend to supply geometry, a normal map, reflectance map or baked scene illumination. Real mesh fractures, source normals, opaque backing and ordinary game lighting still determine those properties.

Prototype2 runtime is frozen at`e6b1db1cc603d24b0e2ca81567b7ccf6845825c45bef633644d02aeddba7bbd4`,1,667 production/script inputs. At that intermediate prototype stage, native rendering, final contacts/attachments and measured/public delivery were still pending. The final 503b results below supersede this provisional stage; the original report and its later parent-mesh scope correction remain preserved.

## Final geometry and attribute acceptance

The final runtime freeze is`503b69aac4df7b1153baa88508fde9eb3f5157825f4d7f5d10914fdb59034bfb`,1,667 production/script inputs. The complete ship root has262,566 triangles and61 draw slots:654 triangles and one slot above this turn's b354 baseline(about0.25% more triangles), within this refinement's own bounds. The added slot/material is the independent fabric. No earlier polygon exception is used to excuse extra scope.

All443 world contacts and438 local solids, root matrix, room/route/door/breach data and support feet match b354 exactly. Eleven protected HF/rescue source files remain byte-identical. The six actual merged damaged covers contain three166-triangle wall covers and three140-triangle cabinet covers; their positions/normals/bounds and white fronts/dark steel cut colors pass direct checks.2,550 actual FrontSide rays include81 visible crack/corner openings; all reach the original continuous opaque shallow backings. All six handle endpoints remain attached; the living pair is connected by actual merged standoff triangles.

A second integration check finds and fixes a shader-attribute omission in meshes outside the ship root: four terrain feet and nine debris meshes bypass batching but share the worn materials. Two real regression tests fail before the fix for missing color and missing paint UV1. The final common preparation supplies explicit neutral colors and valid coating crops to direct as well as batched meshes. All64 authored-role meshes and all16 painted meshes now have matching finite attribute counts; the existing13 direct meshes retain their original position/normal/primaryUV/index/matrix. The real1024 image binds channel1; the image is not substituted with a one-texel default. The new regressions pass and the complete affected set passes221 tests, not a new whole-game full regression.

The final offline audit is`integration_audit_final.json`/`.md`. Its bitmap stub establishes real file/structure binding only; browser decoding, appearance, temporal stability, playable flows and performance remain independently checked below. The full original coating prompt/tool/conversion details are recorded separately from the preceding HF reconstruction. Runtime image path is`src/assets/models/europa_wreck_worn_coating.webp`; the retained original is`.local/research_ship_damage_20261128/textures/worn_coating_original.png`.

## Actual appearance and temporal review

Ten final High views are compared with locked fresh b354 viewpoints: ordinary/oblique bulkheads, laboratory cabinet normal/close, living cupboard and fabric, retained outer pressure skin/bay supports, plus external terrain footplate and debris controls. The root integration owner and an independent scene reviewer inspect the final images. The paint delamination and shallow asymmetric impacts read at ordinary distance; cabinet surfaces now match the visibly worn adjacent HF analyzer, the handle is attached and bedding is matte. Original atmosphere, exposure, fog, characters and opaque world remain enabled. These are actual game images, not the generated coating reference.

Two final short paused observer drifts produce180 and177 actual High redraws and about0.423m maximum camera displacement each. Start/end image hashes differ while active game elapsed remains fixed. The material audit spans the whole parent ocean, including all64 authored-role meshes,16 paint meshes,4 terrain feet and9 debris meshes. The real coating is decoded at1024×1024 on channel1, with actual response bytes matching its source hash. Page/console/request errors are empty. The first prototype's zero-redraw recording remains excluded. These drifts establish only local surface stability during camera motion; they are not a gameplay or performance measurement.

## Physical routes, native controls and texture lifetime

The final ship/rescue geometry checks include15 actual capsule poses and21 route entries with no escaped physical vertices. Across the gallery, side breach, service loop, adult rescue and capsule escape,104 full-body proxy casts and126 bidirectional actual opaque-mesh centreline rays have no failures. These geometry checks remain distinct from runtime input.

A staged30m character then swims all34 gallery legs and8 side-breach legs in both directions with real resolved input. Each starts at one explicit origin; the subsequent setPosition log is empty. High materials, scenery and NPCs remain active. A separate controlled rescue run uses the real K activation, pause/freeze, nose-range K release, physical trail-following escort, actual capsule docking, no premature victory, staged final prerequisites and Home cleanup. The capsule arrives at100 integrity in this run. A real Void hunter enters pursuit but does not land a hit, so the preceding candidate's80-integrity/hit result is not relabelled as this run. Growth, guardian prerequisites, guidance and physiological supplies are staged; no unassisted whole-expedition success is claimed.

Two Europa→Hawaii→Europa cycles reconstruct one ship and HF skin with three crew each time and preserve all64 authored-role meshes,4 terrain feet and9 debris pieces. The new private1024/channel1 paint map receives exactly one disposal event on each departure and a new UUID on reconstruction. Page/console/request errors are empty and source hashes remain stable. This is targeted new-asset ownership evidence. It does not clear the earlier unrelated global cold-resource assertions or claim whole-engine convergence.

## Paired desktop cost

Eight serialized headed-Chrome windows compare this turn's exact b354 baseline with503b at the same wall/cabinet cameras in High and Smooth. Each has3s warmup and6s capture at1280×800/DPR1; a25m observer's station/physiology and Lumen prerequisite are controlled while ordinary ecology/AI and active clocks continue. No other benchmark, build, inference or encoding runs concurrently. All eight remain approximately60FPS, frame p95 is17.8–18.2ms and no window records a task over50ms. These short fixed-view desktop samples do not measure GPU time, natural transport pacing, phones, sustained power or temperature.

| View / quality   | b354 task seconds | Final task seconds |  Change |
| ---------------- | ----------------: | -----------------: | ------: |
| Wall / High      |          1.317084 |           1.387093 | +5.315% |
| Cabinet / High   |          1.309088 |           1.262806 | −3.535% |
| Wall / Smooth    |          1.341841 |           1.372704 | +2.300% |
| Cabinet / Smooth |          1.250595 |           1.245165 | −0.434% |

The wall view consistently adds one draw,654 triangles and one texture. Cabinet totals include ordinary live ecology and resource-warming differences, so those totals cannot establish globally equal resources or an optimization. This is an appearance improvement within the scoped cost budget, not a claim of faster rendering. Final/source baseline bytes remain stable and the benchmark Chrome closes.

## Corresponding preview and delivery

The stable build contains1,667 exact source/script inputs and1,026 artifacts, identified by`503b69aac4df7b1153baa88508fde9eb3f5157825f4d7f5d10914fdb59034bfb`. Its review URL is https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=503b69aac4df7b11. The existing restricted runtime service is reused; the previous b354 runtime is archived before atomic replacement with index last. Host-side public verification matches23 selected actual artifacts, including the compiled wreck/model chunks and new hashed coating image. Five private source/config paths are blocked, same-URL refresh passes and the separate Amazon public index remains byte-identical. This is host-side HTTPS verification, not another device/network test. Compiled native admission is checked separately.

The short comparison video uses fresh b354/final actual frames, two original-speed local observer drifts and a6-second real resolved gallery leg. Captions distinguish paused observation from controlled30m/input/heading/supplies. Wall and cabinet after-images are supplied unchanged. Full source overlay, original coating PNG/prompt/conversion, provenance, exact text/binary diffs, complete development indexes and final evidence reports are packaged for review. These artifacts are not a claim of unassisted natural play.

## Final compiled admission, scope and preservation

All seven compiled public groups pass: ordinary3m selection/start/dive/pause/resume/Home for Europa, Bermuda, Amazon and Odyssey, and390px menu/Guide layouts plus same-URL reload in English and Simplified Chinese. No development game interface is exposed; page, console, failed-request and HTTP-error arrays are empty. The real built coating returns HTTP200 with its exact391,818 bytes/hash, decodes to1024×1024 and binds the same Texture at channel1. Temporary functional-QA observers record decode/channel assignments without changing their values and are restored after the Europa check; this hooked functional observation is separate from the earlier unhooked performance windows. Cold loading includes genuine network waits and does not establish faster startup.

Formatting and build pass after the final documentation update. This turn changes ten files against the independent b354 snapshot: four existing files and six new files, with the other2,512 baseline files preserved. The current rescue checkout remains at691c92a; main remains e28d326/v0.11.33, the separate Amazon and Scylla checkouts retain their recorded heads and45/11 dirty entries, and no new commit, push or formal publication is performed. Only the task-owned private7216/7217 verification servers are stopped after QA; the existing public and Amazon services and all source/runtime/prototype archives remain available.

The review does not clear earlier unrelated resource-budget failures, measure physical-phone heat/power, establish long-session global resource convergence or demonstrate an unassisted whole expedition. No new gameplay, ecology, lord, hunger, rescue-clock or input tuning is included.
