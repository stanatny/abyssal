# Amazon flood forest

Version 0.11.35 adds a fourth territorial encounter along the eastern floodplain, a fruit-and-seed expedition objective, and six reworked river bends.

## Dense flood-forest follow-up

The local art revision now adds a continuous terrain-fitted low leaf mat and connected 8–26-unit tall ribbon/broadleaf stands, with selected 34–44-unit deep crowns. Actual leaves partly conceal moving fish; soft plants retain passage while existing roots and floor provide collision. Fish population and gameplay rules remain. See [the density, native observation and measured-cost review](amazon_dense_forest_20261202.md).

## Living basin follow-up

The current local revision repairs ordinary Rootback Colossus slope recovery, adds remembered discovered/defeated lord territories to the radar across eight maps, and appends224 nonpredatory fish (2,052 ordinary residents). Independent freshwater understory and additional fitted HF root fans cover the river arms, gallery, side pools and deep-basin margins. Earlier counts and captures below describe their respective historical candidates. See [implementation, fresh evidence and limits](amazon_living_basin_20261202.md).

## River combat and feeding grounds

Thunderbarbel approaches from the side and charges its six whiskers. When the tips turn amber it fires three forked bolts. Keep moving sideways between shots or break line of sight behind submerged roots. Yacumama sweeps past the swimmer’s flank as a broken green coil contracts at the locked depth. Dive, rise, or leave through the two amber tips. Rootjaw approaches low and sideways before lunging through its paired tooth marks. Cross the marked lane as it turns orange, then approach its flank while it brakes.

Rootjaw follows a shallow approach to the swimmer’s depth and commits its full body to the marked charge lane. Its tail settles during the lock and pushes water as it accelerates. After the rush it brakes into a shallow turn before pursuing again. Yacumama approaches one flank and steers toward the swimmer as they move. The ring closes around its original target position while the serpent turns back into pursuit. The head leads each turn and the rest of the body follows the head’s three-dimensional path. Its contact bite lands when the jaws touch the swimmer’s body. Brushing the tail alone does not trigger a bite. Leaving the western pool ends pursuit until the swimmer returns to the territory.

The first steering correction aligned the lords’ movement and facing direction, but a high target could still make Rootjaw pitch sharply and Yacumama’s tail could swing wide of the head’s track. In the follow-up, Rootjaw completed two attacks in each of 32 controlled approach, height and frame-rate combinations. The maximum upward angle measured from the back to the snout fell from about 53° to 17° in that series. In Yacumama’s four-direction trials at 20 and 60 updates per second, the 95th-percentile distance between the visible tail tip and the earlier nose position at the corresponding distance along its trail was under one world unit.

Eighteen four-fish groups occupy previously sparse banks along the main channels, roofed gallery and side loops. The additional 72 fish bring ordinary residents from 1,756 to 1,828. The separate rare resident keeps its slot. In a deterministic initial-placement survey of 966 bank positions across three depths, stations without an eligible fish fell from 471 to 397. Here a fish counted if it was non-predatory, at least one world metre long, within 76 world units of the station and within 27 vertically. The ordinary electric eel has a broader snout, tapered trunk and copper belly painted from a new Hugging Face FLUX flank portrait. Its existing TRELLIS mesh, independently animated ribbon fin and close discharge supply the in-game animal.

## Finding and fighting Mapinguari

Approach the eastern kapok from the water. Mapinguari swims along the surface, climbs the exposed bank, leaps to a fork in the tree, and dives back into the same pool. In water, a broad bellow travels from the belly mouth. On the bank two narrower fronts follow one another. In the tree the guardian spits a fruit core toward a marked landing spot. Move out of the amber circle before it bursts. At 25 m, approach after it splashes down or finishes a roar in the water. The recovery lasts 5.2 seconds. The combat HUD names its current perch and calls out the water opening. Attacking from range follows the same opening as a close counter.

