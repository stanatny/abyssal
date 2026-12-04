# Amazon roaming recovery and Squid lord contact — 2026-12-04

This follow-up preserves the previously delivered `d6d8d12eb002863f` combat and threat-feedback candidate, local checkpoint `9ee38cc`, main `fa3444d` and version0.11.36. It addresses a player report of an apparently stationary Ipupiara and difficult Giant Squid contact against Rootjaw. No new commit, push, model generation or release is requested.

## Findings

The minimap's hollow diamond is intentionally a last-known location, rather than a live tracker. That does not explain the whole report: a deterministic replay of the actual captured Chrome terrain, current 60 m model/25.2 m clearance, four real Amazon lords and live floating wood reproduces a genuine stop in the east blackwater loop at approximately `(360.611, -133.950, -1585.860)`. The root remains motionless for30 seconds and about fifteen route retries. Every reverse stroke fails, although a short forward stroke is legal. This is a geometry/state-machine replay; it is not a newly recorded natural browser journey or an observation of the user's exact session.

The original recovery considered forward strokes only after dynamic creature blocking, missing static geometry traps. Merely adding forward strokes removes the zero-speed interval but can produce repeated short reversals. A subsequent small-step/turn experiment also reaches another tight pose. Both incomplete candidates and their failed receipts remain in local QA; they are not accepted fixes.

Squid melee has two independently reproduced mismatches. The main loop supplies logical steering to lord contact, while the visible model follows a damped quaternion. Matched production steering gives about14.06 degrees of sustained yaw lag, or2.33/2.79 m of contact-centre difference at25/30 m. Combined yaw/pitch can be larger. Separately, the old common front sphere ends short of the real Squid mantle tip. Actual49 m Rootjaw skin and legal full-player-body fixtures reproduce four failures before the repair.

## Lord contact correction

Lord contact now receives the visible model's current forward direction through an independent cached vector; movement, steering and boss AI keep their original logical input. The Giant Squid's leading contact centre is calibrated from0.38L to0.414L. Its original `max(0.4, 0.09L)` radius remains. The other three characters retain0.38L. Rest and six sampled animation states establish that0.414L covers the measured leading mantle cap without adding side-fin, body or trailing-arm attack volume. Bite effects use the actual confirmed contact point and visible direction.

This is an explicit leading-end reach calibration, not an increased contact radius. Ordinary feeding and rear-beak swallowing are unchanged. Both languages in the Squid Guide clarify that rear arms capture ordinary prey but do not trigger lord melee.

Rootjaw retains its actual25 m gate, real-surface/solid-cover checks, frontal armor outside recovery,1.2 s cooldowns,0.35 s physical disengagement and one successful hit per opening. Its sides/rear can be attacked when the existing angle and opening rules permit; recovery also opens the front. Three valid hits defeat it. For practical play, Slow makes the leading end easier to place against the body after a charge. There is no attack key.

## Roaming and recovery correction

Roaming now reaches each graph waypoint before continuing to the next leg. It slows and aligns through the existing0.62 rad/s turn limit under the full pose guard, instead of cutting the corner fourteen to eighteen metres early. The original graph edges already reject unreachable pitch; the roaming vertical bound now agrees exactly with `sin(0.62)`. Chase, bite, perception and player escape rules remain unchanged.

A bounded fallback records up to4,096 actually traversed poses. When necessary it slowly retraces that real path, at most3 m/s and0.22 rad/s, with a finite36 m/16 s recovery commitment before reconnecting. It does not record its own retreat. Every segment rechecks synchronous position/quaternion motion, full25.2 m body spheres, floor and current dynamic bodies. Obstruction retains bounded retry behavior. Stable quaternion-component comparison recognizes identical and opposite-sign representations, preventing stationary floating-point noise from overwriting the useful path. Reset clears the journal. The pool is bounded; no device-performance improvement is claimed.

## Verification record

- The new11-case Squid group and affected rule/body/feedback contracts pass100/100; the complete existing encounter file passes54/54 without weakening earlier oracles.
- Source-based localization and affected Guide/character checks pass11/11.
- Final recovery, motion, combat, concealment and escape checks pass42/42, including the narrow L bend, the exact pitch limit, dynamic release, sealed-room retries, reset, nonunit/opposite quaternions and10,000 stationary frames. At60/120 Hz and a conservative3 m/s, the journal retains at least100 m of prior movement.
- The final source's original-seed360-second actual-geometry replay travels4,039.8 m, crosses two channels and reaches515.8 m depth without reverse loops or independent geometric failure. The longest stationary root interval is5.4 seconds of measured, bounded heading alignment rather than a frozen pose. A separate240-second seed travels3,179 m across west/east channels on the immediately preceding source; this is supporting coverage, not a final-source repeat.
- A fixed-final-heading sweep initially produced a52.96 mm correction during a curved retreat. Independent actual synchronous quaternion/position sphere sweeps prove that particular transition clear with the full radius and8.34 mm minimum bank clearance. That original failure remains; the corrected audit checks the motion that actually occurs instead of introducing an instantaneous rotation at the old location.
- Thirteen baked-navigation provenance checks pass. The old JSON and its expected hashes remain historical. Removing only the new runtime pose-transition method, its exported property and its additional import reproduces the old generator bytes/hash exactly. Actual terrain/collider/graph adoption remains strict; no graph rebuild is claimed.

The final frozen source is `f471440f0a649cac`, with1,783 runtime/script inputs and1,074 compiled artifacts. Build and scoped formatting pass.

A controlled native Chrome review restores the original stopped root pose and512 genuine, nonduplicate poses recorded from the original failing controller (original scene clock204.60–231.85). Before staging, the current actual browser geometry validates every pose and all511 synchronous transitions. This QA-only initial-state hook changes no runtime source file, AI/update/contact function or clock; a labelled observer camera renders the distant actor while the normal player slowly circles inside the nursery. Over20.056 scene seconds, the actor travels45.466 m and finishes22.243 m from the original point, with full-body clearance at every sample, normal survival and no page errors. This staged-state validation has substantial one-off geometry-query cost and is not a performance benchmark or a natural final-controller arrival at the corner.

On the same final source, normal menu selection starts a25 m Giant Squid against an actual Rootjaw. One explicitly staged legal approach and original-duration recovery opening permit real K+D input to produce the first valid contact in0.100 scene seconds: Rootjaw210→140 and0/3→1/3, while player health remains100. The incoming contact direction matches the actual visible model exactly, and both actual bite effects match the confirmed point/direction. A transparent, restored observer forwards every encounter argument and result unchanged. It is one controlled counter, not a natural three-round win. The earlier61bd take remains separately recorded.

The installed compiled candidate passes two normal Squid/Amazon start, dive, pause/resume and Home flows in English High and Chinese Smooth, without the development API, state staging, page errors or failed requests. All1,074 installed artifacts and24 selected HTTPS objects (root/query HTML, changed JavaScript and selected real model/color/audio) match exact bytes. Full external cold loading, a physical phone and natural full-expedition balance are not newly verified.

[Play the reviewed uncommitted candidate](https://abyssal-preview-8dcbe8ff.stanatbj.cn/?candidate=f471440f0a649cac). The prior `d6d8` runtime is archived, existing services remain and no new commit, push or version change is performed.

Raw scripts, initial failures, model measurements and receipts remain in the ignored `amazon_stalker_squid_20261204` QA directory. These checks do not establish unassisted full-expedition balance or physical-phone performance.
