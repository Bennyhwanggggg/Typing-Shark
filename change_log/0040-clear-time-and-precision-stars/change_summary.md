# 0040 — Clear-Time + Precision 1–3 Star Mastery & WPM Removal

## What changed
Replaced WPM calculations and player-facing WPM displays across Typing Shark with formatted **Clear Time** (`M:SS.d`) + **Precision / Accuracy (%)**, and recalibrated 1–3 Star Mastery across all 30 campaign levels and the Megalodon Final Boss around per-level par clear times and precision gates while keeping `localStorage` persistence backwards-compatible.

## Why
Net WPM decayed unfairly whenever players waited between scripted `WaveDirector` beats, single-fish waves, or the `2.0 s` Diver Descent breather. Deriving per-level `2★` (`>= 90%` precision) and `3★` (`>= 95%` precision) par clear times directly from each level's wave spawn floor, drain gates, creature swim windows, multi-plate shares, and Boss HP phase intervals rewards brisk, accurate typing without penalizing unavoidable wave pacing (`Gameplay_Spec.md` §8, `Levels_And_Progression_Spec.md` §3.3).

## Files / areas affected
- `client/src/types/dto.ts` & `client/src/catalog/{starTargets,waveScripts,index}.ts` — `LevelStarTargets`, `formatClearTime`/`formatParTime`, and deterministic `1..30` + Boss par clear-time derivation.
- `client/src/game/{systems/ScoringSystem,scenes/GameScene,scenes/BossScene,eventBus,PhaserGame,BossGame}.{ts,tsx}` — unpaused `clearTimeSec` tracking (`R1`-safe `-1` sentinel, frozen on `defeatBoss()`), `timeBonus`, and dual clear-time + precision star gating.
- `client/src/state/{matchStore,runStore}.ts` & `client/src/leaderboard/{types,localStorageLeaderboardRepository}.ts` — `clearTimeSec` / `totalClearTimeSec` state and backwards-compatible loading of legacy `localStorage` runs.
- `client/src/{App,ui/HUD,ui/WinScreen,ui/GameOver,ui/Menu}.tsx` — HUD `Time:` pill, WinScreen/Champion star-criteria breakdown, level-select `3★` par hints, and `Clear Time` leaderboard column.
- `client/src/**/*.test.{ts,tsx}` & `client/e2e/{leveling-waves,static-catalog,boss-intro-helpers}.e2e.mjs` — unit, calibration, legacy-storage, and WebGL E2E coverage.

## Testing / verification
`yarn lint`, `yarn tsc --noEmit`, `yarn test`, `yarn build`, `VITE_BASE_PATH=/Typing-Shark/ yarn build`, `check-bundle-size.mjs`, and `yarn test:e2e` all pass.
