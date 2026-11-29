# 0035 — X-Ray Skeleton Vibrate-Shrink-Vanish Zap Death & Creature Bite + Wounded Diver FX

## What changed
Implemented a frame-stepped `450 ms` X-ray skeleton vibrate-shrink-vanish zap death animation (`${species}_xray` immediate swap with WebGL `Rope` UV refresh, `41–44 Hz` `±4.5 px` electric jitter, monotonic `1.0 -> 0.05` `Cubic.easeIn`-shaped shrink, and rising bubble vanish) alongside a `310 ms` creature biting chomp lunge (`1.22/0.86` stretch -> `0.94/1.15` jaw snap -> fade), subtle 2-pulse `0xff4444` diver red flash with `-7 px` recoil and soft perimeter vignette, and `'diver_wounded'` audio cue with standalone Web Audio hurt-thud fallback.

## Why
Players requested clearer, more satisfying feedback on both ends of combat (`Gameplay_Spec.md` §9, §13): zapped creatures should transform into a skeleton, vibrate, shrink, and vanish, while creatures reaching the diver should visibly bite with a subtle, non-scary red diver flash and wounded sound cue.

## Files / areas affected
- `client/src/game/rendering/CombatFx.ts`, `client/src/game/entities/zapFx.ts`, `client/src/game/entities/Diver.ts`: frame-stepped `stepCombatFx` / `clearCombatFx` scheduler (`Escape`-pause & `SHUTDOWN`-safe), `playLightningZapDeath`, `playDiverChompAndMercyWave`, `DiverRig.playWoundedFlash`, and `emitDiverWoundedCue` (+ muffled low-pass Web Audio fallback when no `'audio:sfx'` listener is bound).
- `client/src/game/rendering/CreatureRig.ts`, `client/src/game/creatures/CreatureEntity.ts`, `client/src/game/entities/Shark.ts`, `client/src/game/entities/Piranha.ts`: R7-safe `setXrayMode` uncloak + `applyElectricJolt` spine shiver + `WordPill` hide on `stopMotion()`.
- `client/src/game/scenes/GameScene.ts`, `client/src/game/scenes/BossScene.ts`, `client/src/game/eventBus.ts`: frame-0 target detach before zap/bite FX, `stepCombatFx` integration, and `'audio:sfx'` string/structured payload support + `listenerCount`.
- `client/src/game/rendering/ZapAndBiteFx.test.ts`, `client/src/game/eventBus.test.ts`, `client/e2e/zap-and-bite-fx.e2e.mjs`, `client/package.json`.

## Testing / verification
`yarn lint`, `yarn tsc --noEmit`, `yarn test` (33 suites), `yarn build` (root + `/Typing-Shark/`), `check-bundle-size.mjs`, and `yarn test:e2e` (all 7 Playwright suites) pass with WebGL canvas screenshots and H.264 gameplay video.
