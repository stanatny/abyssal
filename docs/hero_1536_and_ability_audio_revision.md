# Playable Hero 1536 3D Rebuild and Sprint/Ability Audio Revision (2026-12-08)

## Summary

This branch (`feat/hero-1536-models-and-ability-audio`) upgrades all four playable hero 3D models (`orca`, `squid`, `zombie_shark`, `mechanical_shark`) from the previous `TRELLIS.2 1024 / 1K` assets to `TRELLIS.2 1536` cascade geometry with `4096 -> 2048` PBR textures, and adds nine bundled movement and ability sound effects (`src/assets/audio/player_*.wav`) routed through a dedicated `PlayerActionAudioBank` in `src/audio.js`.

Gameplay physics, collision envelopes, stamina/skill costs, and previously accepted assets (`zombie_fission.wav`, `zombie_corpse_burst.wav`, combat/lord/quest/human banks) remain unchanged.

## 1. Playable Hero 3D Upgrades (`microsoft/TRELLIS.2`, MIT)

All four heroes were rebuilt from their original approved concept art on the official `microsoft/TRELLIS.2` Hugging Face Space using `resolution="1536"` and `texture_size=4096` under included ZeroGPU quota (`overquotaUsed = 0`).

- For `orca`, the lossless outward shell (`13,544` triangles, `8,567` vertices) from the `300,000`-target `1536` export retained nearly 2x higher exterior facet count than the `100,000`-target export and was packed with UV-seam normal smoothing and island-edge texture padding.
- For `squid`, `zombie_shark`, and `mechanical_shark`, exporting the `1536` cascade geometry at `decimation_target=100000` with `texture_size=4096` prevented excessive `xatlas` micro-chart fragmentation while preserving full `1536` geometric relief and `4096 -> 2048` PBR maps. `squid` and `mechanical_shark` use UV-weighted `MeshoptSimplifier.simplifyWithAttributes(..., ["Permissive"])` to stay comfortably within the `Uint16` vertex and triangle budgets.

| Hero               | Source raw GLB (`1536` + `4096` PBR)          | Seed   | Packed vertices | Packed triangles | Runtime textures (`2048x2048` WebP)                              |
| ------------------ | --------------------------------------------- | ------ | --------------- | ---------------- | ---------------------------------------------------------------- |
| `orca`             | `orca_trellis2_1536_raw.glb`                  | 734192 | 8,567           | 13,544           | `orca_color.webp`                                                |
| `squid`            | `squid_trellis2_1536_100k_raw.glb`            | 734193 | 21,231          | 28,607           | `squid_color.webp` (plus retopologized 8-arm + 2-tentacle crown) |
| `zombie_shark`     | `zombie_shark_trellis2_1536_100k_raw.glb`     | 284733 | 41,586          | 31,112           | `zombie_shark_color.webp`, `zombie_shark_surface.webp`           |
| `mechanical_shark` | `mechanical_shark_trellis2_1536_100k_raw.glb` | 741921 | 56,563          | 41,950           | `mechanical_shark_cinematic_color.webp`, `..._surface.webp`      |

Raw GLBs, generation receipts, and before/after Guide comparison renders are kept in ignored `.local/hero_1536_audio_20261208/evidence/`.

## 2. Playable Hero Sprint & Ability Audio Integration

Twelve 48 kHz mono PCM16 cues (nine one-shots plus three seamless 2.4 s continuous sprint loops) were generated across `OpenMOSS-Team/MOSS-SoundEffect-v2.0` (including the user's private ZeroGPU Space `stanatny/abyssal-moss-sfx`, Apache-2.0) and `stabilityai/stable-audio-3` Small SFX (`stable-audio-community`):

- **Underwater sprint bursts + continuous loops**: `sprint_swim` / `sprint_swim_loop` (Orca / Zombie Shark), `sprint_jet` / `sprint_jet_loop` (Giant Squid), and warm low-pass filtered `sprint_mech` / `sprint_mech_loop` (Mechanical Shark underwater flame-jet propulsion). `audio.setSprintLoop(active, characterId)` smoothly fades loops in and out at restrained gain (`0.24–0.28`) beneath BGM and combat cues, stopping cleanly on breach, pause, mute, overlay, and reset.
- **Mechanical Shark weapon cues (Round-2 rework)**: reworked `torpedo_launch` (`stable_torpedo_launch_c`, pneumatic breech + underwater rocket propulsion) and `torpedo_explosion` (`moss_torpedo_explosion_a`, deep crack-to-shockwave detonation), upgrading `audio.mechanicalLaunch()` and `audio.mechanicalExplosion()`.
- **Orca bio-sonar**: `orca_sonar`, upgrading `audio.sonar()`.
- **Giant Squid ink cloud**: `squid_ink`, replacing the misplaced `audio.hunter("squid")` call with dedicated `audio.squidInk()`.
- **Surface breach & splashdown**: `breach` and `splash`, upgrading `audio.breach()` and `audio.splash()`.

Exact hashes, normalization parameters, and licensing notes are documented in [docs/audio_sources.md](audio_sources.md). Both MOSS and Stable versions of all nine cues are included in the local A/B audition reel for subjective listening review; objective signal and graph verification do not substitute for player listening acceptance.
