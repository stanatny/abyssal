# Amazon feeding-layer density candidate — 2026-11-30

## Change and scope

The player confirms the [preceding ecology audit](amazon_density_audit_20261130.md) and authorizes filling empty habitats, maintaining useful local density and adding animals where needed. The preceding requested local checkpoint is `2f6f1fd`. This new candidate is developed separately on `feat/amazon-layer-density-20261130`, remains uncommitted for review, and does not authorize a main push, version change or formal release.

Ordinary Amazon stock increases from **1,129 to 1,483**, an addition of **354 (31.36%)** across the same 20 kinds. The separate rare remains one, giving 1,484 registered NPC slots; guardians are separate. This candidate supplements the original stock rather than moving shallow food into deep water. It addresses authored feeding routes and the audited lower-basin gaps; it does not promise uniform density throughout every water column or permanently populate the player's immediate surroundings.

| Kind               | Existing stock | Appended stock | Candidate stock |
| ------------------ | -------------: | -------------: | --------------: |
| Redtail Catfish    |             84 |             48 |             132 |
| Arapaima           |             84 |             72 |             156 |
| Flood Arapaima     |            108 |            216 |             324 |
| Titanoboa          |             14 |              9 |              23 |
| Purussaurus        |             14 |              9 |              23 |
| Other 15 kinds     |            825 |              0 |             825 |
| **Total ordinary** |      **1,129** |        **354** |       **1,483** |

The 336 harmless schooling fish form 56 fixed six-fish groups, increasing the total schools from 134 to 190. Redtail Catfish and Arapaima strengthen early-to-medium routes in both main arms. Flood Arapaima bridge middle/deep travel, guardian-height transitions, paired lower-basin layers, both oxbows and the southern return. The 18 additional 12.5/13 m residents are substantial adult food with their original retaliation, placed only at world depths of at least 250. Early hunter, 27 m threat and guardian counts are unchanged. Additional large meals remain dangerous; they are not reclassified as harmless food.

## Implementation boundaries

`src/amazon_feeding_layers.js` appends final regional habitat data after the common distribution/density/dispersal pipeline, through the Amazon branch in `src/region_ecology.js`. Final counts are applied once; a frozen revision guard makes repeat application idempotent. All original school-profile and resident-home prefixes are retained. Six-fish profile capacity, fixed habitats and depth bands use the ordinary shared school movement and 18-second replacement rules. Independent residents retain their existing patrol behavior and 28-second replacement to their authored homes.

Three schooling entries gain aggregate depth bounds matching their additional profiles; Titanoboa/Purussaurus depth maxima extend to 790/797 world units so the new lower homes are legal. This is an intentional habitat-data change. The shared loop, AI rate, ordinary food/nutrition/growth/healing/hunger, capture/combat, fog, terrain, currents and accepted art are unchanged. All seven other regional catalogues remain exact. No new creature model, texture, sound, UI control or gameplay branch is added to the shared per-frame movement/respawn code. Existing localized descriptions and dynamic Guide counts remain applicable; both languages require compiled-preview admission.

The original 170 nursery profiles and deterministic settled actors remain exact. Source-preserved homes and same-fixture positions are distinct from expecting identical random live trajectories: ordinary random initialization, pursuit and flight continue during native observations.

## Density and accessible food checks

The original audit's four lower-water points had zero ordinary initial actors even within 200 world metres. With this candidate, they contain 14–15 ordinary actors within 100 m and the same layer (vertical gap at most 25 m), including 12 harmless 7.8 m fish. These counts are deterministic settled-layout diagnostics, not promises of an on-screen count or a natural encounter rate.

The six below-home/near-bed stations at Thunderbarbel, Yacumama and Rootjaw also gain substantial adult meals. Independent complete-world probes find 2–6 meals within 150 m supplying at least 20 seconds of the unchanged nominal hunger drain for each tested 25/30 m body condition. Shared full-body direct approaches to those meals pass, using static contacts, initial floating timber and conservative terrain-footprint clearance. They exclude moving guardian obstruction and exact posed HF player/food skins; they are not complete natural journeys.

