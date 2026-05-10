# 0009 — Sprite flip & word-list expansion

## What changed
Flipped shark and piranha sprites horizontally so creatures face left (matching their right→left swim direction), expanded the Level 1 word list from 40 to 75 words, added a `getEnemiesForTest()` hook on `GameScene`, and added a plain-JUnit `LevelRepositoryTest`.

## Why
- **Sprite flip:** sprites are drawn facing right; without `setFlipX(true)` the tail leads the swim, which looks wrong. Jellyfish are symmetric and left unchanged. Tracked in `fl_orientation_words/plan.md` §1.
- **Word-list expansion:** the 40-word list was too short for sustained gameplay; ≥60 words is required by the spec (`product_specs/levels_and_progression/Levels_And_Progression_Spec.md` §5). "shark" remains the first element to satisfy the existing `LevelControllerTest` assertion.
- **Test hook / new test:** `getEnemiesForTest()` enables Playwright smoke access; `LevelRepositoryTest` validates the real repository (≥60 words, no duplicates, `^[a-z]+$`) without spinning up a Spring context.

## Files / areas affected
- `client/src/game/entities/Shark.ts` — added `image.setFlipX(true)` after `setX`
- `client/src/game/entities/Piranha.ts` — same
- `client/src/game/scenes/GameScene.ts` — added `public getEnemiesForTest(): Enemy[]`
- `server/src/main/java/com/typingshark/catalog/LevelRepository.java` — word list expanded from 40 → 75 words (ocean/typing-friendly theme, all lowercase a–z, no duplicates)
- `server/src/test/java/com/typingshark/catalog/LevelRepositoryTest.java` — new plain-JUnit test class

## Testing / verification
- `vitest run`: **96/96** tests pass (no regressions)
- `tsc --noEmit`: exit 0
- `eslint src --ext .ts,.tsx`: exit 0
- `./gradlew test`: all backend tests pass; `BUILD SUCCESSFUL`
- **Real-Chrome Playwright smoke** (per change-0005 lesson): bringup → started game → 8 s wait → sampled 6 live enemies via `getEnemiesForTest()`; **all 6 had `flipX === true`** (3 sharks: `sail`/`wave`/`sailfish` + 2 piranhas + 1 more); 0 JS errors. Visual screenshot confirmed all sharks/piranhas now face left (eyes on the lead edge), jellyfish unchanged (symmetric).
- **Live API check**: `/api/levels/level-1` returned 75 words, `words[0]==='shark'`, shortest `eel`, longest `stingray`.

## Follow-ups
- None outstanding.
