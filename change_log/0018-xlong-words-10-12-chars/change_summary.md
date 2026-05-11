# 0018 — XLONG Bucket: 10–12 Character Words

## What changed
Added a fourth word-length bucket `XLONG` (10–12 characters) across the full stack: master word list, level repository, DTO, demo JSON, spawn system, and all tests. Every level now receives a pool of extra-long ocean/nature words.

## Why
The previous maximum word length was 9 characters (LONG bucket). Players at higher skill levels and in hard levels needed a greater typing challenge. Extending to 12-character words provides a meaningful difficulty ceiling without changing speed or font parameters (handled separately).

Implements the word-length extension requested in the level design backlog (see `product_specs/levels_and_progression/Levels_And_Progression_Spec.md` §4 difficulty curve).

## Files / areas affected
- `server/src/main/java/com/typingshark/catalog/MasterWordList.java` — added `XLONG` static field with 300+ curated 10–12 char words; updated `validate()` call and `validateNoCrossBucketDupes()` to include 4th bucket
- `server/src/main/java/com/typingshark/catalog/dto/Words.java` — added `xLongWords` field (`@JsonProperty("xlong")`)
- `server/src/main/java/com/typingshark/catalog/LevelRepository.java` — added `sliceXLong()` (easy: 4, medium: 8, hard: 14 per level), wired into cursor-advance partition and `buildLevel`/`buildRecord`
- `client/public/demo/level-1.json` — added 4 xlong words to `words` array and `wordsByLength.xlong`
- `client/src/game/systems/SpawnSystem.ts` — `SpawnConfig.wordsByLength.xlong` (optional); orange shark now draws from `xlong → long → medium → short`; jelly/blue/green fallback chains extended; pool size and escape hatch updated
- `server/src/test/java/com/typingshark/catalog/MasterWordListTest.java` — XLONG pattern/length/no-dupes/immutability assertions
- `server/src/test/java/com/typingshark/catalog/MasterWordListSizeTest.java` — XLONG size ≥ 300, length 10–12, no cross-bucket dupes, total ≥ 1600
- `server/src/test/java/com/typingshark/catalog/LevelRepositoryCursorBoundsTest.java` — XLONG cursor total = 260
- `server/src/test/java/com/typingshark/catalog/LevelRepositoryLongWordsPerLevelTest.java` — every level ≥ 4 xlong words, all 10–12 chars
- `server/src/test/java/com/typingshark/catalog/LevelRepositoryTest.java` — updated master-list subset check and legacy-union check to include XLONG

## Testing / verification
Server: BUILD SUCCESSFUL — all Java tests pass. Client: 19 test files, 151 tests passed; `tsc --noEmit` clean.

## Follow-ups
- SpawnSimulation.test.ts inline HARD_CONFIG could add xlong words for completeness (currently passes without them due to optional field defaulting to `[]`).
- Word curation: many XLONG entries are compound/portmanteau forms; a future pass could replace with strictly dictionary-listed 10–12 char English words.
