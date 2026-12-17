# HF benthic cover and habitat correction — 2026-12-15

The user rejected the procedural fronds delivered in the preceding cover preview. The HF floor textures were genuine generated images, but those added fronds were locally constructed geometry. Their angular appearance and green foliage on deep beds did not meet the requested visual or habitat standard. Previous test/performance receipts remain technical evidence; they do not establish user visual acceptance.

This correction replaces the added layer with derivatives of four existing, previously generated Microsoft TRELLIS.2 assets. It does not claim new inference. Each original GLB hash is checked against its accepted packed source. `src/assets/models/seabed_cover_hf_sources.json` records source hashes, original seeds, reduction methods, derived buffers and atlas hashes. The provider job count for this correction is zero.

## Actual surfaces and bounded adaptation

| Form                  | Existing HF source     | Near / far triangles |
| --------------------- | ---------------------- | -------------------: |
| Open tube sponge      | Accepted reef sponge   |          1,000 / 600 |
| Branching fan         | Accepted reef fan      |          3,800 / 782 |
| Fictional siphon cups | Accepted Europa siphon |          2,616 / 468 |
| Low irregular stone   | Accepted Bermuda rock  |             460 / 80 |

Textured near meshes retain the original source surfaces, valid normals and UV seams. Far meshes have their own compact buffers, recomputed normals and source-derived linear vertex colors; their materials never sample the near atlas. Lower far targets were rejected after cup interiors flattened and branches became triangular struts. The retained LODs preserve meaningful volume and branching.

Four original albedos share one opaque 1,024² near atlas with eight-pixel extruded gutters and inset UVs. The atlas is 336,346 bytes; decoded RGBA plus mipmaps is approximately 5.33 MiB. Packed near/far buffers total 301,789 bytes; decoded runtime geometry attributes and indices total 378,511 bytes before instance buffers. These are additional costs, not zero-cost decoration. Immutable geometry and the atlas are reference counted across maps; camera-dependent materials and instance state remain owner-specific. Source-color fallback, late image decoding, retry and disposal remain bounded.

## Depth and landform rules

The HUD reports `max(0, -worldY * 4)`, which differs from physical world-unit height below the water surface. Habitat selection uses the final world Y and the game's displayed depth so a visibly kilometre-deep shelf cannot be treated as a shallow meadow. Europa's expanded layout is converted before testing its habitats.

No photosynthetic ground cover is introduced by this added layer. Existing nursery and shallow-water plants remain outside this correction. Generic Earth sponge/fan forms are used only in conservative 100–4,000 HUD-metre art bands; this is a game-art rule, not a universal physiological limit. Flat sediment stays debris-dominated, with sparse low sponge forms. Moderate 8–40° slopes act as an exposed-rock proxy for denser filter-animal placement; exact paving, registered solids and whole-root support are checked separately. This proxy is not a geological species map.

Bermuda and deeper Penglai rocky candidates can use branching fans. The hadal Mariana basin receives the new stone/sediment layer rather than a generic coral garden. Europa receives no Earth forms: fictional siphons are limited to 30 world metres horizontally and 60 vertically from sixteen existing vent roots. The slope allowance there follows the engine's 1.35 gradient limit so real steep vent terrain can actually support fitted colonies; Earth rules remain unchanged.