Two new actual-world regressions reproduce zero deep food before the change. The first requires at least six harmless medium/large prey near each audited point in the same water layer. The second checks at least two edible 12 m+ meals in the nearby vertical band, each supplying at least 15 nominal seconds and at least 35 combined. These are candidate diagnostics, not changes to gameplay rules or measured survival time. The first attempted oracle incorrectly treated a 19.27-second 12.5 m meal as useless at a sharp 20-second cutoff; that failed receipt is retained, and the final test compares useful large prey and combined supply. No production parameter was changed to satisfy that correction.

All declared initial slots, final school centers/formations and normal replacements pass with deterministic random fixtures 0.2/0.5/0.8. The independent before/after audit preserves all prior 1,129 `(kind,index)` settled/home records and replacement intervals, all 170 nursery actors, individual feeding/combat values and the seven other maps. Source hashes remain unchanged during the audit. Its Node construction timings are harness observations, not rendering benchmarks.

## Actual running-map observations

Headed desktop Chrome observes independently frozen source copies before and after the change. Nursery rounds start normally; each other round sets only the initial size/position/facing once and then uses native slow-swim and steering. NPCs, AI, hazards, physiology, respawn, random generation and clocks remain normal. Medians below include only living playing samples. The two rounds use different ordinary random placements and trajectories; this is a bounded comparison, not a natural encounter-rate experiment or proof of safer survival.

| Station/body             | NPCs within 100 m: before → after | Same layer ±25 m: before → after | Final health before / after |
| ------------------------ | --------------------------------: | -------------------------------: | --------------------------: |
| Nursery / 3 m            |                         150 → 136 |                        150 → 136 |               100.0 / 100.0 |
| Outer river / 10 m       |                           10 → 25 |                           6 → 17 |                   0.0 / 0.0 |
| Blackwater / 10 m        |                         45 → 49.5 |                          11 → 16 |                   0.0 / 0.0 |
| Rootjaw outskirts / 25 m |                          3.5 → 13 |                            2 → 1 |                   0.0 / 0.0 |
| Lower Yacumama / 25 m    |                             0 → 9 |                            0 → 8 |               100.0 / 100.0 |
| Lower Rootjaw / 25 m     |                            0 → 13 |                            0 → 5 |                 37.6 / 63.3 |

Both lower-water stations, chosen independently in the earlier audit, change from no nearby ordinary food during the whole before observation to active nearby food in the candidate. The outer river and adult outskirts also gain useful neighbourhood stock. The same-layer adult-outskirts result does not improve in this moving sample; the new stock is not presented as an even increase in every direction or layer. NPC roots in the lower stations' initial forward frustum remain mostly outside the camera; a separately labelled native keyboard turn shows the actual 7.8 m Flood Arapaima group and edible marker at approximately 76 m. That view is an additional discoverability check, not a replacement for the matched forward observations.

The outer, blackwater and original adult-outskirts observations end in real deaths in both versions. They remain in the record. The lower stations end alive; they are not full-stage survival clears. No per-attacker damage trace was installed, so deaths are not attributed to hunger or a specific creature. The unchanged nursery's different neighbourhood medians reflect ordinary movement/initialization, rather than a changed 170-resident inventory.

## Native feeding, replacement and lifecycle

A separate fresh native fixture approaches a newly appended Redtail Catfish school using one initial 25 m player size/position/facing setup and ordinary controls. The player actually captures the target, its normal retirement begins, and it legally returns to the same new school home after 18.2297 active seconds. A real pause freezes the game and hidden timer; a new round restores the ordinary 3 m start and the registered 1,484 slots. No NPC position, hidden timer, food, vitals, AI or clock is written. Because the captured 2.2 m prey are undersized for that fixture, this proves capture/replacement wiring rather than adult meal sufficiency.

A final adult fixture also physically captures a newly appended 12.5 m Purussaurus with a 30 m character, ordinary movement and a real 28-second target retirement. The retained second attempt increments eaten count from zero to one and ends at health 100. Both original scripts falsely reject their successful captures because they require `lastMeal.nutrition > 20`: that ledger records the actual hunger increase, which is capped by the ordinary 100-hunger limit. The initially full player restores only the small amount already spent before capture. Scoped acceptance therefore uses the recorded new target identity, physical movement/contact, retirement and eaten increment; no third live attempt or production change is used to satisfy the invalid assertion. Nominal useful-food calculations remain separate from actual capped nutrition received in those fixtures.

