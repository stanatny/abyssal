# Europa rescue bay, headlights and motion feedback

Status: the local follow-up is delivered as source-matched candidate `a95d82d280adfd95` on 2026-11-28: [open the verified review build](https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=a95d82d280adfd95) and select Europa. All118 affected tests, formatting, production build, independent physical fit, native controlled transport, new-resource ownership, eight paired desktop windows and compiled public admission pass. The47-second H.264 video and two actual-scene images are delivered separately with controlled settings stated. No commit, push, main publication or version change is performed or authorized by this appearance task. The previous HF candidate remains the comparison baseline.

## Scope and preserved baseline

The player asks for a more coherent setting around the capsule's berth, asks how it follows the character to the escape rendezvous, and suggests searchlights and visible propulsion during transport. This change dresses the existing shipboard rescue bay and makes actual movement readable. It retains the accepted HF pressure hull, three protected occupants, rescue sequence and physical destination.

The immediate baseline is the accepted [HF capsule and crew candidate](europa_rescue_hf_redraw_20261128.md), `b0c86bfc2ebdf1992ad5f067e7e97084a9ceb66e4d22048d9c3994fd3703bd54`, on `feat/europa-crew-rescue` at checkpoint `691c92a` plus its existing uncommitted work. The task's independent baseline receipt records 2,497 copied files: 1,653 runtime/script inputs, 365 documents and 479 tests. Source-before, source-after and copied-byte manifests agree. Its aggregate SHA256 is `c237b379be74ebb6969ce4fca1a0b536c81670b197f0b40e0c8d9fd2833cb2fc`. This is a snapshot of the accepted HF rescue, not the earlier procedural capsule or pre-rescue checkpoint.

The baseline receipt and current-turn evidence are retained under `.local/rescue_bay_motion_20261128/`, starting with `baseline/receipt.json`. Other map work, the separate Amazon and Scylla changes, formal main, original HF files, prior delivery receipts, previews and rollback archives remain outside this change's intended scope.

## A supported shipboard service bay

The capsule now sits within a continuous maintenance station aligned to the actual tilted research wreck. The bay uses metre-scale coordinates in the capsule's dock frame, without repeating the wreck's existing scale transform. Its manufactured supports meet the original ship deck rather than terminating above it.

The setting includes a segmented pressure-service wall with visible seams and framing; supported side maintenance walks, steps, rails and low tool edges; a three-cylinder life-support manifold; an emergency supply rack; fixed pressure plumbing; and loading/safety markings on the real deck. The service plumbing connects fixed equipment and cradle fittings, so departure does not drag an apparently attached hose through the ship. Thin painted markings have a small surface offset and no independent solid contact.

The diagnostic desk reuses the accepted `europa_lab_console_hf_mesh.json` asset through the shared Europa scenery loader. Its original shape and materials remain; its feet are fitted onto the manufactured walk. It retains independent reference ownership, so disposing this bay does not destroy a desk still used elsewhere. The surrounding maintenance architecture and fittings are runtime-built geometry, not newly generated HF surfaces.

Solid service fixtures have corresponding finite world contacts. The existing capsule route, release-console sightline and adult approach remain open. Geometric checks cover the whole 8 m / radius 2.4 m capsule, 25/30/32 m adult bodies, every authored route leg, 24 yaw directions and three pitch samples. These tests establish clearance for the sampled bodies and orientations; they do not replace a native escort run.

## Propulsion follows actual resolved travel

The escort still follows the player's physically retained route. It normally waits until the player opens the existing 25 m spacing, then advances through the checked trail at the existing maximum 16 m/s. Near the rendezvous, the existing final-approach logic removes the trailing slack and physically docks the capsule. No teleport, route shortcut, faster follower or alternative arrival flag is introduced.

`europa_rescue_motion.js` measures the final accepted three-dimensional displacement between `escort.previous` and `escort.position`, divided by the same positive finite motion timestep used by the follower. Sampling happens after ordinary-body contact guards can reject or roll back movement. Player distance, remaining route length and changing orientation do not stand in for travel. Measured speeds at or below 0.02 m/s are quiet; actual speed is retained, while normalized thrust is clamped to `speed / 16` in the range 0–1.

