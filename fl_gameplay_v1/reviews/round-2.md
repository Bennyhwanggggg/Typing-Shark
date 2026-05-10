# Round 2 review (post-implementation)

## Reviewer's findings vs reality

| Finding | Verdict | Action |
|---|---|---|
| `TypingSystem` missing `cleanSinceLastZap`/`combo`/`charsTyped` | **Reviewer wrong** — those are in `ScoringSystem` by design (composition, not duplication). `TypingSystem.ts:34` documents this; `GameScene.handleLetter:158-196` wires the two systems together. | None |
| Wrong-key `pressLetter` doesn't reset combo | **Reviewer wrong** — `pressLetter` returns `{kind:'miss'}`; `GameScene.handleLetter:188-191` calls `scoring.onMiss()` which resets combo+multiplier+`cleanSinceLastZap`. Verified by `ScoringSystem.test.ts:57-69`. | None |
| `cleanSinceLastZap` set inside `onZap` lets next zap incorrectly count | **Reviewer wrong** — the flag is checked at the **start** of the next `onZap` (`ScoringSystem.ts:48`) and set at the **end** (line 54). Test `ScoringSystem.test.ts:71-87` (the "miss between zaps" sequence) explicitly verifies the correct behaviour. | None |
| Accuracy returns 1 instead of 0 at startup | **CONFIRMED** — `ScoringSystem.ts:113` had a special-case `return 1` that violates rule §10. | **Fixed** — removed the special case so the formula `charsCorrect / max(charsTyped, 1)` always applies; updated the matching test to assert `0`. |
| `SpawnSystem.startMs` is dead code | **Confirmed cosmetic** — `startMs` is never read; ramp uses `elapsedMs` which `reset()` already clears. | Deferred (cosmetic only; no behaviour difference). Tracked as a follow-up. |
| Integration test missing zapper-mid-word scenario with real `ZapperSystem` | **CONFIRMED** — existing test only called `onEnemyRemoved`; didn't exercise `isFull` gating or `discharge`. | **Fixed** — added two tests: "SPACE is ignored when zapper is not full (rule §7)" and "zapper-mid-word: full discharge clears lock, awards no-mult kills, drops charge to 0". Both pass. |
| `AGENTS.md` routing-table row missing | **Reviewer wrong** — present at `AGENTS.md:73`. | None |

## Re-test
```
Test Files  9 passed (9)
     Tests  61 passed (61)   (was 59; +2 new integration tests)
```

## Verdict
APPROVED. Two real findings addressed; one cosmetic deferred; four false positives left as-is.
