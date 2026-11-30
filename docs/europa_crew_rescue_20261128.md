# Europa crew rescue and protected escort

Appearance follow-up: the player subsequently requested a Hugging Face redraw of the capsule and its occupants. Read [the new appearance review](europa_rescue_hf_redraw_20261128.md) for its current assets, preview and scoped checks. The functional evidence and `5a247483c6c2d594` identity below describe the preserved pre-redraw rescue baseline.

Status: local review candidate completed and verified on 2026-11-28; native interaction, scoped performance and compiled public admission pass. The user requested a checkpoint before this change. The accepted three-map candidate was committed locally as `691c92a`; Europa work is isolated on `feat/europa-crew-rescue`. No push, release or version change is authorized.

## Player contract

Europa now requires three independent accomplishments in one living round: reach 30 m, defeat all three local lords, and deliver the crew escape capsule to the external rendezvous. Prior Europa records remain stored under their original ruleset and do not count as rescued runs.

At 25 m, the player can deliberately respond to the research ship's distress beacon by holding the existing Slow control (K on desktop, Slow on touch) for 0.8 seconds within 15 m and clear line of sight. A first actual validated counter against the ship's existing Lumen Stalker also starts rescue. Merely approaching the ship while growing does not consume the crew's time.

The initial compartment-breach deadline is 120 active seconds. The first two validated counters each earn 10 seconds, at most 20 in total. The existing 25 m damage gate and three-counter lord rules remain. Defeating Lumen Stalker stops the deadline immediately. A kill strictly after the deadline cannot reverse crew loss. Menus, pause, hidden tabs and terminal states do not advance the rescue clock.

The player enters the actual living compartment through the accepted adult-size ship route and approaches the release station. Crew remain protected inside a sealed capsule with independent integrity. They are never ordinary food, torpedo targets or members of the ordinary human population. The capsule follows the player's physically traversed route at bounded speed and keeps separation. Walls and blocked corners cannot be bypassed through interpolation or catch-up teleportation.

The external route includes one optional repair refuge and a rendezvous. Existing nearby large predators can pursue the capsule, with at most two selected hunters and their original depth, territory, windup, motion and cover constraints. The player can intercept bites or eat an eligible attacker. Normal feeding resolves before any capsule hit, so an eaten predator cannot attack afterward.

Capsule integrity starts at 100. An ordinary bite removes 20: four hits are survivable and the fifth destroys the capsule. A shared two-second protection interval prevents stacked contacts from consuming all integrity in one burst. Each first physical attack contact receives a monotonic sequence number, including contacts rejected during protection; a rejected contact cannot be retried for delayed damage. The refuge repairs up to 35 integrity once, without consuming its use at full integrity. There is no short second escort countdown. Both the living player and the physical capsule must reach the final rendezvous; remote arrival flags cannot complete rescue.

Breach or destruction permanently fails rescue for the current round. A late guardian defeat, repair or arrival cannot restore eligibility. Restarting creates a clean rescue state; delivered crew cannot be attacked afterward.

## Presentation and scope

Reuse the accepted Europa research ship, Lumen Stalker and articulated human assets. The sealed capsule uses fitted hard-surface pressure components, visible protected crew, integrity lamps, damage feedback and a marked refuge/rendezvous. New fixtures use the ship's actual tilted, scaled transform. The small berth is separate from the adult release approach. The existing fixed three-light pool remains; the rescue does not add a growing set of point lights.

The mission panel shows the current breach deadline or capsule integrity, while short contextual guidance explains activation, boarding, escort, obstruction, repair, delivery and failure. English and Simplified Chinese remain supported. Rescue warnings take precedence over generic growth advice.

No movie reenactment, ordinary human spawning, extra predator population, stock reduction, AI throttling, main publication or change to other maps is included.

## Verification record

