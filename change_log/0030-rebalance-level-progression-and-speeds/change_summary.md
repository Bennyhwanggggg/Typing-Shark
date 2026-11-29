# 0030 — Rebalance 30-level campaign quotas, progressive word complexity, and swim speeds

## What changed
Rebalanced the deterministic 30-level campaign catalog (`client/src/catalog/`) and `SpawnSystem` so every level step produces an immediate, noticeable escalation in threat count (`fishQuota: 5 -> 78` across 4-beat `waveScripts.ts`), progressive word length and biomechanical complexity (`wordDifficulty.ts`, starting strictly at `<= 4` letters on Level 1 and climbing to `8–13` char `T3` words in Zones 5–6), and brisker swim speeds (`baseSpeed: 54 -> 208 px/s`, `spawnRate: 0.46 -> 1.85 /s`). Expanded `MasterWordList` to 5,017 globally unique lowercase `[a-z]+` words (`XLONG` widened to `10–13` chars) to preserve 100% strict cross-level word uniqueness (`R4`).

## Why
Playtesting showed Level 1 spawned too many fish (`10–12+`) with long 7–9 character words and sluggish movement (`38–40 px/s`), while adjacent levels felt too similar. Starting Level 1 as a snappy 5-fish warm-up (`[1, 1, 1, 2]`, `maxActive = 2`, strictly `3–4` letter `T1` words at `54 px/s`) and stepping every parameter strictly upward per level creates crisp tutorial pacing and steady mastery escalation (`Levels_And_Progression_Spec.md` §2–§5).

## Files / areas affected
- **Catalog & Difficulty:** `client/src/catalog/levelRepository.ts`, `client/src/catalog/waveScripts.ts`, `client/src/catalog/wordDifficulty.ts`, `client/src/catalog/masterWordList.ts`, `client/src/catalog/index.ts`.
- **Spawn System:** `client/src/game/systems/SpawnSystem.ts` (clean empty-bucket fallback chains + 4-beat `waveBeats` pacing united with 8-archetype multi-plate & piranha-school spawning).
- **Automated Tests & Specs:** `client/src/catalog/{catalog,waveScripts,levelRepository,masterWordList}.test.ts`, `client/src/game/systems/SpawnSystem.test.ts`, `client/src/net/api.test.ts`, `client/e2e/{leveling-waves,static-catalog}.e2e.mjs`, `product_specs/levels_and_progression/Levels_And_Progression_Spec.md`, `product_specs/gameplay/Gameplay_Spec.md`.

## Testing / verification
`yarn lint`, `yarn tsc --noEmit`, `yarn test`, `yarn build`, `VITE_BASE_PATH=/Typing-Shark/ yarn build`, `check-bundle-size.mjs`, and `yarn test:e2e` (all 5 Playwright suites) pass cleanly.

## Follow-ups
- Wire optional `waveBeats` HUD wave counter once parallel UI/scene sizing PR merges.