Consequently, a waiting capsule, pure turn or fully rejected movement produces no forward travelling jet. A partially blocked movement can still show the smaller displacement that actually occurred. A moving final approach retains propulsion even when the player is nearby. Inactive, invalid-timing and non-escort measurements return zero drive.

The two rear jet wisps, nozzle glow and fixed 24-point bubble wake respond to that measured thrust. They are visual-only nodes, separate from the protected physical hull, crew and canopy. Light and emitted water may extend beyond the hull without expanding its collision or attack target. The effect does not push either the capsule or another creature.

## Fitted headlights and bounded cover

Two small front lamp housings are fitted by ray intersection with the final HF hull, rather than placed at a nominal floating offset. Their origins and forward direction follow the displayed capsule position and orientation, including the ship's dock tilt.

The forward effect combines two finite scattering cones with **one fixed SpotLight without shadows** for nearby surface illumination. The light slot exists for the scene's lifetime; boarding, holding, driving and stopping change its strength and range rather than adding and removing lights during transport. The existing Europa point-light pool remains separate. The extra SpotLight can affect lit-material cost, so a low polygon count alone is not a performance result.

Each beam has a 36 m upper range. Its centre and four cone-edge rays query the indexed building/fixture contacts. Each ray also samples the actual seabed height and refines a detected floor crossing; the nearest result shortens the visible beam and the surface-light range, with a small clearance bias. This is bounded five-ray cover sampling: five indexed casts per beam, with up to nine terrain stations and six crossing-refinement steps per ray. Both headlights together have at most ten indexed casts and 150 height queries in the worst bounded update.

Finite sampling is not a pixel-exact shadow solution. Thin obstacles or terrain features between samples are not exhaustively proven occluders, and the SpotLight deliberately does not render a shadow map. Native views must inspect the real front lighting, selected wall/floor cases and normal player-camera visibility before visual acceptance is claimed.

Headlights illuminate the boarding and active escort states. Zero resolved movement can therefore retain useful forward illumination while its travelling jets stop. Rescued and failed mission states disable the transport beams and propulsion; the existing crew/integrity presentation remains responsible for their outcome feedback.

## Rejected effects views and the High-quality render correction

The first moving observer recording passed position/speed assertions but failed visual review: large black tiles obscured the capsule. It is retained in `motion_observer/` with `visual_review.json` explicitly marking the visual failure. It is not delivery media. A ray/height probe found no opaque world blocker between the unchanged camera and capsule, and the camera was about 21 m above the sampled seabed. Player-interior and silhouette overlays were inactive. Switching the SpotLight off did not remove the defect; Smooth rendering was clear, localizing the issue to the High postprocessing path rather than a confirmed physical obstruction.

The beam shader previously raised `1.0 - vUv.y` to a fractional power without clamping its domain. The final shader clamps that input to `[0,1]`. In a fresh context, the identical camera, capsule pose, full High pipeline, SpotLight strength and two visible beams then rendered clearly. The result is consistent with an out-of-domain fragment value contaminating bloom; no GPU numerical readback is claimed. `camera_light_probe/`, the interrupted HMR probe in `camera_beam_probe/`, and `camera_final_probe/high_final_unchanged_camera.png` retain the actual diagnostic sequence. No world geometry or normal effect was hidden to create the final accepted view.

The corrected original-speed observer clip in `motion_observer_final/` uses the actual follower on the existing refuge-to-rendezvous route, with a controlled player trajectory, observer camera, 25 m size, guardian prerequisite and protected physiology. It is a visual/transport-feedback demonstration, not unassisted play. The final source is `a95d82d280adfd950d84be599ee8055eaa7d87635187ab581cdc86ce70485385`; all 1,656 build inputs are recorded independently of the earlier rejected source identities.

## Pause, reduced motion and ownership