- Checkpoint: all 1,631 production/script inputs and 1,012 artifacts matched the previously delivered `815c33fc79dc0397` candidate before documentation-only acceptance notes; checkpoint commit `691c92a` adds no gameplay beyond that candidate.
- Rules: test-first missing-module failure; 14 focused cases pass, including exact deadline precedence, bounded extensions, repair, five-hit failure, terminal latches, reset and a reproduced 60/120 Hz two-second-protection rounding edge.
- Escort: test-first missing-module failure; independent module checks cover bounded breadcrumbs, actual corner sweeps, physical final docking, cover and player interception. Full-world adult-route sweeps and the final scoped native integration checks pass; controlled prerequisites and remaining natural-play limitations are recorded below.
- Production build, compiled public admission and scoped native/performance checks pass for the rescue candidate identified below. The earlier combined-map preview remains archived and is not a rescue build.

### Route and food audit

The authored dock-to-rendezvous route is about969m. At the normal12m/s cruise this is approximately81s before bends and detours. A25m character consumes about2.55 hunger per second;100 hunger lasts about39s without food. A staged pilot that flies the route without foraging is therefore a transport test, not a natural-survival clear.

No extra meals or predator clones were added. Normal legal placement contains18m Bell Carriers about41–49m from the external breach-to-refuge leg, with111 nutrition at25m. Existing21m Siphon Colossi around115–118m from the refuge provide123 nutrition; legal adult/capsule detours are clear. The final24m Spiral Grazer needs an elevated adult approach rather than a direct floor-crossing line. These are geometry and initial-placement measurements: live prey move, and pursuit, feeding and starvation remain actual gameplay. Players should forage before hunger is nearly empty; the escort stage has no second deadline.

The original proposed endpoint was outside reliable live-predator acquisition. The final rendezvous instead sits in the existing Void Siphon depth/territory basin, about113m from its authored home. Capsule-only clear-sight discovery is180m with240m retention; the ordinary player-hunting ranges, stock, depth gates and attack phases remain unchanged. A deterministic normal-placement route check confirms only legal existing hunters are acquired, at most two.

### Physical-contact audit

The capsule remains a solid mission-owned body after safe delivery, while crew are no longer targetable. Capsule motion queries the shared exact static spatial index and current nearby ordinary/guardian bodies. NPC contact correction is independent of damage, cooldown and the two-second protection interval. It clips the actual posed body sweep and reports overlap or world rejection rather than performing a deep recovery teleport.

An actual accepted32m Void Siphon approaches the complete8m/r2.4 capsule at30m/s over60Hz steps in three capsule orientations. Its unchanged nominal mouth produces a genuine bite seven frames before the core first needs to stop. The tests therefore verify that physical blocking does not silently make crew immune; no enlarged bite radius or new damage rule is used.

### Development evidence excluded from acceptance

The first headed pilot verified actual K beacon activation, paused countdown and nose/Slow release, then reached the external refuge leg. A concurrent scene save triggered Vite reload and invalidated the remaining pilot; that partial recording is excluded from full-escort acceptance. A1440px English screenshot also exposed mission/radar overlap; it was corrected and the final60-state layout audit below passes. Neither an interrupted run nor a reachable server is reported as a completed preview.

### Final functional evidence

The final headed native pilot uses actual K beacon activation and actual nose/Slow console release. It physically escorts the complete capsule through the sloped living quarters, alternating wide doors, side breach, refuge and deep rendezvous. A real resident Void Siphon acquires and bites it, leaving80 integrity. Actual physical arrival completes rescue; the expedition remains active at25m with the other lords undefeated. Staging the remaining lord prerequisites and30m afterward wins through the actual objective. No rescue event or arrival flag is injected. Body length, guardian prerequisites, scripted heading and survival supplies are explicitly controlled; this is not an unassisted whole-expedition clear.

An earlier complete-route pilot exposed a real contact deadlock at80 integrity. The resolved contact guard snapshots bounded nearby NPC transforms before movement, validates their final posed bodies, and rejects an overlapping turn/animation while retaining the capsule's previously checked escape movement. It does not recover either actor through a wall. A continuous240-frame actual-rig regression proves departure, later animation resumption and unchanged mouth reach. The final full pilot then reaches the rendezvous; both failed attempts and the correction remain in ignored evidence.

