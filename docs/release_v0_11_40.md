# v0.11.40 — A giant beyond the shallows

Bermuda's 260 m Caldera swimmer appears once after the player leaves the sheltered reef. A distant underwater call precedes its reveal. The player can sprint close enough to see its flank and long fins before it turns toward the sleeping lair and pulls away. Its checked route and continuous acceleration keep a pursuing player and follow camera outside the body. The lost-liner approach remains an opportunity for players who miss the shelf sighting.

The swimming creature and cave guardian share the reviewed body and surface assets, with separate rigs for swimming and guarding the heart. The sleeping guardian's breathing, eyelids, forepaw and pickup cues accompany the existing seal and escape rules. Storm water now includes continuous nearby waves, foam and breaching effects. The distant light no longer draws repeating stripes.

The regional follow-up improves seed destination and completion cues in Amazon, entrance guidance in Atlantis, rescue threat bearings in Europa, shelf passage cues in Mariana, wind-gate routes in Odyssey and thundercloud warnings in Penglai. Hawaii's first shoal leads toward the arch, with the early flying-fish reveal timed around the first meal.

## Review and publication

The user authorized publishing the current logic on 2026-12-20. The release combines the Bermuda checkpoint `d6c7047`, the regional follow-up and the shelf encounter. The four existing runtime version files advance from 0.11.39 to 0.11.40. Earlier temporary-only notes retain their historical scope.

Publication uses the existing [Pages workflow](https://github.com/stanatny/abyssal/actions/workflows/pages.yml) and [official game](https://stanatny.github.io/abyssal/). The repository is hosted on GitHub and its configured Pages service is GitHub Pages. The requested redeployment follows that configuration. Other worktrees, preview services and earlier evidence remain available.

- [Shelf encounter and recorded chase](bermuda_shelf_pass_20261220.md)
- [Regional guidance and sprint follow-up](regional_playtest_20261219.md)
- [Storm water, shared guardian and pickup review](bermuda_spectacle_20261218.md)

The local shelf recording uses a staged 6 m orca, fixed 30 Hz gameplay frames and an offline render of the game's mixer at the recorded event times. Earlier synthetic trajectory tests and that recording retain their documented limits. Phone performance, speaker response and a complete unassisted expedition remain unverified.

## Release regression check

The initial complete local run records 3,872 passes, one failure and one existing Bermuda lava TODO. The failed rear-camera feeding test evaluates the actual camera function in an isolated fixture. The newer giant framing dependencies were absent from that fixture. Supply an empty open-water ocean, the reduced-motion setting and the real framing helper. Keep the original requirement for at least eight additional visible head pixels during feeding. This correction changes the test fixture only. Runtime inputs and the reviewed build remain identical. The first failed log is retained in the local release evidence.
