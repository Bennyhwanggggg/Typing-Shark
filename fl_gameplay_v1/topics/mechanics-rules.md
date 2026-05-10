# Mechanics rules (binding contract)

This file is the **canonical** rule set. If any wording in `02-architecture.md` or `03-implementation-plan.md` contradicts this file, this file wins.

## 1. Targets
- An "Enemy" is a `Targetable`: `{ id: number; word: string; x: number }` (x exposed only for sort/comparison; systems do not touch Phaser).
- `word.length === 1` is a piranha; otherwise a shark.

## 2. Lock acquisition
- When `activeId === null` and `pressLetter(L)` is called:
  - Filter enemies whose `word[0].toLowerCase() === L`.
  - If empty → return `{ kind: 'miss' }`, `charsTyped++`, combo reset, `cleanSinceLastZap = false`.
  - Else pick the enemy with smallest `x` (closest to diver), tie-break smallest `id`. Set `activeId = enemy.id`, `typedLength = 1`, `lockLetter = L`. Return `{ kind: 'lock', enemyId }` and `charsTyped++, charsCorrect++`.
  - If `word.length === 1` (piranha) → also fire `complete` semantics: return `{ kind: 'complete', enemyId, word: L }`. Lock immediately released.

## 3. Lock progression
- When `activeId !== null` and `pressLetter(L)`:
  - Let `target = enemies.find(id === activeId)`. (If missing → treat as cancel: `activeId = null; typedLength = 0; lockLetter = null;` and reapply rule §2.)
  - If `target.word[typedLength] === L`:
    - `typedLength++`, `charsTyped++`, `charsCorrect++`.
    - If `typedLength === target.word.length` → return `{ kind: 'complete' }`. Reset `activeId = null, typedLength = 0, lockLetter = null`. **Set `cleanSinceLastZap = true`** (true after each successful zap; will be set false on the next miss).
    - Else return `{ kind: 'progress', enemyId: target.id, typedLength }`.
  - Else (wrong letter):
    - `charsTyped++`, **no** `charsCorrect++`.
    - `cleanSinceLastZap = false`. `combo = 0; multiplier = 1`.
    - Return `{ kind: 'miss' }`. **Do not** clear lock, **do not** change `typedLength`.

## 4. Backspace
- If `activeId !== null`: clear lock (`activeId = null, typedLength = 0, lockLetter = null`). Return `{ kind: 'noop' }` (visual restoration handled by GameScene).
- If no lock: `{ kind: 'noop' }`.
- **Not counted** as a typed char.

## 5. Tab
- If `activeId === null` → `{ kind: 'noop' }`.
- Else: candidates = all enemies with `word[0].toLowerCase() === lockLetter` (includes the currently-locked one).
  - Sort by ascending `x`, then `id`.
  - Find the index of the currently-locked enemy in the sorted list; pick `(index + 1) % candidates.length`.
  - Set `activeId = chosen.id; typedLength = 1; lockLetter` unchanged.
  - Return `{ kind: 'lock', enemyId: chosen.id }`.
- **Not counted** as a typed char (Tab is a navigation action).

## 6. Enemy reaches diver
- Caller (GameScene) handles: lose 1 life, `ScoringSystem.onMiss()` (resets combo + multiplier + `cleanSinceLastZap`), then call `TypingSystem.onEnemyRemoved(enemyId)`.
- `onEnemyRemoved(id)`: if `id === activeId` → clear lock.

## 7. Shark Zapper SPACE
- Only fires when `ZapperSystem.isFull()` returns true.
- Otherwise the SPACE keystroke is ignored: no miss, no char counted, no event emitted.
- On discharge:
  - For each visible enemy: `ScoringSystem.awardZapperKill(enemy.word, enemy.type)` (= base score, no multiplier; combo **does** increment per kill).
  - Call `TypingSystem.onEnemyRemoved(id)` for each cleared enemy.
  - `ZapperSystem.discharge()` resets charge to 0.
  - Emit `match:zapperChanged` and `match:scoreChanged`.
- The SPACE keystroke is **not** counted in `charsTyped` / `charsCorrect`.

## 8. Combo / multiplier
- `combo` increments only when a zap is "clean" (i.e., `cleanSinceLastZap === true` at the moment of zap). Zapper-cleared kills are always considered clean.
- `multiplier = combo >= 20 ? 4 : combo >= 10 ? 3 : combo >= 5 ? 2 : 1`.
- `combo = 0; multiplier = 1; cleanSinceLastZap = false` on:
  - any wrong key while locked (rule §3 last clause)
  - any wrong first-letter press (rule §2)
  - enemy reaches diver (rule §6)

## 9. WPM (net)
- `wpm = max(0, ((charsCorrect - (charsTyped - charsCorrect)) / 5) / minutes)`
- `minutes = max((now - startTime) / 60000, 1/60)`.
- Equivalent: `((2 * charsCorrect - charsTyped) / 5) / minutes`, floored at 0.

## 10. Accuracy
- `accuracy = charsCorrect / max(charsTyped, 1)` in [0, 1].

## 11. SpawnSystem
```
elapsedSec  = (now - startTime) / 1000
rate        = baseSpawnRate * min(1 + 0.5 * (elapsedSec / 60), 2.0)   // doubles by t=120s, capped
acc        += rate * (deltaMs / 1000)
spawns: SpawnRequest[] = []
while (acc >= 1) {
  acc -= 1
  spawns.push(rng() < 0.25 ? piranhaRequest() : sharkRequest())
}
return spawns
```
- `piranhaRequest()`: word = single random a-z letter from the level word list's letter pool (or just a-z). Speed = `90 + rng()*30` px/s.
- `sharkRequest()`: word = `pickWord(level.words, rng)`. Speed = `(40 + rng()*20) * (1 + 0.4 * elapsedSec / 60)` (also capped at 2x base when computed).

## 12. Pause
- `GameScene` owns a `paused: boolean`. `update()` returns immediately when paused.
- Esc toggles. Emit `match:paused { paused }`. Spawn accumulator and elapsed time freeze (don't tick `SpawnSystem`, don't accumulate dt for difficulty ramp while paused — by simply not calling tick).

## 13. End of match
- WIN: emit `match:ended { won: true, ... }` when elapsed since `start()` >= `level.durationSeconds * 1000`.
- LOSE: emit `match:ended { won: false, ... }` immediately when lives reach 0.
- After end: spawn stops, no more enemy movement, key input ignored except for the React UI buttons.