Four ordinary Hawaii → Amazon round trips retain Amazon's 1,484 registered slots. The final two Amazon returns have equal scene-owner counts and renderer counters (276 geometries, 469 textures, 177 programs). Hawaii's final two renderer counters match (244/491/190), while its scene-owner counts differ; a claim of complete global resource equality would be unsupported. These are targeted warmed lifecycle observations, not a proof that every future route or resource cache has converged.

## Measured desktop cost

Eight serial before windows and eight serial candidate windows cover nursery, outer river, blackwater and the lower Rootjaw station at both High and Smooth, 1280×800. Each has 2.5 seconds of warmup and six seconds of ordinary moving ecology and native K movement. One-time initial staging is disclosed, and all 16 accepted windows remain in playing state. Exact source hashes, browser closure and UTC window boundaries are recorded. The first baseline series overlaps unrelated Node scene probes and is excluded in full; its raw results and exclusion receipt remain archived.

All accepted samples stay near 60 FPS (59.988–60.014), with RAF p95 between 17.8 and 18.3 ms. The added stock has a material cost: whole-page CDP TaskDuration normalized by actual window length increases **15.86%–34.10%**. Raw task time over approximately six seconds rises from 3.626–4.098 seconds to 4.757–5.164 seconds. These values include the whole page, not an AI-only profile. Ordinary random placements, movement and rendering workloads differ, and the samples do not isolate a causal cost per animal.

This candidate preserves the measured desktop frame rate by the sampled budget; it is not an optimization or a claim of zero overhead. It does not establish physical-phone performance, GPU timing, long-session power or temperature. Detailed paired task/frame/render/resource columns accompany delivery.

## Verification status

- The final affected suite passes **193/193** tests, including the new deep-food regressions, Amazon terrain/model/contact/stock checks, shared population/resident/replacement behavior and cross-region balance/isolation checks.
- Production build passes with exact source identity `ed37e98f31e5ac4c136d7a4de19e8d26cf7f10996842d9545fd58429cc7e9d5d` across 1,675 runtime/script inputs.
- The native before/after ecology, new-school capture/normal replacement, real pause/reset, four region round trips and eight paired High/Smooth desktop windows pass within their scopes above. Actual new large-resident capture also succeeds within the capped-nutrition fixture scope above.
- Public compiled Amazon selection, three relevant Guide habitat ranges, native start/dive/pause/resume/Home and same-context refresh pass in English and Simplified Chinese. The Guide exposes size/depth/nutrition/speed, not production population; hidden counts are not claimed to have been read from the public Guide. No public development API is present. Page, console, request and HTTP error lists are empty in the successful run.
- One first cold public attempt reaches 219/229 startup resources near 73.4 seconds but exceeds the original 75-second observation budget before entry is requested. It is preserved as a failed admission fixture, not a product-JavaScript crash. One explicitly bounded extension, supported by continuing download progress, reaches ready after 65.46 seconds in its own fresh context; its same-context refresh takes 10.50 seconds. The product loader is unchanged. This is a slow host-side public first load, not a measurement of the player's external network.
- All 1,026 installed artifacts match the build manifest. Public HTML, the main JS/CSS and the Amazon chunk return 200 with exact SHA256 bytes; private source/config paths remain denied. All 698 source assets and the full previous `61e9806539eb8a16` preview archive remain exact.

**[Try the current Amazon feeding-layer candidate](https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=ed37e98f31e5ac4c)**. Choose Amazon River; allow the startup-resource pre-read to finish on a first visit. This local review build supplements the earlier combined candidate and does not change the formal main/Pages release.

## Retained evidence and limits

Evidence is retained under the ignored task directory: independently copied baseline manifest; original failing tests and the corrected-oracle receipt; design habitat/placement data; independent `runtime_audit` baseline/candidate/approach reports; affected test/format/build logs; exact source/build receipts; and separate native/performance/public records. Failed or confounded observations are retained under their original names and excluded from stronger claims.

The new work preserves main `e28d326` / v0.11.33, the parent Amazon/Scylla worktrees and uncommitted candidates, accepted assets, earlier preview archives and both public services. Natural whole-round growth, all-character expedition completion, exact visual occlusion, physical-phone comfort, GPU timing and sustained device heat are not established by deterministic probes or short desktop observations.
