# 0005 — Fix Phaser scene init race (TypeError on game start)

## What changed
Fixed a startup crash where clicking **Play Adventure Level 1** threw `TypeError: Cannot read properties of undefined (reading 'words')` at `GameScene.init` line 50.

**Root cause:** Phaser auto-starts the first scene in its `scene: [...]` array at engine boot. Our chain `BootScene → PreloadScene → GameScene` ran immediately with no `level` data, so `GameScene.init` threw on `data.level.words`. The React side's `scene.start('GameScene', { level })` raced against this and lost.

**Fix:**
- `BootScene.create()` now no-ops unless `data.level` was supplied; `init()` captures the level for `create()` to forward to `PreloadScene`.
- `GameScene.init()` is defensive: if `data?.level` is missing it returns immediately (handles Phaser's auto-start case).
- `PhaserGame.tsx` waits for `Phaser.Core.Events.READY`, stops any auto-started scenes (`Boot/Preload/Game`), then explicitly `scene.start('BootScene', { level })` so the chain runs once with the payload.

## Why
Without this fix the gameplay v1 build was unusable — every game start crashed.

## Files / areas affected
- `client/src/game/scenes/BootScene.ts` (init/create rewrite)
- `client/src/game/scenes/GameScene.ts` (defensive `init` guard)
- `client/src/game/PhaserGame.tsx` (cleanup + explicit BootScene start with level)
- New regression test: `client/src/game/scenes/GameScene.init.test.ts` (4 tests; mocks `phaser` to avoid CanvasFeatures jsdom crash)

## Testing / verification
- Vitest: **65/65 pass** (was 61; +4 regression tests).
- **Real-browser smoke** with Playwright + system Chrome (`channel: 'chrome'`): opened `http://localhost:5173/`, clicked Play, waited 3 s, pressed `a/e/i`, screenshotted. 0 JS errors, Phaser v3.90.0 WebGL banner, HUD shows Score and Lives.

## Follow-ups
- Add a permanent Playwright e2e test in CI (the smoke script was temporary; the regression unit test now guards the specific bug).
- Add a `client/public/favicon.ico` to silence the lone harmless 404.
- Track the cosmetic dead-code `SpawnSystem.startMs` from review round-2.
