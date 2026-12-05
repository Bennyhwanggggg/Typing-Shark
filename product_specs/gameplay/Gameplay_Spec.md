# Gameplay Specification — Typing Shark Web Edition

> **Parent spec:** [`../Product_Spec.md`](../Product_Spec.md) §3 Core Gameplay

---

## 1. Player Goal

Clear all 4 scripted waves of sea creatures (with a `2.0 s` **Diver Descent** breather between Wave 3 and Wave 4) without losing all three lives. Sea creatures swim from the **right edge** of the playfield toward the diver anchored on the **left edge** (`x = 80`). The player types the word displayed on each creature to destroy it before it reaches the diver, earning Precision/Speed bonuses and 1–3 Star Mastery on completion.

---

## 2. Sea Creature Roster (8 Depth-Zone Archetypes)

Sea creatures unlock progressively across the 6 Depth Zones (`client/src/game/creatures/archetypes.ts`), scaling across `baseSpeed = 54 → 208 px/s` (`+3.0` to `+6.0 px/s` per level with a gentler convex slope across Zones 3–5), `fishQuota = 5 → 78` (`waveScripts.ts`), and `3–4` char `T1` warm-up words on Level 1 up to `8–13` char `T3` words in Zone 6:

| Archetype | Unlock | Speed (`× baseSpeed`) | Words / Armor | Signature Behavior & Rewards |
|---|---|---|---|---|
| **Reef Shark** (`reef_shark`) | L1 (Zone 1) | `1.00×` | 1 word (`short`/`medium`) | Baseline pelagic cruiser with black-tipped fins |
| **Piranha School** (`piranha`) | L2 (Zone 1) | `1.45×` (`3.8 Hz`) | 1 unique key (`a`–`z`) per fish | Spawns in coordinated V-echelon schools of 3–5 fish; **`+25` pts `"SCHOOL CLEARED! +25"`** bonus if all members are killed by the player (tainted if any hits diver) |
| **Electric Jellyfish** (`electric_jellyfish`) | L4 (Zone 1) | `0.45×–1.30×` pulse | 1 word (`short`/`medium`) | Pulsatile diagonal jet drift with **smooth HUD-safe vertical boundary reversal** (`[minPlayableY, maxPlayableY]`); zapping grants **`+12%` Shark Zapper** + **`0.5s` nearby `0.45×` shock-slow** |
| **Barracuda** (`barracuda`) | L6 (Zone 2) | `1.65×` sprint → `1.10×` cruise | 1 word (`medium`) | **Stealth Ambush lunge** across outer 35 % of viewport with bubble wake before settling into cruise |
| **Great White Shark** (`great_white`) | L8 (Zone 2) | `1.05×` (`+15%` surge) | 1 word (`long`/`xlong`) | Heavy countershaded apex cruiser |
| **Hammerhead Shark** (`hammerhead`) | L11 (Zone 3) | `0.90×` | **2 sequential words** (`[● ○]` → `[✓ ●]`) | Sinusoidal S-lane weave (`±18 px`); Plate 1 break triggers **`+35 px` viewport-clamped knockback stagger** (`0.3s`) + **`+4%` Zapper** |
| **Tiger Shark** (`tiger_shark`) | L16 (Zone 4) | `0.78×` (`+8%`/plate) | **3 sequential words** (`[● ○ ○]`) | `+30 px` viewport-clamped knockback per plate; **`1.5×` score bonus** + **`+12%` Zapper** on final kill |
| **Deep-Sea Anglerfish** (`anglerfish`) | L21 (Zone 5) | `0.72×` | 1 word (`long`/`xlong`) | Articulated cyan-lime lantern lure (`ADD` halo) + **Ghost-Lure Cloak** (`2.6s` breathing down to `0.30` alpha; snaps instantly to `1.0` when prefix-matched or within `280 px` of diver) |

- **6-lane HUD-safe spawn de-confliction & vertical bounds (`lanePicker.ts`, `verticalBounds.ts`):** `pickSpawnY` scores 6 soft vertical lanes inside `[158, viewportH - 96]` against active enemies near `spawnX` (`x > viewportW - 320`) with `>= 84 px` clearance, and `computePlayableYBounds` / `stepBoundedDriftY` / `stepBoundedWaveY` keep every active creature, `WordPill`, and armor pip strictly inside `[minPlayableY, maxPlayableY]` across all viewports and `BossScene` encounters.
- **Spawn rate** ramps from `baseSpawnRate` × 1.0 at t=0 s to × 2.0 at t=120 s (capped).

---

## 3. Controls

