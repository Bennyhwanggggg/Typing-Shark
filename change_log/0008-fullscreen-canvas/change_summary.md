# 0008 — Fullscreen game canvas

## What changed
Game canvas now expands to fill the entire browser viewport (was a fixed 800×600 box centred in the page).

## Why
User feedback: "the current game window also doesn't expand to the whole page, it should be expanded to the size of the browser screen/window."

## How
Three coordinated changes so spawn positions, lane heights, and the background all derive from the live viewport size:

1. **`client/src/game/PhaserGame.tsx`** — Phaser config now uses `window.innerWidth/innerHeight` and `scale: { mode: Phaser.Scale.RESIZE, autoCenter: CENTER_BOTH }`; the wrapping `<div>` is `position: fixed; inset: 0; width: 100vw; height: 100vh`.
2. **`client/src/game/scenes/GameScene.ts`** —
   - Background is now a top-left-origined rectangle sized to `scale.width × scale.height`.
   - Diver is positioned at `y = scale.height / 2` instead of hard-coded 300.
   - Listens for `Phaser.Scale.Events.RESIZE` and re-sizes background + re-centres diver on window resize.
   - `spawnEnemy` derives the lane Y bound from the current `scale.height` and computes `spawnX = scale.width + 40` so creatures swim *in* from just off-screen rather than popping in mid-screen.
3. **`client/src/game/entities/{Shark,Piranha}.ts`** — `createShark`/`createPiranha` now take an optional `spawnX` parameter (default 820 preserves any test or external caller); the previous hard-coded `SPAWN_X = 820` constant is renamed to `DEFAULT_SPAWN_X`.

## Files affected
- `client/src/game/PhaserGame.tsx`
- `client/src/game/scenes/GameScene.ts`
- `client/src/game/entities/Shark.ts`
- `client/src/game/entities/Piranha.ts`

## Testing / verification
- `vitest run` → 96/96 pass · `tsc --noEmit` clean · `eslint` clean.
- Real-Chrome Playwright smoke at viewport 1440×900: `canvas.clientWidth/Height === 1440×900`, `Phaser.scale.{width,height} === 1440×900`, `scaleMode === Phaser.Scale.RESIZE (5)`, **0 JS errors**. Visual screenshot confirms the deep-blue ocean stretches edge-to-edge with the diver vertically centred on the left.

## Follow-ups
- Add a brief debounce around the `RESIZE` callback if users report jank during continuous window-drag.
- Consider clamping the playable Y range so creatures don't spawn behind the HUD on extremely short windows (currently the 60 px top margin in `spawnEnemy` covers most cases).
