# 03 — Implementation Plan

> Single delegation to a `generic-agent`. Order of work below is the order the agent should execute in. All files are under `client/` unless otherwise noted.

## A. Pure-logic systems (no Phaser dependency)

### A1. `client/src/game/systems/words.ts`
```ts
export function pickWord(words: string[]): string;            // random
export function pickLetter(): string;                          // a-z
```

### A2. `client/src/game/systems/SpawnSystem.ts`
A class that produces spawn requests over time.
```ts
export type SpawnRequest = { type: 'shark' | 'piranha'; word: string };

export class SpawnSystem {
  constructor(
    private words: string[],
    private baseSpawnRate: number,                 // spawns per second
    private now: () => number = () => performance.now(),
  ) {}
  reset(): void;
  tick(deltaMs: number): SpawnRequest[];          // returns 0+ requests
  // Internal: maintains an accumulator; ~20% of spawns are piranhas.
}
```
- Difficulty ramp: `effectiveRate = baseSpawnRate * (1 + 0.5 * (elapsedSec / 60))` capped at `2 * baseSpawnRate`.
- Piranha probability = 0.25.

### A3. `client/src/game/systems/TypingSystem.ts`
Owns the active locked target and per-letter progress.
```ts
export interface Targetable { id: number; word: string; }   // word may be a single letter for piranhas
export type TypeResult =
  | { kind: 'noop' }
  | { kind: 'lock';     enemyId: number }
  | { kind: 'progress'; enemyId: number; typedLength: number }
  | { kind: 'complete'; enemyId: number; word: string }
  | { kind: 'miss'; }
;

export class TypingSystem {
  pressLetter(letter: string, enemies: Targetable[]): TypeResult;
  cancelLock(): void;
  switchLockSameLetter(enemies: Targetable[]): TypeResult; // Tab
  onEnemyRemoved(id: number): void;                        // unlock if dead
  state: { activeId: number | null; typedLength: number };
}
```
- Locking: when no active target and the letter matches the **first character** of any enemy's word, lock the **leftmost** (closest to the diver — most urgent). If multiple match, deterministic tie-break by smallest id.
- Per-letter: increment `typedLength` if next char matches; if completed (`typedLength === word.length`), return `complete` and clear active.
- Mismatch while locked: returns `miss` and **does not** drop the lock (forgiving).
- Single-letter piranhas: locking and completion happen on the same keystroke (`progress` returned with `typedLength === 1`, immediately followed by `complete` semantics — the algorithm should return `complete` directly when `word.length === 1` and the letter matches).
- `switchLockSameLetter`: rotate among enemies whose word starts with the same first letter, picking the next nearer-to-diver one.

### A4. `client/src/game/systems/ScoringSystem.ts`
```ts
export class ScoringSystem {
  score = 0;
  charsTyped = 0;
  charsCorrect = 0;
  combo = 0;
  multiplier = 1;
  startTime = 0;

  start(now: number): void;
  onCorrectChar(now: number): void;
  onMiss(): void;
  onZap(word: string, type: 'shark' | 'piranha'): void;
  snapshot(now: number): { score: number; wpm: number; accuracy: number; combo: number; multiplier: number };
}
```
- Score: `(type === 'shark' ? 10 * word.length : 5) * multiplier` per zap.
- Combo: `combo` increments on each zap; `multiplier = combo >= 20 ? 4 : combo >= 10 ? 3 : combo >= 5 ? 2 : 1`. Resets to 0 on `onMiss()` and on `loseLife()`.
- WPM: `(charsCorrect / 5) / Math.max((now - startTime) / 60000, 1/60)`.
- Accuracy: `charsCorrect / Math.max(charsTyped, 1)`.

### A5. `client/src/game/systems/ZapperSystem.ts`
```ts
export class ZapperSystem {
  charge = 0;          // 0..100
  gainOnZap(word: string): void;     // +word.length * 2 (single letter = +2)
  isFull(): boolean;                 // >= 100
  discharge(): void;                 // resets to 0
}
```

## B. Entity helpers

### B1. `client/src/game/entities/Enemy.ts`
```ts
export interface Enemy extends Targetable {
  type: 'shark' | 'piranha';
  speed: number;        // px/s
  visual: Phaser.GameObjects.Container; // pill bg + text
}
```
A factory `createEnemy(scene, opts)` builds the container at `(820, y)`. Uses `scene.add.rectangle` + `scene.add.text` (no external assets). Sharks are wider rectangles in dark blue/grey; piranhas are smaller orange.