A zero-timestep paused redraw retains the last displayed beam/wake picture without rereading stale displacement or advancing the effect clock. Resuming uses the next real movement sample. Reset clears speed, thrust, clock, beam lengths, bubble visibility and transport-light intensity. Scene disposal removes the effects and privately owned geometry/materials; the shared HF diagnostic desk releases only its own reference.

A single private 16 × 16 RGBA radial sprite (1,024 bytes) softens the fixed bubble points. The water jets fade along their length rather than remaining hard luminous rods. The first hard-edge/square-point views are retained as superseded visual evidence; the current source keeps the same meshes, draw inventory and actual-motion rules.

Reduced motion suppresses the animated bubble wake while retaining steady navigation light and speed-dependent jet indication. The accepted crew breathing and status presentation continue to honor their existing reduced-motion behavior. None of these presentation states changes the breach timer, damage, repair, targeting or escort solver.

## Static cost and known scoped checks

The following inventory was measured by constructing the current production modules. It counts component geometry and nodes, including inactive effect capacity; it is **not** a measurement of actual frame draw calls, GPU time or device heat. Instanced geometry is counted with its instance multiplicity.

| Component                                            | Triangles | Mesh nodes | Other bounded capacity                                                |
| ---------------------------------------------------- | --------: | ---------: | --------------------------------------------------------------------- |
| Physical HF capsule, crew, fitted lamps and hardware |    44,322 |         21 | One transparent canopy; no lights inside the physical capsule         |
| Supported service bay                                |    21,730 |          5 | 130 contacts, 12 deck supports, seven fixture groups; no point lights |
| Separate transport effects                           |        72 |          4 | 24 bubble points; one fixed no-shadow SpotLight                       |

The physical capsule plus all feedback meshes/points totals44,394 triangles and26 renderable draws in the constructed inventory (24 points are reported separately from triangles), within the existing45,000-triangle/26-draw allowance. The physical capsule alone remains44,322tri/21 meshes. The service bay stays within its separately tested 22,000-triangle/nine-mesh allowance. Beam/plume transparency, the extra light's shader work and the additional world contacts still require runtime measurement; these inventories do not establish an optimization.

Current scoped production evidence:

- **Eight motion-feedback tests:** actual 3D speed, timestep equivalence at 20/30/60/120 Hz, quiet-speed threshold, stationary turning, contact rollback/partial movement, final approach, active/terminal gates, invalid inputs and input purity. The missing-module failure and subsequent pass are retained as `.local/qa/rescue_motion_red.log` and `.local/qa/rescue_motion_green.log`.
- **Thirteen scene/bay tests:** accepted capsule/crew fit, release and reset presentation, resource independence, supported deck fixtures, real HF desk contact, finite matching solids and the sampled full-body route/turn clearances. `.local/rescue_bay_motion_20261128/initial_tests.log` records 13 pass / 0 fail.

- **Thirteen feedback/cover/resource tests:** real cone vertices and off-axis thin-wall regression, rotated rays, nearest terrain/solid cover, fixed geometry/material/texture identities, pause and terminal handling, reduced motion, radial sprite shape and exactly-once disposal.
- **Final affected regression: 118 pass / 0 fail**, including these groups, material loading, Europa, arch feet, expedition objectives and independent Odyssey records. Evidence: `affected_final_tests.log`. Formatting and a production build pass with all 1,656 runtime/script inputs unchanged during the build (`delivery/build_inputs.json`).

These are scoped checks, not a whole-project regression or natural expedition acceptance. Native journey, measured runtime and public admission remain separate.

## Current-turn acceptance record

