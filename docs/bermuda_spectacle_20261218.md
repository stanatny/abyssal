# Bermuda spectacle slice — 2026-12-18

## Sleeping guardian and pickup

On 2026-12-19 the local follow-up kept the HF shell and refitted the teeth, closed eyelid and claw surfaces. The resting forepaw above the relic now casts a contact shadow and stirs silt on landing. The other forelimb braces the body. The pedestal distinguishes sealed, available and closing states. The carried relic travels to the intake in 0.46 s after acquisition, with direct placement under reduced motion. Quest rules, damage and escape timing are unchanged.

The 21 s observer capture in `.local/bermuda_kin/hoard/` skips travel to the seals and uses a controlled clock with a 6 m orca. The timing strip and sound mix were added during editing. The quest reports closing at frame 347, full contact by 389, lift by 402, reopening at 443 and acquisition with awakening at 511. No forced pickup or damage protection. The build and targeted formatting passed. The Bermuda suite passed 563 tests with zero failures and one existing lava coverage TODO. These changes are local and the earlier trial remains unchanged.

## Shared Caldera guardian and wreck visitor

The 2026-12-19 replacement uses production source `8db17637a528f868`. It supersedes the three-pair visitor below. The user rejected the intermediate silhouette and requested a fresh Hugging Face generation. The new art is ready for review. No visual acceptance or release is implied.