### B2. Highlight helper
On lock/progress, the `text` is replaced with two `Text` objects placed side-by-side: the typed prefix (light green `#7EE08F`) and the remaining tail (white). When unlocking, restore single white text.

## C. Scene wiring

### C1. Replace `client/src/game/scenes/GameScene.ts`
- `init({ level })` → instantiate `SpawnSystem`, `TypingSystem`, `ScoringSystem`, `ZapperSystem`. Reset state.
- `create()` → draw diver (a small blue triangle/rect at left), set up keydown listener (`this.input.keyboard.on('keydown', this.onKey, this)`).
- `update(_, delta)`:
  1. If paused, return.
  2. Run `spawnSystem.tick(delta)` → for each request, call `spawnEnemy(req)`.
  3. Move every enemy `enemy.visual.x -= enemy.speed * delta/1000`.
  4. For each enemy where `visual.x <= DIVER_X + 30`: remove enemy, decrement lives, `scoringSystem.onMiss()` (resets combo), emit `match:livesChanged`. If lives = 0 → `endMatch(false)`.
  5. If `(now - startTime) >= level.durationSeconds * 1000` → `endMatch(true)`.
  6. Emit a throttled `match:scoreChanged` (≤ 10 Hz).
- `onKey(e)`:
  - `Escape`: toggle paused; emit `match:paused`.
  - `' '` & zapper full: discharge — destroy all enemy visuals, +score per enemy, emit zapper changed.
  - `Backspace`: cancel lock; restore visuals.
  - `Tab` (preventDefault): `switchLockSameLetter`.
  - letter a-z: feed to `typingSystem.pressLetter`. Update visuals based on result. On `complete`: `scoringSystem.onZap`, `zapperSystem.gainOnZap`, remove enemy, emit `match:zapperChanged` and `match:scoreChanged`.
- `endMatch(won)`: set status, emit `match:ended { won, score, wpm, accuracy }`. Stop spawning, freeze enemies.

### C2. `client/src/game/eventBus.ts`
Extend `GameEvents`:
```ts
type GameEvents = {
  'match:scoreChanged':  { score:number; wpm:number; accuracy:number; combo:number; multiplier:number };
  'match:livesChanged':  { lives:number };
  'match:zapperChanged': { chargePct:number };
  'match:paused':        { paused:boolean };
  'match:ended':         { won:boolean; score:number; wpm:number; accuracy:number };
};
```

### C3. `client/src/state/matchStore.ts`
Add fields: `combo: number, multiplier: number, zapperPct: number, paused: boolean`. Extend `setStats` to accept combo/multiplier. Add `setZapper(pct)`, `setPaused(b)`. Update `reset()`.

### C4. `client/src/game/PhaserGame.tsx`
- Subscribe to the new events and bridge into the store.

### C5. `client/src/ui/HUD.tsx`
- Render: Score, WPM, Acc, Lives (❤ count), Zapper bar (visual % bar), combo badge ("x2", "x3", "x4") shown only when multiplier > 1. Keep the existing Quit button.

### C6. `client/src/ui/PauseOverlay.tsx` (NEW)
- Simple translucent overlay reading `paused` from the store: "Paused — press Esc to resume".

### C7. `client/src/App.tsx`
- Render `<PauseOverlay/>` underneath `<HUD/>` while in `playing` mode.

> **All algorithms must follow `topics/mechanics-rules.md` exactly. That file is the binding contract; if anything in this implementation plan disagrees, the rules file wins.**

## D. Tests (vitest)

Add new test files under `client/src/game/systems/`:

### D1. `SpawnSystem.test.ts`
- After 1000 ms with rate 1.0, exactly 1 spawn (deterministic with controlled `Math.random` via `vi.spyOn(Math, 'random')`).
- After 5000 ms with rate 0.5, between 2 and 3 spawns.
- Reset clears the accumulator.