| Area                        | Current status     | Evidence and limits                                                                                                                                                                                                                                                                                                             |
| --------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Native bay appearance       | Passed             | Four matched before/after dock, front, close and ship-context views under normal High lighting, fog and occlusion; paused observer cameras are staged. `scene/before/` and `scene/after/`. Appearance is unchanged by the later beam-only numerical fix.                                                                        |
| Actual solid fit            | Passed             | Independent final fifteen posed-skin states include the new fitted lamp housings and show no surface escaping the unchanged8m/r2.4 body. The complete capsule and32m stress approach pass all original route legs and24-way turns. `fit/after.json`.                                                                            |
| Native motion and cover     | Passed, scoped     | Final original-speed observer run records717 genuinely moving frames; independently measured speed differs by at most4.14e-13m/s. Both lamps, soft jets and round wake are visible in actual High. Finite sampled cover/terrain and reduced-motion boundaries also have13 targeted tests. No continuous/per-pixel shadow claim. |
| Native rescue and lifecycle | Passed, controlled | Actual beacon/console input, pause, complete physical route and rendezvous pass. One ordinary hunter attack leaves80 integrity at safe delivery. Rescue at25m does not win; staged remaining lords+30m then win. Home clears effects. `native/native.json`.                                                                     |
| Resolved-motion fidelity    | Passed             | 4,667 escort frames contain4,408 moving and259 stationary frames; four actual blocked frames all show zero speed/thrust/bubbles. Maximum independent speed error7.05e-12m/s. `native/effect_frames.json`.                                                                                                                       |
| Private ownership           | Passed             | Targeted native texture/material/geometry/SpotLight shadow-holder release and fresh region-return owners; this is separate from the historical global plateau failure.                                                                                                                                                          |
| Paired performance          | Passed             | Frozen b0c baseline versus final source, serial populated High/Smooth docked-bay and actual moving-follower samples; exact controls and timing records are retained below.                                                                                                                                                      |
| Production checks           | Passed             | 118 affected pass/0fail, formatting and a stable1656-input production build, repeated after the final shader correction. `affected_final_tests.log`, `format_final.log`, `delivery/build_inputs.json`.                                                                                                                          |
| Public preview delivery     | Passed             | Exact new candidate URL, immutable artifact hashes, public resource admission and compiled native startup/affected flow; independent Amazon preview and archives retained.                                                                                                                                                      |

The full native route uses controlled growth, guardian prerequisites, scripted headings and assisted player physiology. Ordinary animals and the actual capsule follower/collision solver remain active. It establishes the transport, damage tolerance, completion and feedback described above; it is not an unassisted survival run.

The accepted rescue contract remains 25 m eligibility, deliberate Slow response/release, the guardian-first breach deadline and validated counters, 100 integrity / 20-point ordinary bites / two-second protection / one 35-point repair, actual safe delivery, then 30 m and all three local lord defeats for expedition victory. Food, normal populations, ordinary predator attacks, records and other map behavior are preserved.

## Measured new-effect ownership and runtime cost

Two native Europa → Hawaii → Europa cycles pass for the new owners. Each world has exactly one bay and feedback root with three crew. The three effect geometries, three materials and one radial texture each dispose once; the fixed SpotLight and its shadow holder each dispose once. Its shadow `map` and `mapPass` stay null. Returning creates fresh private owners rather than accumulating old effects. The independent HF desk reference remains separate. `ownership/report.json` records this limited ownership result; it does not establish a global all-world resource plateau.

The matched comparison uses the accepted b0c HF source and final a95 source, one headed Chrome158 context at a time,1280×800 DPR1, seed20261128,3s warmup and6s samples. Ordinary population/AI and game clocks remain active. Player growth, pose/path, supplies, camera, guardian prerequisite and moving-fixture capsule integrity are controlled. The second view uses the real follower at about10m/s rather than a stationary plume. All eight windows have no recorded page errors or long tasks; both source manifests are unchanged afterward.

| Quality / view  | FPS before → after | p95 frame ms before → after | Main-thread task seconds /6s before → after | Task change | Draws before → after |
| --------------- | ------------------ | --------------------------- | ------------------------------------------- | ----------- | -------------------- |
| High / bay      | 60.00 → 60.01      | 18.0 → 18.2                 | 1.324 → 1.309                               | -1.12%      | 136 → 143            |
| High / moving   | 60.01 → 60.00      | 18.1 → 18.1                 | 1.304 → 1.359                               | +4.24%      | 101 → 106            |
| Smooth / bay    | 60.00 → 60.00      | 18.1 → 18.0                 | 1.283 → 1.278                               | -0.41%      | 118 → 125            |
| Smooth / moving | 60.00 → 60.00      | 18.2 → 18.2                 | 1.237 → 1.299                               | +5.05%      | 71 → 83              |

