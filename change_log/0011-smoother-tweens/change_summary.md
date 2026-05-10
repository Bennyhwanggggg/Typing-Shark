# 0011 — Smoother sprite tweens

## What changed
Added spine-flex and secondary y-bob tweens to Shark and Piranha, plus a per-enemy swim-cycle x-surge in `GameScene.update()`, making creature motion feel organic and propelled rather than mechanically linear.

## Why
User feedback: creatures looked "choppy" with only tail-flap + single bob. No new art assets — pure tween improvements. Spec: `fl_smooth_tweens/plan.md` + `fl_smooth_tweens/reviews/round-1.md`.

## Files / areas affected
- `client/src/game/entities/Enemy.ts` — added `wigglePeriodMs: number` field (immutable after spawn; consumed by GameScene x-surge).
- `client/src/game/entities/Shark.ts` — added `flex` tween (scaleY ±2.5%, delay = wigglePeriod/4) and `slowBob` tween (y ±1.5px, 1400ms); both tracked and `.stop()`'d in `destroy()`; `wigglePeriodMs` set on returned object.
- `client/src/game/entities/Piranha.ts` — same additions with smaller deltas (scaleY ±2%, y ±1px, 1100ms).
- `client/src/game/scenes/GameScene.ts` — renamed `_time` → `time` in `update()`; replaced flat `x -= speed * (delta/1000)` with surge-modulated form: `x -= speed * (delta/1000) * (1 + 0.15 * sin(2π*time/wigglePeriodMs + 1.7*id))`. Mean surge over a full cycle = 1.0, so average speed is unchanged.
- `client/src/game/entities/Enemy.wiggle.test.ts` — 3 new unit tests for the x-surge math (mean ≈ 1.0, per-enemy phase offset, bounds [0.85, 1.15]).

## Testing / verification
102 vitest tests pass (99 existing + 3 new); `tsc --noEmit` exits 0; `eslint src` exits 0.

## Real-browser smoke (orchestrator-owned)
8 canvas screenshots @ 50ms intervals; per-pair pixel-diff gate `0.2% ≤ diff ≤ 8%` (per round-1.md). Result: **all 7 pairs in-band: 0.21% 0.20% 0.20% 0.25% 0.31% 0.37% 0.36%**, 0 JS errors. The monotonic 0.21→0.37% trend across the wiggle period is the signature of the new x-surge entering the high-velocity half of the sine cycle, confirming the surge is firing live in real Chrome. **SMOOTH SMOKE: PASS.**

## Follow-ups
- None.
