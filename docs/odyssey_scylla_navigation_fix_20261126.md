# Scylla building-entrapment correction

## Turning follow-up — 2026-11-27

The player confirms that Scylla no longer sticks, but rejects her turning. This reopens the visible-motion finding: the following 26 November evidence remains a dated clearance result, not acceptance of natural turning.

The previous generic recovery selected one of 26 world directions while holding the body still. At 30 Hz the two real gate approaches contain 171.42 m and 397.04 m of movement more than 15 degrees away from the anatomical forward direction, including 80.48 m and 215.71 m backward. Same-phase velocity can reverse 180 degrees in one frame even while the earlier body-angle test passes. A new per-frame displacement/body-forward regression fails on that candidate.

Scylla now uses one forward-only arc controller for ordinary movement and obstruction recovery. It predicts up to 43.2 m of the real pitch-limited turn with the existing 27 body-clearance probes, selects from eleven bounded alternative arcs when required, and holds a selected goal briefly instead of alternating world-axis retreat vectors. Short safe prefixes permit staged progress through narrow passages. Planning is cached for at most 0.45 s, with earlier review for a shorter prefix. An inward steering preference anticipates the territory boundary while preserving its original 192 m hard limit. The actual next body sweep is always checked before moving. Phase changes discard the prior detour; pause freezes the cache and restart clears it.

Actual displacement and orientation derive from the same original Scylla steering function. There is no sideways/backward translation fallback, teleport, stationary torso pivot, new animation timer or extra mesh/effect resource. The accepted geometry/skin, combat sections, lengths, speed, attack eligibility/timing, six mouth emitters, food, buildings and other guardians remain. The preceding building-clearance correction is retained.

### Verification

The affected batch passes 278/278, including the strengthened real-building, forward-alignment, same-phase velocity-continuity, pause/locked/solid-obstruction and reset checks. Existing clear-water turning/volley and Amazon/Penglai recovery coverage also pass.

An independent audit covers the six 75-second building cases plus a 120-second fixed target and 180-second moving target. All 32,676,000 posed HF vertex checks are outside building solids. Minimum displacement/forward dot product is 0.9999999999999991. Same-phase maximum velocity turns at 20/30/60 Hz are 2.987/1.991/0.996 degrees; no 180-degree flip remains. All six cases complete the actual attack/recovery/return/patrol phases. Return travel is 176.4 m per 30 seconds with zero return stall; the longer cases' longest stationary period is the normal 5.5-second locked attack. Maximum home distance is 188.10 m and pitch remains within 0.38 rad.

A separate Node diagnostic without vertex scanning measures mean encounter update of 0.160–0.362 ms, maximum 6.005 ms and at most 2,603 obstruction calls in a frame. This is bounded CPU evidence, not browser FPS, thermal or physical-phone acceptance. The matched 18-second native AFTER uses the same fixed world camera as the neutral BEFORE. It includes 84 real detour samples; a separate real avoidance/return run includes 280. Sampled travel/body-forward offsets stay within 1.069 degrees with no backward or large sideways samples. Six real mouth shots, physical return/dormant travel, seven more patrol seconds, pause and restart pass with natural health/hunger and no protection or NPC writes. The BEFORE did not trigger the old retreat defect and is not labelled a bug comparison. Deep lighting and a small tail in the wide view limit fine head/tail visual judgment; retained footage is not promoted as complete visual acceptance.

The new source-matched preview is https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=1f8a04e9eb3d2704. It contains 1,627 production/script inputs and 1,012 installed artifacts. Relative to the prior candidate, only encounter dispatch/reset and swimming-recovery dispatch change, plus the new Scylla controller; all raw assets and the other 1,624 inputs are identical. All twelve public resource samples match the build, eleven compiled native/bilingual/narrow/start/dive/pause/Home/reload checks pass with no errors, and same-address live refresh and private-path rejection pass. The Amazon public index remains unchanged. Main/Pages stays v0.11.33 / `e28d326`, without a new commit or push. The prior runtime, immutable hashed assets, services, failed prototypes and scoped evidence remain preserved.

## Historical checkpoint — 2026-11-26

Date: 2026-11-26. Local review candidate based on formal v0.11.33 / `e28d326`, on `fix/odyssey-scylla-building`. No commit, push, version change or formal-site update is authorized by this bug report.

## Reproduction and cause