The ecological distinction follows [Smithsonian seagrass observations](https://ocean.si.edu/ocean-life/plants-algae/seagrass-and-seagrass-beds), [NOAA deep-sea coral habitat](https://www.fisheries.noaa.gov/national/habitat-conservation/deep-sea-coral-habitat), and [NASA's Europa habitability explanation](https://science.nasa.gov/mission/europa-clipper/why-europa-ingredients-for-life/). Europa life remains explicitly fictional.

## Runtime and contact

The preceding exact floor fitting, nursery/reservation guards and temporary static-collider broad phase remain. Both LODs' basal support vertices are fitted once against the same final floor. Stone exposure stays within 0.24 metres; organisms remain roughly metre-scale or smaller. No collider, food, concealment, population, AI, light, sound or gameplay clock is added.

The existing regional loop updates the cached selection only after an eight-metre view/depth-cell change or quality change. Submitted cover is bounded by 52,000 triangles in High and 26,500 in Smooth. One organism family plus stones uses three batches; sponge/fan mixtures plus stones use five. Nearby detail receives a global triangle budget, with genuine far geometry remaining visible when the near budget is exhausted.

An ordered-dither LOD trial produced checkerboard artifacts in this FXAA pipeline and was rejected in actual scene inspection. The retained implementation uses opaque near/far selection with 20/28-metre hysteresis (14/20 in Smooth), plus a gradual outer-range scale-down. It has no Bayer/discard pattern or blended overlapping cards. Existing actual terrain, structural supports, ecology, encounters and accepted Amazon content are preserved.

## Verification status

The source snapshot contains 1,837 runtime/script inputs (`1769bd9a5cf0a817bdbf8042c916d9bf5385c9cbea2c73dee0bfd8d3bc35a624`). All **164 focused tests**, task formatting and production build pass. Tests include genuine HF buffers/UVs/volume, source-color far materials, shared-atlas cancellation and retirement, actual Europa vent terrain with complete near/far basal contact, opaque hysteresis and fixed triangle budgets, stationary cache behavior, and the protected regional terrain/landmark/contact contracts.

The final source-matched gallery contains 23 actual-game captures across all seven regions, including seven native follow views, a stone-only Mariana hadal control and positive siphons at actual Europa vents. Near materials share one prepared atlas; far meshes remain untextured. The largest submitted cover in this gallery is 46,680 triangles. Intermediate Bayer images remain archived separately and are not delivery evidence.

The corrected performance sweep contains 27 cases, including Amazon controls, and 25 paired views with 60 adjacent alternating AB/BA pairs each. Both the old deposits module and its old kit are routed from the delivered procedural baseline, and both cover components receive identical camera and quality updates before sampling. Eighteen views have populated cover in both variants; deliberate nursery and land exclusions remain empty. An earlier sweep omitted the old component's view update and is archived as rejected, with all its timings excluded.

Across the valid 1,500 adjacent pairs, HF minus baseline completed-render median differences range from −0.1 to +0.1 ms; differences between the two variants' p95 values range from −0.4 to +0.2 ms. Within-pair median differences round to 0.0 ms; within-pair p95 differences range from +0.1 to +0.7 ms. This bounded desktop `gl.finish()` wall-time comparison is neither natural full-round pacing nor physical-phone FPS/heat/power acceptance. Render counters remain constant within each sample set. Source identity is unchanged, and browser/request errors are empty. The sweep submits 0–45,880 cover triangles; all effective High/Smooth budgets pass.

Seven lifecycle transitions detach the previous cover and retire owner-specific materials and instance buffers. Shared geometry stays alive while another owner needs it and retires after the final Odyssey-to-Amazon transition. A separate 390×667 Smooth native-touch check uses the normal HUD/follow camera and no QA render wrappers: the staged Hawaii character travels 15.73 metres and the Bermuda character 11.37 metres, with no browser or HTTP errors. Staged spawn/invulnerability and the obstructed Bermuda camera limit that footage; the delivered 2.72-second Hawaii excerpt preserves the actual movement timing and excludes loading and that obstructed section.

Local evidence is retained under `.local/seabed_hf_cover_20261215/`: `source_snapshot.json`, `focused_tests.log`, `format.log`, `build.log`, `art_slice/gallery_final.json`, `paired_summary.json`, `native_mobile/report.json` and `qa_artifacts.json`.

## Temporary public preview

The existing origin and tunnel retain their process identities and service configuration. Immutable assets are installed first, then the entry is atomically replaced; the previous procedural entry and manifest are archived for rollback. All 1,101 installed artifacts match the selected build; 43 selected HTTPS resources, including the four HF model chunks, cover atlas, seven ocean owners, accepted floor atlases and titan assets, match exact SHA-256 values.

The warm normal compiled-public Chinese/Smooth flow passes all seven changed maps, returns to Bermuda, then refreshes with language and quality retained. Each map starts, accepts actual keyboard input, pauses, resumes and returns to the menu. The selected compiled HF owners and atlas load successfully; browser, HTTP and request-failure lists are empty. This is scoped public functionality, not a cold-start or physical-device benchmark.

The current review link is [HF habitat preview](https://abyssal-preview-8dcbe8ff.stanatbj.cn/?candidate=52d502c8012d5614), build entry `52d502c8012d5614ad3ddb7598363d6ec7379d33da7677a8a4e9ca1913eca806`, runtime source `1769bd9a5cf0a817bdbf8042c916d9bf5385c9cbea2c73dee0bfd8d3bc35a624`. Receipts are in `.local/seabed_hf_cover_20261215/preview/`. The task development server is stopped after verification; the public origin/tunnel remain running. This correction remains uncommitted and unpushed; no version or formal main deployment is changed.
