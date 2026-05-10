# 0017 — Strict cross-level uniqueness + longer-word variety

## What changed
`MasterWordList` grew from ~620 to ~1700 unique words (SHORT ≥ 680, MEDIUM ≥ 488, LONG ≥ 508); the LONG bucket was re-defined as strictly 7–9 chars (no 10-char words). `LevelRepository` was rewritten to use a single seeded-shuffle cursor-advance partition, guaranteeing every word appears in at most one level across all 30.

## Why
User request: levels showed only 1–4 char words; no cross-level variety. Addressed by (1) growing the master list to satisfy strict-uniqueness math (380 short + 480 medium + 440 long = 1300 minimum slots across 30 levels), (2) re-bucketing pool sizes so even Easy level 1 gets 8 long words (7–9 chars), and (3) removing any 10-char words from the LONG bucket per spec §Final scope (round-1.md).

## Files / areas affected
- `server/src/main/java/com/typingshark/catalog/MasterWordList.java` — grown to ~1700 words; new `validate()` + `validateNoCrossBucketDupes()` helpers; static initializer now fail-fast on size, length, pattern, or duplicate violations.
- `server/src/main/java/com/typingshark/catalog/LevelRepository.java` — replaced per-level `deterministicSlice()` calls with a single cursor-advance partition over seeded shuffles; pool sizes 18/14/8 (easy), 12/18/14 (medium), 8/16/22 (hard).
- `server/src/test/java/com/typingshark/catalog/MasterWordListTest.java` — updated LONG range to 7–9 and total minimum to 1300.
- `server/src/test/java/com/typingshark/catalog/MasterWordListSizeTest.java` — new; asserts per-bucket minimums, length ranges, no cross-bucket dupes, no word ≥ 10 chars.
- `server/src/test/java/com/typingshark/catalog/LevelRepositoryCrossLevelUniquenessTest.java` — new; flattens all 30 levels and asserts zero cross-level duplicate words.
- `server/src/test/java/com/typingshark/catalog/LevelRepositoryDeterminismTest.java` — new; builds repo twice and asserts level-15 is identical.
- `server/src/test/java/com/typingshark/catalog/LevelRepositoryCursorBoundsTest.java` — new; asserts sum of all slice sizes fits within each master bucket.
- `server/src/test/java/com/typingshark/catalog/LevelRepositoryLongWordsPerLevelTest.java` — new; asserts every level has ≥ 5 long words (7–9 chars).
- `client/public/demo/level-1.json` — updated to 18 short / 14 medium / 8 long.
- `client/src/game/systems/SpawnSimulation.test.ts` — new; deterministic 60s/90s spawn simulation asserts long-word distribution on easy (10–45%) and hard (≥ 40%) levels.

## Testing / verification
Backend: `./gradlew test checkstyleMain` — BUILD SUCCESSFUL, all tests green. Frontend: `vitest run` — 19 test files, 151 tests passed; `tsc --noEmit` and `eslint` clean. **Live-API smoke** (Spring up, fetched all 30 levels via `/api/levels/level-N`): total word slots **1300**, distinct words **1300** → strict cross-level uniqueness PASS; length distribution `{3:148, 4:232, 5:266, 6:214, 7:327, 8:113}` (zero 9-char and zero 10+-char entries); every level has ≥ 5 long words. **Live-Chrome smoke** (30s of Easy 1 play): saw `seashore` (8 chars) among 6 unique on-screen words spanning lengths 3, 4, 5, 6, 8 — confirms the "1–4 chars only" complaint is fixed.

## Follow-ups
- Consider an XLONG bucket (10+ chars) to feed hard levels once word-list curation expands further.
- Per-word frequency analysis (letter-heatmap coverage) to ensure keyboard coverage is uniform across levels.
