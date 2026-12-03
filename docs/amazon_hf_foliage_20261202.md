# Amazon HF vegetation and submerged landforms — 2026-12-02–03

Follow-up in progress: the player now requests slow Amazon vegetation sway and a terrain review of all eight maps, including a weathered, moss-covered Atlantis city. That scope requires fresh implementation and verification; the following 24a record is a delivered checkpoint, not acceptance of the new work.

Checkpoint: delivered review candidate `24a8079a1ce0497b` has six genuine HF kits and 13 physical root groups. Corrected native gallery/root views, finite resource retirement and compiled-public functional/byte checks pass within their stated scopes. Complete performance acceptance remains **unverified** after the serial run was stopped under severe host paging. The corrected preview video and two native images have been delivered and independently quoted back for verification. The player rejected 1736's procedural vegetation, and later six-kit source 4530 was rejected for floating-looking green clumps on steep walls. Preserve both as distinct historical evidence.

## Art and structure

Six separately generated kits provide sword leaves, branched compound foliage, upright round-leaf wetland growth, heart-shaped bank leaves, flowering reed-like stalks and a dense creeping broadleaf patch. These are botanical-inspired game art, not verified species reconstructions; `cabomba`, `mayaca` and `sedge` are implementation identifiers. The creeping source's measured maximum width/height is **2.806:1**, not the 6:1 requested in its prompt. Its true asymmetric root anchor and both tiers' actual bounds are retained.

