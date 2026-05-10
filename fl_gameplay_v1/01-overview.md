# 01 — Overview

## User Request
> "Implement the game play for typing shark, create the game play spec in detail and execute. Gameplay should have sharks swimming across and player have to type out the words on the shark before shark reach the end of the screen, you can research how the current typing shark work online."

## Interpretation

Replace the current stub `GameScene` (creatures fall from the top) with a faithful **Typer Shark-style** gameplay:
- **Diver** is anchored on the **left edge** of the playfield.
- **Enemies swim from the right** toward the diver.
- **Sharks** carry a whole word; **Piranhas** carry a single letter (faster, lower value).
- Player types the word/letter on the **active locked target**; correctly typed enemies are zapped.
- If an enemy reaches the diver, the diver loses a life. **3 lives** total.
- A **Shark Zapper** super charges as you successfully type — when full, **SPACE** clears all visible enemies.
- A level ends in WIN when the player survives `durationSeconds`, or LOSE when lives run out.

We will also create a new **Gameplay sub-spec** at `product_specs/gameplay/Gameplay_Spec.md` so the design is documented in the same way as the existing Levels & Progression sub-spec, and the main `Product_Spec.md` will link to it.

## In scope (v1)
- Right-to-left movement; diver collision logic; lives; win/lose.
- Two enemy types: Shark (word) and Piranha (single letter).
- Word locking + per-letter highlighting + Backspace to cancel + Tab to switch target.
- Shark Zapper meter, charging, and SPACE to discharge.
- Combo multiplier (x1, x2, x3, x4 at 5/10/20 perfect kills, resets on miss/death).
- HUD: Score, WPM, Accuracy, Lives, Zapper charge %, Combo multiplier.
- Pause overlay (Esc).
- Pure-logic unit tests for the targeting & scoring algorithms.
- Updated `Gameplay_Spec.md` and a new entry under `change_log/`.

## Out of scope (this PR)
- Sprite art (still rectangles + text).
- Bosses, hammerhead/toxic/ghost shark variants.
- Power-ups beyond Shark Zapper.
- Multiplayer / online modes.
- New backend endpoints (uses the existing `GET /api/levels/level-1` and the local fallback).
- Persistence of high scores (in-memory only).
- Localization.

## Definition of Done
- `cd client && yarn dev` then opening `http://localhost:5173` and clicking "Play Adventure Level 1" plays the new gameplay (sharks swim right→left, typing zaps them, score/lives/zapper update, pause works, win/lose screen shows).
- All vitest tests pass; lint clean; tsc clean.
- `product_specs/gameplay/Gameplay_Spec.md` exists and is linked from `Product_Spec.md` §3.
- `Product_Spec.md` §3.2 piranha row updated to "single letter, fast" so it matches v1.
- `AGENTS.md` §3 routing table includes a new row for the Gameplay sub-spec.
- A new `change_log/0004-gameplay-v1-zap-the-sharks/change_summary.md` ≤ 300 words describing the change.
