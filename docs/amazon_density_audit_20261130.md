# Amazon ecology density audit — 2026-11-30

> Historical audit of candidate `61e9806539eb8a16`. The later player-authorized [feeding-layer candidate](amazon_feeding_layers_20261130.md) supersedes its read-only/current-preview status; original measurements and limits below are retained.

## Result and checkpoint

The current expanded Amazon has the intended total population, but its deep-layer and local encounter coverage is thin. The player's impression has concrete support. A correct total stock and the earlier horizontal-density result do not establish comparable encounters throughout the larger, deeper, murkier river. This audit applies no ecological or balance changes.

The requested preceding local commit is **`2f6f1fd1bd06e17e89cfa84d4faf0ba39797901a`** (`2f6f1fd`, 13 files, following `de620a9`). It stores the accepted Guide/Squid/presentation work. All **1,674 runtime/script inputs** remain exactly those of delivered candidate `61e9806539eb8a16`, with **1,026 accepted build artifacts**. No push, main merge, version change or formal publication occurs. The audit then runs on the separate local branch `audit/amazon-density-20261130`.

**[Open the current committed-code preview](https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=61e9806539eb8a16)** and choose Amazon River. This is the expanded local candidate; formal main `e28d326` / v0.11.33 still has the pre-expansion Amazon. The audit does not claim to have changed the preview's population.

## Inventory is present

| Measure                            | Pre-expansion frozen baseline | Current expanded candidate |
| ---------------------------------- | ----------------------------: | -------------------------: |
| Ordinary ecological actors         |                           409 |                      1,129 |
| Ordinary kinds                     |                            20 |                         20 |
| School groups                      |                            48 |                        134 |
| Individuals in schools             |                           348 |                        998 |
| Independent residents              |                            61 |                        131 |
| Protected nursery residents        |                           170 |                        170 |
| Ordinary actors at least 12 m long |                            19 |                         34 |

The one registered regional rare is separate, giving 1,130 registered NPC slots in the current native observations; guardians are tracked separately. These counts describe ordinary ecology/food actors, not decorative rainforest scenery. The same-source final placement audit settles all 409/1,129 requested actors without a failed initial/formation placement. Replacement-position probes for the corresponding snapshots are legal too. The original 170 nursery homes/points remain unchanged.

These placement/replacement probes are deterministic offline function calls, not a claim that every timer was observed in native play. Normal school/independent replenishment waits 18/28 active seconds and returns to the authored school slot or resident home. All 134 schools are fixed habitats and all 131 independent actors are residents. They move and react normally, but the player-relative relocation path does not refill an empty deep layer. No new lower live-population budget or shorter High/Smooth animal visibility radius is found.

## Depth and substantial food did not keep pace everywhere

In the frozen initial-layout probe, **933/1,129 actors (82.6%) are shallower than 200 world-depth units**. The deepest ordinary actor is about 646; none is initially placed below 650 in that probe, while the bed reaches about 794. The displayed HUD depth is four times world depth: 200/650 world units correspond to 800/2,600 displayed metres. Fish can later move or pursue; this is not a claim that no actor can ever enter a deeper point in any random round.

Four current lower-basin points have **zero ordinary initial actors within 200 world metres**:

| Lower-basin point   | World position       | Initial ordinary within 200 m |
| ------------------- | -------------------- | ----------------------------: |
| Below Yacumama      | −416.01, −545, −1500 |                             0 |
| Near snake-pool bed | −416.01, −625, −1500 |                             0 |
| Below Rootjaw       | 367.48, −720, −2050  |                             0 |
| Near Rootjaw bed    | 367.48, −765, −2050  |                             0 |

Independent offline checks fit 3 m/30 m body shells in two headings against the actual terrain footprint and the current 3,496 static plus 28 floating-timber contacts. They exclude guardian bodies, exact posed skin, full connected routes and normal motion. Thus they establish a real lower-water habitat gap at plausible stations, rather than a naturally completed journey to those points.

The wet horizontal area grows about **2.48×**, while the terrain-column water model grows about **5.40×**. Outside the unchanged nursery, that model grows **5.71×** while stock grows **4.01×**. Stock per unit of that external column model is consequently about 70.2% of before. The model integrates bed-to-surface/island-ceiling columns and rejects bank solids; it does not subtract every prop, enforce horizontal whole-body clearance or prove connectivity. It is **not** a measured playable volume or a prescription to multiply population by 1.42. A 5 m resample gives a similar 5.405× ratio. The earlier approximately +11% inventory per horizontal wet area remains mathematically correct, but was an insufficient denominator for this player's deeper exploration concern.

At adult sizes, size-eligible food is also different from a substantial meal. The shared reward/hunger calculation gives a 25 m animal only about 9.5–12.5 seconds of nominal hunger supply from a 7.8 m prey at the sampled depths, and a 30 m animal about 5.6–7.4 seconds. Those calculations exclude search, failed contact, danger, actual hunger caps, healing/growth allocation and travel. The ecology evidence reports continuous rewards and a labelled 20-second-supply diagnostic; the native CSV separately uses nutrition-at-least-20 hunger points. Those two analytical thresholds have different units and neither is a gameplay rule or an established balance target.

