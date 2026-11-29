import { describe, it, expect } from 'vitest';
import { ScoringSystem } from './ScoringSystem';

function makeScoring(startTime = 0): ScoringSystem {
  const s = new ScoringSystem();
  s.start(startTime);
  return s;
}

describe('ScoringSystem', () => {
  it('onZap("fish", "shark") with multiplier 1 → score = 40', () => {
    const s = makeScoring();
    // First zap is clean when cleanSinceLastZap is false → combo stays 0, multiplier 1.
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
    // Zap 1: cleanSinceLastZap=false → combo 0, multiplier 1, set clean=true
    // Zap 2-5: each advances combo by 1 (clean=true from prior zap)
    for (let i = 0; i < 5; i++) s.onZap('fish', 'shark');
    // After 5 zaps: combo=4 (zaps 2-5 each incremented). Actually let's verify multiplier.
    // zap1: clean=false → combo stays 0, score +=40*1=40, then clean=true
    // zap2: clean=true → combo=1, mult=1, score+=40
    // zap3: clean=true → combo=2, mult=1, score+=40
    // zap4: clean=true → combo=3, mult=1, score+=40
    // zap5: clean=true → combo=4, mult=1, score+=40
    // After 5 zaps combo=4, mult=1 — next zap (6th) will push combo to 5, mult=2.
    s.onZap('fish', 'shark'); // 6th zap → combo=5, mult=2
    expect(s.multiplier).toBe(2);
    expect(s.combo).toBe(5);
  });

  it('reaches multiplier 3 after 10 consecutive clean zaps', () => {
    const s = makeScoring();
    for (let i = 0; i < 10; i++) s.onZap('fish', 'shark');
    // After 10 zaps: combo = 9 (zaps 2-10 each incremented)
    s.onZap('fish', 'shark'); // 11th → combo=10, mult=3
    expect(s.multiplier).toBe(3);
    expect(s.combo).toBe(10);
  });

  it('reaches multiplier 4 after 20 consecutive clean zaps', () => {
    const s = makeScoring();
    for (let i = 0; i < 20; i++) s.onZap('fish', 'shark');
    s.onZap('fish', 'shark'); // 21st → combo=20, mult=4
    expect(s.multiplier).toBe(4);
    expect(s.combo).toBe(20);
  });

  it('onMiss resets combo and multiplier; next zap uses multiplier 1', () => {
    const s = makeScoring();
    // Build up combo
    for (let i = 0; i < 6; i++) s.onZap('fish', 'shark');
    expect(s.multiplier).toBe(2);
    s.onMiss();
    expect(s.combo).toBe(0);
    expect(s.multiplier).toBe(1);
    // Next zap: cleanSinceLastZap=false after miss → combo stays 0
    s.onZap('fish', 'shark');
    expect(s.multiplier).toBe(1);
    expect(s.score).toBeLessThan(9999); // sanity, not ×2
  });

  it('non-clean zap (mismatch between zaps) does not advance combo', () => {
    // Sequence: zap, miss, zap, zap, zap, zap → 4 trailing zaps
    const s = makeScoring();
    s.onZap('fish', 'shark');   // zap 1: clean=false→0, set clean=true
    s.onMiss();                  // miss: clean=false, combo=0
    s.onZap('fish', 'shark');   // zap: clean=false→combo stays 0, set clean=true
    s.onZap('fish', 'shark');   // zap: clean=true→combo=1
    s.onZap('fish', 'shark');   // zap: clean=true→combo=2
    s.onZap('fish', 'shark');   // zap: clean=true→combo=3
    // After 4 trailing zaps, combo should be 3 (not 5 — the first zap and miss-zap don't count)
    expect(s.combo).toBe(3);
    expect(s.multiplier).toBe(1);
    s.onZap('fish', 'shark');   // 5th clean → combo=4
    expect(s.combo).toBe(4);
    s.onZap('fish', 'shark');   // 6th clean → combo=5, mult=2
    expect(s.multiplier).toBe(2);
  });

  it('awardZapperKill: same base score as onZap, no multiplier, combo increments', () => {
    const s = makeScoring();
    s.awardZapperKill('fish', 'shark'); // combo=1, mult=1, score=40 (no mult)
    expect(s.score).toBe(40);
    expect(s.combo).toBe(1);
    expect(s.multiplier).toBe(1);
  });

  it('zapper sweep of 4 enemies at combo=16 reaches combo=20 → mult=4 thereafter', () => {
    const s = makeScoring();
    // Manually set combo to 16
    s.combo = 16;
    s.multiplier = 3;
    // 4 zapper kills: combos 17, 18, 19, 20
    s.awardZapperKill('fish', 'shark');
    s.awardZapperKill('fish', 'shark');
    s.awardZapperKill('fish', 'shark');
    s.awardZapperKill('fish', 'shark');
    expect(s.combo).toBe(20);
    expect(s.multiplier).toBe(4);
  });

  it('WPM math: 25 charsCorrect, 25 charsTyped, 60s → wpm = 5', () => {
    const s = makeScoring(0);
    s.charsCorrect = 25;
    s.charsTyped = 25;
    // Net WPM = max(0, ((2*25 - 25) / 5) / 1) = max(0, (25/5)/1) = 5
    const snap = s.snapshot(60000);
    expect(snap.wpm).toBeCloseTo(5, 3);
  });

  it('WPM never negative: 0 correct, 10 typed → wpm = 0', () => {
    const s = makeScoring(0);
    s.charsCorrect = 0;
    s.charsTyped = 10;
    const snap = s.snapshot(60000);
    expect(snap.wpm).toBe(0);
  });

  it('accuracy is charsCorrect / charsTyped', () => {
    const s = makeScoring();
    s.charsCorrect = 8;
    s.charsTyped = 10;
    const snap = s.snapshot(1000);
    expect(snap.accuracy).toBeCloseTo(0.8, 5);
  });

  it('accuracy is 0 when no chars typed (rule §10: charsCorrect / max(charsTyped, 1))', () => {
    const s = makeScoring();
    const snap = s.snapshot(1000);
    expect(snap.accuracy).toBe(0);
  });

  it('supports Tiger Shark 1.5x final-kill multiplier and +25 Piranha School wipe bonus', () => {
    const s = makeScoring();
    s.onZap('stripes', 'shark', 1.5); // round(70 * 1.5) = 105
    expect(s.score).toBe(105);
    s.awardBonus(25);
    expect(s.score).toBe(130);
    expect(s.charsTyped).toBe(0);
  });
});
