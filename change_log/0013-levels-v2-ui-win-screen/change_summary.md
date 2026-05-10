# 0013 — Levels v2: UI flow, WinScreen, and app state changes

## What changed
Wired the multi-level run UI flow: new `'win'` app state, a dedicated `WinScreen` component, a 30-level grid in the Menu, HUD showing run-total score and level progress, and a `runStore` to track cumulative run state.

## Why
Implements the frontend portion of the 30-level progression system specified in `fl_levels_v2/plan.md` and approved in `fl_levels_v2/reviews/round-1.md`. Coordinates with Task B (runStore + API) and the SpawnSystem agent (SpawnSystem upgrade).

## Files / areas affected
- `client/src/types/dto.ts` — `Level` extended with optional `difficulty`, `fishQuota`, `baseSpeed`, `maxActive`, `wordsByLength`, `variantWeights`; new `LevelSummary` type added.
- `client/src/state/runStore.ts` — **NEW** Zustand store tracking cumulative score, level index, highestUnlocked, bestWpm, and cumulative accuracy across a run.
- `client/src/net/api.ts` — Added `getLevels()` for `GET /api/levels` (list of `LevelSummary`).
- `client/src/App.tsx` — `AppState` now `'menu' | 'playing' | 'win' | 'gameover'`; `handleEnd` routes wins to `'win'`; `handleNextLevel`, `handleMenu` (resets runStore).
- `client/src/ui/WinScreen.tsx` — **NEW** win screen with 2-column stat grid (this level vs run total), conditional "Next Level" button, "Play Again", "Main Menu".
- `client/src/ui/Menu.tsx` — Replaced single button with 30-level grid; locked tiles for `levelIndex > highestUnlocked`; "New Run" button resets runStore.
- `client/src/ui/HUD.tsx` — Displays `runScore + matchScore` as run total, `level N/30`, and optional `🐟 processed/quota` counter.
- `client/src/game/scenes/GameScene.ts` — Added graceful fallbacks for optional Level fields (`wordsByLength`, `variantWeights`, `fishQuota`, `baseSpeed`, `maxActive`).
- `client/src/game/systems/SpawnSystem.test.ts` — Updated to use new `SpawnConfig` constructor signature (Task B's updated SpawnSystem).
- `client/src/ui/WinScreen.test.tsx` — **NEW** 8 tests covering stat rows, button visibility, click handlers, accuracy formatting.
- `client/src/ui/Menu.test.tsx` — **NEW** 5 tests covering locked tiles, New Run button, tile click.
- `client/src/App.test.tsx` — Updated with 4 win/lose flow integration tests.

## Testing / verification
17 test files, 142 tests — all pass. `tsc --noEmit` clean. `eslint` clean.

## Follow-ups
- runStore has no persistence (refresh resets the run) — documented as future work per review §6.
- `fishProcessed`/`fishQuota` in HUD requires GameScene to emit those values via props or eventBus (wired as optional props for now).
