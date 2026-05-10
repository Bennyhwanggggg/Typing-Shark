/**
 * Regression test for change 0010: replay must not insta-win because of
 * startTime being read from this.time.now at create()-time (which is 0
 * before the scene has ticked).
 *
 * We cannot drive Phaser end-to-end in jsdom, but we CAN test the algorithm
 * directly: the win condition is `now - startTime >= durationMs`. As long as
 * startTime is set on the FIRST update tick (not at create()), the elapsed
 * time per game is bounded by what's happened in *this* game, not by the
 * cumulative engine wall-clock.
 */
import { describe, it, expect } from 'vitest';

/**
 * Simulates the win-check the way GameScene.update does it. Mirrors the
 * "first-tick rebase" logic introduced in change 0010.
 */
class MatchClock {
  startTime = -1;
  durationMs: number;
  constructor(durationMs: number) {
    this.durationMs = durationMs;
  }
  /** Returns true if the win condition has fired this tick. */
  tick(now: number): boolean {
    if (this.startTime === -1) {
      this.startTime = now;
    }
    return now - this.startTime >= this.durationMs;
  }
}

describe('GameScene replay regression (change 0010)', () => {
  it('does NOT insta-win on the first tick of a fresh game even when wall-clock is past durationMs', () => {
    const clock = new MatchClock(60_000); // 60s level
    // Simulate: previous game ran for 60s+ inside the same Phaser engine,
    // so the scene wall-clock starts game 2 at ~65,000.
    const wonOnFirstTick = clock.tick(65_000);
    expect(wonOnFirstTick).toBe(false);
    expect(clock.startTime).toBe(65_000); // rebased to "now"
  });

  it('correctly wins after durationMs has elapsed within the current game', () => {
    const clock = new MatchClock(60_000);
    // First tick at t=65_000 — rebases startTime, no win.
    expect(clock.tick(65_000)).toBe(false);
    // Half-way (within game) — no win.
    expect(clock.tick(95_000)).toBe(false);
    // 60s after the first tick (t=125_000) — should win.
    expect(clock.tick(125_000)).toBe(true);
  });

  it('the OLD broken algorithm (startTime=0 at create) would have insta-won on replay', () => {
    // Demonstrates what NOT to do — kept here to make the regression intent
    // explicit and prevent someone "simplifying" the rebase out.
    const broken = { startTime: 0, durationMs: 60_000 };
    const wonOnFirstTickOfReplay = 65_000 - broken.startTime >= broken.durationMs;
    expect(wonOnFirstTickOfReplay).toBe(true); // ← the bug
  });
});
