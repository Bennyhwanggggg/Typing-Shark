# 0044 — Comprehensive Deterministic Fuzz Suites, Full WebGL User Journeys & Edge-Case Hardening

## What changed
Added deterministic seeded Vitest fuzz/property suites (`client/src/fuzz/`, `yarn test:fuzz`), an exhaustive 6-journey + chaos-monkey Playwright headless WebGL E2E suite (`client/e2e/user-journeys-and-fuzz.e2e.mjs`), CI enforcement across `.github/workflows/frontend-ci.yml` and `.github/workflows/deploy-pages.yml`, and targeted fixes for every edge-case bug uncovered during fuzzing.

## Why
Ensure rock-solid runtime invariants (zero uncaught errors, zero `NaN`/`Infinity` metrics, zero live WebGL context losses, zero `__MISSING` textures, and clean persistence/teardown) across all 30 campaign levels, mandatory zone-end 24-clam single-character bonus stages, and the Megalodon Final Boss.

## Files / areas affected
- `client/src/fuzz/` (`prng.ts`, `typingAndInput.fuzz.test.ts`, `simulationBoundsAndClock.fuzz.test.ts`, `persistenceAndStorage.fuzz.test.tsx`)
- `client/e2e/user-journeys-and-fuzz.e2e.mjs` & `client/scripts/run-e2e.mjs` & `client/package.json`
- `client/src/game/phaserLifecycle.ts`, `PhaserGame.tsx`, `BossGame.tsx`, `BonusGame.tsx` (pre-`READY` unmount & post-DOM-detach WebGL context cleanup)
- `client/src/game/systems/` (`TypingSystem.ts`, `ScoringSystem.ts`, `ZapperSystem.ts`, `SpawnSystem.ts`, `ClamBonus.ts`) & `scenes/` (`GameScene.ts`, `BossScene.ts`, `BonusScene.ts`)
- `client/src/state/runStore.ts`, `audioStore.ts`, `leaderboard/localStorageLeaderboardRepository.ts`, `catalog/starTargets.ts`, `App.tsx`, `ui/Menu.tsx`
- `.github/workflows/frontend-ci.yml`, `.github/workflows/deploy-pages.yml`, `CI_CD.md`, `.agents/guidelines/VERIFICATION.md`, `.agents/guidelines/REGRESSION_MEMORY.md`

## Testing / verification
`yarn lint`, `yarn tsc --noEmit`, `yarn test` (51 files / 366 tests), `yarn test:fuzz` (10 fuzz suites), root + `/Typing-Shark/` builds + bundle-size checks (`502.1 KB` gz), and all 15 Playwright WebGL E2E suites (`yarn test:e2e`) passed.

## Follow-ups
None.
