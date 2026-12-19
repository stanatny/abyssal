# ABYSSAL

**English** | [简体中文](readme_zh_cn.md)

**[Play now in your browser →](https://stanatny.github.io/abyssal/)** · No installation or account required

A single-player 3D survival and exploration game. Feed, grow, escape predators and challenge sea monsters across eight worlds, from sunlit reefs to alien oceans and mythic skies.

**v0.11.40**: Meet a vast swimming guardian beyond Bermuda’s shallows, hear its distant call and chase it toward the deep. Storm waves, the sleeping guardian and regional exploration cues also improve. [Release notes](docs/release_v0_11_40.md).

Deep beds use sponges, branching forms or mineral debris according to depth and terrain; Europa’s fictional siphons cluster near its vents. Shared assets, distance limits and bounded detail levels keep the added scenery contained.

[![Actual Hawaiian Waters gameplay with Orca, coral reefs and fish schools, English interface](docs/images/abyssal_hawaii_20261208.jpg)](https://stanatny.github.io/abyssal/)

## Start playing

1. **[Open the game](https://stanatny.github.io/abyssal/)** in a modern browser with WebGL2 support.
2. Choose a character and destination, then select **Begin expedition**. Hawaiian Waters is a good first stop.
3. Eat smaller creatures, avoid larger hunters and follow the objective in the HUD. Open the **Ocean Guide** from the home screen to learn about creatures, abilities and landmarks.

Desktop keyboard and mobile touch controls are supported. Select English or Simplified Chinese on the home screen. Use **Low** graphics if your device needs a lighter rendering setting.

## Explore eight worlds

| Destination           | Your expedition                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Hawaiian Waters**   | Grow from a small juvenile among coral reefs, then challenge an Abyss Lord.                                              |
| **Ruins of Atlantis** | Find a hidden key, solve a randomly selected environmental puzzle, defeat the true guardian and open the treasure chest. |
| **Bermuda Triangle**  | Grow through reef and midwater prey, explore wrecks, defeat four lords, then steal a sleeping giant's heart and escape.  |
| **Mariana Trench**    | Start at 15 m, defeat four ordered gatekeepers and reach the trench floor.                                               |
| **Amazon River**      | Explore rainforest channels, disperse seeds across the river and overcome four river lords.                              |
| **Europa**            | Face three alien lords beneath the ice and guard a crew capsule along its marked evacuation route.                       |
| **Penglai Sanctuary** | Swim and fly through mythic landscapes; challenge the Four Symbols and Sword Sage.                                       |
| **Odyssean Sea**      | Explore a Greek-inspired sea, defeat four guardians, solve their wind puzzles and open the homeward route.               |

| Ruins of Atlantis                                                                                                                        | Penglai Sanctuary                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![Live gameplay among the submerged ruins of Atlantis](docs/images/abyssal_atlantis_v0_11_28.jpg)](https://stanatny.github.io/abyssal/) | [![Live gameplay in the floating landscapes of Penglai Sanctuary](docs/images/abyssal_penglai_v0_11_28.jpg)](https://stanatny.github.io/abyssal/) |

_Actual English gameplay screenshots from v0.11.28._

## Choose your character

- **Orca** — Use echolocation and fast sprints to hunt and explore.
- **Giant Squid** — Escape with ink and turn more sharply.
- **Zombie Shark** — Summon and command an undead companion.
- **Mechanical Shark** — Use armor and aimed homing torpedoes.

## Controls

Your character swims forward continuously. Contact with an eligible target automatically feeds or attacks; there is no bite key.

| Action               | Keyboard        | Touch          |
| -------------------- | --------------- | -------------- |
| Rise / dive and turn | W / S and A / D | Left joystick  |
| Sprint               | Hold Space      | Hold Sprint    |
| Slow swim            | Hold K          | Hold Slow swim |
| Active ability       | J               | Ability button |
| Pause / resume       | Esc or P        | Pause button   |

The mouse operates menus and the Guide. You can invert vertical controls in the expedition settings. Preferences and completion records stay in the current browser; an unfinished round is not saved.

## Run locally

Built with JavaScript, Three.js and Vite. Use Node.js 22.12 or newer.

```bash
git clone https://github.com/stanatny/abyssal.git
cd abyssal
npm ci
npm run dev
```

Open the local address printed by Vite. For checks and a production build:

```bash
npm test
npm run check
npm run build
```

## Project notes

- [Amazon roaming recovery and Squid lord contact — implementation and review](docs/amazon_stalker_squid_contact_20261204.md)
- [Amazon sonar, last-known threat location and combat feedback — implementation and review](docs/amazon_combat_polish_20261204.md)
- [Amazon single roaming giant, concealment and creature-stall review — implementation and review](docs/amazon_roaming_horror_20261203.md)
- [Eight-map runtime performance — review and limits](docs/runtime_performance_20261202.md)
- [Lord distribution and transit separation — findings](docs/lord_distribution_20261202.md)

- [Amazon feeding layers — implementation and validation](docs/amazon_feeding_layers_20261130.md)
- [Amazon ecology density — local audit and findings](docs/amazon_density_audit_20261130.md)
- [Layered landmark medallions and theme colors — local review](docs/guide_landmark_depth_20261130.md)
- [Distinct Guide landmarks and Squid passive — local review](docs/guide_landmark_symbols_20261130.md)
- [Bermuda shelf encounter and giant pursuit — local review](docs/bermuda_shelf_pass_20261220.md)
- [Sprint control and current-lane feedback — local review](docs/bermuda_sprint_feedback_20261130.md)
- [Europa fixed-route rescue and protected evacuation — local review](docs/europa_rescue_fixed_route_20261130.md)
- [Three-map runtime and performance review — local candidate](docs/three_map_runtime_review_20261127.md)
- [Scylla navigation and turning — local review](docs/odyssey_scylla_navigation_fix_20261126.md)

- [Current release — v0.11.40](docs/release_v0_11_40.md) · [Previous release — v0.11.39](docs/release_v0_11_39.md)
- [Odyssean Sea expansion — design and validation](docs/odyssey_map_expansion_20261124.md)
- [Four Winds trial — confirmed design](docs/odyssey_four_winds_trial_plan_20261124.md) · [implementation and validation](docs/odyssey_four_winds_implementation_20261124.md)
- [Amazon river redesign — local review candidate](docs/amazon_river_redesign.md)
- [Development rules](AGENTS.md) · [Asset quality standard](docs/asset_quality_standard.md)
- [Localization](docs/localization.md) · [Audio sources](docs/audio_sources.md) · [Verification records](docs/verification.md)
- [Earlier detailed README and development history](https://github.com/stanatny/abyssal/blob/ef6a6a2345329370d553a87d97389b869ac22cfe/README.md)

The worlds mix real animals, extinct species and fantasy creatures. Sizes and ecology serve the game rather than a scientific simulation.
