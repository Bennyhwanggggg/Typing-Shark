# 0047 — HUD Pause Button & `Enter` Shortcut Keycap Indicator

## What changed
Upgraded the in-game `<PauseButton />` and `<PauseOverlay />` across Adventure waves, Megalodon Boss fights, and Clam & Pearl Bonus stages with a semantic `<kbd>Enter</kbd>` shortcut keycap badge, hover tooltip (`Pause game (Enter)` / `Resume game (Enter)`), grouped right-aligned `.hud-actions` layout, and strict zero-focus-retention input handling.

## Why
Players need an immediately discoverable visual cue in the HUD showing both clickable pause/resume and the active `Enter` keyboard shortcut (per `1ee3146` / `d83f584` and `Gameplay_Spec.md` §3 & §11), while keeping active `typedPrefix` and Shark Zapper laser energy untouched across pause/resume with zero button focus traps.

## Files / areas affected
- `client/src/ui/PauseButton.tsx` — exported `PAUSE_SHORTCUT_KEY = 'Enter'`, added `'hud' | 'overlay'` variants, inline vector pause/play icons, `<kbd>Enter</kbd>` badge, `title` tooltip, `tabIndex={-1}`, and focus/repeat-safe `mousedown` / `keydown` / `keyup` / `click` handlers.
- `client/src/ui/PauseOverlay.tsx` — styled frosted underwater pause modal card displaying `<kbd>Enter</kbd>` inline shortcut badge and `<PauseButton variant="overlay" />`.
- `client/src/ui/HUD.tsx`, `client/src/game/BonusGame.tsx`, `client/src/styles.css` — grouped right-aligned `.hud-actions` toolbar, added `.hud--paused` z-index elevation so HUD controls remain crisp and clickable while paused, and tuned `@media (min-width: 1440px)` spacing to preserve `<= 72px` HUD clearance.
- `client/src/state/matchStore.ts` — ensured `end()` resets `paused: false`.
- `product_specs/gameplay/Gameplay_Spec.md` — documented HUD Pause / Resume `Enter` `<kbd>` indicator and frozen laser/prefix invariants.
- `client/src/ui/PauseButton.test.tsx`, `client/src/ui/HUD.test.tsx`, `client/e2e/pause-button-shortcut.e2e.mjs`, `client/scripts/run-e2e.mjs` — added unit and WebGL E2E coverage across Adventure, Boss, and Clam Bonus modes.

## Testing / verification
Passed `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:fuzz`, `npm run build`, `npm run check:bundle`, and all 16 Playwright WebGL E2E suites (`npm run test:e2e`), plus visual verification of captured gameplay & pause overlay screenshots.

## Follow-ups
None.
