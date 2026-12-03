# Lord distribution and transit review — 2026-12-02

The player reports unsolicited Hydra attacks while using a Bermuda current and asks for more separation between lords. This is an uncommitted review over v0.11.35 and the accepted [visual/collision follow-up](eight_map_visual_collision_20261202.md); main and the formal release remain unchanged.

## Findings and changes

- **Bermuda:** Hydra, Mayan and Leviathan territories intersected actual current lanes, including a legal point 13 m below the deep-east centre line. Real world/collision/encounter updates produced attacks and damage at these locations. Move Hydra to `[-205,-18,-470]`, Mayan to `[360,-505,-1000]` and Leviathan to `[230,-660,-1570]`. Kraken stays put. Every full 14 m current pipe now has at least 30 m of lateral exit water after a conservative 6 m adult half-width. Actual minimum clearances are Hydra 34.1 / Kraken 36.8 / Mayan 41.8 / Leviathan 34.8 m. Eight existing resident/guard slots move as needed; counts, size, rewards, depth limits, nursery and other homes remain. Restoring the approved migration slots still recovers the original ecology hash. Historical density oracles reverse only this new eight-slot migration and its revision tag before comparing their original unchanged hashes; they do not replace the historical digest with a newly computed one.
- **Odyssey:** the giant's 620 m spherical activation volume covered the return/deep currents and the crab arena. A real overlap station triggered both giant and crab attacks. Keep the grounded giant, puzzle, eye weakpoint, timing and 600 m/240 m/s boulder. Replace only his activation volume with a world-aligned western-cliff ellipsoid, semiaxes `[110,500,620]`. The eastern passage and other arena no longer enter it; the same giant still completes his long-range throw at a real 560 m western target. Ordinary lords retain spherical territories. Attack landing/wave markers retain their actual circular damage shape; they are not territory indicators and are not stretched.
- **Hawaii:** opposite-side random homes could leave only 40.1 m between territories. Narrow the sampled absolute X range from 145–165 to 155–165, retaining the accepted outermost position and original randomness/depth rules. Minimum neutral spacing is now at least 60 m and the central axis has at least 30 m to each territory boundary. Stock and the two-lord selection stay unchanged.
- **Atlantis:** the court's 125 m radius left 22.5/24.5 m neutral gaps to its neighbours. A 95 m court radius creates 52.5/54.5 m gaps without moving a home, roof guardian, puzzle or supply. The original court combat box and temple qualification lock remain valid.
- **Europa:** a surviving Weaver could wake at the old reception station and deal 32 damage after 14.37 seconds. Move the station fromX 100 toX 220 and resample its bed-supported height. Its entire 28 m interaction sphere plus a conservative 15 m grown-body half-length retains 53.8 m to the remaining lord territory. The final approach uses a northern high waypoint, a descent atX 295 and 75 m westward docking. Two original interception stations and hunter routes remain. New marker candidates also reserve those actual full hunter approach bodies; this avoids a cable blocking the second hunter after the route direction changed.

## Eight-map spacing result

Neutral gaps below refer to simultaneously active activation volumes, not maximum projectile reach. Persistent pursuit once deliberately started, already committed projectiles, ordinary wildlife and environmental hazards remain separate.

| Region   | Minimum neutral gap | Result                                                               |
| -------- | ------------------: | -------------------------------------------------------------------- |
| Hawaii   |       at least 60 m | random placement tightened within the same outer bound               |
| Atlantis |              52.5 m | court boundary narrowed; all homes retained                          |
| Bermuda  |             266.6 m | already separated from each other; three transit conflicts corrected |
| Mariana  |             179.0 m | ordered seal guardians retained                                      |
| Amazon   |             265.7 m | retained; seed transport's deliberate Mapinguari risk remains        |
| Europa   |             291.4 m | lord homes retained; reception moved away from Weaver                |
| Penglai  |             122.8 m | Four Symbols retained; nearby Sage unlocks only after their defeat   |
| Odyssey  |              60.5 m | closest new ellipsoid/sphere gap; wide crab arena remains            |

Penglai's locked Sage is excluded from simultaneous spacing because the four preceding guardians must already be defeated. Mathematical territory overlap was not accepted as proof of damage: source-world line of sight, actual states and contacts distinguish confirmed conflicts from intentional guarded objectives.

## Validation and delivery

Final frozen-source regression: **3,284 pass, zero fail, one existing Bermuda lava-coverage TODO** (3,285 total). Production build and repository formatting pass. Targeted Europa checks pass 277/277, the updated sentinel/encounter group 66/66, historical cave/distribution/density contracts 19/19 and Hawaii/shared habitat checks 9/9; these overlapping groups are not summed as additional coverage.

Actual source-world probes verify all eight Bermuda/Odyssey current routes and their dangerous waiting points without lord attacks, and the giant's 560 m western target still triggers a full boulder cycle. Native populated observations separately verify unprotected Hydra-current travel and Odyssey-return travel near 72 m/s with all relevant lords dormant and health 100. Deliberate Hydra entry still completes hunt/windup/attack/recover; the old dual-engagement station now starts only Karkinos. Atlantis neutral travel likewise keeps all guardians dormant, while entry into its court still starts combat.

Europa completes an autonomous rescue closure in 126.25 active seconds, at the exact moved reception point, with other living lords dormant. Its first two hunter stations and their original full approach routes remain unchanged and separately clear the actual scenery, including the selected marker cable.

Candidate `376c32411b7146c9` matches 1,710 frozen runtime inputs and 1,021 installed artifacts; seven public HTML/JavaScript samples match the build. Twenty public bilingual High/Smooth start/dive/pause/resume/home flows across the five affected maps pass without page/resource errors. The preceding runtime is archived. No commit, push, tag, release or main deployment was performed.

Preview: https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=376c32411b7146c9

Ignored evidence: `.local/qa/lord_distribution_20261202/` contains original failures, world geometry checks, regional audits, focused/full test logs, native screenshots, public byte checks and candidate identity. Region-pair readouts explicitly retain rejected drivers and observation boundaries.

## Limits

Some test positions, body sizes, current clocks and quest prerequisites are staged. The native transit witnesses include unprotected current travel with no lord attack, separate protected observation of selected stations, and deliberate arena entry where attacks still occur. The Europa autonomous closure stages Lumen defeated and checks surviving lords without ordinary hunter entities; the two real hunter approaches have separate full-volume world checks. This does not claim an unaided whole-expedition survival clear or physical-phone acceptance.

A neutral lord buffer is not an all-hazard safe zone. Native Atlantis observation still triggered an existing mine with every lord dormant; ordinary wildlife can still pursue in a current. No player immunity, damage reduction or global hazard removal was added. Existing Bermuda direct-lava coverage TODO remains outside this review.
