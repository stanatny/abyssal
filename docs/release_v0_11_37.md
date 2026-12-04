# v0.11.37 — The Amazon's roaming giant

Ipupiara brings a different kind of danger to the Amazon: a single, unkillable aquatic giant that can cross connected channels and depths outside the safe shallows. This update also makes seed delivery clearer and repairs reported movement and combat problems.

## Ipupiara

- The accepted blue-and-copper aquatic form is 60 m long, with its own swimming, jaw effects and pursuit music. It appears at the end of the Amazon's Abyss Lords guide, with qualified folklore background and a clear distinction between legend and the game's original adaptation.
- The giant roams without a fixed territory, including during tasks and ordinary lord encounters. The shallow nursery remains safe. It detects players farther away than ordinary river lords; nearby unobstructed body contact also prevents it overlooking a player beside it.
- Its pursuit is faster than ordinary swimming and slower than full Sprint. Bite damage is 40, so three unmitigated bites defeat a normal 100-health character. Full Sprint can escape, and real tall underwater vegetation can conceal a slowly moving player. Once sight is lost, it searches the last seen area and departs.
- Missiles and corpse explosions cannot kill it. They share a finite interruption and resistance window rather than allowing permanent stun locking. Ipupiara is excluded from the four-lord victory requirement and lord-defeat rewards.
- Orca sonar can locate it. The pursuit display shows bearing and relative depth, while the minimap retains its last **observed** position. A hollow marker means old information, not live tracking through cover.

Roaming now reaches validated route corners before turning. A bounded journal of actual safe poses provides slow retracing when necessary; movement still checks the synchronous full body against terrain and other large creatures. The reported dead stop is retained as a failing baseline alongside the corrected geometry and native-browser checks. [Encounter, art and verification history](amazon_roaming_horror_20261203.md) · [Latest roaming/contact correction](amazon_stalker_squid_contact_20261204.md).

## Clearer seed delivery

Fixed minimap destinations replace the moving course arrow. Raised seed/root landmarks, numbered planting beds, distance and relative depth, cargo state and action progress explain where to go and what to do. The final bed identifies the green release window; planted checks and a persistent 2/2 completion card confirm success. Existing destination separation, hit/drop/recovery and sowing conditions remain. [Seed guidance review](amazon_seed_guidance_20261203.md).

## More reliable encounters

- **Giant Squid lord contact:** melee follows the actual rendered heading and the measured leading mantle cap. The Squid uses a forward offset of 0.414 body length; other characters retain 0.38. The contact radius, 25 m eligibility, armor/opening rules and separate rear-arm ordinary feeding remain unchanged. Contact automatically attacks; there is no bite key.
- **Creature recovery:** targeted fixes address Rootjaw boundary recovery, Ipupiara blocked routes, Lumen swimming recovery and ordinary-swimmer pose/contact ordering. These are scoped repairs, not a claim that every possible terrain configuration has been exhausted.
- **Electric eels:** clearer warning/arcs and a more frequent defensive discharge can damage larger characters. Discharge still requires real range and clear contact, and does not duplicate a completed feeding settlement.
- **Lord victories:** a confirmed final hit restores health to the character's current cap and plays a bounded recovery effect, sound and notice. Ordinary lord rewards and regional completion remain once-only.
- **Torpedoes:** a real-body proximity fuse detonates within 2.5 m of a target's skin. Launch costs, 14 m blast radius, armor/opening restrictions and solid-world obstruction remain; nearby explosions do not bypass boss protection.

[Combat rules, native checks and limits](amazon_combat_polish_20261204.md).

## Performance and verification boundaries

Failed path requests retain a bounded retry deadline during pursuit, hidden search and roaming. The earlier matched desktop comparison reduces mean stalker update cost from roughly 25–26 ms to 2.94 ms in its selected search fixture. This is a targeted CPU result, not a phone FPS, thermal or complete expedition guarantee.

The pre-release comparison checks all 1,783 runtime/script inputs against reviewed candidate `f471440f0a649cac`; release identity changes are confined to the four existing version-bearing files. Two generated Ipupiara JSON files receive lossless whitespace normalization for the CI formatting gate, with deep equality of all parsed values verified. The complete local test suite reports **3,717 passing tests, zero failures and one existing Bermuda lava TODO** (3,718 total). Formatting and the production build pass. Normal compiled-game checks cover the bilingual High/Low menu, Guide, start, dive, pause, resume and Home flows; deployed-main checks are recorded separately. The English README image is captured from the actual versioned game.

The detailed reviews preserve original failures, staging, source identities and unverified limits. Controlled recovery, attack, cover and weapon checks do not establish eight unaided natural survival playthroughs or physical-device performance.

The exact main commit is built and deployed by the [Pages workflow](https://github.com/stanatny/abyssal/actions/workflows/pages.yml). The release owner verifies its artifact and normal bilingual play flows at the [official game](https://stanatny.github.io/abyssal/); temporary preview checks alone do not establish publication.

## Node 22 publication follow-up

The first main workflow stopped before deployment because Node 22 produced exact collider signatures absent from the packaged navigation cache. Actual Linux and Mac Node 22 generation adds their own validated variants while preserving every historical graph and all gameplay code. Local Node 22/24 and actual isolated Linux affected checks each pass 19/19. The original generator passage audit remains20/22 with two invalid bank-start baselines; separate legal adjacent-node checks preserve the full player/giant dimensions. [Portability evidence and verification limits](node_navigation_portability_20261205.md).
