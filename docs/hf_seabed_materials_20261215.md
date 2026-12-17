# HF seabed materials — 2026-12-15

The user requested Hugging Face generation after reviewing the preceding Poly Haven seabeds. The new candidate replaces the two CC0 source maps with four generated surface families across the seven non-Amazon regions. Existing terrain, underwater landmarks, above-water Penglai materials and the delivered Bermuda titan are retained. This work remains uncommitted on the existing material-review branch; it does not authorize a main-branch release.

## Image production and material selection

All accepted color sources were generated at native 1024 × 1024 through the official `black-forest-labs/FLUX.2-klein-4B` ZeroGPU Space using its **Base (50 steps)** mode, which loads `black-forest-labs/FLUX.2-klein-base-4B`. The model metadata reports Apache-2.0. The larger dev model was inspected but not used. No image upscaling or 3D generation is claimed.

Seven completed text-to-image jobs used only the included daily ZeroGPU allowance. The official quota read 2,400 seconds before generation and 2,150.337975 seconds after the last job, with zero overquota usage. The final four images comprise carbonate sediment, cold abyssal silt, weathered limestone and basalt. The first limestone was rejected for rectangular repeated slabs. The first sediment variants were rejected after their regular motifs or weak medium-scale variation became apparent in the game. Accepted source hashes, exact prompts, seeds, model/Space revisions and runtime file hashes are recorded in `src/assets/textures/seabed_sources.json`.

| Region   | Sediment  | Rock      |
| -------- | --------- | --------- |
| Hawaii   | Carbonate | Basalt    |
| Atlantis | Carbonate | Limestone |
| Bermuda  | Silt      | Basalt    |
| Mariana  | Silt      | Basalt    |
| Europa   | Silt      | Basalt    |
| Penglai  | Silt      | Limestone |
| Odyssey  | Carbonate | Limestone |

`scripts/pack_hf_seabed_textures.py` verifies the retained generation receipts and source hashes. A periodic-plus-smooth decomposition reduces edge luminance jumps. A weak, smoothed band-pass of linear color luminance supplies the alpha microheight channel. This is an artistic material approximation, **not** model-generated PBR displacement or measured geology. Alpha is never opacity, and no terrain vertex or physical surface is displaced.

The four WebP files total 2,495,904 bytes. Every map still loads only its selected two 1K maps, about 10.7 MiB of decoded RGBA plus mipmaps together. Their eight total shader samples retain the prior fetch budget. Regional source-luminance normalization, moderate chroma, shallow microrelief and a second rotated sediment sample retain readable material detail without the rejected coarse grid.

## Correct decoding of data channels

The browser's default bitmap decoding premultiplied RGB by the alpha microheight. This darkened the texture and compressed its visible contrast. `createMaterialPreparation` now accepts optional per-slot `bitmapOptions`. Only the seabed data maps request `premultiplyAlpha: "none"` and `colorSpaceConversion: "none"`; existing callers retain their original single-argument decoder path.

A native Chrome/WebGL texture-upload probe confirms the behavior. With source RGB `[128,64,32]` and alpha `128`, default decoding produces sampled RGB `[64,32,16]`. Explicit data-channel decoding preserves `[128,64,32]`, while height remains `128` in both cases. The focused tests verify both configured and legacy decoder calls, missing-only retries, late bitmap cleanup, per-owner sharing and regional family isolation.

## Verification and scope

- All 31 focused material-loading, seabed, Penglai-path, terrain-mesh and environment checks pass. Build and task formatting pass.
- All 21 final staged native-game views prepare their actual 1K maps and render without page or shader errors. The seven changed regions and an Amazon control use the same observer cameras as the preceding delivered candidate. Every compared terrain position, normal and index buffer is identical. Penglai also includes an above-water control; Hawaii and Bermuda include narrow-viewport art views.
- The standalone decoder probe exercises actual WebGL upload and sampling, rather than a mocked image decoder.
- The current preview entry is `4827794131cb84fa`. All 1,094 installed artifacts match the compiled manifest. Twenty-two HTTPS entry/material/region/titan/decoder objects match their build hashes.

The final screenshot set is `hf_accepted`; earlier game passes and rejected generations are retained separately in ignored QA artifacts. These are populated-game art reviews using fixed paused observer cameras, not a natural expedition, a physical phone benchmark, or evidence of an FPS improvement. Smooth native menu/start/pause/resume/return and refresh checks use a warm copied browser cache. The final public flow passes Bermuda → Atlantis → Penglai → Odyssey → Bermuda plus refresh, with zero page/shader errors and zero HTTP failures. An earlier pass saw one HTTP 400 for an unchanged manta image; its subsequent HTTPS bytes match the build exactly, and the complete repeat passes. Both the failed log and the clean repeat are retained. Key input is exercised, but no displacement claim is made.

The active temporary URL is [the existing review preview](https://abyssal-preview-8dcbe8ff.stanatbj.cn/?candidate=4827794131cb84fa). Preserve both the previous delivered entry and intermediate rollback entries when updating it. No existing preview service is replaced or stopped.
