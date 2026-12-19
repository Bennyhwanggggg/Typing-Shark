# 0052 — Keyboard Assist Mode

## What changed
Added an opt-in, persisted **Keyboard Assist Mode** (default `false`) that docks a color-coded QWERTY on-screen keyboard and left/right anatomical SVG hand guides below the active gameplay viewport across Adventure waves, the Megalodon Boss, and the Clam Bonus stage. When enabled, the Phaser canvas and HUD resize cleanly into the viewport above the dock with zero overlap or scrollbars, while highlighting the next expected key + recommended finger and providing real-time correct/wrong keystroke feedback.

## Why
New and learning typists benefit from live touch-typing finger guidance and home-row (`F`/`J`) anchoring without obscuring the diver, incoming sea creatures, word pills, or HUD telemetry.

## Files / areas affected
- `client/src/state/settingsStore.ts`, `client/src/state/settingsStore.test.ts` — `localStorage`-persisted `keyboardAssist` setting (`typing_shark_settings_v1`, default `false`).
- `client/src/keyboard/keyboardModel.ts`, `client/src/keyboard/keyboardModel.test.ts` — pure QWERTY layout, 10-finger zone mapping, Shift/Space cue resolution, and live key/finger state derivation.
- `client/src/state/keyboardAssistStore.ts`, `client/src/game/eventBus.ts`, `client/src/game/systems/TypingSystem.ts` — decoupled scene-to-UI typing cue and keystroke feedback events.
- `client/src/game/scenes/GameScene.ts`, `BossScene.ts`, `BonusScene.ts`, `client/src/game/systems/ClamBonus.ts` — emit deduped typing cues & key feedback; support docked viewport heights (`>= 420px`) for all 24 clams.
- `client/src/game/phaserResizeObserver.ts`, `PhaserGame.tsx`, `BossGame.tsx`, `BonusGame.tsx` — responsive `ResizeObserver` -> `game.scale.setParentSize(w, h)` resizing.
- `client/src/ui/keyboardAssist/KeyboardAssistDock.tsx`, `HandGuideSvg.tsx`, `KeyboardAssistDock.test.tsx`, `client/src/ui/Menu.tsx`, `HUD.tsx`, `PauseOverlay.tsx`, `client/src/App.tsx`, `client/src/styles.css` — non-blocking `.gameplay-shell` flex layout, docked keyboard + SVG hand UI, and focus-safe toggles (Menu, HUD, Pause) that preserve the active run.
- `client/e2e/keyboard-assist-mode.e2e.mjs`, `client/scripts/run-e2e.mjs` — real-canvas WebGL E2E suite verifying persistence, zero-overlap docked layout (`1280x720` & `1440x900`), live key/finger highlights, and non-resetting toggles.

## Testing / verification
Passed `yarn lint`, `yarn tsc --noEmit`, `yarn test` (58 files / 407 tests), `yarn test:fuzz` (4 files / 14 tests), `yarn build` (root + `/Typing-Shark/`) with bundle-size check, and full `yarn test:e2e` (18/18 Playwright WebGL suites).

## Follow-ups
- None required; optional future enhancement could support non-QWERTY layouts (Dvorak/Colemak) when localization expands.
