# 0036 — Anatomically Connected ~1.4x Scuba Diver & Natural Swimming Animation

## What changed
Replaced the detached `diver_torso` + floating `diver_fin` stub (`086a6b3`) with a ~`1.4x` larger, anatomically connected 6-part `2x` HiDPI scuba diver rig (`DiverSwimRig`) driven by calm `0.92 Hz` S-wave body undulation, concentric ball-and-socket hip/ankle/shoulder joints, `180°` out-of-phase scissor kicks with hydrofoil fin flex, coupled `2 * kickPhase` forward-thrust surge, staggered regulator bubble streams, per-frame `paintAtlas()` cell clipping (zero cross-frame gutter bleed), and full `playWoundedFlash()` integration.

## Why
In `086a6b3`, `diver_fin` pivoted `5 px` behind `diver_torso` without a hip/thigh socket and oscillated rapidly while the container bobbed vertically with zero pitch or horizontal glide, making the limbs appear detached and the movement look like an elevator.

## Files / areas affected
- `client/src/game/rendering/AtlasBuilder.ts` (+ `.test.ts`): Added `DIVER_JOINT_SPEC`, `2x` HiDPI `diver_torso`, `diver_leg_back`, `diver_leg_front`, `diver_fin_back`, `diver_fin`, and `diver_speargun` (`w: 58`) renderers, bounded `boss_shark_body` pectoral fin & visor/spearhead halos, and strict `ctx.rect` + `ctx.clip()` cell clipping in `paintAtlas()`.
- `client/src/game/entities/Diver.ts` (+ `Diver.test.ts`): Implemented `DiverSwimRig` (`0.92 Hz` S-wave torso pitch `±5.5°`, `±14°` opposing scissor leg kicks + `±13°` fin whip, `±3 px` `2 * kickPhase` surge, `50 ms` `dt` clamp, pause invariance, and `playWoundedFlash()` `0xff4444` 2-pulse crimson flash + `-7 px` recoil over `380 ms`).
- `client/e2e/diver-swim.e2e.mjs` & `client/package.json`: Real WebGL canvas zero-gutter-bleed, pixel-continuity, swim cadence, wounded flash, hitch clamp, and pause E2E verification.

## Testing / verification
`yarn lint`, `yarn tsc --noEmit`, `yarn test`, `yarn build`, `VITE_BASE_PATH=/Typing-Shark/ yarn build`, `node scripts/check-bundle-size.mjs dist`, and `yarn test:e2e` (all 8 Playwright WebGL E2E scripts green).

## Follow-ups
_None._
