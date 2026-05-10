# 0015 — Levels v2: backend word catalog & 30-level generation

## What changed
Curated a 1 030-word master list (`MasterWordList.java`) bucketed by length, rewrote `LevelRepository` to programmatically generate all 30 levels from a difficulty formula, extended the `Level` DTO with seven new fields, added a `GET /api/levels` list endpoint, and updated the offline demo JSON.

## Why
Implements the backend scope locked in `fl_levels_v2/reviews/round-1.md` (Task A): 10 easy / 10 medium / 10 hard levels, deterministic per-level word slices, creature variant weights, and a richer DTO that both old and new clients can consume.

## Files / areas affected
- **NEW** `server/src/main/java/com/typingshark/catalog/MasterWordList.java` — 297 SHORT (3–4 ch) + 505 MEDIUM (5–6 ch) + 228 LONG (7–10 ch) words; static initializer asserts invariants at class-load time
- **NEW** `server/src/main/java/com/typingshark/catalog/dto/Words.java` — record with `@JsonProperty` for reserved-keyword field names
- **NEW** `server/src/main/java/com/typingshark/catalog/dto/VariantWeights.java` — per-tier creature spawn share record
- **NEW** `server/src/main/java/com/typingshark/catalog/dto/LevelSummary.java` — lightweight list-endpoint DTO
- **UPDATED** `server/src/main/java/com/typingshark/catalog/dto/Level.java` — 11-field record (adds `difficulty`, `fishQuota`, `baseSpeed`, `maxActive`, `wordsByLength`, `variantWeights`; keeps `words` for backward compat)
- **UPDATED** `server/src/main/java/com/typingshark/catalog/LevelRepository.java` — generates 30 levels; deterministic seed = `n * 7919`
- **UPDATED** `server/src/main/java/com/typingshark/catalog/LevelService.java` — adds `findAll()`
- **UPDATED** `server/src/main/java/com/typingshark/catalog/LevelController.java` — adds `GET /api/levels` returning `List<LevelSummary>`
- **NEW** `server/src/test/java/com/typingshark/catalog/MasterWordListTest.java` — 9 tests
- **UPDATED** `server/src/test/java/com/typingshark/catalog/LevelRepositoryTest.java` — 22 tests covering all spec assertions
- **UPDATED** `server/src/test/java/com/typingshark/catalog/LevelControllerTest.java` — 6 tests; old tests updated for new schema
- **UPDATED** `client/public/demo/level-1.json` — includes all new fields

## Testing / verification
`./gradlew checkstyleMain checkstyleTest test --no-daemon` → **BUILD SUCCESSFUL**; 37 tests (6 controller + 22 repository + 9 word-list), 0 failures, 0 errors.

## Follow-ups
- Frontend Task B (SpawnSystem variant weights, runStore, win screen) to consume `wordsByLength` and `variantWeights`.
- Per `round-1.md §6`: run persistence on refresh is deferred to a later entry.
