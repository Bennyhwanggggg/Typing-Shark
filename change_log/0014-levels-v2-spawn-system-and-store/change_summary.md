# 0014 — Levels v2: SpawnSystem variants + matchStore.fishProcessed

## What changed
Rewrote `SpawnSystem` to support 5 creature variants (blue / orange / green sharks, jelly, piranha) with weighted word-length affinity, deterministic fallback chains, ring-buffer anti-repeat with starvation escape hatch, and a `maxActive` throttle. Added `fishProcessed` to `matchStore` (counts only correctly typed words). Wired GameScene to dispatch sprite + tint by variant.

## Why
Implements the SpawnSystem portion of the locked scope in `fl_levels_v2/reviews/round-1.md` (Task B). Backend (0015) provides `wordsByLength` + `variantWeights`; UI (0013) consumes the run-state. This entry covers the gameplay-engine bridge between them.

## Files / areas affected
- `client/src/game/systems/SpawnSystem.ts` — full rewrite to `SpawnConfig` + `SpawnRequest` discriminated union
- `client/src/game/systems/SpawnSystem.test.ts` — 17-test v2 suite
- `client/src/state/matchStore.ts` — added `fishProcessed`, `setFishProcessed`
- `client/src/game/entities/Shark.ts` — accepts optional `spriteKeyOverride` + `tint`; calls `image.setTint()` when provided
- `client/src/game/scenes/GameScene.ts` — `spawnEnemy(req)` switches sprite key + tint by variant; quota-first then timer win check; `fishProcessed++` only on full-word completion

## Variant rules (final, per round-1.md §3)
| Variant | Visual | Affinity (fallback chain) |
|---|---|---|
| blue | great-white tinted #4a90e2 | short → medium → long |
| orange | tiger tinted #ff8c42 | long → medium → short |
| green | hammerhead tinted #4caf50 | medium → short → long |
| jelly | jellyfish (no tint) | uniform across all buckets |
| piranha | piranha (no tint) | single random letter a–z |

## Testing / verification
- 17 test files / **142 vitest tests pass**
- `tsc --noEmit` clean · `eslint` clean
- Real-Chrome E2E smoke (orchestrator-owned): menu shows 30 tiles + New Run button, level-1 → forced `endMatch(true)` → WinScreen heading **"🏆 You Pass Level 1!"** + all 3 buttons (Next Level / Play Again / Main Menu) visible → click Next Level → scene transitions to **`level-2`** with `gameEnded=false`. **0 JS errors throughout. RUN-FLOW SMOKE: PASS.**

## Follow-ups
- HUD does not yet receive `fishProcessed`/`fishQuota` props; values flow through matchStore but the HUD wiring needs a small extra hop. Tracked.
- runStore persistence to localStorage on refresh — deferred to a later entry per round-1.md §6.
