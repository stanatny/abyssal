# Eight-map progression audit

The December 2 audit found no additional confirmed progression-blocking defect
in the eight maps' tested critical paths. The full regression run passed 3,272
tests with zero failures and one existing Bermuda lava-coverage TODO.

The tested runtime is v0.11.35 / `0197981` with the current river HDR and
Mapinguari roar correction, candidate `890f255695443d04`. The audit records are
under the ignored `eight_map_acceptance_20261202` QA folder. This audit adds
verification documentation. The review remains uncommitted.

## Method and boundaries

The audit combines fresh native entry, ordinary prey capture, movement and
pause/restart checks with staged late-game encounters, actual quest interactions,
world collision checks and normal combat/objective APIs. Staged battles use
prepared body sizes and positions. Some runs also maintain test health/hunger.
Quest and victory flags are derived through their normal rules and main loop.

The evidence covers technical progression and settlement. Eight unassisted
start-to-finish survival runs, complete natural growth timing, all random layouts
in native play and physical-phone acceptance remain unverified. Selected
supplemental melee drivers timed out after their actor repositioning disrupted
encounters. Their rejected attempts remain in the QA record. Later rule-based
ending checks and corrected physical-contact probes are identified separately.

## Map results

| Map               | Critical path and observed result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hawaiian Waters   | Fresh 3 m entry, ordinary capture and growth, movement and pause passed. Four-character meal/combat/objective integration reached 30 m and a real defeat through normal APIs. Actual main-loop victory and Dive again reset passed. The runtime's selection of two lords from four remains compatible with the one-defeat objective.                                                                                                                                                                                                                                                                                                        |
| Ruins of Atlantis | All three randomized puzzle families passed focused solvability/retry/contact tests. Every one of ten actual key sites has a legal, unoccluded 30 m intake pose for each of four characters, 40/40. A native conch pickup, the selected mural's five contact stages, normal guardian settlement, chest contact, real win overlay and replay reset passed.                                                                                                                                                                                                                                                                                   |
| Bermuda Triangle  | A native 30 m cave run started with zero seals and the untouched jewel. Keyboard movement completed all three seals, 26 ordinary meals, jewel intake, north exit and physical rock closure. The actor finished with 78.73 health and 30.37 seconds remaining. Separate four-character rule checks exercised all four lord defeats and the secured-relic objective.                                                                                                                                                                                                                                                                          |
| Mariana Trench    | Fresh 15 m entry consumed ordinary prey. Four-character growth, four ordered gatekeeper defeats, all open/closed pressure-curtain crossings and bottom-arrival settlement passed. A supplementary staged 30 m run landed three actual main-loop melee strikes on each guardian and used native sprint movement through all four opened curtains, then reached the real win overlay at the bottom. This contact run maintained test physiology. Replay restored 15 m and all four closed curtains.                                                                                                                                           |
| Amazon River      | All four characters passed native entry, feeding, movement and pause/restart checks. A 115-second keyboard seed journey exercised cross-river navigation, destination acquisition, sprinting through the leaf jam, both beds and a failed timing attempt followed by a successful retry. Native staged fights landed three bites each on Yacumama, Rootjaw and Thunderbarbel. The ending integration used normal combat clocks/impacts for all four guardians, rejected Mapinguari bank/tree counters and accepted its water-recovery openings. Native planting then triggered the win overlay, and replay cleared seeds and lord progress. |
| Europa            | Fresh 3 m entry/feeding and pause/reset passed. The controlled rescue run landed the ship guardian's actual final contact, automatically departed through the ship, survived a real capsule hit, performed three ordinary-Orca sprint interceptions and a repair, and physically docked. Both planned ambushes and ambient attackers were exercised. The route has full-body witnesses for all four characters at 25 m and 30 m, with actual floor, ice ceiling, scenery and capsule constraints. Separate normal lord/goal contracts and mission reset passed. The escort pilot used physiology assistance.                                |
| Penglai Sanctuary | Fresh 15 m entry and ordinary feeding passed. All four characters used native keyboard climb, glide/stamina recovery and a second climb. Normal encounter clocks/impacts derived the four guardian defeats, Sage unlock and five Sage impacts. The main loop reached victory. Replay cleared the ward and defeat progress.                                                                                                                                                                                                                                                                                                                  |
| Odyssean Sea      | Four-character entry/feeding and death/restart checks passed. A staged native fight landed three actual eye contacts on Polyphemus. Normal combat APIs derived all four defeats for the final join. Native nose contacts solved four wind-board layouts, including a rejected submission and successful retry. Aeolus rose, the homeward route became ready, and actual arch entry triggered victory. Replay restored 3 m, zero stabilized boards and zero defeats.                                                                                                                                                                         |

## Failure recovery and access

Atlantis's arithmetic, reflected-light and mural families retain solvable random
layouts and retry paths. Existing tests cover adversarial random values,
reflected routes and the mural sequence search. The selected native puzzle and
chest path also exercised actual scenery collision.

Amazon's seed timing failure keeps the seed for another attempt. The new-round
checks clear both seed beds. Creature-damage seed drop/recovery remains covered
by its focused rules and integration tests. The cross-river native journey's
arranged predator was eaten normally, so that run does not establish a new
native drop/recovery receipt.

Europa's five-hit capsule tolerance, hit protection, ordinary-character
interception and one-use repair retain normal failure rules. A destroyed capsule
explicitly ends that round's rescue opportunity. Starting a new round restores
the idle capsule and integrity. An optional test target above a solid wreck
panel was rejected as a test-driver error, and the authored route was then
checked directly.

The eight Europa adult route witnesses each resolve 713 one-unit steps. Their
side lane remains within escort range and permits repair and docking. The
largest measured separation was 25 world units, below the 100-unit following
limit. Final repair and arrival distances remain within their respective limits.

## Remaining issue

The existing `bermuda_titan_lava_world` TODO concerns local direct-lava threat
coverage near the forepaw approach. It does not establish a blocked passage.
The current guarded wait is reachable, and the fresh native zero-seal
pickup/escape/closure sequence completed. This audit preserves that TODO rather
than counting it as a passed lava-coverage check.

No additional gameplay patch was indicated by the completed checks. The
preceding river HDR and roar correction is included in the tested runtime.

## Evidence index

The ignored QA root retains the full test log and baseline diff, plus these
group records.

- `hawaii_mariana/contracts.json`, `native.json` and `mariana_combat.json`
- `atlantis_penglai/readout.md` and `settlement_receipt.json`
- `bermuda_europa/summary.json`, `bermuda_native/report.json` and
  `europa_native_final/report.json`
- `amazon_odyssey/characters.json`, `amazon_component_complete.json`,
  `odyssey_component_complete.json` and the independent seed/combat receipts

Screenshots are controlled verification evidence. Times shown on staged victory
screens are not natural completion-time measurements.
