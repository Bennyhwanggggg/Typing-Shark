# 0007 — Stronger swim animation

## What changed
Beefed up the per-creature swim animation so sharks and piranhas visibly *swim* as they cross the screen, instead of looking like static rectangles drifting left.

Three concrete tweaks per entity (`client/src/game/entities/Shark.ts`, `client/src/game/entities/Piranha.ts`):
1. **Tail-pivoted wiggle** — set `image.setOrigin(1, 0.5)` so rotation happens at the tail edge; the head sweeps like a real fin pivot instead of the whole body teetering around its centre.
2. **Bigger, speed-scaled flap** — wiggle angle bumped from ±6° → **±14°** (sharks) / **±18°** (piranhas), with `wiggleDuration = 220 ms × (refSpeed / speed)` so faster fish flap faster (real swim cycles do this too).
3. **Thrust pulse** — added a parallel `scaleX` tween (±6% sharks, ±8% piranhas) on the same cadence as the wiggle for a "body undulation" feel.

All new tweens are tracked and stopped in `destroy()` (no leaks).

## Why
After change 0006 added sprites, the user noted the creatures looked static while swimming. The original wiggle was too subtle (±6° / 400 ms) and rotated around the body centre, hiding the tail motion.

## Files affected
- `client/src/game/entities/Shark.ts`
- `client/src/game/entities/Piranha.ts`
- `change_log/0007-stronger-swim-animation/change_summary.md` (this file)

## Testing / verification
- `vitest run` → 96/96 pass · `tsc --noEmit` clean · `eslint` clean.
- Real-Chrome Playwright "swim smoke": captured 3 canvas frames 120 ms apart; **1.01% of pixels change** between consecutive frames (was ≈0.05% before; pure background = 0%). Zero JS errors. Visual confirmation shows clear tail-pivot rotation and body deformation on a shark mid-flap.

## Follow-ups
- Boss-class enemies (hammerhead/toxic mechanics) will need their own animation profiles.
- Background parallax water + bubbles would further sell the underwater motion.
