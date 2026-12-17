# Seabed surface review

The user reports that ground outside the Amazon looks coarse beside the accepted stone arch. This material review starts from main `21f6028` and retains the delivered Bermuda titan surface candidate in the isolated `art/seabed_polish_20261214` worktree.

## Production brief

The current agent owns implementation, source preparation, build, preview and integration. Parallel audits are read-only, except the explicitly assigned ignored screenshot harness. All work remains uncommitted.

The accepted HF Bermuda arch and the Amazon riverbed define the detail reference. Hawaii retains warm sand, Atlantis pearl sediment and city stone, Bermuda cold sediment and rock, Mariana pale abyssal deposits, Europa mineral-rich floor, Penglai jade cliffs and meadows, and Odyssey limestone, sand and wet shore. The target is continuous surface detail at swimming distance and glancing angles. This task preserves existing terrain positions and indices, physical floor samplers, colliders, routes, landmark placement, food, encounters, audio, lighting and fog.

Six floors currently use mathematical stone noise without image textures. Its strong y-dependent bands produce contour stripes on slopes. Bermuda also interpolates rapid brightness variation through sparse mesh cells. Penglai has textured terrain already and needs separate attention to its underwater surface, scale and cliff transitions. Changes are confined to floor materials. Shared scenery stone, Europa's landmark material, Mariana's landmark sediment, Odyssey coastal masks and Penglai summit paths retain their independent roles.

Use two locally bundled CC0 source materials from Poly Haven for sand and rock. Record authors, source pages, hashes and packing. World-space projection avoids stretched normalized map UVs. Mipmapping, anisotropic sampling and limited relief control aliasing. Keep region-specific color and slope blending and avoid additional draw calls or geometry.

Before/after fixtures cover all seven regions and the Amazon control. Capture the actual populated paused scene at fixed cameras, including Bermuda arch and close floor, a shallow view, deep slopes and Penglai submerged/land transitions. Desktop and emulated small-screen checks are separate from physical phone acceptance. Measure draw calls, triangles, textures and sampled render cost, check material preparation/disposal and re-entry, and retain fallback loading. Preserve the existing restricted public preview and rollback artifacts when installing a verified candidate. Update this record with actual results and remaining limits.

## Material changes and source record

The dedicated `seabed_material.js` uses a slope-dependent blend between sediment and rock. Two differently scaled and rotated sediment samples reduce obvious repetition. Rock uses three-axis projection, including a second scale for variation. Source height is packed into the alpha channel and only affects shading. The floor remains opaque. The two locally bundled 1024 × 1024 maps use linear magnification, trilinear mipmaps and anisotropy 8.

The source materials are [Sand 01 by Rob Tuytel](https://polyhaven.com/a/sand_01) and [Rock Face, photographed by Greg Zaal and processed by Dario Barresi](https://polyhaven.com/a/rock_face). Both are released under [CC0](https://polyhaven.com/license). Their photos are adapted as game sediment and rock, with regional color modulation. They are surface references and do not imply a measured reconstruction of those sea floors.

`src/assets/textures/seabed_sources.json` records source pages, authors, input SHA-256 hashes, output hashes and dimensions. `scripts/pack_seabed_textures.py` verifies the original four 1K PNG maps against pinned MD5s, normalizes their integer displacement data to linear alpha, and packs color and height into two WebPs. Sand displacement is 8-bit RGBA, while rock displacement is 16-bit grayscale. The source pixel range is handled separately. Repacking from the retained source maps reproduced both runtime images byte for byte. There is no external texture dependency at runtime.

The decoded images occupy about 10.7 MiB including RGBA mipmaps. The two WebPs total about 0.98 MiB. Each map owner shares its kit among its own floor strips. The existing material preparation queue handles download bounds, failure retry and disposal. Independent tests cover partial loading, missing-only retry, cancellation during decoding and resource isolation across owners.

Hawaii and Atlantis retain shallow light patterns with screen-footprint attenuation. Bermuda's rapid vertex-brightness modulation is replaced by continuous surface variation. Mariana and Europa use separate floor materials so landmark sediment, geology and pressure ice keep their shaders. Odyssey keeps its limestone/wet-line and shallow overlays. Penglai uses the new sediment below the waterline and retains the existing meadow, exposed cliff and summit-path layers. Amazon source is untouched.

## Verification and costs

The baseline contains 20 staged views in the actual populated game across all eight regions, including near, grazing, 390 × 667 emulated small-screen and Penglai land views. The final 21-view run has no page or shader errors. A later three-view Penglai pass records the final underwater palette. All 20 comparable views have identical camera transforms and terrain positions, normals and index bytes. The supplemental Atlantis exterior frame has uncertain baseline timing and is excluded from the before/after comparison. Its final image can be used as a final-state view.

The full scene contains moving fish and asynchronously loaded unrelated art. Five completed-render wall samples per camera are diagnostic, with the final grazing medians spanning approximately 1.6–5.5 ms on desktop Chrome. The Amazon control also changed timing despite no terrain changes, so these measurements do not establish a speedup. Eight texture fetches per affected fragment replace the previous procedural stone detail. There is no new terrain geometry or additional terrain draw. Physical phone frame time, heat and power are untested.

The floor/material/terrain batch passed 43 tests. A second integration batch covering material preparation, Penglai paths, Odyssey coast and the retained titan geometry passed 22. Following the last palette change, the material and path tests passed all seven cases. Formatting, source diff checks and the production build passed. These focused checks do not constitute a new full-game test-suite run.

The preview build is `d674e549ef9c10f4`. All 1,092 installed objects match the build. Prior entry and asset manifests are retained under the ignored preview rollback directory. The earlier titan visual work is included without additional creature changes. No commit, version bump or main publication is part of this task.

The compiled loopback game completed native menu selection, start, movement, pause/resume and return-to-menu for all eight destinations, followed by a second Bermuda entry and refresh. It recorded no page or shader errors. HTTPS validation matched the entry and 17 key assets, including both ground textures, the shared surface module, regional scene modules and retained titan assets. Public browser startup is recorded separately from these checks.

The initial fresh-context HTTPS test exceeded its 540 s startup deadline before entering the game. Read-only diagnostics found an eight-layer preload of 238 resources, including a first layer of 213 modules totaling 62.8 MB gzip. The browser's received bytes continued increasing from 35.5 to 41.1 MB. A second native check uses a copy of the previous independent QA profile cache, retaining the original profile. This distinguishes cached public entry from a successful new-device cold start. No startup or preloader behavior was changed for this material task.

The first cached-profile attempt completed public native play, movement, pause/resume and return-to-menu for Bermuda, Atlantis, Hawaii, Mariana and Europa. It then reached the 160 s region-loading test deadline in Penglai. The same preserved QA cache entered Penglai normally on the scoped follow-up. Those waits are recorded as network/material preparation limits, alongside the complete eight-region compiled loopback results.

The scoped cached follow-up also completed Odyssey. Together with the earlier five completed native cases, every changed region has a completed public menu/start/movement/pause/resume/return flow. The extra public Amazon control was still preparing the region and was stopped after the seven requested destinations had completed. Amazon is unchanged and retains its exact staged terrain comparison and complete loopback native flow. The fresh-device cold-start limit remains open.
