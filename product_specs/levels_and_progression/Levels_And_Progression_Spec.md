# Sub-Spec: Game Levels & Progression — Typing Shark Web Edition

> This document is a sub-specification of [`../Product_Spec.md`](../Product_Spec.md). It expands on Sections 3 (Core Gameplay) and 5.4 (Achievements & Progression) of the main spec, defining the level structure, difficulty curve, and player progression systems in detail.

---

## 1. Goals

- Provide a clear, motivating sense of progress from a player's first session through hundreds of hours of play.
- Smoothly scale difficulty so beginners aren't overwhelmed and experts aren't bored.
- Give every level a memorable identity (visuals, music, creature mix) so players remember "the kelp forest level," not just "level 12."
- Tie progression rewards to skill demonstrated (clear time + typing precision), factoring in each level's wave spawn pacing so waiting between waves never penalizes mastery.

### Success Metrics
- ≥ 60% of players who finish Zone 1 reach Zone 2 within their first 3 sessions.
- Median time to complete the full 30-level Adventure: 12–18 hours of play.
- ≥ 40% of active players reach Account Level 20 within 30 days.
- < 10% drop-off at any single level (rage-quit guard).

---

## 2. Adventure Structure

The Adventure mode is divided into **6 Depth Zones** containing **5 levels each**, for a total of **30 levels**.

| Zone # | Name | Depth | Theme | Levels | `fishQuota` | `baseSpeed` (px/s) | `spawnRate` (/s) | `maxActive` | Word Curve |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Surface Shallows | 0–15 m | Sunlit reef, calm waves | 1–5 | `5, 7, 9, 12, 15` | `54 → 72` | `0.46 → 0.62` | `2 → 4` | `T1` gentle (`L1 <= 4` chars, `L2–3 <= 5`, `L4–5 <= 6`) |
| 2 | Coral Gardens | 15–40 m | Vibrant coral, schools of fish | 6–10 | `17, 19, 22, 24, 27` | `78 → 98` | `0.68 → 0.86` | `4 → 5` | `T1–T2` (`5–8` chars, `LONG` unlocked) |
| 3 | Kelp Forest | 40–80 m | Swaying kelp, dappled light | 11–15 | `28, 30, 32, 34, 36` | `101 → 113` | `0.89 → 1.01` | `5 → 6` | `T1–T2` (`4–11` chars, gentle `XLONG` intro) |
| 4 | Twilight Drop-off | 80–200 m | Dimming light, bioluminescence appears | 16–20 | `38, 40, 42, 44, 46` | `117 → 133` | `1.05 → 1.19` | `6` | `T2` core + light `T3` (`4–11` chars, moderated `XLONG`) |
| 5 | Midnight Abyss | 200–1000 m | Pitch black, glowing creatures | 21–25 | `48, 50, 52, 55, 58` | `138 → 160` | `1.24 → 1.42` | `6 → 7` | `T2–T3` (`4–13` chars, smooth ramp toward Zone 6) |
| 6 | Hadal Trench | 1000 m+ | Hydrothermal vents, ancient creatures | 26–30 | `65, 68, 71, 74, 78` | `184 → 208` | `1.64 → 1.85` | `8 → 10` | `T3` apex (`8–13` chars -> Megalodon Boss) |

Each zone introduces:
- **A new creature type** (or new behaviour for an existing one)
- **A new power-up** unlocked permanently after the zone is cleared
- **A mandatory Clam & Pearl Bonus Stage** triggered automatically at the end of each zone (`Levels 5, 10, 15, 20, 25, 30`): `24` (`4×6`) seabed clams with unique single-character prompts (`a`–`z`), `5–7` hidden pearls (`+150` pts per pearl, `0` pts for empty clams), continuing to the next zone's first level for Zones 1–5 and descending to the Megalodon Final Boss after Zone 6 (`Level 30`)

---

## 3. Level Anatomy

Each level is a fixed-length encounter that ends when the player either clears the wave script or loses all 3 lives.

### 3.1 Level Parameters
| Parameter | Description | Example (Level 3) |
|---|---|---|
| `level_id` | Unique identifier | `1-3` |
| `three_star_max_clear_sec` | Calibrated 3-star par clear time (includes wave spawn & breather floor) | 30 |
| `two_star_max_clear_sec` | Calibrated 2-star par clear time | 37 |
| `duration_seconds` | Approximate length if unbroken | 90 |
| `creature_pool` | Allowed creature types | piranha, jellyfish |
| `word_list` | Vocabulary set | common-3to5-letters |
| `spawn_curve` | Time-based spawn rate function | linear ramp 0.5 → 1.2/sec |
| `power_up_drops` | Allowed power-ups & frequency | freeze (1) |
| `boss` | Optional end-of-level boss | none |
| `music_track` | Background music ID | `surface-loop-2` |

### 3.2 Win / Loss Conditions
- **Win:** Survive the entire spawn script with at least 1 life remaining.
- **Loss:** Diver runs out of lives. Player can immediately retry.

### 3.3 Star Rating (per level)
Stars are awarded at the end of a successful clear:

