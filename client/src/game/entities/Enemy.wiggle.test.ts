import { describe, it, expect, vi } from 'vitest';
vi.mock('phaser', () => ({
  default: {
    GameObjects: { Container: class {}, Image: class {}, Text: class {}, Rectangle: class {} },
    Math: { Between: (a: number, b: number) => Math.floor((a + b) / 2) },
    Tweens: { Tween: class {} },
  },
}));

// Pull the math out so we can unit-test it without touching Phaser internals.
function surgeFactor(timeMs: number, wigglePeriodMs: number, enemyId: number): number {
  const phase = (2 * Math.PI * timeMs) / wigglePeriodMs + 1.7 * enemyId;
  return 1 + 0.15 * Math.sin(phase);
}

describe('swim-cycle x-surge', () => {
  it('mean of surgeFactor over a full cycle is approximately 1.0', () => {
    const period = 250;
    let sum = 0;
    const N = 1000;
    for (let i = 0; i < N; i++) {
      sum += surgeFactor((i * period) / N, period, 0);
    }
    const mean = sum / N;
    expect(mean).toBeGreaterThan(0.99);
    expect(mean).toBeLessThan(1.01);
  });

  it('different enemy ids produce different phase at the same time', () => {
    const t = 100;
    const f0 = surgeFactor(t, 250, 0);
    const f1 = surgeFactor(t, 250, 1);
    const f2 = surgeFactor(t, 250, 2);
    // At least one of (f1, f2) should differ from f0 by > 0.01
    expect(Math.abs(f1 - f0) > 0.01 || Math.abs(f2 - f0) > 0.01).toBe(true);
  });

  it('surgeFactor is bounded by [0.85, 1.15]', () => {
    for (let t = 0; t < 5000; t += 7) {
      const f = surgeFactor(t, 250, 3);
      expect(f).toBeGreaterThanOrEqual(0.85 - 1e-9);
      expect(f).toBeLessThanOrEqual(1.15 + 1e-9);
    }
  });
});