- A new black-iron crown, broad muzzle, paired flippers and ember seams were generated with [FLUX.2-klein-base-4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-base-4B) (seed 261219305, revision `a3b4f484`, model card Apache-2.0). The reference SHA-256 starts `b7b51a1973e981fb`. [TRELLIS.2-4B](https://huggingface.co/microsoft/TRELLIS.2-4B) produced a textured GLB (seed 261219704, revision `af44b45f`, model card MIT, raw SHA-256 starts `7a3a62f5d4891ffc`). Full scan identifiers are in the runtime skin. The generation used included quota. Intermediate captures and inference receipts stay local.
- The body, skull and hinged mandible use closed near and far shells reconstructed from this scan. The crest and forked tail were reshaped after voxelization. The two depth-aware texture atlases add heat along selected plate seams. The eye, mouth interior and hooked teeth are animated in their anatomical frames. The sleeping actor keeps the existing contact paws, inner lining, wrist lift, treasure, cave and escape state machine. The jaw's downward aim stops at −0.074 radians for shelf clearance. Spread resting fins follow the terrain separately from the swim pose.
- The 260 m wreck encounter has no guarded hands or wrist pad. It uses the same scan, torso detail from the lower level, detailed head and borrowed material maps. Its 13 bones comprise the thorax, six tail links and three joints per paddle. The player body and camera guards still take priority over uninterrupted visibility. No combat, AI or collision actor is added to the encounter. The original Hawaii lord is unchanged.
- Counts are 60,194 and 17,142 triangles in the cave and 30,466 in the pass. Both den shells clear the cave wall in the edge sweep. The pass stays inside the original camera guard in the pose sweeps. The five offline interception trajectories cover 11 proximity samples with positive player and camera separation. They do not model arbitrary player paths.
- The selected Bermuda, guide, surface, recovery and aiming checks returned 665 passes, zero failures and one pre-existing lava coverage TODO near the protected waiting spot. The temporary production build places a 6 m orca at either site and also offers the normal menu. The 24 s silent capture uses a fixed frame clock and scripted awakening with damage protection. The playable preview keeps normal damage and quest conditions. The recording frame rate is not a performance benchmark.
- The local operator records are under `.local/bermuda_kin/`. The trial uses an additional isolated page and fingerprinted assets on the existing project preview service. No DNS, tunnel configuration, existing homepage, published build or repository version was changed. Run `python3 .local/bermuda_kin/trial/isolated.py retire` to remove only this trial entry when it is no longer needed.

## Integrated swim and surface revision

On 2026-12-19 the user requested natural fin motion and the earlier study's improvements in the local game. Source `96e78dcc4c614e8e` integrates the B study and the following changes. The older slice and its deployment records below describe their original snapshots only.

- All six distal fin bones on the shared mesh had no effective weights. After successful preparation the visitor clones one geometry (1,835,616 bytes of index and attribute arrays), binds the three pairs by contour, and keeps the original UVs, maps and triangle count. A roughly 4.6 s stroke bends each tip after its root. The smaller fins follow in sequence, the body banks, and a separate lateral wave travels down the tail. The private buffer survives a round reset and is released on disposal. The Hawaii lord uses the original geometry.
- The normal path is fixed before reveal. A quiet audio lead, a single fade-in, localized water light and upward framing preserve player control. Reduced motion and mechanical aiming opt out of framing. The actor no longer accelerates or rises away from a sprint. Player and final camera sweeps predict contact up to 1.25 s ahead, shortening a one-way fade when necessary. A hard hide remains for sudden crossings. There is still no contact, combat or reward.
- Nearby crests roll with the water. The breach camera closes in, then releases on landing. Reentry reads horizontal speed before the movement state clears. Foam spreads along the surface, with a brief fan of spray and a submerged trail. Impact fans use the existing instanced batches with a bounded extra capacity of 216 foam instances. Smooth and reduced motion lower the effect density.
- The 48 s pose sweep sampled all vertices every 0.25 s at three bank values. Maximum absolute local extents were 54.41, 32.48 and 130.02 m versus guard half-extents of 56, 34 and 134 m. Offline checks on five historical interception paths found the player and camera outside the skin at all 11 witness times. These probes omit currents, live encounters and scenery-driven camera clipping.
- Reproduction and logs live in the ignored `.local/bermuda_swim/` directory. Run `node capture.mjs new repeat pass,wave 1 -239` there to capture the high-quality route. The 530-frame silent comparison pairs the earlier B study with this build at a controlled 30 Hz. Both orca tracks match within 0.000001 m over 435 pass frames and 240 wave frames. Both breach on frame 92. The clip shows the early crossing and a separate jump. Its frame rate is independent of live rendering speed.
- The production build, Prettier and whitespace checks passed. The 633 related tests recorded 632 passes, zero failures and the pre-existing titan lava TODO. The first run of the new pause assertion included Three.js callback identity. The corrected test compares all quaternion components. Four local Chrome lifecycle runs passed (desktop English High and Chinese Smooth, touch emulation English Smooth and Chinese High), including pause, new run, switching to Hawaii and reloading. Desktop English High also covered complete departure and a second approach in the same run.
- Headless Chrome on Apple M6, serial B then C, 120 frames per case, 1,169 creatures and four bosses, 1280 × 800 viewport. Mean GPU times for B → C in ms were 9.21 → 9.16 at the liner and 11.36 → 11.45 on the surface in High, then 4.19 → 4.35 and 5.85 → 5.90 respectively in Smooth. Scene timing and active geometry varied. Headless frame intervals were long and variable (median 61–127 ms across cases). These short samples cannot establish interactive FPS or physical phone performance. Separate Node measurements of repeated 34 m/s splash updates, seven runs of 600 ticks, gave median batch means of 0.042 → 0.053 ms in High and 0.022 → 0.027 ms in Smooth. They exclude GPU overdraw.

## Original scope

The user authorizes a local playable visual feasibility slice, not a whole-game redraw or release. Base: main 9524489 (v0.11.39). Worktree: art/bermuda_spectacle_20261218. Keep changes uncommitted and preserve previous services/worktrees.

Add one huge fish passing near the existing Titanic-inspired ocean liner, then disappearing into the water. It has no combat, feeding, health, navigation collider, victory requirement or permanent spawn. Improve Bermuda ocean waves/foam/breach continuity and restrained local atmosphere. Keep all existing terrain, landmarks, ecology, AI, collisions, rewards, growth and existing movement gates/integration, apart from the narrow moving-plane crossing correction documented below.

Reference: local The Submerged Sun video, especially 0–2 s giant encounter and 19–22 s breach, reviewed on 2026-12-18. Adapt the presentation method while retaining Bermuda's storm sea, wreck and biological/fantasy identity.

## Visual contract

- Existing liner: center [-65,-486,-650], length 600 m, width 135 m. World Y is up; water is near Y=0.
- A single oversized existing HF fish/monster asset may be reused as an environmental apparition. Establish scale against wreck/player with a continuous slow traverse, useful silhouette and coherent swimming, not a static billboard or a hostile boss.
- Select a safe open-water track near/above the wreck after checking actual terrain and the full body. The event must not intersect the hull or player. It is visible only during an active run, once per run, with reset and pause semantics.
- Preserve player control and ordinary camera readability. Prefer subtle framing/look-ahead and localized lighting/fog balance; no forced cutscene or seizure of movement.
- Sea: retain the original three long-wave components and existing ship/contact integration. Add at most ±0.67 m of short-wave displacement with a shared CPU/GPU height and normal equation. Use a seamless view-centered mesh, dense only nearby, to improve actual wave silhouettes without increasing whole-world geometry. Improve multi-scale shading, irregular crest foam, reflection/readability and body-tied spray/wake. Foam and camera medium selection must agree with the dynamic wave.
- Existing accepted HF assets and local processing first. No paid service/extra spend; no new inference is required for the first slice. No new global point-light layout or unbounded particle population.

## Original acceptance criteria

- Continuous normal-follow encounter: approach, onset, whole body traverse, retreat into fog, no repeat in the same run; staged starting position labeled.
- No contact/damage/feeding integration; existing ecology/contact and liner passage regressions preserved.
- Continuous water approach/breach/airborne/landing with keyboard, plus narrow touch movement; High/Smooth.
- Native pause/resume/reset/home/region-switch; no ghost event, resource/audio tail or repeated side effect.
- Geometry/material integrity, normal compile, affected tests, formatting and build. No production debug exports.
- Matched populated baseline/candidate desktop render metrics and repeated resource ownership. Separate task CPU observations from physical-phone/FPS/thermal acceptance.
- Deliver actual gameplay images and an H.264 MP4 with a cover. Any preview must match the reviewed compiled build. No push/main release authorized.

## Initial implementation before the shared guardian

The environmental visitor reuses the existing TRELLIS.2 Leviathan (260 m displayed length, 28,000 triangles, 19 bones). It traverses a checked corridor above the liner and its funnels, with full-body terrain clearance and a low, forward-readable approach. The event waits for real player motion and ready shared materials. It runs once, fades into distance, freezes while paused and resets on a new run. It has no membership in creature, boss or contact collections. Close pursuit only adds bounded forward/upward evasion; it never moves the player.

A small normal-follow framing hint is capped at 12 degrees and disabled for reduced motion, aiming and targets behind the player. Local wreck optics preserve distant fog, cave lighting and ink. Arrival haze eases in over 0.85 s and out by 5 s. Existing audio is reused with an explicit owner and lifecycle cleanup. No combat music cue is forced.

The sea uses a single stitched square mesh, with 2.5 m High and 5 m Smooth central sampling and ten progressively wider rings. High has 43,008 triangles; Smooth has 13,312, compared with the previous fixed mesh's 88,000. Both prebuilt buffers total 1,251,392 bytes. Center snapping matches each core's spacing. The original three long waves remain exactly available as `stormBaseWaveHeight`; two real short waves add at most ±0.67 m. CPU height, analytic normals, GPU displacement, camera medium selection, foam and ship motion share the same phase. Coarse far-ring interpolation remains an approximation; no claim of a perfectly world-invariant far mesh is made.

Multi-scale filtered normals, broken crest foam and a cached storm environment replace the sunny sea reflection. Fixed instance pools supply foam, body-tied wakes, directional spray and landing crowns. There are no new per-frame geometries, world lights, timers or animation loops. Existing shared images and HF geometry/materials retain their owners.

## Resources and scope limits

No Hugging Face generation or paid provider job was submitted for this slice. The giant uses verified existing HF output; waves, optics and water interactions are runtime rendering work. No paid asset, provider upgrade or account configuration change is required. This demonstrates a localized improvement; it is not a claim of a pixel-identical reproduction of the reference or a whole-game art upgrade.

The original reference footage/transcript remain untouched. New code and QA are isolated in this worktree. No version bump, commit, push, tag or release is performed. Desktop captures and browser touch emulation do not substitute for physical-phone thermal/performance acceptance.

## Bounded desktop performance comparison

Serialized headed Chrome on ANGLE/Metal Apple M6, 1280×800, DPR 1, 1,169 ordinary creatures and four normal bosses. Three groups ran in order: baseline → candidate → repeated baseline. Each of four cases has 120 rAF frames and 119 GPU timer samples. No recording or other task browser ran concurrently. Inputs/seed/initial poses match, while normal simulation and dynamic camera/wave visibility remain active; these are short observations, not paired identical frames or an expedition/phone FPS guarantee.

| Scene / quality  | Render CPU mean, baseline / candidate / repeat (ms) | GPU mean, baseline / candidate / repeat (ms) | Candidate rAF p95 (ms) |
| ---------------- | --------------------------------------------------- | -------------------------------------------- | ---------------------- |
| surface / High   | 2.005 / 1.875 / 1.995                               | 5.623 / 6.528 / 5.840                        | 18.30                  |
| liner / High     | 1.790 / 1.671 / 1.787                               | 6.432 / 6.475 / 6.837                        | 18.10                  |
| surface / Smooth | 1.843 / 1.746 / 1.876                               | 4.072 / 4.315 / 4.598                        | 18.60                  |
| liner / Smooth   | 1.768 / 1.520 / 1.699                               | 4.633 / 3.583 / 3.866                        | 18.40                  |

High surface shading costs about 0.69–0.90 ms more mean GPU time in these samples. Other GPU differences overlap baseline variation or improve. Candidate rAF p95 stays 18.1–18.6 ms; this is not a zero-cost claim. The surface adds about two draws while using fewer water triangles. Physical-phone, long-session and thermal acceptance remain outstanding.

## Movement correction

The native fixture initially reached the surface without launching once; its cause was not established. Later instrumented High and Smooth runs both launched, remained airborne and landed with zero contacts or JavaScript/HTTP failures. No attribution of that first failure is made.

A separate deterministic sweep exposed an existing moving-plane crossing error: the previous formula could clip the underwater fraction to zero when a trough moved below the previous body center, erasing an already full charge. The corrected fraction uses signed body-to-surface gaps at both ends. Original charge, distance, speed, upward direction, rearm and integration rules remain. Two focused regressions cover the failing full-charge state and static/rising/falling crossings against substeps. Across 600 diagnostic start phases, the old three-wave replay improved from 21 failures to one (the retained strict 1 mm underwater guard); five-wave replay improved from 25 to zero. These bounded results are not a guarantee that every conceivable boundary has been eliminated.

## Verification record

Final runtime source: `be265020ac1f6baf21102e875d2619c82ef55514ee1e71367c2c3a23c1db7e2d` (1,843 runtime/script inputs). Compiled entry: `5778f89c21195dfef44244e594b6d56bb70c70f50940db43fe5c57ed7de8be05`. Node v24.24.0 was used; this is not a Node 22 release acceptance claim.

- 101 affected tests pass, including actual HF rig/corridor clearance, shared-resource ownership, two quality meshes, CPU/GPU wave phase and derivatives, snap continuity, surface rules, ship impact and graphics recovery. Formatting and production build pass.
- Earlier four-case desktop/touch bilingual High/Smooth lifecycle evidence belongs to source `8edc50ca`: real once-only completion, no repeat, pause/skeleton freeze, reset, home, region switch and refresh. It is retained separately rather than represented as final-source coverage.
- Native captures verify the whole giant traverse and disappearance, plus High/Smooth breach/airborne/reentry. Giant capture source is `eae75d1e`; its art/event/camera modules are byte-identical in the final source. The corrected High water capture belongs to `be265020` and has no contacts or page/HTTP failures. Only the initial pose and 6 m body length are staged; ordinary ecology and later native input remain active.
- A release-size full-suite attempt was intentionally interrupted to remove unrelated CPU contention before recording and measurement. Its log and explicit interruption receipt remain in `.local`; no full-suite pass is claimed for this local visual change.
- The 60.02 s delivery is H.264/AAC, 1280×800, 25 fps, approximately 12.2 MB. Video frame rate is a capture setting, not an engine FPS result. The continuous segments retain real game audio; Format/decode verification is technical evidence, not a listening-quality acceptance claim.

The new Quick Tunnel request returned HTTP429. The existing project preview was verified against its exact old entry, backed up and updated by installing immutable assets before switching its HTML entry. Its original loopback origin and shared named tunnel remain running; no DNS or tunnel configuration was changed. Runtime exposure stays restricted to compiled HTML/assets/cache worker. Thirteen selected HTTPS runtime objects match local SHA-256; five source/hidden/traversal requests are rejected (Cloudflare rejects traversal with400, origin with404). Public browser interaction and final delivery receipts are recorded separately in `.local`.

Final compiled loopback UI passes all four English/Chinese × High/Smooth combinations, including 390×667 trusted touch input. Each uses normal Bermuda → Hawaii → Bermuda selection, native movement, pause/resume/home and refresh; production debug globals are absent. All page, HTTP and request-failure arrays are empty. The first public cold-start attempt failed on one HTTP400 model request and is retained; that same model subsequently returned200 with exact origin/build bytes. An explicit existing-proxy-path follow-up is recorded separately, without clearing or reclassifying the initial failure.

The progress giant screenshot and later corrected-water screenshot were delivered and verified independently. The 60.02 s H.264/AAC video and its real-frame cover were delivered as an independent Feishu media message, with an actual video resource key verified in history. Final text/link delivery remains separate; no duplicate video upload is needed. All message IDs, file keys, hashes and original logs remain in the ignored task QA directory.

External browser inspection ended when Computer Use reported an access restriction on its current browser URL. The owned in-progress external QA was stopped without further inspection or alternate access. The explicit-proxy run reached the normal menu, entered Bermuda, switched to Hawaii and returned to Bermuda, but complete public refresh/language/touch interaction acceptance is not claimed. This restriction is recorded independently from the first HTTP400 cold-start failure; no relationship between them is asserted. The updated preview and exact-byte receipts remain available, and the previously verified local four-case acceptance and delivered media are unaffected.
