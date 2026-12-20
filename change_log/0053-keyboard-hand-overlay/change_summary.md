# 0053 — Overlaid Translucent Hands on Keyboard Assist Mode

## What changed
Replaced the side-flanking left/right hand illustrations in Keyboard Assist Mode with a single semi-transparent SVG hand overlay (`pointer-events: none`) positioned directly on top of the centered QWERTY keyboard. Resting fingertips anchor accurately to `A S D F` + left `Space` and `J K L ;` + right `Space`, and active fingers dynamically reach straight onto the exact target or pressed key's center (with a hollow fingertip reticle and cutout mask so key labels remain 100% legible underneath).

## Why
Addresses user feedback ("maybe the hand should overlay the keyboard") so players can immediately associate each finger's home-row posture and physical reach trajectory directly on the keys without scanning sideways or losing gameplay viewport height.

## Files / areas affected
- `client/src/keyboard/keyboardModel.ts`, `keyboardModel.test.ts` — added canonical `KEYBOARD_LAYOUT_METRICS`, `KEY_LAYOUT_BY_ID`, `RESTING_FINGER_KEY`, `getKeyCenter`, `getThumbTargetOnSpace`, `getFingerRestingPosition`, `getFingerTargetPosition`, and `fingerPoses` in `deriveKeyboardAssistState()`.
- `client/src/ui/keyboardAssist/HandGuideSvg.tsx` — replaced side hands with unified translucent `HandOverlaySvg` featuring ergonomic palms, articulated reaching fingers, dotted reach guide trails, and cutout-masked fingertip reticles.
- `client/src/ui/keyboardAssist/KeyboardAssistDock.tsx`, `KeyboardAssistDock.test.tsx`, `client/src/styles.css` — centered `.ka-keyboard-stage` aligning DOM key rectangles and the SVG overlay 1:1 from `KEY_LAYOUT_BY_ID` across `1024x768`, `1280x720`, and `1440x900`.
- `client/e2e/keyboard-assist-mode.e2e.mjs` — added live overlay bounding-box (`pointer-events: none`), screen-pixel fingertip-to-key reach alignment, and `1024x768` / `1280x720` / `1440x900` zero-overlap checks.

## Testing / verification
Passed `yarn lint`, `yarn tsc --noEmit`, `yarn test` (58 files / 410 tests), `yarn test:fuzz` (4 files / 14 tests), `yarn build && node scripts/check-bundle-size.mjs dist`, and full `yarn test:e2e` (18/18 Playwright WebGL suites).

## Follow-ups
- None.