On the actual populated Odyssey terrain, approach Scylla from the original home plus `[60, 60, -70]` or `[80, 0, -70]`. The first path catches her at `echo_gate_beam_-1`; the second catches her at `echo_gate_column_-1`. A 90-second baseline case remains motionless for its final 69 seconds. At the first stop, 3,651 of 43,568 posed HF vertices lie inside the beam.

Scylla had only a zero-radius root-line obstruction check. Her deliberately bounded turning arc makes the four local steering candidates nearly identical at a nearby obstruction, and she had no swimming recovery. Existing pursuit tests used empty water and did not exercise these actual buildings. The new real-world regression fails on the published source: after the target leaves, return travel is zero.

## Bounded correction

- Enable the existing world-navigation and swimming-recovery paths for Scylla. Initial placement now fits the real body and starts 14 m higher at the same horizontal home; terrain, buildings, gate layout and territory remain unchanged.
- Add twenty longitudinal, triangle-derived navigation slices with 0.06 normalized animation padding. Alongside the original seven core probes, these cover the six heads, necks, paddles and tail. They are separate from the seven combat-body sections: player contact, weak spots and attack eligibility do not grow.
- Keep Scylla's existing upright, pitch-limited, body-sized turning arc in the swimming recovery branch. A generic sharp recovery turn fails the new arc regression. Only an already obstructed route can invoke the bounded, collision-checked one-second retreat; ordinary swimming and locked volleys retain their original behavior.

The accepted HF geometry, textures and rig, 54 m length, 26 m/s pursuit, six mouth emitters, attack timing, damage, 25 m/three-hit counters, food populations and all other guardians remain. The Amazon candidate, formal main and existing preview processes are preserved.

## Verification

The staged sequence approaches each obstruction for 45 seconds, then leaves for 30 seconds. At 20, 30 and 60 Hz, it checks bounded steps and turns, swept body clearance, sampled actual skin, return movement, pause and reset. Separate red checks retain the original zero-return failure, the incomplete-core-only skin penetration and the too-sharp generic recovery turn.

An independent audit checks all 43,568 posed HF vertices once per active second across all six cases: 19,605,600 vertex checks against nearby rotated building solids, with zero intersections. Return travel is 130.4–152 m in 30 seconds, with no stationary return interval. Every case reaches windup, attack, recovery, return and dormant phases. Maximum pitch stays within the existing 0.38 rad limit; navigation has 27 finite probes while combat remains seven sections.

The affected automated batch passes 278/278, including Odyssey terrain/objectives, Scylla skin/swimming/volleys, encounters and the existing Amazon/Penglai recovery consumers. Formatting and the production build pass.

Two actual populated native scene runs use only a staged 30 m body and initial approach/facing, with no guardian, protection, health, hunger, clock or puzzle writes. They verify six distinct real mouth emitters (zero release-origin error), 56.05 m pursuit span, continuous return movement, then 13.16 m movement during seven further dormant seconds. Pause, restart and projectile cleanup pass with no page errors. Return switches to patrol before reaching the exact home centre; the camera is small/occluded in parts of the recording, so that footage is not used as an exhaustive visual no-clipping proof. The independent posed-skin audit supplies the geometric evidence.

Candidate `a6dcc4bbd0fdb681` is available at https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=a6dcc4bbd0fdb681. All 1,626 production/script inputs and 1,012 installed artifacts are fingerprinted. Twelve public samples match the build, private paths remain blocked, same-address live refresh passes, and the Amazon public index is unchanged. Ten compiled public flows pass: native Odyssey selection, bilingual/narrow Guide, normal 3 m start/dive, pause/resume and Home. A remaining browser reload passes separately after correcting a reused formal-site pathname assertion to the preview's root path; the original harness failure is retained and is not a game failure. The public build exposes no development interface.

The previous candidate runtime is archived, immutable old hashed assets and the existing preview processes remain, and local/remote main stays `e28d326`. Development-only service is stopped after inspection; the reviewed public preview remains running. Raw reproduction logs, audits, scoped captures and delivery fingerprints remain in ignored task evidence.

## Scope and limits

The mechanical regressions use staged target positions and protection to isolate NPC movement. Native verification separately labels its initial adult body and approach station. Neither establishes an unassisted juvenile-to-victory expedition, physical-phone performance, sustained device temperature or exhaustive clearance at every possible player position. The correction does not alter puzzle rules or guardian balance.