### D2. `TypingSystem.test.ts`
- Press 's' with sharks `[{id:1, x:200, word:"shark"}, {id:2, x:100, word:"swim"}, {id:3, x:300, word:"fish"}]` → locks **enemy id 2** (leftmost x). Result `{ kind:'lock', enemyId:2 }`.
- Tie-break by id: same words at same x → smallest id wins.
- Mismatch while locked → returns `miss`, lock stays, `typedLength` unchanged, `combo`/`multiplier` reset (verify via `getState()`).
- Backspace clears lock; **not** counted toward `charsTyped`.
- Single-letter piranha (`word="e"`): pressing 'e' with no lock returns `complete` immediately, `activeId` ends as null.
- Tab with no lock → `noop`.
- Tab rotates: with locked enemy at index 0 in sorted-by-x list, Tab goes to index 1; pressing Tab again returns to index 0. New lock has `typedLength=1`.
- `onEnemyRemoved(activeId)` clears the lock.

### D3. `ScoringSystem.test.ts`
- `onZap("fish", "shark")` with multiplier=1 → score = 40.
- `onZap("e", "piranha")` → score = 5.
- 5 clean zaps → multiplier 2; 10 → 3; 20 → 4.
- `onMiss()` resets combo and multiplier to 1; next zap is multiplier 1.
- A non-clean zap (mismatch in between) does **not** advance combo: simulate (zap, mismatch, zap, zap, zap, zap) → after the 4 trailing zaps, combo is still 4 (not 5), multiplier 1. Then a 5th clean zap → multiplier 2.
- `awardZapperKill(word, type)`: same base score as `onZap`, **no multiplier applied**, but combo increments and multiplier may step up. Verify a 4-enemy zapper sweep at combo 16 reaches combo 20 → multiplier 4 thereafter.
- WPM math: with 25 charsCorrect, 25 charsTyped, 60s → wpm = `((50-25)/5)/1` = 5.
- WPM never negative: 0 correct, 10 typed → wpm = max(0, …) = 0.

### D4. `ZapperSystem.test.ts`
- `gainOnZap("shark")` → +10; `gainOnZap("e")` → +2; chained gains accumulate.
- `charge` is capped at 100.
- `isFull()` true at ≥100; false below.
- `discharge()` resets charge to 0.

### D6. Integration: TypingSystem + ScoringSystem (`gameplay-integration.test.ts`)
- Locked enemy reaches diver: caller calls `scoring.onMiss(); typing.onEnemyRemoved(activeId)`. Verify lock cleared, combo reset.
- Zapper-mid-word: lock is set with `typedLength=2`. Caller calls `typing.onEnemyRemoved` for the locked enemy and others. Verify lock cleared, no chars added to typed/correct counts.

### D5. Update `client/src/state/matchStore.test.ts`
- Tests for new fields (combo, multiplier, zapperPct, paused).

## E. Sub-spec doc

### E1. `product_specs/gameplay/Gameplay_Spec.md`
Document the design (player goal, controls, enemies, lock/Tab, Zapper, scoring, lives, win/lose, pause, combo). Cross-link back to `../Product_Spec.md`.

### E2. `product_specs/Product_Spec.md`
- Add a callout in §3 (Core Gameplay):
  > **See sub-spec:** [`gameplay/Gameplay_Spec.md`](./gameplay/Gameplay_Spec.md) for the full per-frame mechanics, controls, scoring, Shark Zapper, and Tab-switch behaviour.
- Update §3.2 enemy table: change Piranha row to `Single-letter, fast — 1 keystroke kill, lower points` (currently says "single word", which conflicts with v1).

### E3. `AGENTS.md` §3 routing table
Add row(s):
- `Detailed real-time gameplay mechanics (controls, lock, Tab, zapper)` → `product_specs/gameplay/Gameplay_Spec.md` → `§2..§6`

## F. Change log

### F1. `change_log/0004-gameplay-v1-zap-the-sharks/change_summary.md`
≤ 300 words: what changed (gameplay rewrite + new sub-spec), why, files affected, testing, follow-ups (sprite art, bosses, additional power-ups).

## G. Verification (agent does this before returning)
- `cd client && yarn install` (only if `node_modules` missing).
- `yarn lint` → 0 errors.
- `npx tsc --noEmit` → 0 errors.
- `yarn test` → all green (existing + new).
- `yarn build` → OK.

## H. Deferred (NOT in this plan)
- Sprite art / animation.
- Hammerhead/toxic/ghost shark variants.
- Backend changes.
- Additional power-ups (Freeze, Lightning, Shield, Ink Cloud — keep as future work; they are listed in `Product_Spec.md` §3.3 as planned future content).
