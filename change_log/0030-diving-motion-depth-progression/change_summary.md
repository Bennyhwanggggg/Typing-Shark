# 0030 — Active Diving-Motion Backdrop, Per-Level Water Darkening, DiveTransition & Boss-Only Seabed

## What changed
Upgraded `UnderwaterBackdrop` into an active downward-diving open-water compositor across Levels 1–30 with strictly monotonic per-level water darkening and sunbeam attenuation, gated the seabed floor (`showSeabed: true`) exclusively to `BossScene`, and added the skippable post-level `DiveTransition` screen (`DIVING DEEPER...` / `DESCENDING TO THE OCEAN FLOOR...`).

## Why
Addresses player feedback so every level feels like an active descent deeper into the ocean column: background cliffs, flora, shoals, bubbles, and plankton scroll continuously upward (`dy < 0`), water darkens and sunlight fades smoothly every level (`depthProgress = (levelId - 1) / 29`), open water remains beneath the diver until the Final Boss ocean floor, and level completions celebrate the descent with a live bathymetric gauge.

## Files / areas affected
- `client/src/game/rendering/UnderwaterBackdrop.ts` (+ `UnderwaterBackdrop.test.ts`): upward-scrolling side canyon/reef walls, swaying kelp & sea fans, rising shoals/bubbles/bioluminescent motes, monotonic 30-level darkening + sunbeam narrowing, and `showSeabed` gating (`false` on Levels 1–30, `true` on Boss).
- `client/src/game/scenes/BossScene.ts`: passes `showSeabed: true` to render the Hadal seabed, sunken leviathan ribs, and glowing hydrothermal vents along the bottom ~25% of the viewport.
- `client/src/ui/DiveTransition.tsx` (+ `.test.tsx`), `client/src/App.tsx` (+ `App.test.tsx`), `client/src/styles.css`: ~1.75s animated scuba-diver descent transition (`DEPTH: 15m -> 35m`, `audio:sfx` `dive_deeper` cue, instant click/`Space`/`Enter` skip) on `WinScreen -> Next Level` and `Level 30 -> Final Boss`.
- `client/e2e/diving-progression.e2e.mjs`, `client/package.json`: real-canvas WebGL Playwright verification of upward motion, per-level luminance darkening, `DiveTransition`, and Boss seabed.

## Testing / verification
`yarn lint`, `yarn tsc --noEmit`, `yarn test`, `yarn build`, `check-bundle-size.mjs`, and `yarn test:e2e` (all 5 Playwright suites green in WebGL).

## Follow-ups
None.