The protection checks retain four distinct scoped observations. An existing Void Siphon's actual attack hits a player placed once on its committed approach: the native bite notice appears, player health falls100→52 and capsule integrity stays100. This is a controlled interception reaction, with no ordinary-NPC position, home or phase edit. A separate natural pursuit against a staged capsule produces100→80→60→40→20→0; four hits remain survivable and the fifth fails. Later30m/all-lord prerequisites cannot revive the failed mission. A staged real refuge arrival repairs40→75 once, while a second wound cannot reuse the station. A native-started rescue with a staged0.1s remaining deadline expires on the actual active frame despite player invulnerability. An English QA matcher initially omitted the past tense “bit”; its assertion was corrected using the preserved raw native event, without presenting that correction as a new browser rerun.

Nine input cases pass: Orca, Squid, Zombie Shark and Mechanical Shark at25m and30m using native keyboard input, plus390px emulated touch Slow. Squid's forward capture point releases the console while its rear point is outside range. Pause, Home, restart, capsule pose/crew ownership and mission reset pass. Three Europa→Hawaii→Europa cycles settle, after the excluded first warm-up, at225 geometries/399 textures/163 programs in Europa; the corresponding Hawaii samples settle at243/421/179. This is a bounded resource plateau, not an infinite-session proof.

English and Chinese HUDs pass60 staged layout states across1440×900,960×540,390×667,320×568,844×390 and667×375, covering all five active/terminal rescue phases with Sonar activated. No primary text clipping, overlapping controls, viewport overflow or inaccessible Slow button was observed. Only secondary sonar counts yield space on short rescue screens; scanning and controls remain. These are desktop-browser touch/viewport emulations, not physical-phone acceptance.

The first broad regression ran3040 cases:3031 passed, eight existing contracts needed updates, and one existing Bermuda TODO remained. The updates preserve the original822 Europa solids' exact hash while separately accounting for new rescue fixtures, preserve Odyssey's existing record identity alongside Europa's new bucket, add the new Guide entry, and extend the actual-HUD test fixture for its extra status node. The affected186-case follow-up passed; subsequent contact-guard checks14/14 also passed. The final full regression completes3044 cases:3043 pass,0 fail and1 existing Bermuda TODO. The TODO is the previously documented pre-forepaw direct-lava waiting-pocket coverage, not a newly introduced rescue regression. Its known limitation remains open.

Evidence names: native.json/native.log and their excluded interrupted/deadlock predecessors; final_leg.json; deep_probe.json; protection_verification.json and its raw timestamped runs; rescue_lifecycle/report.json with actual close/far scene views; rescue_hud/after.json with bilingual screenshots; affected_final.log; pose_guard_integration.log. All source, raw art, ordinary stock and other maps remain preserved.

### Paired desktop performance

Serial headed Chrome,1280×800/DPR1, identical seed,3s warm-up and6s sample, High/Smooth: the accepted checkpoint and candidate use the same protected25m actor and fixed observation station/camera. Ordinary ecology, AI and clocks remain active. The candidate's deep capsule is held in a controlled escort state and its integrity is replenished solely to keep the stress sample active. These samples measure added-content cost, not natural progression, attacks or physiology. No competing browser or Node benchmark ran during measurement.

| View / quality  | Baseline task seconds | Candidate task seconds | Change | Candidate FPS | Frame p95 | >50ms tasks |
| --------------- | --------------------: | ---------------------: | -----: | ------------: | --------: | ----------: |
| living / high   |                 1.220 |                  1.363 | +11.8% |         60.00 |    17.9ms |           0 |
| deep / high     |                 1.743 |                  2.068 | +18.7% |         60.00 |    17.9ms |           0 |
| living / smooth |                 1.147 |                  1.292 | +12.7% |         60.00 |    18.1ms |           0 |
| deep / smooth   |                 1.634 |                  2.023 | +23.8% |         60.00 |    18.1ms |           0 |

