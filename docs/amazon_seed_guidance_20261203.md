# Amazon seed destination and sowing guidance

Status: reviewed candidate after main v0.11.36 (`fa3444d`), 2026-12-03. This revision is not committed or published to main.

## Report and bounded change

The player could not understand bringing the final seed to its destination and requested a fixed minimap destination rather than the moving course arrow, with substantial transport distance retained.

Previously, transport deliberately hid the target point, range and depth until the swimmer entered the opposite river region. The last bed also required a timed release of Slow, while its cue described a closing ring that was actually appearing and disappearing. Fixed point navigation and a persistent cargo/action panel replace these presentation gaps. The final ring is visible in amber while approaching and turns green only when the same real sowing rules permit release.

All four course coordinates and the two distinct interactions remain: sprint through the first inlet, hold Slow on its bed, then carry the final seed to the eddy bed and release Slow in a valid window. Real creature hits still drop unplanted seeds for recovery; a missed release does not consume a seed. Map markers do not draw a straight route through the solid island. Ordinary survival, fish populations, combat and other regions remain unchanged.

## Distance and traversal

All four course coordinates remain exact. The source-to-inlet horizontal ranges are approximately 3.15–4.07 km in the game’s displayed metres; the first-to-final bed ranges remain approximately 619–729 m. Actual river travel is longer. Fixed markers intentionally do not show a straight line through the solid forest island.

An independent populated-scene check rejects the direct bed-to-bed floor-skimming shortcut in three courses. The accepted routes first move into the channel and rise, follow its upper centre, then descend near the final bed. All four were checked continuously with the actual adult body, 3,642 static contacts, runtime floor and real movement resolution; turns were checked separately. Those checks establish geometric clearance, not unaided navigation, survival or input comfort. The existing full-course regression now also covers this last leg.

## Native feedback correction

The first continuous native take reached the first inlet but stopped when an actual creature hit dropped both seeds while the generic 70 ms HUD update still showed two carried seeds. That failed take is retained. Cargo and release timing now refresh in the existing gameplay frame after simulation; the remaining general HUD retains its existing throttle. The driver’s phase/cargo equality check is preserved.

## Verification

- The affected suite passes 46 tests, including both silt-bed rules, pause/reset, seed drop/recovery, all four adult-clear courses, the real minimap and localization. Seven overlapping HUD checks were rerun after copy/idle-reset refinements; they are not additional distinct tests. Formatting and the production build pass.
- Twelve actual staged presentation observations cover English/Simplified Chinese, 1280×780, 390×844 and 844×390, with transport and final-ready states. The original six snapshots were English despite two-language filenames because language selection was correctly locked during play; those receipts are retained and not counted as bilingual. Subsequent checks use the real Home language selector. Manual review found and corrected portrait containing-block and short-landscape notification overlap. The final gameplay-frame correction leaves that accepted CSS unchanged.
- On exact source `cf09d7b242e20e86`, a continuous English/High 12 m Squid take completes pickup → cross-river transport → first sow → actual hit/drop/recovery → timed final sow in 96.48 recorded seconds, finishing with two beds planted and 100 HP. Only the starting size/pose and one existing hunter pose were staged. Later movement, food, damage, native ink and both sowing interactions use normal controls and rules. A deliberately mistimed release retains the seed; a subsequent green-window release succeeds. A roughly 100-second 1× HUD/game-audio video preserves the complete take.
- Separate 12 m attempts that died during repeated pursuit remain failed survival records; their partial pickup/recovery checks are not full completion. One post-death radar assertion was an invalid driver oracle and was corrected to classify terminal state first. This is not a claim that every character, random course or unaided expedition was completed.
- In a separate Chinese/Smooth 844×390 coarse-pointer fixture, final-seed prerequisites and a 12 m starting pose are staged once. Trusted touch holds Slow until the real green window, cancels without consuming the seed, reholds, then releases to plant the second seed and remain alive at 100 HP. The planted count changes from the staged 1 to 2 through the real game update, not a forced completion. This proves that bounded button mechanism; it is not a natural whole-route touch clear. A 12 m touch attempt failed during repeated pursuit, and a 25 m touch attempt without an introduced hunter later starved; both remain failed survival records. Combat and feeding balance were not retuned for this presentation change.
- The immutable compiled candidate contains 1,068 artifacts; six selected HTTPS objects match exact bytes. After delivery-server correction, ten previously failed object downloads also match in a separate retry receipt. The original interrupted preview has 502/resource errors and remains unsuccessful. Final Node-origin compiled verification passes eight Amazon/Atlantis English/Chinese High/Smooth start/dive/pause/resume/Home flows with no recorded runtime, console or resource errors and no public developer hook or seed-arrow markup. These are functional admission checks, not FPS, phone/thermal or complete survival acceptance.

Main remains v0.11.36 at `fa3444d`. This candidate is uncommitted and does not authorize another push or version change. The current preview is identified by source `cf09d7b242e20e86`; raw receipts, failed attempts and source/artifact manifests remain in the project’s ignored verification directory.
