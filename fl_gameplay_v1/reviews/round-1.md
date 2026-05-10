# Round 1 review

Verdict: **APPROVED WITH BLOCKERS** — direction is sound; precise rules needed for input/locking, zapper interaction, spawn curve, scoring definitions, and conventions.

## Resolutions (each rule is now binding for the implementation)

### Tab behaviour
- **Candidate set:** all live enemies whose **first letter** matches the **letter that originally locked the active target**, regardless of their current `typedLength`.
- **No lock + Tab:** no-op (returns `noop`); Tab does nothing useful unless we have a lock.
- **Currently-locked enemy participates** in the rotation (so pressing Tab repeatedly cycles through n candidates and returns to the original after n presses).
- **Order:** sorted by ascending `x` (nearest the diver first), stable by `id` for ties. Rotation picks the next entry after the currently-locked one.
- **Side effect:** when switching, `typedLength` of the new lock is set to **1** (we already typed the first letter). Visuals update accordingly.

### Mismatch while locked
- A wrong key is **counted as 1 typed char** (denominator for accuracy and WPM) but **not as a correct char**.
- A wrong key **resets combo to 0 and multiplier to 1**.
- A wrong key **does not clear the lock** and **does not change typedLength** (forgiving — keep playing).
- A wrong key **does not lose any zapper charge** (charge is monotone non-decreasing, only reset by `discharge`).

### Locked-enemy reaches diver
- When an enemy hits the diver: lose 1 life, fire `match:livesChanged`, and `ScoringSystem.onMiss()` (resets combo).
- If that enemy was the locked target → **clear the lock** (`activeId = null`, `typedLength = 0`). Visuals are destroyed with the enemy.

### Zapper SPACE discharge
- Only fires if `ZapperSystem.isFull()`; otherwise the keystroke is ignored entirely (no miss, no char counted).
- On discharge: every visible enemy is destroyed.
- For each cleared enemy, **award base score (no multiplier)** and **count it as a zap for combo** (multi-kill bonus). The lock is cleared.
- The keystroke does NOT count toward chars typed (it's a system action, not a typing action).

### "Perfect" / combo definition
- "Perfect" = **a zap with no mismatched key since the previous zap**. We track a transient flag `cleanSinceLastZap` (true after each successful zap, set false on any mismatch). Only zaps with the flag still true increment combo.
- Enemy reaching the diver → also resets combo (handled by `onMiss()`), regardless of the flag.

### WPM math (locked definition)
- **Net WPM**: `((charsCorrect - charsMistyped) / 5) / minutes`, but never below 0.
- `minutes = max((now - startTime)/60000, 1/60)`.

### Spawn curve (locked formula)
```
elapsedSec   = (now - startTime) / 1000
ratePerSec   = baseSpawnRate * min(1 + 0.5 * (elapsedSec / 60), 2.0)
acc         += ratePerSec * deltaMs / 1000
while (acc >= 1) { acc -= 1; queue spawn }

// Type weighting: 25% piranha, 75% shark (deterministic via Math.random unless seeded RNG provided).
```
- `reset()` sets `acc = 0` and `startTime = now()`.
- `SpawnSystem` accepts an optional `rng: () => number` constructor arg (default `Math.random`) so tests can drive it deterministically. Defer seeded RNG for Daily Challenge to a later change.

### Pause
- Use a single `paused: boolean` flag in `GameScene`. The `update(_, delta)` method `return`s immediately when paused. We do **not** rely on `time.paused`. (Simpler, deterministic, easier to test.)

### Backspace
- Clears lock (`activeId = null, typedLength = 0`).
- Restores enemy visual to single-color text.
- **Not** counted as a typed char.

### Conventions tighten-up
- New sub-spec lives at `product_specs/gameplay/Gameplay_Spec.md` (Title_Case_With_Underscores ✓).
- `Product_Spec.md` §3 gets a "See sub-spec" callout linking to it.
- `AGENTS.md` §3 routing table gets a new row for the gameplay sub-spec.
- `Product_Spec.md` §3.2 enemy table will be updated so **Piranha** = "single letter, faster" (was "single word") to align with v1 — we're intentionally changing the spec, not diverging from it silently.
- Change log entry `change_log/0004-gameplay-v1-zap-the-sharks/change_summary.md` is mandatory.

### Level DTO
- v1 reads `level.words: string[]`, `level.durationSeconds: number`, `level.spawnRate: number` from the existing endpoint shape. The richer `Levels_And_Progression_Spec.md` schema (creature_pool, spawn_curve, etc.) is a future migration; the gameplay sub-spec will state this explicitly.

## Plan edits required (will apply now)
- Add a new file `topics/mechanics-rules.md` consolidating the locked rules above.
- Update `03-implementation-plan.md` so test specs (D2, D3, D4) cover the additional cases (locked-reaches-diver, zapper-mid-word, Tab no-lock, perfect-combo gating).
- Update `01-overview.md` Definition of Done to include the new `AGENTS.md §3` and `Product_Spec.md §3.2` updates.
