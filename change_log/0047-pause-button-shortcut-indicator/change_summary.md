# 0047 — HUD Pause Button & `Enter` Shortcut Keycap Indicator

## What changed
Upgraded `<PauseButton />` and `<PauseOverlay />` across Adventure, Megalodon Boss, and Clam Bonus stages with a semantic `<kbd>Enter</kbd>` shortcut keycap badge, tooltip, grouped `.hud-actions` toolbar, Boss HUD clearance guards, and hardened Phaser keyboard teardown.

## Why
Players need an immediately visible HUD indicator showing both clickable pause/resume and the active `Enter` shortcut (`1ee3146` / `d83f584`, `Gameplay_Spec.md` §3 & §11) while keeping `typedPrefix` and Shark Zapper energy untouched, preventing focused buttons or unmounted scenes from swallowing `Space`/`Enter`, and preventing Boss HUD overlap at `1024px` during active combos.

## Files / areas affected
- `client/src/ui/PauseButton.tsx`, `client/src/ui/PauseOverlay.tsx` — exported `PAUSE_SHORTCUT_KEY = 'Enter'`, `'hud' | 'overlay'` variants, `<kbd>Enter</kbd>` badges, tooltips, `onFocus` immediate blur, and `Enter`/`Space` eventBus forwarding without double-fires.
- `client/src/ui/HUD.tsx`, `client/src/App.tsx`, `client/src/game/BonusGame.tsx`, `client/src/game/BossGame.tsx`, `client/src/styles.css` — `.hud-actions` grouping, `.hud--paused` z-index, hidden unused Zapper meter in Boss mode, and dynamic `ResizeObserver` `boss-hp-hud` top offset (`<= 132px`).
- `client/src/game/phaserLifecycle.ts`, `client/src/game/scenes/BossScene.ts`, `client/src/state/matchStore.ts` — immediate `KeyboardManager` listener detachment on unmount (respecting R12 frame-deferred `destroy(true)`), `sceneShuttingDown` `delayedCall` guards, and `paused: false` reset on `matchStore.end()`.
- `client/src/ui/PauseButton.test.tsx`, `client/src/ui/HUD.test.tsx`, `client/e2e/pause-button-shortcut.e2e.mjs`, `client/e2e/clam-bonus.e2e.mjs`, `client/scripts/run-e2e.mjs`, `product_specs/gameplay/Gameplay_Spec.md`.

## Testing / verification
Passed `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:fuzz`, `npm run build`, `npm run check:bundle`, and all 17 Playwright WebGL E2E suites (`npm run test:e2e`).

## Follow-ups
None.
