# 0019 — Difficulty tuning: slower fish, bigger word labels

## What changed
Reduced creature swim speed across all 30 levels (level 1 drops from 60→40 px/s, level 30 from 175→117 px/s) and increased word-pill font sizes from 12–14 px to 18–20 px bold for all creature types.

## Why
User reported "each level is still pretty hard" and "words are kinda hard to read". The old speed curve was tuned for the original short-word pool; with longer words (up to 12 chars from change 0018) players need more time to type. Font sizes were too small for comfortable reading at typical laptop viewing distance.

## Speed curve (new vs old)
| Level | Old baseSpeed | New baseSpeed | Old spawnRate | New spawnRate |
|---|---|---|---|---|
| 1 (easy) | 60 px/s | **40 px/s** | 0.60 | **0.40** |
| 10 (easy) | 105 px/s | **76 px/s** | 0.96 | **0.67** |
| 11 (medium) | 90 px/s | **80 px/s** | 1.00 | **0.70** |
| 20 (medium) | 135 px/s | **125 px/s** | 1.36 | **1.06** |
| 21 (hard) | 130 px/s | **90 px/s** | 1.40 | **1.10** |
| 30 (hard) | 175 px/s | **117 px/s** | 1.76 | **1.46** |

## Font sizes (new vs old)
| Entity | Old size | New size |
|---|---|---|
| Shark word pill | 13px | **20px bold** |
| Piranha letter | 12px | **18px bold** |
| Creature label | 14px | **20px** |

## Files affected
- `server/src/main/java/com/typingshark/catalog/LevelRepository.java` — new speed/spawnRate/maxActive formulas for all three tiers
- `client/src/game/entities/Shark.ts` — PILL_FONT 13px → 20px bold
- `client/src/game/entities/Piranha.ts` — PILL_FONT 12px → 18px bold
- `client/src/game/entities/Creature.ts` — label fontSize 14px → 20px

## Testing / verification
Backend: `./gradlew test` BUILD SUCCESSFUL. Frontend: 151/151 vitest pass, tsc clean. Live-API smoke: level-1 baseSpeed=40, level-30 baseSpeed=117. Live-Chrome screenshot (20s into Easy 1): `loft`, `pump`, `revoke` all rendered in clearly legible large bold text; creatures still clearly mid-screen (not yet at diver) after 20s.

## Follow-ups
- Consider per-word-length speed adjustment (longer word → creature moves slightly slower)
- Add keyboard shortcut hints or a tutorial overlay for new players
