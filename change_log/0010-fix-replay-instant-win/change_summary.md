# 0010 — Fix replay insta-win bug

## What changed
Fixed a bug where clicking "Play Again" on the GameOver screen (or "Play" again from the menu after one game) would instantly show "You Win" without a second of gameplay.

## Why
**Root cause:** `GameScene.create()` was reading `this.startTime = this.time.now` at create-time, but **the scene's clock returns 0 until the first `update()` tick**. So `startTime` was always 0. The win condition `now - startTime >= durationSeconds * 1000` then compared the *engine's* wall-clock (which keeps advancing across scene restarts) to 0. Once the engine wall-clock passed `durationSeconds * 1000`, every subsequent game would insta-win on its first update tick.

**Trigger:** A user plays game 1 to natural completion (60 s) → engine wall-clock now ≥ 60 s → game 2 sees `now - 0 ≥ 60_000` → instant "You Win". Reproduced in Playwright by forcing `s.startTime = s.time.now - 70_000`.

## How
- `client/src/game/scenes/GameScene.ts` — set `this.startTime = -1` (sentinel) in `create()` instead of reading `this.time.now`. In `update()`, the first tick where `startTime === -1` rebases `startTime`, `scoringSystem.start(now)`, and `lastScoreEmit` to the current scene clock.
- `client/src/game/scenes/GameScene.replay.test.ts` (NEW) — 3 regression tests around a `MatchClock` that mirrors the new logic, including an explicit "the OLD broken algorithm would have insta-won" assertion to prevent silent regression.

## Files affected
- `client/src/game/scenes/GameScene.ts` (3 lines changed in `create()`, 6 lines added at top of `update()`, comment block)
- `client/src/game/scenes/GameScene.replay.test.ts` (new)

## Testing / verification
- `vitest run` → **99/99** pass (was 96; +3 new regression tests).
- `tsc --noEmit` clean · `eslint` clean.
- **Real-Chrome Playwright repro** of the actual user flow: Play → forced win → Play Again → after 300 ms, scene is `gameEnded=false`, no "You Win"/"Game Over" overlay, `startTime` rebased to a recent positive value. **REPLAY SMOKE: PASS**, 0 JS errors.

## Follow-ups
- The same lifecycle pattern (read `time.now` at create-time) is fragile. If we add new time-based features (cooldowns, particles), use the same `-1` sentinel pattern or pass `time` from the first `update()` call.