References are generated on [HF FLUX.1-schnell](https://huggingface.co/spaces/black-forest-labs/FLUX.1-schnell); actual textured GLBs are generated on [Microsoft TRELLIS.2](https://huggingface.co/spaces/microsoft/TRELLIS.2), using [TRELLIS.2-4B](https://huggingface.co/microsoft/TRELLIS.2-4B). Six raw GLBs, prompts, seeds, service revisions, completed transfers, texture/material evidence, rejected variants and per-file hashes are retained in ignored `.local/qa/amazon_hf_foliage_20261202/`. Included ZeroGPU quota is the spending boundary; no top-up or over-quota spending was authorized.

| Kit                      | Near triangles | Far triangles | Albedo sizes |
| ------------------------ | -------------: | ------------: | ------------ |
| Sword                    |          7,627 |         2,526 | 1024 / 512   |
| Compound foliage         |         29,752 |         9,959 | 1024 / 512   |
| Upright round leaf       |         29,509 |        10,740 | 1024 / 512   |
| Heart leaf               |          7,350 |         2,512 | 1024 / 512   |
| Flowering stalks         |         10,116 |        10,116 | 1024 / 512   |
| Creeping broadleaf patch |         11,960 |         4,482 | 1024 / 512   |

The flowering kit retains the same geometry in both tiers; only its texture resolution changes. No geometry-reduction benefit is claimed for that kit. The creeping kit's measured four-view geometry foreground retention is 99.02–99.49% near and 97.51–98.51% far; these are isolated geometry checks, not gameplay coverage or final appearance acceptance.

Low growth, taller 8–26 m communities and selected 34–44 m deep crowns retain distinct scales. The exaggerated depth and giant vegetation remain fantasy adaptations. Actual HF source shapes and textures replace repeated procedural stars and spikes. Shared near/far assets use nonmetallic 0/roughness 0.94 surfaces, per-scene bounded root-fixed sway and actual terrain/roof fitting; opaque leaves remain soft passage. Small planting gaps protect all possible fruit, plug, bed and inlet sites.

Thirteen additional solid root groups use the existing genuine HF buttress/hanging assets: 26 roots stand 38.50–44.24 m above the bed. Seven root passages admit 30 m actors; six root plates provide 30 m bypasses and 12 m inner passages. Individual root chains use 234 conservative capsules enclosing complete source triangles; no group box fills their openings. This is actual physical geometry. Original 3,380 contacts remain exact, with 234 authorized additions, for 3,614 total; sampled original bed heights remain unchanged. Existing fauna, combat, seed rules and HF trees/timber are retained.

## Findings retained during production

Initial fine-filament reconstruction left bare stems and fragments; it was replaced by broader compound foliage. Ordinary simplification also severed thin generated stalks. The offline processor now supports exact positional welding and protected original-source geodesic paths. Near assets retain leaf mass as well as connected major stems; connected-but-bare and excessively costly 86k-triangle attempts are retained as rejected evidence. Far round-leaf growth prioritizes its reviewed leaf silhouette over subpixel stems. Original source material maps remain in provenance, including generated metallic-roughness maps that are deliberately overridden for matte living leaves.

An early isolated viewer used the wrong texture flip; production-matched `flipY=false` views supersede those color judgments. Review-only centering of the broad creeping kit does not alter its production root anchor. All four near/far files must agree with their actual processing/copy receipts.

A real integrated regression reproduced duplicate instance disposal through scene traversal plus resource cleanup. Idempotent instance ownership fixes it; the original failure and passing regression are retained.

The first five-kit layout still failed the player's density intent. A matched 504-point/14-window probe measured only 7.94%/27.38% vertical 0–3 m/0–15 m HF triangle hits. Three steep bank windows were genuinely unplanted; distant shallow-rim plants were correctly culled. World-Y height scaling also shrank nominal 15 m clumps to about 7 m on flat beds and 1.4 m near slope 5. These results motivated the separate creeping kit and footprint-based layout. They cannot be replaced by the older 87.4% procedural-carpet figure or by AABB overlap.

## Corrected wall placement

Native review rejected source `453029008b784ea0cb15d6d15c3abb28ac788b4e5c95f69b81191abfff602e43`: the creeping kit formed repeated floating-looking green clumps on steep banks. Its 18 maximum root slope is reduced to 1.2 in current 24a. This is the sole runtime-input difference from 4530; all 24 HF asset files and the 13 physical root landforms remain unchanged. Prior 4530 screenshots, clips, geometric results and timing receipts remain preserved as rejected wall-placement evidence and cannot admit 24a.

Corrected root frames show those broad wall clumps absent in the filmed view; the brown bank/root shapes and lower-edge growth remain. The corrected gallery retains dense low/tall vegetation and real fish screening in the recorded same-pose plant-on/plant-off comparison. These are local camera observations, not an all-map visual clearance or a substitute for the unchanged-point geometric coverage results below.

## Validation scope

The retained-contact hash is `22ac5539cfcfbc34af0d400bf4df38df40eb9c16cca86e007fac15540d0b4411`. The integrated 3,614-contact canonical hash is `abcc71f89d31763af73ea4ec642bd977b0f947be83a12cfd6e77215171284771`. The creeping slope change affects soft planting, without changing the root-landform source or physical contacts.

An independent physical review retained all 136 originally clear route witnesses and 20 supplemental between-crossing gallery witnesses, with zero new-root blocked segments. All four seed courses, 56 large-predator initial habitats/eight body headings and four lords' bounded normal combat updates avoid the new roots. A 32 s continuation observes Mapinguari water/crossing/bank/branch phases. Pre-existing illegal straight route selections remain classified in the receipts; these checks are not an unaided whole-expedition claim.

### Current layout and selected-window coverage

The actual 24a scene has **25,073 clumps**: 20,651 low clumps, including 15,042 creeping patches; 4,394 high clumps, including 24 deep crowns; and 28 shore clumps. There are 3,926 paired spatial batches, represented by 7,852 actual near/far InstancedMeshes. Twenty task-site protection volumes reject 253 candidate placements; fruit, plug, bed and inlet protection rules remain. Ordinary fauna remain 2,052.

The 14-window probe retains exactly the same 504 XYZ/slope/bed-area-weight samples as the five-kit and rejected 4530 runs. Positive coverage requires actual transformed near-reference HF triangles, including the actual Float32 low-layer shader correction; AABBs only reject candidates. The bands remain world-vertical 0–3 m and 0–15 m above the rendered bed. They are not normal-distance, camera-pixel or whole-map coverage measurements.

| Selected points | Samples |   0–3 m hits |  0–15 m hits | Bed-area weighted 0–3 m / 0–15 m |
| --------------- | ------: | -----------: | -----------: | -------------------------------: |
| All 14 windows  |     504 | 151 / 29.96% | 237 / 47.02% |                   6.94% / 10.83% |
| Slope≤0.25      |     268 | 137 / 51.12% | 214 / 79.85% |                  51.11% / 79.84% |
| Slope≤1.2       |     312 | 150 / 48.08% | 236 / 75.64% |                  47.50% / 74.88% |
| Slope>1.2       |     192 |    1 / 0.52% |    1 / 0.52% |                    0.21% / 0.21% |

The ≤0.25 group is a subset of≤1.2, not an independent stratum. Gentle-bed 75.64% applies only to the 312 selected points. All-window 0–15 m weighted coverage falls from rejected 4530's 13.55% to 10.83%, even though its projected hit fraction rises from 45.63% to 47.02%. Both remain reported. Yacumama inner slope, Rootjaw inner slope and west-main bank each have zero candidates and 0/36 hits in both bands. Exposed steep walls remain a boundary of the corrected planting rule; the old 87.4% procedural-carpet result is inapplicable. Finite school-ray samples vary, so the recorded gallery's partial fish concealment is not generalized to every school or a stealth mechanic.

The current desktop gallery uses actual school positions, one initial 12 m player staging and native K slow swimming/follow camera. All 14 private foliage materials have their actual 512/1024 maps ready. Capture health/hunger protection serves non-combat art inspection; no fish positions or AI are rewritten. Root footage also uses an initial 12 m approach and original simulation/collisions. It demonstrates movement past the arch's middle plane; the clip ends before the witness's far end, so it does not prove a complete far-end body exit. Independent 30 m full-body passage certificates retain their separate physical scope.

### Tests and finite resource ownership

The broad run covered 3,373 tests: 3,369 passed, three historical total-contact assertions failed on 3614≠3380, and the existing Bermuda direct-lava TODO remains. Those obsolete count assertions were split into exact retained/new counts; all three affected complete cases subsequently passed individually, preserving actual tree, trunk, color-map and disposal checks. The current 13-case habitat suite, including independent creeping warp/height/slope guards, passes. This is **a broad run plus targeted repairs**, not a clean second full-suite run. Formatting and the production build pass.

One complete actual UI Amazon→Hawaii→Amazon retirement check for 24a records **7,916 UUIDs each disposed exactly once**: 7,852 instance batches, 12 shared geometries, 14 private materials, 12 maps and 26 root-landform geometries. On return, six kits have 12 new ready maps without reuse of a retired observed UUID. No resource is manually disposed and no GC/cache reset is requested. There are no JS/shader errors; two canceled existing forest texture transfers during switching remain recorded separately from the ready HF maps. Two earlier QA-only optional-metadata failures occurred before a Hawaii transition, are preserved separately and are not counted as successful round trips or game bugs. The optional metadata code was removed afterward.

Earlier six-kit global warm observations grew by 5 geometries/2 textures in Amazon and 20/5 in Hawaii. The current finite ownership result does not establish a global renderer/system-cache plateau or a monotonic leak. Those warm deltas remain separate follow-up evidence.

### Compiled-public admission

The source identity is `24a8079a1ce0497b473e6014f2efa69d4519e7793de985263b3aef08b757d5eb` across 1,745 runtime/script inputs, with 1,059 exact built artifacts. The current public byte check matches 18 remote objects, including all 12 actual near/far WebP atlases and the current compiled HF foliage/runtime chunks. Four compiled-public flows—English/Chinese×High/Smooth—pass native start, dive, pause, resume and home, without JS/resource errors. The public UI receipt's first-interactive observation is 31,979 ms; it remains a startup limitation, not a steady-play performance measurement.

The [current candidate preview](https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=24a8079a1ce0497b) is a review deployment. Existing preview services retain the 1736 rollback archive. This revision authorizes no commit, push, version bump or main/Pages release.

### Performance acceptance remains unverified

The integration owner stopped the serial 24a performance run with SIGINT/exit 130 because severe host paging made it unsuitable for final acceptance. A 32GiB host was nearly fully occupied, with approximately 19.2/20GiB swap in use and about 1.28GiB swap-in/1.45GiB swap-out over a two-second observation. Partial populated windows are retained but are **not a performance pass**. A complete, quiet-machine matched repeat remains uncompleted; the environmental diagnosis does not prove acceptable game CPU/GPU cost.

No 59–60 FPS, GPU headroom or preparation-time result from rejected 4530 is assigned to 24a. Global renderer/system-cache convergence, physical-phone/thermal behavior and an unaided natural whole expedition remain unverified. Other active work is preserved.

The corrected preview video and two English native images were actually delivered to Feishu, then verified by quoting the delivered attachment messages. This artifact delivery does not turn the incomplete performance review into acceptance. The delivery receipt names current 24a and retains final-response status separately.

### Evidence locations

Ignored production evidence is under `.local/qa/amazon_hf_foliage_20261202/`. Final matching-source checks are separated in `final_gentle_patch_20261203/`: `habitat_probe/report.json`, `habitat_probe/same_points_check.json`, `habitat_probe/summary.md`, `gallery_native/receipt.json`, `landforms_native/report.json`, `photo_review.md`, `native_owned_disposal/receipt.json` and `public/receipt.json`. `probe_source_before.json` / `probe_source_after.json` retain matching full runtime inputs. Interrupted performance output remains in `perf_gentle.log`; actual attachment delivery and quote verification are recorded in `delivery/feishu_delivery_receipt.json` under the production evidence root. Public-byte details are in `public/remote_bytes_gentle.log`; build/public manifests remain in `published.json` and `inputs.json`. Rejected 4530 keeps its `final_six/REJECTED_WALL_PLACEMENT.md` label and original media. The initial 3,373-test run and each focused repair remain distinguishable from the current 13-case habitat suite.
