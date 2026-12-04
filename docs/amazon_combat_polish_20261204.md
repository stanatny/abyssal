# Amazon combat and threat feedback — 2026-12-04

The preceding accepted single 60 m Ipupiara, seed destination guidance and creature movement fixes are locally checkpointed as `9ee38ccac38ae9df3ff01b5add2c4f2360ebad0b`. The checkpoint contains 100 paths, follows `a24bb92`, preserves all 1,777 delivered runtime/script inputs and passes a fresh 188-case focused group. The following changes are a separate, uncommitted candidate on `feat/amazon_combat_polish_20261204`. Main remains `fa3444d` / v0.11.36. No push, merge or release is authorized.

## Player-facing changes

- Orca sonar includes the actual roaming Ipupiara as an unkillable threat, never food or a required victory lord. The existing 260 m spherical range, twenty-second scan and sixty-second cooldown remain.
- The HUD gives a relative direction, depth relation and distance during sight, sonar or active pursuit. A separate player observation memory places a distinct diamond on the minimap. When every signal is lost, the hollow diamond stays at the last known point and shows its age. It does not reveal hidden movement or reuse the monster's memory of the player. Pausing freezes time; restart, terminal state and region changes clear the record.
- Close-range awareness accounts for the actual mouth and posed body rather than only the 60 m model's root. A visible swimmer within 24 m of those surfaces can be rediscovered even during the existing outpaced departure buffer. Real canopy concealment, ink, solid occlusion and safe shallows still prevent detection. This awareness distance does not enlarge the bite or its forty-point damage.
- Electric eels have a defensive discharge independent of ordinary bite-size eligibility. A larger player can therefore be shocked. First preparation starts after one to two-and-a-half seconds of nearby eligibility; subsequent releases are six to nine seconds apart, with a 0.9-second warning and 1.8-second recovery. The existing 12 m field and eighteen base damage remain; Mechanical Shark armor reduces this to twelve. Final settlement checks the player's actual body, solid cover, nursery rules and completed feeding capture, once per release. Existing pooled electrical arcs are stronger, with an accepted electrical sample reused at limited gain and duration.
- A valid final lord hit immediately fills health to its current maximum, alongside the existing nutrition, growth and mark rewards. Normal intermediate bites retain their existing benefits. A finite green recovery effect, existing pickup cue and bilingual completion notification mark the reward. Ipupiara cannot be defeated and grants no such reward.
- Torpedoes gain a 2.5 m proximity fuse confirmed against visible, actual target skin. Their 140 m range, 14 m explosion, damage, cost and lock behavior remain. Near detonations retain solid cover, actual lord surfaces and their counter windows; they do not use the direct-contact shortcut.

The shared Ocean Guide, combat risk labels and both languages describe the same rules.

## Verification record

Evidence is retained in the ignored `amazon_combat_polish_20261204` QA directory. Module results are scoped checks, not proof of natural full-expedition completion or physical-phone performance.

- Checkpoint: 188/188 fresh checks; clean working tree immediately after the local commit.
- Eel modules: 60/60 checks, including adult damage, armor, one-shot settlement, final occlusion/capture, bounded effects and unchanged other hunter cadence.
- Sonar, observation, HUD and minimap: 66/66 checks, including owner identity, priority, lost-point memory, bilingual direction values, reset and pause.
- Close awareness: 66/66 checks across new real posed-body cases and existing pursuit, escape, concealment, surface and route rules. The original four failing near-awareness cases are preserved.
- Lord integration: the initial 100-case rules/encounters/blessing group, separate 25-case reward/effect group and two actual final encounter callbacks pass. Source-based localization and affected Guide/feeding/audio/character checks pass 29/29.

The final frozen source is `d6d8d12eb002863f` (1,781 inputs), with 1,074 compiled artifacts. Build and formatting pass. The previous `df366a34` runtime is preserved in its own archive.

## Actual game checks

A controlled native Chrome review passes both languages using a real 60 m actor, actual J sonar, native Space escape and normal physiology. After sonar expires and pursuit is lost, the chart coordinates remain bit-exact for 1.317 seconds in English and 1.283 seconds in Chinese while the actual actor moves 4.979 m and 6.952 m respectively. The memory age advances. Pause/resume, Home, restart and Mariana retirement pass with zero page errors or failed requests; eight HUD and six Guide captures cover 320/390 px portrait and 844 px landscape. Initial size and legal encounter positions are disclosed; this is not an unassisted expedition.

A separate populated native round stages a 12 m Orca beside an existing eel, then leaves all movement, capture, AI, damage and vitals live. Its real discharge deals eighteen damage (100 → 82), settles once and starts an accepted electrical sample. A second round stages Rootjaw's final recovery opening, two preceding validated hits and 23 initial health. The player begins 6 m outside mouth contact, approaches with native Slow, lands the real final side bite and reaches full health with the bilingual notification and finite green reward effect. The effect later expires naturally. This proves the final-hit path, not three natural lord fights. No source or damage callback is substituted.

The original immediately touching reward fixture is retained as a failed QA take: its same-frame teleport also produced the normal nursery-leaving notification, and a wall-time-only expiry assertion ran before enough capped simulation steps. The final take uses an actual approach and waits for genuine effect expiry. No production change was made to hide those fixture failures.

The torpedo's final affected group passes 74/74, including the actual 60 m HF skin in three poses, solid cover, moving relative sweeps, bounded skin-query budgets, genuine Polyphemus eye separation and seven lord eligibility/window cases. A controlled native round uses the real 3 m Mechanical Shark and an actual 3.1 m arapaima, without locking, changing the target or substituting the weapon. Trusted J consumes twenty health and twenty stamina. The projectile travels 3.2482 m, then explodes 2.14064 m from the actual current skin (2.13030 m at its relative-motion event time). Every old direct-target sweep, the original 0.28 m world sweep and earlier seabed collision are absent, while the skin sight line is clear. This establishes a genuine earlier proximity detonation, one blast and the unchanged 14 m blast radius. No page or resource errors occur.

Two earlier native QA attempts remain preserved: the first selected the wrong species-size filter before firing; the second measured only the selected fish during an un-attributed immediate explosion. The final take checks all nearby real bodies, original direct contacts, world and seabed first contacts at the explosion event. These records are not additional successful cases or evidence of a reproduced production defect.

The installed compiled candidate passes two normal menu/region/start/dive/pause/resume/Home flows, English High and Chinese Smooth, with no debug API, state staging, page errors or failed requests. All 1,074 installed artifacts match the built manifest. HTTPS root/query HTML, every changed JavaScript/CSS object and selected actual model/color/audio resources reconcile to 25 exact-byte objects. The first query request timed out during TLS before HTTP; a single HTTP/1.1 retry matches the expected bytes. Preserve the original failure. Full external cold loading and a physical user device are not newly verified.

[Play the uncommitted candidate](https://abyssal-preview-8dcbe8ff.stanatbj.cn/?candidate=d6d8d12eb002863f). The existing temporary service and preceding runtime archive remain; no new commit or push is performed.