| Key | Action |
|---|---|
| `a`–`z` | Append character to `typedPrefix`, simultaneously matching and highlighting all active words starting with `typedPrefix` |
| `Backspace` | Remove the last character from `typedPrefix`, widening the candidate set back to all active enemies matching the shorter prefix (or clearing to `""` at length 0); not counted as a typed/missed character |
| `Tab` | Clear the entire `typedPrefix` immediately without counting as a typed/missed character (`preventDefault` keeps keyboard focus on the canvas) |
| `Space` | Fire the Shark Zapper (only when charge ≥ 100 %; also clears `typedPrefix`) |
| `Enter` | Toggle pause |

---

## 4. Multi-Word Prefix Matching

1. **Simultaneous candidate matching:** typing `a`–`z` extends `typedPrefix` when at least one active target's word starts with `typedPrefix + ch` (`GameScene` enemies and `BossScene` torpedoes). Every matching active target highlights `typedPrefix` in green simultaneously, narrowing naturally as subsequent letters disambiguate candidates. First and subsequent matching characters each count as one correct character.
2. **Completion & proximity tie-breaking:** when `typedPrefix` equals at least one active target's full word, the closest exact-matching target (**smallest `x`**, closest to the diver, tie-broken by smallest `id`) completes immediately and `typedPrefix` resets to `""` (clearing partial highlights on any other candidates). Single-letter **piranhas** complete immediately on exact match. `SpawnSystem` also avoids spawning strict prefix-substring collisions (e.g. `"cat"` vs `"catch"`, or piranha `"s"` vs `"shark"`) simultaneously when non-colliding words are available.
3. **Wrong keystrokes:** if `typedPrefix + ch` matches zero active targets, the keystroke records a **miss** (`charsTyped` increments, combo resets) while **preserving** the existing `typedPrefix` and its active candidate highlights (if `typedPrefix` was `""`, it stays `""`).
4. **Editing & clearing:** `Backspace` strips one character from `typedPrefix`, widening highlights back to all active enemies matching the shorter prefix (or clearing to `""` when empty) without counting a typed/missed character. `Tab` clears the entire `typedPrefix` to `""` in one keystroke.
5. **Mid-prefix target removal:** if an enemy dies or hits the diver while `typedPrefix` is non-empty, `typedPrefix` stays active as long as at least one remaining active target still starts with `typedPrefix`, and clears automatically to `""` when zero active targets match. Firing the Shark Zapper (`Space` at 100 % charge) clears `typedPrefix`.

---

## 5. Shark Zapper

- A charge bar `0–100 %` fills as you type enemies correctly: `+word.length × 2` per zap (minimum +2 for single-letter piranhas).
- When full and enemies are present, pressing **Space** or clicking the energy meter fires the zapper: all visible enemies are destroyed simultaneously.
  - Each destroyed enemy awards base points (no multiplier), but combo increments per enemy.
  - Zapper charge resets to 0.
  - The Space keystroke is **not** counted in `charsTyped`/`charsCorrect`.
- If the bar is not full, no enemies are present, or gameplay is paused, firing preserves the charge. Held Space is ignored and does not scroll the page. The energy meter remains visible at 0%.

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

## 8. Clear Time & Precision (HUD & Mastery)

- **Clear Time** = unpaused level elapsed time from active battle start (`startTime`, rebased on first `update()` tick per `R1`) formatted as `M:SS.d`.
- **Precision / Accuracy** = `charsCorrect / max(charsTyped, 1)`.
- **1–3 Star Mastery** (`client/src/catalog/starTargets.ts` & `ScoringSystem.ts`):
  - `1★`: Awarded upon clearing the level or Megalodon Boss when accuracy or clear time misses the `2★` standard.
  - `2★`: Requires **both** `clearTimeSec <= twoStarMaxClearSec` **and** `accuracy >= 93%`.
  - `3★`: Requires **both** `clearTimeSec <= threeStarMaxClearSec` **and** `accuracy >= 97%`.
  - Per-level par clear times (`twoStarMaxClearSec`: `33s..73s`; `threeStarMaxClearSec`: `26s..67s`; Boss: `28s` for `3★`, `36s` for `2★`, `18.5s` 12-HP floor) are calibrated directly from each level's `WaveDirector` 4-beat emission rates, inter-wave / `2.0 s` Diver Descent breathers, full-`WordPill` on-screen viewport entry (`68 + halfPill`), small-`maxActive` Piranha School stalls, Shark Zapper screen-wipe cadence, and bounded `maxActive` backpressure along the convex `getReferenceHumanWpm` curve so unavoidable spawn/entry intervals never penalize brisk play while lingering, hesitating, or sloppy typing drops below `3★`. Accuracy gates evaluate tenths-of-a-percent precision (`roundAccuracyToTenthsPct`) matching displayed `0.1%` values.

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