| Stars | Criteria |
|---|---|
| ⭐ | Cleared the level (missed the `2★` clear-time or `>= 93%` precision standard) |
| ⭐⭐ | Cleared in `<= twoStarMaxClearSec` **and** with `>= 93%` precision (accuracy) |
| ⭐⭐⭐ | Cleared in `<= threeStarMaxClearSec` **and** with `>= 97%` precision (accuracy) |

Stars are persistent; replaying for a higher score upgrades the rating. Total stars feed into account XP and unlock bonus content (see §6).

---

## 4. Difficulty Curve

### 4.1 Per-Level Scaling
Within a single level, difficulty ramps over time:
- **Spawn rate:** starts at base rate, climbs linearly to the level's peak rate by ~80% of duration.
- **Word length:** mean word length grows by ~1 character every 30 seconds.
- **Creature mix:** harder creatures (octopus, pufferfish) appear more often as the level progresses.

### 4.2 Inter-Level Scaling
Between levels in a zone:
- Target WPM increases by ~3 WPM per level.
- Word pool grows (more uncommon words mixed in).
- New creature behaviours layered on (e.g., zigzag swimmers in Level 8).

### 4.3 Adaptive Assist (optional, off by default)
For players who fail the same level 3 times in a row, the game offers an "Easier Tide" toggle:
- Reduces spawn rate by 15%
- Filters out the longest 10% of words
- Disables capitalization on Pufferfish

Adaptive assist progress still counts toward stars (max 2 stars while assist is on).

---

## 5. Word List Strategy

Each level pulls from a `word_list` that is curated, not random. Word lists have:
- A **length distribution** (e.g., Level 3 uses 80% 3–5-char words, 20% 6-char)
- A **frequency tier** (top 1k, top 5k, etc. of common English)
- Optional **theme tags** (oceanic, school subjects, programming) — Practice Mode lets players pick these directly

### Example Word Lists
| List ID | Description | Used In |
|---|---|---|
| `warmup-3to4` | Gentle `T1` common English, strictly `3–4` chars (`fishQuota = 5`, waves `[1, 1, 1, 2]`) | Level 1 |
| `common-3to6` | Gentle `T1` English unlocking `5`-char (L2–3) then `6`-char (L4–5) as `3`-char share drops | Levels 2–5 (Zone 1) |
| `coral-5to8` | `T1–T2` English shifting center of mass to `5–7` chars + `7–8` char `LONG` words | Zone 2 (Levels 6–10) |
| `mixed-4to11` | `T1–T2` core with gradual late-Z4 `T3` & `10–11` char `XLONG` words while retaining `4–6` char breather pools | Zones 3–4 (Levels 11–20) |
| `abyssal-6to13` | `T2–T3` bridge in Zone 5 escalating into `T3` apex `8–13` char `LONG` & `XLONG` words in Zone 6 | Zones 5–6 (Levels 21–30) |

---

## 6. Account Progression

Separate from per-level stars, players earn account-level progression that persists across modes.

### 6.1 XP Sources
| Action | XP |
|---|---|
| Clear a level (1st time) | 100 × zone # |
| Earn a new star | 25 |
| Win a 1v1 Duel | 50 (+25 if no lives lost) |
| Top 10% in Daily Challenge | 200 |
| Top 1 in Battle Royale | 500 |
| Daily login (streak ×) | 10 × streak day, capped at 70 |

### 6.2 Account Levels
- Level 1 → 2 requires 200 XP, growing by ~15% per level.
- Soft cap at Level 100; players continue earning XP toward additional Prestige levels.

### 6.3 Unlocks per Account Level
| Level | Unlock |
|---|---|
| 1 | Default diver skin, beginner harpoon |
| 5 | Custom username color |
| 10 | First cosmetic harpoon skin |
| 15 | Profile banner slot |
| 20 | Access to Battle Royale ranked queue |
| 25 | Daily Challenge weekly recap email |
| 30 | "Veteran" profile badge |
| 40, 50, … | Additional cosmetic tiers |
| 100 | Prestige icon |

### 6.4 Zone Mastery
Independent of account level, each zone has a **Mastery Track**:
- 1★ all levels in the zone → "Explorer of [Zone]" badge
- 3★ all levels → "Master of [Zone]" badge + zone-themed cosmetic

---

## 7. Onboarding (Levels 1–3)

The first three levels function as a tutorial, with diegetic prompts (no modal dialogs):
- **Level 1:** Only piranhas, slow spawn, 3-letter words. Teaches the core type-to-shoot loop.
- **Level 2:** Introduces multiple simultaneous targets and the concept of word ownership (typing a letter "locks in" the closest matching creature).
- **Level 3:** Introduces jellyfish (slower but penalize on miss) and the first power-up (Freeze).

Players cannot lose during Level 1 — running out of lives auto-restarts with a brief tip overlay.

---

## 8. Replayability Hooks

Even after the 30-level Adventure is fully 3-starred:
- **Daily Challenge** uses procedural variants of existing levels with a global seed.
- **Endless Trench** mode (unlocks at Account Level 30): a single Zone-6-themed level with no end script — leaderboard tracks longest survival time and total words typed.
- **Mastery Re-runs:** clearing a zone with a "Hardcore" modifier (1 life only) awards a special star color.

---

## 9. Open Questions

_No outstanding open questions at this time._
