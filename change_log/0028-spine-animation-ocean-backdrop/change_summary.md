# 0028 — Continuous Spine-Mesh Animation Engine & 6-Zone Underwater Backdrop

## What changed
Replaced the discrete 8-frame `1x` SVG flipbooks and flat `#082040` background with a synchronous `2048×2048` `2x` HiDPI procedural `CanvasTexture` atlas (`AtlasBuilder`), a continuous 60–120+ FPS 16-slice WebGL `Rope` spine deformer + stationary fixed-left-anchor `WordPill` (`CreatureRig`), juicy combat/fairness FX (`CombatFx`), and a 6-zone multi-layer underwater compositor (`UnderwaterBackdrop`).

## Why
Fixes all 8 rendering/animation root causes audited in the architecture review: reverse tail-to-head wave direction, 7–12 FPS pose quantization, 89 unbatched SVG textures, desynchronized X-surge & unpaused animations, uncapped frame `delta` teleports, opposing container/pill counter-bob text shimmer & per-keystroke glyph twitch, `1x` Retina blur, and the sterile monochrome background.

## Files / areas affected
- `client/src/game/rendering/AtlasBuilder.ts` (+ `.test.ts`): `2x` HiDPI Bezier vector creature bodies, matching `_xray` skeletons, diver parts, and shared FX frames.
- `client/src/game/rendering/CreatureRig.ts` (+ `.test.ts`): 16-slice WebGL `Rope` (`Image` Canvas fallback), anterior-to-posterior `sin(phase - 2π·waves·u)` spine wave, `50 ms` `dt` clamp, `2 * swimPhase` surge + knockback, and stationary `WordPill` (`primary` cyan / `candidate` gold / `typo-flash`).
- `client/src/game/rendering/CombatFx.ts` & `UnderwaterBackdrop.ts` (+ `CombatFx.and.Backdrop.test.ts`): `65 ms` harpoon streaks, 6-segment jagged lightning + 3-tick X-ray strobes, jaw-chomp + `+90 px` mercy pushback, articulated `DiverRig`, and 6-zone ocean gradients/god-rays/caustics/kelp/snow.
- `client/src/game/scenes/{PreloadScene,GameScene,BossScene}.ts`, `entities/{Enemy,Shark,Piranha,Diver,zapFx}.ts`, `PhaserGame.tsx`, `App.tsx`, `e2e/animation-backdrop.e2e.mjs`.

## Testing / verification
`yarn lint`, `yarn tsc --noEmit`, `yarn test` (23 suites, 206 Vitest tests), `yarn build`, `check-bundle-size.mjs` (`415.6 KB` gz vs `1638.4 KB` cap), and `yarn test:e2e` (both Playwright live-canvas suites green in WebGL).

## Follow-ups
PR 3 unlocks 8 distinct depth-gated creature archetypes and multi-word armor plates atop `AtlasBuilder` and `CreatureRig`.