## Actual running-map observations

Headed desktop Chrome observes the exact same production gameplay sources on a private local development server, using the existing development-only observation interface. That interface is absent from the ordinary public build. There is no NPC, AI, danger, food, clock, invulnerability, respawn or post-setup vital correction. The 3 m case starts normally. Each outer case starts a new ordinary round with one initial body-size/position/facing setup, then ordinary K slow-swim and short native steering. The random generator is not overridden.

Statistics below use playing frames only, before terminal death. Each count is a Euclidean 100 m neighbourhood of the moving player. The same-layer column also requires vertical difference no more than 25 m. NPC-root projection is only a camera/frustum diagnostic: it does not establish visible mesh area or unobstructed sight.

| Station / body           | Active samples | NPC neighbours ≤100 m: median (range) | Same layer ±25 m: median | Root-in-camera proxy: median | Fog density: median | Final health |
| ------------------------ | -------------: | ------------------------------------: | -----------------------: | ---------------------------: | ------------------: | -----------: |
| Nursery / 3 m            |             24 |                         136 (119–170) |                      136 |                           47 |             0.00720 |        100.0 |
| Outer river / 10 m       |             18 |                              9 (8–10) |                        6 |                            1 |             0.00971 |         39.0 |
| Blackwater oxbow / 10 m  |             10 |                            38 (25–46) |                       11 |                           10 |             0.01458 |          0.0 |
| Rootjaw outskirts / 25 m |             16 |                               3 (0–8) |                        2 |                            0 |             0.00841 |          0.0 |

The nursery remains visibly rich in small schools. The outer river has much thinner near food; one ordinary capture occurs and the player grows normally. The blackwater image contains faint upper schools and a real pursuit warning. The adult basin image shows Rootjaw close by with little ordinary prey in front. The four actual screenshots represent different current stations/body sizes, **not a matched before/after density experiment**.

The nursery and outer-river samples end alive; the blackwater and adult observations end in real deaths and are retained. These are not survival passes. No per-attacker damage-settlement trace was installed, so those deaths are not attributed to one species or to starvation. They do not prove that the map cannot be completed, and the short slow-swim observations are not optimal combat or a natural growth/full-expedition playtest.

## Murk is a separate contributor

Current authored fog ranges from about 0.0072 to 0.0175, versus the old depth rule's roughly 0.006–0.007. At the two oxbow reference points, the installed FogExp2 shader theoretically retains about 11–12% of original contrast at 100 m camera-axis depth, against about 66–68% under the old same-depth rule. This is optical contrast, not a detection probability or a claim that an old playable point existed beyond the former map bounds.

The blackwater native neighbourhood has a median 38 NPCs within 100 m, but only 11 at the player's own layer and many faint small targets. That is a different phenomenon from the near-empty deep basins. High/Smooth visibility radii remain the same source function as formal main: 115/150/190 m and 95/120/150 m for lengths below 1 / below 7 / at least 7 m. Those limits and camera orientation can further restrict what is drawn, but were not reduced by the previous runtime optimization.

## Recommended next candidate

1. Preserve the 170-resident nursery, the 20 kinds, original individual food values, shared hunger/combat rules and the intended blackwater danger.
2. Rework explicit medium/deep habitat anchors along ordinary travel and both lower-basin outskirts, with several vertical feeding layers at useful visible distances. Prioritize medium/large edible reserve prey for 25/30 m characters, including genuinely deeper traversable water, and fit homes/normal replacements against the actual bed, roof and props.
3. Retain murky regions while placing discoverable near-field schools or feeding-route cues at their boundaries and in the player's intended water layer. Keep residents returning to valid authored habitats.
4. Compare a bounded distribution candidate before choosing more total stock. Measure actual useful encounters, normal replenishment, guardian-outskirts reserves, whole-body routes and CPU/resource costs. Do not use the model-volume factor as an automatic multiplier or alter nutrition/hunger to conceal a positional gap.

This audit proposes that direction only; it does not integrate tuning, make the river globally clearer, add animals, reduce AI frequency or claim a performance improvement.

## Evidence and status

Evidence includes `checkpoint_receipt.json`, `ecology_data/final_ecology_audit.json`, old/current settled-position and coverage files, `runtime_geometry/report.md`, `geometry_optics.json`, `geometry_convergence.json`, `station_runtime_probe.json`, `runtime_mechanism.json`, and `native_qa/summary.json` with its raw observations. The complete report, current-turn documentation diff, numerical CSV and selected actual screenshots accompany delivery. Independent data/layout probes and the native four-round observations have different seeds/conditions and are not merged into a natural encounter-rate benchmark.

The public preview and the separate older Amazon preview are preserved; no public development API or new runtime is published. Current game inputs remain identical to `61e9806539eb8a16`; only checkpoint/audit documentation changes in this task. Main, other uncommitted worktrees, accepted assets and previous archives remain. Natural full-round pacing, long-session replenishment, exact visual occlusion, physical-phone comfort and sustained heat remain unverified by this audit.
