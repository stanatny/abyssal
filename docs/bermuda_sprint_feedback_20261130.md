# Bermuda Sprint feedback — 2026-11-30

The player reported that acceleration worked but the Sprint indicator or status did not change, and asked for an actual challenge check. This local fix starts from independently copied accepted candidate `48b8c4a5bb09af3a`. Earlier uncommitted Europa rescue/art/skins, other maps, all raw assets, formal main and preview archives remain preserved. No commit, push, release or version bump is part of this task.

## Reproduced problem

On the compiled original Bermuda build, keyboard Space accelerated the ordinary Orca from 12 to about 41 m/s while stamina fell from 100 to 80. A true 390 CSS-pixel coarse-pointer context also accelerated through trusted touch. The visible touch Sprint button nevertheless kept the same text, background, outline, transform and state attributes. Its native `:active` pseudo-class remained false, so the existing CSS did not convey the held action. Keyboard Sprint while that touch button was visible had the same problem.

A second real presentation bug existed in `updatePlayer`: the active current-route label replaced the already computed Sprint/recovery/jet movement label whenever current speed exceeded three. Actual-callback tests using all four real Bermuda lanes and both headings reproduced the missing Sprint/recovery text in both languages. The original behavioral RED is retained, rather than treating a missing new module as a failing behavior test.

## Fix and controls

A shared presentation helper consumes the **effective** boosting result already settled by the existing physiology rules. It does not infer success from held input alone. The touch control now displays Sprinting with an explicit solid outline while Sprint is active, and Recovering with a dashed outline when held input cannot Sprint during exhaustion. The desktop Space hint and speed panel reflect the same state. Release, pointer cancellation, pause, lost focus and Home/new-round input reset clear the held feedback; the frozen movement label is not rewritten during pause.

Current information remains visible beside priority Sprint, recovery or special-movement text rather than replacing it. Ordinary cruise/slow current descriptions keep their existing behavior. English and Simplified Chinese are supported, including native menu-language changes. The added CSS reuses the existing interface colors and control geometry; text and outline supplement color.

Movement speeds, turn rates, physiology, input eligibility, currents, collision, feeding, lord combat, timers, rescue and cave quest settlement are unchanged. The actual movement callback outside its presentation statements and the existing reset callback outside added visual-reset statements are AST-identical to the baseline. No new gameplay ability, timer, population or model asset is added. The separate Europa escort-only interception rule is unchanged.

## Verification

Candidate [`72b0daa620dea799`](https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=72b0daa620dea799) matches 1,673 runtime/script inputs and 1,026 built artifacts. Eighteen public resource hashes, denied private paths, live same-URL refresh and the preserved Amazon preview pass. Six targeted compiled-public native groups also pass: EN desktop and true390 CSS/coarse ZH keyboard/touch, actual active/release style and semantic state, measured speed/stamina, pause/Home/new round, language switching and same-URL reload. Five observed JS/CSS artifact bodies match the installed fingerprint, with zero page/console/request/HTTP errors. These public checks do not stage a cave quest. Delivery receipts accompany this review.

The 23 new/updated callback and adapter checks pass, along with 74 affected checks across movement presentation, currents, character/surface rules, Bermuda urgency and Europa HUD integration. Formatting and build pass. Tests execute actual movement, reset and keyboard callback slices plus the real helper/adapter, preserving focused-button Space behavior and existing special movement modes. This is focused verification of a presentation fix, not a newly run whole-project regression.

Native candidate checks record real keyboard acceleration and stamina drain, natural continuous-hold exhaustion/recovery, true-390 coarse touch, cancellation/release, keyboard parity, pause/resume, Home/fresh round and English relocalization. An original current assertion incorrectly sampled the forming phase using global elapsed time; its rejected report is preserved. A separate supplement waits for the actual active current and observes both downstream and opposing headings: Sprint stays in the label with current context, then release removes Sprint while retaining the current description. This correction changes the QA oracle, not the product clock or current rules.

## Fresh cave challenge result and scope

Because the challenge was not specified, the player was told that this check would cover Bermuda's cave relic pickup and escape. The fresh final-source ordinary Orca run physically picked up the relic, took real lava damage, ate one ordinary meal, traversed the northern corridor and physically completed closure. Final flags are `relicCollected`, `escaped`, `sealed` and `secured`; `entombed` is false. It finishes at health **86.05**, hunger **36.88**, with **31.61 seconds** left from the original 60-second escape countdown.

The fixture stages a 30 m body, one initial legal waiting position and the three prior seals/initial opening once. Subsequent movement, contact, hunger, damage, meal, pickup and escape use the original game; there are no post-setup position, healing, invulnerability, outcome or escape-clock writes. Native pauses between route legs are disclosed. This proves that controlled adult pickup/escape remains completable, not an unassisted three-seal solution, four-lord victory or natural whole-expedition clear. Seven relevant cave source modules remain byte-identical to the earlier accepted physical run. The existing behind-mouth direct-lava coverage TODO remains separate.

Actual screenshots and a labelled original-speed short demonstration show the feedback and physical challenge. Source/build identities, rejected QA fixtures and scoped acceptance reports remain in the ignored task archive and review bundle. No physical-phone, sustained-heat, GPU-time or performance-improvement claim is made.
