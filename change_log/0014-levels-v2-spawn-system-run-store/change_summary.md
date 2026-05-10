# 0014 — Levels v2: SpawnSystem rewrite + runStore + DTO updates

## What changed
Rewrote `SpawnSystem` to support variant-weighted word affinity, added `runStore` for cross-level score carry-over, updated the `Level` DTO to the v2 schema, wired `GameScene` to the new spawn contract, and added `fishProcessed` tracking to `matchStore`.

## Why
Implements the frontend half of the 30-level system spec (see `fl_levels_v2/plan.md` + `fl_levels_v2/reviews/round-1.md`). Backend agent is updating the API in parallel; this change wires the client to the new schema.

## Files / areas affected
- `client/src/types/dto.ts` — `Level` interface fully updated (non-optional `difficulty`, `fishQuota`, `baseSpeed`, `maxActive`, `wordsByLength`, `variantWeights`); `LevelSummary` added.
- `client/src/net/api.ts` — added `getLevels()` with offline fallback (hard-coded 30-entry list or `demo/levels.json`); `getLevel()` kept working.
- `client/public/demo/levels.json` — new 30-entry `LevelSummary[]` for offline demo mode.
- `client/src/game/systems/SpawnSystem.ts` — full rewrite: `SpawnConfig`, variant picking with weighted random, per-variant fallback chains, ring-buffer anti-repeat, `maxActive` throttle.
- `client/src/state/runStore.ts` — new `useRunStore` with `startRun`, `recordLevelWin`, `setLevelIndex`, `cumulativeAccuracy`.
- `client/src/state/matchStore.ts` — added `fishProcessed: number` field and `setFishProcessed(n)` setter.
- `client/src/game/scenes/GameScene.ts` — passes full `SpawnConfig` to `SpawnSystem`; `spawnEnemy` accepts `SpawnRequest` (with variant + tint logic); win check is quota-first then timer; `fishProcessed` incremented on correctly typed words only.
- `client/src/game/entities/Shark.ts` — added optional `spriteKeyOverride` and `tint` params to `createShark`.
- `client/src/game/systems/SpawnSystem.test.ts` — replaced old tests with comprehensive v2 suite (17 tests).
- `client/src/state/runStore.test.ts` — new test file (11 tests).
- `client/src/state/matchStore.test.ts` — added `fishProcessed` assertions.

## Testing / verification
All 142 tests pass (`vitest run`). `tsc --noEmit` and `eslint src` both exit cleanly.

## Follow-ups
- UI agent wires `runStore` into Menu level grid, Win screen "Next Level" button, and HUD run-total display.
- Backend agent ships `GET /api/levels` and updated `Level` JSON schema.
- No persistence of `runStore` across page refresh (documented MVP limitation).