These are short bounded desktop observations, not a measured optimization or heat/GPU result. Moving main-thread task cost rises4.24% in High and5.05% in Smooth, about0.15–0.17ms per displayed frame in these windows. The small negative bay differences are within the scope of a single short pair and do not establish a speedup. New draws/geometry/lighting have a real cost despite the observed60FPS. `performance/paired_europa.json` retains all samples and controls.

Only the two newly owned private QA Vite servers are stopped afterward, after checking their receipts, commands and listeners. Public preview7196, its tunnel and the independent Amazon service remain. The entire2,497-file baseline snapshot is rehashed unchanged after QA.

## Public delivery and preserved work

The final review URL is [https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=a95d82d280adfd95](https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=a95d82d280adfd95). All1,656 runtime/script inputs match the stable build receipt and all1,021 output artifacts match the installed preview. The prior runtime is preserved in `archive_before_candidate_a95d82d280adfd95`; replacements are atomic with the index installed last, and immutable existing asset names are hash-checked before reuse. Source identity, installed bytes and service/archive metadata are recorded in `delivery/fingerprint.json`.

Eighteen critical public files match local artifact hashes. Five private/source paths are rejected, a same-URL replacement probe refreshes, and the independent Amazon preview retains its accepted index hash. Compiled headed Chrome admission passes seven grouped checks: root startup with no development interface; actual Europa/Bermuda/Amazon/Odyssey selection, ordinary start/dive/pause/resume/Home; all four390px menu/Guide layouts in English and Chinese; and same-exact-URL reload in each language. No page, console, request or HTTP failure is recorded. One host cold-ready observation is38.232s; this does not establish a cold-load latency or physical-device target. See `delivery/public_bytes.json` and `delivery/public_ui/report.json`.

The47.0-second silent1280×800 H.264 video labels its actual screenshots, original-speed cut native escort, controlled moving observer and omitted middle route. It does not present staged growth, guardian prerequisites, headings, supplies or camera as natural play. The final capsule has80 integrity from one ordinary bite. The captions explain that delivery alone at25m is insufficient for victory. `delivery/media_manifest.json` records source clips, cuts and hashes. Two original screenshots show the supported bay and the actual moving capsule; their card and separate media-message resources were read back successfully.

Only six runtime files differ from the turn-start HF baseline: the coordinator, capsule, scene, and new bay/motion/feedback modules. The accepted source HF assets, other gameplay, populations and surrounding project files remain byte-identical within the runtime snapshot. Formal main stays`e28d326`; the separate Amazon worktree retains45 dirty entries and the Scylla worktree11. Their services/archives and original HF production files are preserved. The entire accepted baseline snapshot is rehashed unchanged. This follow-up stays uncommitted on`feat/europa-crew-rescue` at checkpoint`691c92a`.

## Historical limits carried forward

The preceding HF redraw's bounded paired samples recorded approximately **40.1% higher main-thread task time in the High living-area window** against its own earlier rescue baseline. Its strict lifecycle and separate cold-context diagnostics also did not establish a global all-world resource plateau. Model-specific ownership checks were a separate, narrower pass. The exact observations remain in the [HF redraw review](europa_rescue_hf_redraw_20261128.md).

Those are historical measurements and unresolved scope limits, not current validation of this bay, its new contacts or its SpotLight. This revision cannot inherit the previous 60 FPS observation as evidence that its own CPU, GPU or resource behavior is unchanged. Natural whole-expedition survival, physical-phone rendering/input/performance, cold entry, sustained temperature/power and unbounded session behavior remain unverified unless separately established and recorded for the final source.