- `Enter` or the HUD **Pause / Resume** button (displaying an inline `Enter` `<kbd>` shortcut badge and tooltip) toggles `paused` in Adventure, boss, and bonus stages without retaining keyboard focus.
- While paused: the Phaser `update()` loop returns immediately (no movement, no spawning), active `typedPrefix` and Shark Zapper energy charge are preserved, and a translucent underwater modal reading **"Paused — press Enter to resume"** with a clickable **Resume** (`Enter`) button is rendered by `<PauseOverlay/>` while keeping HUD controls interactive.

---

## 12. HUD Elements

| Element | Description |
|---|---|
| Score | Running total |
| Time | Formatted level elapsed time (`M:SS.d`) |
| Acc | Precision / Accuracy % |
| ❤❤❤ | Current lives as heart characters |
| ⚡ bar | Zapper charge, 0–100 % |
| x2 / x3 / x4 badge | Current combo multiplier (hidden at ×1) |
| Sound On / Muted | Focus-safe audio toggle |
| Pause / Resume (`Enter`) | Focus-safe pause toggle with `Enter` `<kbd>` shortcut keycap badge |

---

---

## 13. Visuals

All sprites and FX are generated procedurally at runtime into a synchronous `2048×2048` `2x` HiDPI `CanvasTexture` (`creatures_atlas`, `client/src/game/rendering/AtlasBuilder.ts`) with smooth cubic-Bezier vector silhouettes, 3-stop dorsal-flank-ventral gradients, fin rays, gill slits, eye catchlights, and matching `${species}_xray` electrocution skeleton poses (no binary art assets committed).

**Diver:** Articulated `DiverRig` (`diver_torso` + twin scissor-kicking `diver_fin` flippers) anchored at `x = 80` with continuous flipper-kick oscillation, buoyancy glide, spear recoil, and rhythmic `2.8 s` regulator bubble bursts.

**Creatures & Spine-Mesh Rig (`CreatureRig.ts`):**
- Rendered via a 16-slice WebGL `Phaser.GameObjects.Rope` (with automatic `Phaser.GameObjects.Image` fallback in `Phaser.CANVAS` / headless tests).
- Driven by clamped frame delta (`dtSec <= 0.05 s`), anterior-to-posterior travelling wave `sin(swimPhase - 2π·waves·u)`, and phase-locked `2 * swimPhase` hydrodynamic horizontal surge + decaying knockback impulse.
- **X-Ray Skeleton Zap Death:** Completing a creature's final word plate (or discharging Shark Zapper `Space`) immediately detaches the creature from active targets, swaps its frame to `${species}_xray` (with `rope.updateUVs()` + `rope.setDirty()`), and vibrates rapidly (`±4.5 px` at `41–44 Hz`) while shrinking smoothly (`scale 1.0 -> 0.05` over `450 ms`) before vanishing with a puff of rising bubbles.
- **Creature Bite Lunge, Red Diver Flash & Mercy Pushback:** When an enemy reaches the diver (`x <= 110`), it detaches from active targets and plays a `310 ms` chomp lunge (`scaleX: 1.22, scaleY: 0.86` stretch -> `0.94, 1.15` snap -> fade), while the diver flashes `0xff4444` crimson in 2 subtle pulses over `380 ms` with `-7 px` recoil, a soft perimeter vignette, a subtle `'diver_wounded'` audio cue, and a `+90 px` mercy pushback wave for threats within `140 px`.

**Word pill (`WordPill`):** Stationary integer-aligned label positioned above each creature with zero vertical container bob tween and a fixed left anchor measured once per word so glyphs never twitch horizontally per keystroke. Highlights the closest match in electric cyan (`primary`) and additional prefix matches in warm gold (`candidate`).

**6-Zone Underwater Backdrop (`UnderwaterBackdrop.ts`):** Depth-interpolated bathymetric gradients (`4×512` width-invariant `backdrop_gradient` texture) across Zones 1–6 (Sunlit Shallows, Coral Gardens, Kelp Forest, Twilight Drop-off, Midnight Abyss, Hadal Trench), volumetric god-rays / hydrothermal vent plumes, surface ripples & seabed caustics, parallax seamount ridges, swaying Bezier kelp & coral/basalt silhouettes, and marine snow / bioluminescent motes.

**Pause:** `togglePause()` freezes `tweens`, `anims`, `time`, particle emitters, and `CreatureRig`/`UnderwaterBackdrop` phases, rebasing match/clear-time clocks on resume with zero phase jump.

---

_Last updated: 2026-05-10_
