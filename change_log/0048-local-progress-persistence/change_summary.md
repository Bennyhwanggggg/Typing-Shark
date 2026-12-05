# 0048 — Local Campaign Progress Persistence & Resume

## What changed
Added a versioned, schema-validated `LocalStorageProgressRepository` (`typing_shark_progress_v1`) and wired `runStore`, `App`, `Menu`, `PhaserGame`, `BossGame`, and `BonusGame` so unlocked levels, per-level stars and best scores/times, and the active campaign run (target stage, banked score, remaining lives, `runId`, deterministic bonus `seed`) persist automatically across page reloads, tab closes, and returning to the Main Menu. `Game Over` cleanly ends the dead active run (`canResume: false`, fresh `runId`) while keeping permanent unlocks/stars; zone-end milestone levels (`5, 10, 15, 20, 25`) gate the next zone behind mandatory Clam Bonus completion; Menu tile clicks never refill lives on a banked run; and `Menu` provides **Saved Run / ▶ Resume Run**, non-destructive **New Run**, and confirmed **Reset Progress**.

## Why
Closing or reloading the browser — or clicking `Main Menu` after clearing or losing a level — previously reset `highestUnlocked` to Level 1 and discarded the active campaign run, forcing players to restart from scratch every visit.

## Files / areas affected
- `client/src/progress/` (`types.ts`, `localStorageProgressRepository.ts`, `index.ts`, `localStorageProgressRepository.test.ts`)
- `client/src/state/runStore.ts` & `client/src/state/runStore.test.ts`
- `client/src/App.tsx`, `client/src/App.test.tsx`, `client/src/BonusFlow.test.tsx`
- `client/src/ui/Menu.tsx`
- `client/src/game/PhaserGame.tsx`, `BossGame.tsx`, `BootScene.ts`, `PreloadScene.ts`, `GameScene.ts`, `BossScene.ts`
- `client/src/fuzz/persistenceAndStorage.fuzz.test.tsx`
- `client/e2e/progress-persistence.e2e.mjs`, `client/e2e/user-journeys-and-fuzz.e2e.mjs`, `client/scripts/run-e2e.mjs`
- `DEVELOPMENT.md` & `.agents/guidelines/ARCHITECTURE_RULES.md`

## Testing / verification
Passed ESLint, `tsc --noEmit`, 374 unit tests, 11 deterministic fuzz tests, production + `/Typing-Shark/` builds and bundle-size checks, and all 16 Playwright WebGL E2E suites (including `progress-persistence.e2e.mjs` covering reload/tab-reopen resume, `Game Over` dead-run cleanup, Menu tile life-refill/bonus-skip guards, and mid-bonus seed determinism).

## Follow-ups
None (Phase 2 cloud sync can implement `ProgressRepository` alongside `LeaderboardRepository` when user accounts are introduced).
