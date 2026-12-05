import { describe, it, expect } from 'vitest';
import { ScoringSystem, calculateStageMastery } from './ScoringSystem';
import { getStarTargetsForLevel } from '../../catalog/starTargets';

function makeScoring(startTime = 0): ScoringSystem {
  const s = new ScoringSystem();
  s.start(startTime);
  return s;
}

describe('ScoringSystem', () => {
  it('onZap("fish", "shark") with multiplier 1 → score = 40', () => {
    const s = makeScoring();
    s.onZap('fish', 'shark');
    expect(s.score).toBe(40);
  });

  it('onZap("e", "piranha") → score = 5', () => {
    const s = makeScoring();
    s.onZap('e', 'piranha');
    expect(s.score).toBe(5);
  });

  it('reaches multiplier 2 after 5 clean zaps', () => {
    const s = makeScoring();
    for (let i = 0; i < 5; i++) s.onZap('fish', 'shark');
    s.onZap('fish', 'shark');
    expect(s.multiplier).toBe(2);
    expect(s.combo).toBe(5);
  });

  it('reaches multiplier 3 after 10 consecutive clean zaps', () => {
    const s = makeScoring();
    for (let i = 0; i < 10; i++) s.onZap('fish', 'shark');
    s.onZap('fish', 'shark');
    expect(s.multiplier).toBe(3);
    expect(s.combo).toBe(10);
  });

  it('reaches multiplier 4 after 20 consecutive clean zaps', () => {
    const s = makeScoring();
    for (let i = 0; i < 20; i++) s.onZap('fish', 'shark');
    s.onZap('fish', 'shark');
    expect(s.multiplier).toBe(4);
    expect(s.combo).toBe(20);
  });

  it('onMiss resets combo and multiplier; next zap uses multiplier 1', () => {
    const s = makeScoring();
    for (let i = 0; i < 6; i++) s.onZap('fish', 'shark');
    expect(s.multiplier).toBe(2);
    s.onMiss();
    expect(s.combo).toBe(0);
    expect(s.multiplier).toBe(1);
    s.onZap('fish', 'shark');
    expect(s.multiplier).toBe(1);
    expect(s.score).toBeLessThan(9999);
  });

  it('non-clean zap (mismatch between zaps) does not advance combo', () => {
    const s = makeScoring();
    s.onZap('fish', 'shark');
    s.onMiss();
    s.onZap('fish', 'shark');
    s.onZap('fish', 'shark');
    s.onZap('fish', 'shark');
    s.onZap('fish', 'shark');
    expect(s.combo).toBe(3);
    expect(s.multiplier).toBe(1);
    s.onZap('fish', 'shark');
    expect(s.combo).toBe(4);
    s.onZap('fish', 'shark');
    expect(s.multiplier).toBe(2);
  });

  it('awardZapperKill: same base score as onZap, no multiplier, combo increments', () => {
    const s = makeScoring();
    s.awardZapperKill('fish', 'shark');
    expect(s.score).toBe(40);
    expect(s.combo).toBe(1);
    expect(s.multiplier).toBe(1);
  });

  it('zapper sweep of 4 enemies at combo=16 reaches combo=20 → mult=4 thereafter', () => {
    const s = makeScoring();
    s.combo = 16;
    s.multiplier = 3;
    s.awardZapperKill('fish', 'shark');
    s.awardZapperKill('fish', 'shark');
    s.awardZapperKill('fish', 'shark');
    s.awardZapperKill('fish', 'shark');
    expect(s.combo).toBe(20);
    expect(s.multiplier).toBe(4);
  });

  it('tracks unpaused elapsed clear time accurately and guards R1 pre-start sentinel (-1)', () => {
    const unstarted = new ScoringSystem();
    expect(unstarted.startTime).toBe(-1);
    // R1: even if engine wall-clock is 65,000ms on replay, snapshot before start() reports 0s
    expect(unstarted.snapshot(65_000).clearTimeSec).toBe(0);

    const s = makeScoring(10_000);
    const snap = s.snapshot(28_450);
    expect(snap.elapsedMs).toBe(18_450);
    expect(snap.clearTimeSec).toBeCloseTo(18.45, 3);
    expect('wpm' in snap).toBe(false);
  });

  it('clearTimeSec is never negative when now < startTime', () => {
    const s = makeScoring(5000);
    const snap = s.snapshot(4500);
    expect(snap.elapsedMs).toBe(0);
    expect(snap.clearTimeSec).toBe(0);
  });

  it('accuracy is charsCorrect / charsTyped', () => {
    const s = makeScoring();
    s.charsCorrect = 8;
    s.charsTyped = 10;
    const snap = s.snapshot(1000);
    expect(snap.accuracy).toBeCloseTo(0.8, 5);
  });

  it('accuracy is 0 when no chars typed (charsCorrect / max(charsTyped, 1))', () => {
    const s = makeScoring();
    const snap = s.snapshot(1000);
    expect(snap.accuracy).toBe(0);
  });

  it('supports Tiger Shark 1.5x final-kill multiplier and +25 Piranha School wipe bonus', () => {
    const s = makeScoring();
    s.onZap('stripes', 'shark', 1.5);
    expect(s.score).toBe(105);
    s.awardBonus(25);
    expect(s.score).toBe(130);
    expect(s.charsTyped).toBe(0);
  });

  it('awards Clear-Time Bonus and Precision Bonus cleanly without WPM', () => {
    const l1 = getStarTargetsForLevel(1);
    const fastFlawless = calculateStageMastery({
      combatScore: 200,
      clearTimeSec: l1.threeStarMaxClearSec - 4,
      accuracy: 1.0,
      charsTyped: 18,
      levelNumber: 1,
    });
    expect(fastFlawless.stars).toBe(3);
    expect(fastFlawless.accuracyBonus).toBe(600);
    expect(fastFlawless.timeBonus).toBeGreaterThanOrEqual(250);
    expect(fastFlawless.totalScore).toBe(200 + 600 + fastFlawless.timeBonus);

    const slowClear = calculateStageMastery({
      combatScore: 200,
      clearTimeSec: l1.twoStarMaxClearSec + 10,
      accuracy: 0.98,
      charsTyped: 18,
      levelNumber: 1,
    });
    expect(slowClear.stars).toBe(1);
    expect(slowClear.accuracyBonus).toBe(250);
    expect(slowClear.timeBonus).toBe(0);
    expect(slowClear.totalScore).toBe(450);
  });

  it('aligns tenths-rounded clearTimeSec & accuracy boundaries with displayed strings and rejects Infinity/NaN times', () => {
    const l1 = getStarTargetsForLevel(1); // threeStarMaxClearSec === 26
    const atParPlus04 = calculateStageMastery({
      combatScore: 200,
      clearTimeSec: l1.threeStarMaxClearSec + 0.04,
      accuracy: 0.98,
      charsTyped: 18,
      levelNumber: 1,
    });
    expect(atParPlus04.metThreeStarTime).toBe(true);
    expect(atParPlus04.stars).toBe(3);

    const atParPlus06 = calculateStageMastery({
      combatScore: 200,
      clearTimeSec: l1.threeStarMaxClearSec + 0.06,
      accuracy: 0.98,
      charsTyped: 18,
      levelNumber: 1,
    });
    expect(atParPlus06.metThreeStarTime).toBe(false);
    expect(atParPlus06.stars).toBe(2);

    // M1: 129/133 (96.992% -> "97.0%") satisfies 3★ accuracy, while 1999/2000 (1 miss) gets +250 precision (not +600 flawless)
    const at96_99 = calculateStageMastery({
      combatScore: 200,
      clearTimeSec: l1.threeStarMaxClearSec - 2,
      accuracy: 129 / 133,
      charsTyped: 133,
      levelNumber: 1,
    });
    expect(at96_99.metThreeStarAccuracy).toBe(true);
    expect(at96_99.accuracyBonus).toBe(250);
    expect(at96_99.stars).toBe(3);

    const oneMissLargePool = calculateStageMastery({
      combatScore: 200,
      clearTimeSec: l1.threeStarMaxClearSec - 2,
      accuracy: 1999 / 2000,
      charsTyped: 2000,
      levelNumber: 1,
    });
    expect(oneMissLargePool.accuracyTier).toBe('precision');
    expect(oneMissLargePool.accuracyBonus).toBe(250);
    expect(oneMissLargePool.stars).toBe(3);

    // Regression guard: +Infinity and NaN clearTimeSec must NEVER fold to 0s or award 2★/3★
    for (const badTime of [Number.POSITIVE_INFINITY, Number.NaN]) {
      const m = calculateStageMastery({
        combatScore: 200,
        clearTimeSec: badTime,
        accuracy: 1.0,
        charsTyped: 20,
        levelNumber: 1,
      });
      expect(m.metThreeStarTime).toBe(false);
      expect(m.metTwoStarTime).toBe(false);
      expect(m.timeBonus).toBe(0);
      expect(m.stars).toBe(1);
    }
  });

  it('enableTickClock() accumulates frame deltas cleanly and ignores wall-clock jumps', () => {
    const s = makeScoring(1000);
    s.enableTickClock();
    s.tick(500);
    s.tick(250);
    // Even if performance.now() jumped +60,000ms while tab was hidden, snapshot reports 0.75s
    expect(s.snapshot(99_999).clearTimeSec).toBeCloseTo(0.75, 4);
  });
});
