# Amazon dense flood forest — 2026-12-02

The player requested vegetation that covers the bed and rises high enough to conceal animals, rather than a few scattered trees or a shallow green layer. This review adds continuous folded-leaf ground cover and connected tall stands to the existing Amazon scene. It keeps the accepted HF root curtains and all previous gameplay work.

## Appearance and placement

The low layer uses nine curved, veined leaves per rosette, with natural color variation. Its roots follow the actual rendered floor, including banks, channel centers, roofed galleries, side pools and the three deep basins. A shared Float32 terrain field corrects every leaf vertex and its lighting normal to the underlying triangle surface. This keeps the sampled vertices attached to the terrain without rectangular covering planes.

Tall stands use two real curved-leaf kits: upward-growing ribbons and broad, layered crowns. The final world contains 6,139 clumps in 742 spatial batches. Most grow 8–26 world units high; 24 selected deep crowns reach 34–44. The shallow spawn retains a 74-unit clear core and lower border plants. Coherent stands have intermittent openings and a small root-fixed sway. High and Smooth both retain the foliage. Reduced motion stops the original scene clock and therefore the sway.

Existing near-bed schools pass through the groves without relocating fish or changing AI. The native 12 m Orca observation shows actual moving Redtail Catfish partly concealed behind leaves; same-pose color pairs with only the tall layer temporarily hidden confirm real leaf occlusion. One ordinary prey is eaten through normal contact during the observation. This is visual concealment, with no new stealth or targeting immunity rule. Plants are soft passage; the accepted giant roots and bed still provide physical terrain.

The deep crowns meet existing near-floor school regions, but their initial central openings do not guarantee every school member is concealed. Much higher lord starting positions remain above these plants. Deep luxuriant freshwater vegetation is a fantasy art direction at this game's exaggerated depth scale, not a claim about real Amazon ecology.

## Independent coverage and physical preservation

A separate verifier samples actual indexed triangles, instance/parent transforms and the complete terrain deformation. Its full-domain jittered grid contains 34,491 wet-bed stations, independent of plant station lists. Low leaf coverage is **87.40% of actual bed surface area** (88.67% in horizontal projection). Every region exceeds 85.8%; the 10th percentile of 2,401 local 32-unit windows is 74.2%. Extreme banks retain the lower terrain-conforming mat. Earlier sparse, rejected and denser prototypes remain in the ignored evidence directory.

These percentages describe the low leaf mat only. They are not tall canopy coverage, image-pixel coverage or fish encounter rates. The new tall stands retain that mat unchanged.

The existing 2,052 ordinary animals, their habitats, food values, movement, attacks, seed run and lord rules remain. The complete physical-collider witness matches the prior scene: 3,380 entries, identical hash `22ac5539cfcfbc34af0d400bf4df38df40eb9c16cca86e007fac15540d0b4411`, and zero height mismatches. No new wall or grass collider pushes or traps swimmers.

## Verification

- 55 affected checks pass with zero failures: curved geometry, real floor/roof fitting, slope-normal correction, conservative bounds, independent coverage, ownership/cancellation, scene construction and retained seed/feeding/ordinary-motion behavior. The tall fitting witness checks 7,229,871 actual vertex/wind-endpoint positions.
- The native 10-second gallery recording uses one initial player position/size and health protection, then the normal follow camera and slow-swim input. Fish positions, velocities, phases, AI and visibility are not scripted. A same-frame A/B is an observer comparison, separate from the continuous gameplay recording.
- Ten final native performance windows cover five positions in both High and Smooth at 1280 × 780/DPR1, with active fish, combat, collision and the complete multipass renderer. Source snapshots are frozen separately; cases run serially with identical initial fixtures and seeded randomness, after 1.5-second warmups, for 180 frames each. Chrome 158 on Apple M6 averages 16.56–16.61 ms/frame; P95 is 18.2–18.8 ms and none of the 1,800 sampled frames exceeds 33 ms. These short warmed desktop observations are not loading, sustained thermal or phone benchmarks.
- Final GPU mean is 6.82–9.23 ms in High and 3.61–4.30 in Smooth. The existing gallery was already expensive; western/deep-bed views increase from about 5.7/6.1 to 8.6/9.2 ms in High. More foliage therefore costs rendering work despite the similar desktop frame cadence. Final complete-frame totals are about 1.0–2.33 million triangles, including repeated HDR/interior/silhouette passes, and 99–214 draw calls. These totals must not be confused with global inventory or advertised as an achieved 300–700k multipass target. Spatial batching, shared leaf kits and bounds-aware visibility margins (150 units for low cover and 165 for tall stands, each plus the batch sphere radius) limit cost without cutting fauna or AI updates.
- Production build and affected-source formatting pass. Four compiled-public Amazon flows (English/Simplified Chinese × High/Smooth) pass actual start, dive, pause, resume and home return, with zero observed page/shader/resource failures. Cold first interaction takes 73.6 seconds on this tunnel run; that startup cost remains a limitation, separate from the warmed 60 FPS observations.

## Current preview

The compiled review is [candidate 1736ca799cbed194](https://abstract-socks-accomplish-buf.trycloudflare.com/?candidate=1736ca799cbed194). Its 1,717 runtime inputs match the frozen tall source used for performance testing, and all 1,021 built artifacts match the existing restricted service. Full source identity: `1736ca799cbed19448ba5feaf96ac18742eb25b5461c67daff40dd7d1950e185`. Nine selected public objects (2,710,920 bytes) match exact compiled hashes, including the Amazon module and accepted HF textures. The public build exposes no development game global. The four native public UI flows pass as described above.

## Evidence and scope

Task evidence is in ignored `.local/qa/amazon_dense_floor_20261202/`; independent full-grid coverage is in `.local/qa/amazon_leaf_carpet_20261202/coverage/`. Preserve rejected intermediate receipts, the frozen a68 baseline, low-only be5 candidate and final tall source snapshot separately.

This is a local review over v0.11.35. No commit, push, version bump or main/Pages release is performed. Desktop measurements do not establish physical-phone comfort, heat or power use; a staged short traversal does not prove an unaided full expedition. Earlier 3,323-suite results remain the preceding living-basin stage's evidence, not a newly rerun full-suite result for this art-only follow-up.