New crew, capsule, fixtures and pursuit add11.8–23.8% measured main-thread task time, approximately0.40–1.08ms per displayed frame in these samples. The candidate remains near60FPS and has no measured>50ms warm-sample tasks. This is an observed content cost, not a performance improvement. It does not establish cold-entry, physical-phone, sustained thermal or unassisted whole-round acceptance. All eight samples have no page/mode errors and runtime source hashes stay unchanged; full counters, actual screenshots and per-file source identities are in performance/paired_europa.json.

## Playable candidate and delivery

[Open the Europa crew-rescue candidate](https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=5a247483c6c2d594). Choose **Europa**, then **Begin expedition**. This temporary review preview is separate from formal main and GitHub Pages; it retains the normal3m start and does not expose the development control interface.

1. Feed to25m before deliberately starting rescue. Follow the ship distress landmark; within15m and clear sight, hold **K / Slow swim** for0.8s. A first valid Lumen Stalker counter can also start it.
2. Defeat the ship's Lumen Stalker before the120s initial breach countdown expires. The first two validated counters each add10s. The usual25m eligibility and three-counter requirement remain; watch actual warning and recovery windows.
3. Enter the research ship through its adult-size route. Bring the actual forward capture point within6m of the living-compartment release console and hold **K / Slow swim** for0.5s. The capsule releases with all three protected crew aboard.
4. Lead the physical capsule out through the ship's wide passage and side breach, then toward the rendezvous marker. Keep eating on the way. Stay with the capsule, intercept or remove eligible hunters, and use the marked repair refuge once if needed. Hull100 tolerates four ordinary20-point hits; a fifth fails rescue. The shared2s protection interval prevents stacked burst damage.
5. Bring both player and capsule to the rendezvous. Safe delivery records the rescue but does not bypass the expedition's30m and all-three-lords requirements. Crew loss fails this round; restart rather than attempting a late revival.

Build identity: `5a247483c6c2d594811cc3f9881c72cdc52e5d6b3082b4f9b6f5b6990d6226b5`; all1,638 runtime/script inputs match the fresh build receipt and all1,016 runtime artifacts match the installed preview. Fifteen critical public assets match their byte fingerprints, private source/configuration paths are blocked, and the independent Amazon preview remains unchanged. Runtime source equality is per file; differing aggregate-hash encodings in individual QA tools do not indicate a source difference.

The compiled public browser checks pass seven grouped checks: expected version and absence of the development interface; native start/dive/frozen pause/resume/Home in Europa, Bermuda, Amazon and Odyssey; and all four menus/Guides at390px in both English and Chinese, including exact-URL reloads. The Europa Guide contains the actual new crew-rescue entry. There are no recorded page errors, failed asset requests or bad HTTP responses. These are host-side public-origin checks, not proof from the user's own device or network.

The final production build and formatting checks pass. The3044-case final regression reports3043 pass,0 fail and the1 existing Bermuda TODO. Other worktrees, formal main, accepted raw assets, ecology stock, live preview services and rollback archives remain preserved. The previous candidate is checkpointed at `691c92a`; this rescue implementation remains uncommitted on `feat/europa-crew-rescue` for review. No push, formal publication or version bump was performed.

Delivery includes the complete design/verification document and a72.44s H.2641280×800 video with its actual-scene cover. The video is silent and uses original-speed, explicitly cut excerpts. It starts with a paused close view, shows native activation/release and physical ship travel, separately demonstrates a real intercepted bite and the five-hit failure, then returns to the successful transport run and final objective. Captions identify staged body length/guardian prerequisites/survival supplies, scripted route heading, independently placed interception/failure scenarios, and later staged remaining victory prerequisites. It is a controlled functional demonstration, not an unassisted whole-round playthrough. The failed-capsule clip is not revived to create the later success. Source clips, in/out times, captions, hashes and output codec are retained in the ignored media manifest.

Remaining acceptance limits: natural whole-expedition pacing/foraging and complete unassisted rescue, physical-phone rendering/input, cold-entry performance, sustained device temperature/power and infinite-session resource behavior have not been established. The paired desktop measurements show an added content cost, not an optimization claim. The inherited Bermuda waiting-pocket TODO remains separate and open.
