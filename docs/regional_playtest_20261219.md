# Wreck sprint and regional guidance

Local playtest on 2026-12-19, based on `d6c7047`. The game build, the temporary launcher and the recorded debug run are separate outputs.

## Rushing the wreck visitor

On the south approach, a sprint and upward turn could trigger a one-way fade during the opening reveal. A controlled 15 m orca run reached the complete state after just 2.43 seconds of encounter time. The initial 2.5-second reveal had not even finished. On the same route the updated visitor reached full opacity and was still active at the end of the ten-second observation. The two runs are in `captures/before` and `captures/south`. The supplied video uses the opposite approach from the trial launcher.

The visitor now checks the player's measured motion against the approaching body. When the paths converge it increases stroke cadence, gains speed along its checked horizontal route and climbs if approached from below. Head pitch stays within the available vertical clearance. The maneuver runs once. Steering back cannot pull the fish toward the player. Ordinary level cruising retains the previous path and timing.

The game samples the next 1.6 seconds of motion in eight intervals. The player and resolved camera share these poses. A predicted interception that still survives the maneuver starts a one-way fade. A genuine one-frame jump through the body still hides the model to prevent a view from the inside. The visitor has no combat, pickup or blocking role.

## Regional changes

| Region   | What to check                                                                                                                                                                                     |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Odyssey  | Check each wind gate and the return arch from above and below. Follow the current markers toward the arch crown.                                                                                  |
| Mariana  | After a guardian falls, follow the receding curtain to the opening. Radar advances 45 world units below the shelf. Returning 12 units above it restores the passage cue.                          |
| Amazon   | Follow the first seed's hold meter in landscape, the ripple on success and the upper river bend directions. Near the second bed, wait for the green ring before releasing Slow.                   |
| Atlantis | The entrance card and radar share a height tolerance. A faint rim locates the doorway or well without revealing the hidden key.                                                                   |
| Europa   | A repelled hunter stays visible during retreat and drops off the threat list immediately. Remaining attackers have separate bearing, elevation and lock cues.                                     |
| Penglai  | Thunderheads charge over 0.7 seconds before each scheduled discharge. Entering a fading cloud gives no formation warning.                                                                         |
| Hawaii   | The first sardine school heads toward the arch. The lagoon defers new flying fish launches until the first meal. Looking up can show an optional notice while the growth objective stays visible. |

## Evidence

Local evidence is under `.local/pursuit/`. The 288 steering simulations in `depths/` cover 30 and 60 Hz with a 6 m orca, varying ascent angle, timing and sprint input. No final visibility step exceeded 0.003. These are controlled paths, not a guarantee for arbitrary camera cuts. The silent 30 fps capture in `bermuda_approach.mp4` uses the trial start point and a controlled game clock with keyboard inputs. It is not a frame-rate benchmark.

The regional test run passed 438 checks. Another 58 shared checks passed with the existing direct-lava coverage TODO at the guarded waiting pocket. Both test runs reported zero failures. Chrome captures include ordinary Hawaii starts and selected quest states in the other regions. The English landscape checks use an 844 × 390 browser viewport. In the sampled Hawaii start, the first flight run-up followed the first meal and gliding began at 4.23 seconds. In the staged Penglai storm the first recorded brightening occurred at 2.313 seconds and the bolt appeared at 3.023 seconds. The Mariana probe crossed and recrossed the first shelf without changing targets inside the return buffer.

The build and trial include no new paid assets. The trial uses the existing preview origin, a separate entry and fingerprinted assets with the runtime cache disabled. No stable homepage was replaced.

The first instrumented public check intercepted an external analytics request and timed out. A normal Chrome session from the host then opened the public wreck, cave and full game menu in 130, 131 and 72 seconds respectively. It verified 6 m starts, slow swimming, resuming and the three Caldera assets. The loopback run also passed. Loading time is network-dependent. Other devices remain unverified.
