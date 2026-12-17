# Bermuda Caldera Titan surface review

The revision starts from `21f6028`. It keeps the shared cave and Guide actor, wrist and skull pivots, crystal placement, mouth anchor, game rules, and timers. No additional animal or render layer is involved.

## Why the face looked rough

Welding identical centimetre positions on the old near mesh exposed 471 single-use edges on the skull and 523 on the mandible. The equivalent far counts were 91 and 115. The exposed edges and overlapping triangles made holes around the bridge of the nose and the open jaw. The shell also showed strong, repeated grain under glancing light.

The new head uses a symmetric volume reconstructed from the better-preserved side of a new scan. A curved cut separates the lip, palate and jaw. The two solids wrap the existing joint. Each detail level is simplified independently before packing. The final skull and mandible have zero open edges at either distance. The mouth interior has its own lining mask. The copper iris and slit track the existing eyelid animation.

The torso uses the new color and depth projections on its original fitted geometry. Smooth rest normals drive the grain blend. Mismatched projections rely more on the registered vertex colors. This keeps overlapping plates legible with a weaker surface bump. The old fitted wrist and claw atlas stay in place, with adjusted normals and highlights. The new head totals 18,740 near and 4,050 far triangles, compared with 18,874 and 4,037. The complete near actor draws 57,762 triangles in nine calls in the local Guide inspection.

## Asset provenance and rebuild

The original three FLUX references were reused byte for byte. Both successful jobs used the [Microsoft TRELLIS.2 Space](https://huggingface.co/spaces/microsoft/TRELLIS.2) and [TRELLIS.2-4B](https://huggingface.co/microsoft/TRELLIS.2-4B) revision `af44b45f2e35a493886929c6d786e563ec68364d` (MIT). This is the previous model revision with generator resolution increased from 1024 to 1536 and source textures increased from 1024 to 4096. The export target remained 100,000 triangles. The configured alternative was unavailable at inspection. The paw export returned a runtime error with both 4096 and 2048 textures. Neither attempt produced a usable asset. No paid overage was recorded.

| Region         | Seed      | Source GLB SHA-256                                                 | In-game projection atlas |
| -------------- | --------- | ------------------------------------------------------------------ | ------------------------ |
| Skull and jaw  | 261205562 | `62ab1fbce4861f347e67dc81749246ac24cb10bd65c5e58526b9c60b91a6372b` | 1920 × 1280              |
| Torso          | 261205564 | `3320df4d0528b88b7c542244c0e7ce1965d759279d6f7fd6fcd067d520c12e16` | 1536 × 1024              |
| Retained wrist | 261205563 | `8e6d906fe898e6c2f6bd75432415dc1488bae4fef669b0c5a35df100c1d1a92b` | 1536 × 1024              |

The packed JSON records the reference hashes, seeds, donor scans and retained torso support source. The two new WebPs together add 95,980 bytes. The larger head atlas costs approximately 4.5 MiB more decoded RGBA memory including mipmaps. The source GLBs, job receipts, QA captures and old preview entry remain in the ignored work area. Use the archived exports to reproduce the packing step. Each input directory must contain `receipt.json` and `bermuda_colossus_raw.glb`. The script does not contact a generation service.

```sh
mkdir -p .local/baseline
git show 21f6028:src/assets/models/bermuda_caldera_hf_skin.json > .local/baseline/skin.json
uv run --python 3.12 scripts/prepare_bermuda_caldera_skin.py \
  --base .local/baseline/skin.json --head .local/gen/mesh_attempt_02 \
  --body .local/gen/mesh_attempt_04 --output .local/packed
for file in .local/packed/*; do cmp "$file" "src/assets/models/$(basename "$file")" || exit 1; done
```

The recorded Python 3.12 environment reproduced all three outputs byte for byte. The script pins the core packages. The original wrist atlas remains a tracked base asset.

## Checks

- The quantized-shell tests cover bounds, degenerate or duplicate faces, opposite edge traversal, and Euler characteristic for both levels of the torso, skull, and mandible.
- The Bermuda colossus, sleeping titan, lord Guide and titan suites reported 301 passes, zero failures and one existing TODO. The 30 m waiting pocket behind the forepaw still lacks the direct lava coverage described in `bermuda_titan_lava_world.test.js`. This review leaves that behavior unchanged.
- The sleeping near model measures 432.09 × 245.75 × 123.26 m (length, width, height). Both levels cleared the cave shell. At five wrist positions per level, the closest sampled crystal vertex was 0.166 m from the skin. These samples supplement the pickup and contact tests.
- Fixed-camera cave captures use a staged squid and the actual scene. Sleep, wake, roar and breath have matching camera transforms, jaw angles and mouth anchors against the baseline. The 13 s turntable uses the near actor held in its awakening pose under studio lighting. Neither capture represents a complete playthrough.
- The review build is `7dd5faa055aa610c`. All 1,088 installed file hashes matched the build. The public entry and nine public assets matched local bytes. The public Guide loaded the closing lord entry in Chinese and English, supported rotation and reopening, and rendered at 844 × 390. A fresh Chrome context loaded Bermuda, started as the squid, accepted movement input, paused and resumed with no uncaught page errors. Startup times varied substantially. Changing regions cancelled some background requests. Physical phone performance and thermal behavior were not measured.
