# 0036 — 6-Zone WaveDirector, Zero-Softlock Wave-Clear Rule & 1–3 Star Mastery

## What changed
Implemented the 4-beat `WaveDirector` pacing system across all 6 Depth Zones, closed the passive `durationSeconds` AFK auto-win loophole in favor of a strict zero-softlock wave-clear win condition, added live HUD wave/depth/cleared telemetry, and introduced classic *Typer Shark!* end-of-stage Precision/Speed bonuses and persistent 1–3 Star Mastery badges.

## Why
Completes `TSG-6` on top of the 8-creature roster and progressive biomechanical word catalog (`fishQuota` `5..78`, `baseSpeed` `54..208 px/s`) so every level has distinct tension peaks, a `2.0 s` Diver Descent breather between Wave 3 and Wave 4, transparent HUD progress, and replayable star mastery without double-counting scores.

## Files / areas affected
- `client/src/catalog/{waveScripts,wordDifficulty,index}.ts` — 6-zone depth/target-WPM helpers, 4-beat archetype shaping, `2.0 s` post-swarm Diver Descent gate, and QWERTY `handAlternationRatio` for Barracuda sprints.
- `client/src/game/systems/{SpawnSystem,ScoringSystem}.ts` — `WaveDirector` state machine, dynamic Piranha School entity total accounting, safe word-pool wrapping, and `calculateStageMastery`.
- `client/src/game/rendering/UnderwaterBackdrop.ts` & `client/src/game/scenes/GameScene.ts` — `triggerDiverDescent`, wave banners, `Escape` pause freeze, all 4 entity-removal paths draining `threatsCleared`, and wave-clear win check.
- `client/src/state/{matchStore,runStore}.ts`, `client/src/game/{eventBus,PhaserGame}.tsx`, `client/src/{App,ui/HUD,ui/Menu,ui/WinScreen}.tsx` — live `Wave X/4` + `Depth (m)` + `Cleared / Total` HUD, 6-Zone Menu grouping + persistent `★★★` badges, and WinScreen bonus breakdown.
- `client/src/game/scenes/GameScene.waveMastery.test.ts`, `client/src/ui/HUD.test.tsx`, `client/e2e/leveling-waves.e2e.mjs` — unit, integration, and real-canvas Playwright E2E coverage.

## Testing / verification
`yarn lint`, `yarn tsc --noEmit`, `yarn test`, `yarn build`, `VITE_BASE_PATH=/Typing-Shark/ yarn build`, `check-bundle-size.mjs`, and `yarn test:e2e` all pass.