The belly mouth draws on one Amazonian account of Mapinguari. Its amphibious patrol and attacks were designed for this game. [Oral history at Museu da Pessoa](https://museudapessoa.org/historia-de-vida/o-mapinguari/)

### Reading the encounter by sight and sound

A broken V-shaped wake marks the swimmer at the surface. A wet footfall and scattered leaves mark takeoff from the bank. A branch crack signals the dive from the kapok. At impact, foam expands from the landing point while spray breaks above the surface and bubbles rise below it. A sharp intake of breath accompanies the leaves drawing into the belly mouth before its bellow. Swim sideways during this warning. Two turquoise arcs flank the guardian underwater while the player can counter. They disappear as soon as a valid hit spends that opening. Reduced motion uses fewer leaves and droplets and holds the arcs steady.

The four new mono effects were generated with [MOSS-SoundEffect-v2.0 on Hugging Face](https://huggingface.co/OpenMOSS-Team/MOSS-SoundEffect-v2.0) and trimmed to 1.18 seconds for the muddy takeoff, 1.40 for the branch, 2.35 for the splash and 1.52 for the inhale. They load on the Amazon map and play through the distance-attenuated combat effects bus. If the first download fails, a nearby audible action can retry the missing sample once after five seconds. That action uses the available fallback, and the next action can use the newly decoded sound. The release of the actual bellow still has its own sound.

### Close-range visibility

The December 2 surface-view follow-up reproduces a separate High-quality
rendering defect. A same-frame shader comparison isolates the depth-dependent
exponential in river absorption: bounding its depth input clears the black
rectangles, while removing the normal perturbation or creature overlay does not.
The absorption term now bounds interpolated depth at zero before the exponential,
preventing negative sampled values from producing invalid HDR color that spreads
through bloom. The shader cache key changes so a refresh compiles the correction.

Mapinguari's three roar fronts now use open-center rings with a soft vertex-alpha
edge and ordinary transparency. The warning cone uses the same blending. This
reduces the additive white core at the waterline while retaining the existing
front positions, radii, attack clocks and collision rules.

The focused water, Mapinguari and graphics checks passed all 21 cases, and the
shared encounter and boss checks passed all 113 cases. Fresh source-only desktop
checks sampled 845 active frames across High and Smooth at 5 m and 25 m, including
a 390-pixel-wide High view. No sampled frame showed the large black obstruction.
An additional fresh English High run explicitly confirmed the final hollow-ring
geometry, normal blending and water shader v3, then observed 171 active frames
through windup, attack and recovery without a blackout.
Separate observer views cover the surface, underwater, bank and branch. These
checks use staged starting positions and normal simulation. Physical phones and
whole-expedition play were not tested in this follow-up. Captures and shader A/B
receipts remain in the ignored `mapinguari_surface_20261202` QA folder.

The follow camera clears Mapinguari’s animated exterior when the guardian passes between the swimmer and the lens. The same closed shell used for creature interior rendering supplies the skin position. The camera can rise over its shoulder while scenery still limits the view. Victoria waterlily leaves also receive sky light on the underside so their texture remains visible from underwater.

The previous build reproduced the gray cut surface on both a near-water approach and a turn away from the bank. Keeping the opaque model in place and omitting only its interior pass cleared the obstruction in the same frame. In build `911b36c048b00dd1`, the native desktop player camera recorded 113 close-combat samples at High and 407 samples through a water, bank, branch and return cycle at Smooth. None showed the gray fill at the monitored screen points. These runs used controlled starting positions and the normal simulation. The 57 focused automated checks passed. Physical phones were not tested.

## Dispersing seeds

The radar shows the active fruit tree on one of four routes. Approach, wait for the fruit to fall and catch it just under the surface. A missed cluster drifts past and the tree drops another. Each cluster carries two seeds.

Carry them to the other side of the forest island. During transport the radar shows a short bearing arrow beside the swimmer. It points along the river and changes as the channel bends. You can leave the route to feed or use a submerged crossing. Enter the seeding cove on the opposite branch to acquire the leaf jam on radar, with its range and depth. Once acquired, the marker stays available if you leave the cove.

A predator bite, an electric shock from a creature or a lord attack can knock the remaining seeds loose when it deals damage. Follow the seed marker back to the water where they fell and swim close to recover them. The seeds stay there while you evade the hunter or feed. Recovering them restores the river bearing or the planting marker you were following. An open inlet and a rooted seedling keep their progress.

- At the first site, follow the leaf marker to a clogged inlet. Aim for the leaves and sprint through them (Space or Sprint). The jam scatters and the radar points farther downstream. Hold Slow (K or the touch control) over the exposed bed until the first shoot takes root. The inlet stays open if you swim away.
- At the second site, hold Slow over the bed to steady the remaining seed. Watch the water. Broken ripples mean the current is running. When a single ring closes, release Slow to sow. Releasing too soon or in the rough current leaves the seed with you for another attempt. A second shoot and the flood-forest restoration message confirm completion.

Seeding both beds, overcoming four lords and growing to 30 m completes the Amazon expedition.

Real floodplain fishes eat forest fruits and disperse viable seeds during high water. The role is open to every playable character and the immediate shoot gives feedback for a successful placement. [Amazonian fish seed dispersal study](https://pubmed.ncbi.nlm.nih.gov/19466459/)

### Recovering a dropped seed

In the desktop playtest, a 20 m orca started beside the fruit bank and used normal keyboard controls. A rootjaw attack reduced its health from 100 to 52. Both seeds fell, and the radar switched from a course bearing to the seeds' location. The orca swam back and recovered them 5.74 seconds later. A second bite dropped them again, and the orca eventually died in that encounter. In another run the cove had already been located when a hit dropped the seeds. Recovering them restored the planting marker.

A second playthrough used a 12 m giant squid. After the first seedling took root, one existing titanoboa was positioned near the swimmer. Its normal AI landed a bite, leaving one loose seed. The squid used Ink, doubled back, recovered the seed after 7.44 seconds, and planted the second bed at 77 s. A 12 m orca repeated the last-seed scenario without a character ability and finished at 65 s. Damage, recovery and planting all used the normal game loop.

A separate partial-quest fixture retained the first seedling and open inlet, rendered a single recoverable seed, and retained its position during pause. Starting a new expedition cleared the old drop. Hunger damage alone left the carrier's seeds intact. The compiled candidate `7e92b836fe5bb9ed` admitted play and displayed the recovery instructions in both languages.

### Cross-river playtest

The two shallow-bank variants lead across the southern lagoon; the other two start farther up the east or west channel. The bearing follows a loop through the river arms and their confluences. It is recomputed from the swimmer's current position, so a detour to feed or a submerged shortcut does not forfeit the seeds. The destination locks on entry to its stretch of the opposite river, at any swimmable depth.

On the four layouts the recommended water route from catch to regional lock measured about 4.2–6.8 in-game km, using the radar's distance scale. Geometry checks sampled the route at a fixed cruising depth with the 30 m collision envelope. A separate desktop playthrough started an ordinary 14 m orca near the western fruit bank and then used normal keyboard movement, stamina and food. It caught the fruit, crossed the nursery lagoon, reached the eastern cove at 44 s and planted the second seed at 85 s. The return-direction playtest started a 20 m orca at the eastern midriver fruit bank. It survived a Mapinguari roar, foraged on the way and acquired the western inlet 89 s after the catch. It planted both beds, finishing at 123 s with 59 health and an empty hunger meter. The compiled preview is `05272614f0463393`.

### Seed challenge playtest

A 52-second, uncut desktop capture starts with a 20 m orca placed near one eastern fruit bank. Normal swimming, stamina, predator attacks and keyboard inputs remain active. The orca caught the cluster at 3.56 s, cleared the leaf jam at 20.91 s and planted the first bed at 23.21 s. After releasing Slow in rough water at 45.17 s, it kept the second seed. Releasing during the next calm window completed the quest at 48.36 s.

The preceding same-bank preview (`9b9d7885127f8482`) moves the jam slightly on the other eastern layout to clear a root on the approach to the first bed. The recorded route is identical. All 76 focused checks passed, including the four route layouts, the adult collision envelope, mistimed releases, input cancellation and final expedition settlement. A second run used Chrome touch emulation on a western route. The on-screen Sprint and Slow controls opened the jam and planted both beds. A system-cancelled touch during calm water kept the seed; a later deliberate release planted it. No physical phone was used. The compiled preview loaded the revised Guide and admitted play in both languages.

## River bends and fish

The six bends pair a raised inner bar with a scoured outer bank. Oxbow deposits, drowned tree groves and fallen trunks give the cross section landmarks at different depths. At selected outer banks a passing cloud of sediment can briefly obscure the riverbed. A swimmer can rise above it or move toward the inner bend. [Meanders of the Juruá River, NASA Earth Observatory](https://science.nasa.gov/earth/earth-observatory/the-many-meanders-of-the-jurua-145819/)

Thirty-eight local groups of four add 152 ordinary fish across the river. Another four residents provide normal threats and food on the outskirts of the eastern arena. That revision had 1,639 ordinary residents and a separate rare resident. The existing 170-resident nursery keeps its stock. In a repeatable initial survey along six routes, 207 of 207 stations have at least three non-predatory fish within 80 m in 3D and within 25 m of the sampling depth, up from 106. Schools move during play.

## Exploring the riverbed

[Play the Amazon riverbed candidate](https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=911b36c048b00dd1). Select **Amazon River** in the destination picker.

Look for exposed roots on the outside of bends, waterlogged wood at the foot of a bank and fish feeding above the mud. There are 49 new features along the main bends (16), the island underpass (18), the side channels (6) and the basin margins (9). Three deep basins also have gravel deposits along their sidewalls and at the foot of the bank. A static survey 5 world units above the bed found nearby rock, wood or vegetation within 36 world units at 79 of 182 basin-bank stations, up from 11. The middle water and deeper riverbed now support 32 additional schools of three or four fish. Armored corys occupy the shallow part of the island underpass. Redtail catfish use its deeper floor and the tributaries, while larger flood arapaima occupy the deep main-river pools. That riverbed revision started with 1,756 ordinary residents plus the rare resident.

When a swimmer meets a steep underwater bank, the riverbed deflects movement along its surface. Swimming into the bank now uses the same movement budget as swimming in open water. Players can turn across the slope or steer up to climb.

A repeatable initial-placement survey sampled both main channels, both tributaries, the root gallery and the backwater at 484 positions. A station counted as occupied if an ordinary animal started within 90 world units in 3D and within 35 vertically. Empty stations fell from 114 to 13. Positions were sampled on navigable routes in upper, middle and near-bed water where applicable. These counts describe initial placement. In a separate native Chrome check, a 25 m orca placed on approach caught a redtail catfish from a new school in the island underpass. The same fish slot returned after the normal 18 simulation seconds.

Two native Chrome trials used a 12.5 m mechanical shark placed on the same steep banks in both builds. During the first 2.5 simulation seconds the shark swam level without steering input. Its altitude gains changed from 178.3 to 3.5 world units on the first bank and from 327.1 to 1.7 on the second. Both runs then accepted normal turn and ascent inputs. The depth gauge uses four display metres per world unit.

A desktop Chrome sample on the final source measured 35.2 FPS in the lower root gallery and 35.4 FPS at the serpent basin’s eastern bank. Both six-second samples ran during play, with no frame over 100 ms. The public build also passed entry, diving, pause and resume in English and Simplified Chinese. The browser loaded both bank textures. The focused Amazon, feeding and terrain regression run passed all 230 checks. Frame-rate measurements cover the two desktop viewpoints only.

## Art provenance

Hugging Face FLUX.1-schnell generated the creature reference, floating fruit, fine river sediment and two Amazon bank surfaces. The latter show broken wet clay and localized exposed layers. The root fans and trapped wood reuse generated root and driftwood meshes shaped to follow the actual riverbed triangles. Tencent Hunyuan3D-2.1 on Hugging Face generated the textured creature mesh from that reference. Its 7,462,956-byte GLB (SHA-256 `3e3a5b0d2ec7dc7b0c0d5cc322936b17ac5603a77205bc71709971b3a077a8de`) was converted to 24,000 triangles and rigged for the encounter. The kapok reuses the existing generated bark and tree assets; the bank and fork share their support positions with the moving actor.

## Verification

The full suite completed with 3,231 passes, zero failures and one existing Bermuda lava TODO. Production build and formatting passed. From the public URL, a fresh Chrome session opened both language versions of the guardian and seed-run Guide entries and played, dived, paused, resumed and returned to the menu in each language. Eight published entry and feature resources matched the local compiled bytes.

- The real scene geometry and combat loop exercised one damaging attack from each habitat. A 25 m orca defeated the guardian with three physical 70-point bites during separate water openings. In another trial the orca avoided a locked roar by swimming sideways. At the two tree-foot contacts, measured gaps from the real skinned feet to the bark were 0.013 m and 0.010 m. In the swimming pose the crown and shoulder rise above the surface. Contact checks use the actual skinned feet and terrain or tree bark. The combat fixture controls the starting positions and restores player health between observations.
- In the original two-hold version, an ordinary 20 m orca was placed once at the west fruit bank in desktop Chrome. Normal keyboard input caught the fruit at 3.71 seconds, seeded the first bed at 23.59 and the second at 42.29. The character finished with 100 health. This covers the seed run from its start, not growth from the nursery or a full expedition.
- A native riverbed observation triggered a local silt plume. Measured density in the cloud was 0.49 and at a point 65 m higher it was zero. The external-camera triptych uses the real scene in motion, with a fixed player position and restored health for filming.

The original flood-forest candidate was built from 1,687 source inputs and 1,031 output files (`1fa1aea39db8e147`). The sound-and-effects update uses 1,693 source inputs and 1,035 output files. The sound-and-effects build ID was `6752efd537ea489b`. The riverbed, schools and slope update was build `fbe615f5977cd8dd` with 1,697 source inputs and 1,039 compiled files.

The final candidate uses an exact four-entry Amazon height cache and skips river/lagoon terms with zero mathematical contribution. All 81,108 compared coordinates retained the previous heights. The simulated 80,000-call fish-navigation workload dropped from 55.92 to 31.23 ms (seven-run medians). Point-only contact queries prune remote lords by true point distance; an equal-coordinate segment previously produced a non-finite projection. The point comparison accepts both plain coordinates from penetration recovery and Three.js vectors. Continuous sweeps still use the segment.

### Sound and water-effects verification

The full suite before the final transparent-layer adjustment recorded 3,238 passes, zero failures and the existing Bermuda TODO. After the layer correction, all 35 habitat and encounter checks passed. The surface wake and foam draw after the river surface. Spray above the water and bubbles underneath are sorted on the appropriate side of the surface for the current camera and still respect scene depth.

The 26-second desktop capture includes a directed external view of the real AI and a separate 25 m orca encounter with normal movement and combat after initial positioning. All four action sounds played their own decoded MOSS samples. An actual sprint bite reduced health from 210 to 140. The delivered stereo track was captured from the game's output and encoded at 48 kHz. With sound muted and reduced motion enabled in desktop Chrome, the guardian's intake started zero audio voices while the steady counter arcs remained visible. Pause stopped the clock and new cues. A restart at the nursery emitted no lingering cue. When the first muddy-takeoff file request was deliberately dropped, the encounter used fallback sounds, retried only the missing file, and played the decoded branch cue on a subsequent natural dive. Mobile speakers and headphones were not separately assessed.

## Desktop performance

Native Chrome ran six-second windows on the same Apple M6 Mac using the Smooth preset at 1,280 × 800. The four river stations compare the candidate before and after query optimization; the fifth starts near the new guardian and uses its former shore for the first column. The final build adds compatibility for plain coordinate objects during collision recovery. It was measured again at a different time. Host loading and local fish populations varied between sessions.

| Sample       | Before optimization (FPS) | Optimized pass (FPS) | Final-build pass (FPS) | Final p95 frame |
| ------------ | ------------------------: | -------------------: | ---------------------: | --------------: |
| Nursery      |                      42.2 |                 59.2 |                   26.6 |         66.8 ms |
| Outer bend   |                      48.8 |                 55.2 |                   28.8 |         50.7 ms |
| Blackwater   |                      45.2 |                 57.8 |                   24.8 |         65.3 ms |
| Lower basin  |                      41.0 |                 57.5 |                   28.9 |         51.1 ms |
| Eastern bank |                      50.2 |                 47.3 |                   24.6 |         66.4 ms |

The player took damage during the eastern-bank encounter. These are short desktop observations; mobile, sustained thermal performance, and an uninterrupted four-lord expedition remain unmeasured.

A subsequent close-in-time comparison against the published gameplay source measured blackwater at 30.7 FPS (published) versus 31.7 (candidate) and the eastern bank at 31.2 versus 22.5. The published bank has no Mapinguari. This comparison leaves the new active fight as the slowest measured area.
