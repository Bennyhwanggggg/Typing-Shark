# Gameplay Specification — Typing Shark Web Edition

> **Parent spec:** [`../Product_Spec.md`](../Product_Spec.md) §3 Core Gameplay

---

## 1. Player Goal

Survive the entire level duration (default 60 s for Level 1) without losing all three lives. Sea creatures swim from the **right edge** of the playfield toward the diver anchored on the **left edge** (`x = 80`). The player types the word displayed on each creature to destroy it before it reaches the diver.

---

## 2. Enemy Types

| Type | Word | Speed | Points |
|---|---|---|---|
| **Shark** | Multi-letter word from the level word list | `40–60 px/s` (ramps over the level) | `10 × word.length × multiplier` |
| **Piranha** | Single random letter `a–z` | `90–120 px/s` | `5 × multiplier` (base; zapper kills use base only) |

- **Spawn ratio:** ~75 % sharks, ~25 % piranhas.
- **Spawn rate** ramps from `baseSpawnRate` × 1.0 at t=0 s to × 2.0 at t=120 s (capped).

---

## 3. Controls

| Key | Action |
|---|---|
| `a`–`z` | Type the next character of the locked target (or lock onto the first-letter match) |
| `Backspace` | Cancel the current lock (not counted as a typed character) |
| `Tab` | Rotate lock among enemies whose word starts with the same letter, sorted by closeness to diver (ascending x), tie-break by smallest id |
| `Space` | Fire the Shark Zapper (only when charge ≥ 100 %) |
| `Escape` | Toggle pause |

---

## 4. Word Lock

1. **Acquisition (no lock):** pressing a letter `L` checks all enemies whose `word[0].toLowerCase() === L`. If none match → **miss** (combo resets). If matches exist → lock the one with **smallest x** (closest to diver), tie-break smallest id. First char counts as correct.
2. **Progression (locked):** each subsequent keystroke must match `word[typedLength]`. Correct → `typedLength++`; completes the word when `typedLength === word.length`. Wrong → **miss** (combo resets) — lock is **not dropped**.
3. **Piranhas** complete on the very first keystroke (word length = 1).
4. **Backspace** drops the current lock; the enemy reverts to white text, no char counted.
5. **Tab** cycles to the next candidate sharing the lock letter without resetting `typedLength` to >1 (it snaps to 1 for the new target). Not a typed character.

---

## 5. Shark Zapper

- A charge bar `0–100 %` fills as you type enemies correctly: `+word.length × 2` per zap (minimum +2 for single-letter piranhas).
- When full, pressing **Space** fires the zapper: all visible enemies are destroyed simultaneously.
  - Each destroyed enemy awards base points (no multiplier), but combo increments per enemy.
  - Zapper charge resets to 0.
  - The Space keystroke is **not** counted in `charsTyped`/`charsCorrect`.
- If the bar is not full, Space is silently ignored.

---

## 6. Combo & Multiplier

| Combo streak | Multiplier |
|---|---|
| 0–4 | ×1 |
| 5–9 | ×2 |
| 10–19 | ×3 |
| ≥ 20 | ×4 |

- **Combo advances** only on a "clean" zap: no miss has occurred since the previous zap.
- **Combo resets to 0** on: any wrong key press, or an enemy reaching the diver.
- Zapper-cleared kills always count as clean.

---

## 7. Scoring

```
score += base × multiplier   (regular zap)
score += base                (zapper kill — no multiplier)

base = 10 × word.length   (shark)
base = 5                   (piranha)
```

---

## 8. WPM & Accuracy (HUD)

- **Net WPM** = `max(0, ((2 × charsCorrect − charsTyped) / 5) / minutes)`
- **Accuracy** = `charsCorrect / max(charsTyped, 1)`
- `minutes` is clamped to a minimum of `1/60` to avoid division by zero.

---

## 9. Lives & Loss Condition

- 3 lives at the start of each level.
- Lose 1 life each time an enemy reaches the diver (`x ≤ DIVER_X + 30`).
- Reaching 0 lives → **LOSE** immediately.

---

## 10. Win / Lose Screen

- **WIN:** surviving `level.durationSeconds` (default 60 s) with at least 1 life remaining. `match:ended { won: true, ... }` emitted.
- **LOSE:** lives reach 0. `match:ended { won: false, ... }` emitted.
- After either outcome: spawn stops, enemy movement freezes, keyboard input is ignored (except React UI buttons for replay/menu).

---

## 11. Pause

- `Escape` toggles `paused`.
- While paused: the Phaser `update()` loop returns immediately (no movement, no spawning).
- A translucent overlay reading **"Paused — press Esc to resume"** is rendered by `<PauseOverlay/>`.

---

## 12. HUD Elements

| Element | Description |
|---|---|
| Score | Running total |
| WPM | Net words-per-minute |
| Acc | Accuracy % |
| ❤❤❤ | Current lives as heart characters |
| ⚡ bar | Zapper charge, 0–100 % |
| x2 / x3 / x4 badge | Current combo multiplier (hidden at ×1) |

---

---

## 13. Visuals

All sprites are generated at runtime as inline SVG → data URL → Phaser texture (no binary art assets committed).

**Diver (64×40):** Blue suit (`#3a8fc7`), flesh-tone face, black mask and flippers. Anchored at `x = 80`, centre of playfield. Idle vertical bob tween (±4 px, 1200 ms, Sine ease, loops).

**Shark-class enemies (96×40):** Four visual flavours chosen deterministically by `Math.abs(id) % 4`:
- *Great White* — `#5a7a8c` body, white belly, red gills.
- *Hammerhead* — `#6c7a8c` body with distinctive T-shaped head.
- *Tiger* — `#7a6a4a` body with dark vertical stripes.
- *Jellyfish* — `#c490d1` translucent dome, `#d8a6e6` tentacles (36×40).

**Piranha (28×16):** `#a64626` red body, yellow eye. Always uses the piranha visual regardless of id.

**Word pill:** Each enemy displays its word in a semi-transparent dark pill positioned above the sprite. Typed prefix renders in green (`#7EE08F`); untyped tail in white.

**Animations:** Each enemy runs three tweens — a tail-wiggle (±6° rotation on the image, 400 ms), a vertical bob on the outer container (±4 px, 700 ms, Sine ease), and a counter-bob on the word-pill container (opposite phase, same duration/ease) so the word reads steadily while the body bobs.

**Pause:** `togglePause(true)` calls `this.tweens.pauseAll()`; `togglePause(false)` calls `this.tweens.resumeAll()`. Everything — including the diver bob — hard-freezes.

---

_Last updated: 2026-05-10_
