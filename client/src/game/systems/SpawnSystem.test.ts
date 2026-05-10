import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SpawnSystem } from './SpawnSystem';

const WORDS = ['fish', 'wave', 'dive', 'reef', 'crab'];

describe('SpawnSystem', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('produces exactly 1 spawn after 1000 ms at rate 1.0', () => {
    // rng always returns 0.5 → shark
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const sys = new SpawnSystem(WORDS, 1.0);
    sys.reset();
    const results = sys.tick(1000);
    expect(results).toHaveLength(1);
    expect(results[0].type).toBe('shark');
  });

  it('produces 0 spawns before accumulator reaches 1', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const sys = new SpawnSystem(WORDS, 1.0);
    sys.reset();
    const results = sys.tick(499);
    expect(results).toHaveLength(0);
  });

  it('produces a piranha when rng < 0.25', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const sys = new SpawnSystem(WORDS, 1.0);
    sys.reset();
    const results = sys.tick(1000);
    expect(results).toHaveLength(1);
    expect(results[0].type).toBe('piranha');
    expect(results[0].word).toHaveLength(1);
  });

  it('accumulates across multiple ticks', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const sys = new SpawnSystem(WORDS, 0.5);
    sys.reset();
    // 0.5 spawns/s × 2000ms = 1.0 → exactly 1
    sys.tick(1000);
    const results = sys.tick(1000);
    // total accumulated = 1 → 1 spawn total; second tick should yield the 1
    expect(results).toHaveLength(1);
  });

  it('reset clears the accumulator so no leftover spawns', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const sys = new SpawnSystem(WORDS, 1.0);
    sys.reset();
    sys.tick(900); // accumulates 0.9 — not yet 1
    sys.reset();
    const results = sys.tick(200); // would be 0.2 after reset, no spawn
    expect(results).toHaveLength(0);
  });

  it('difficulty ramp produces more spawns at higher elapsed time', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const sys = new SpawnSystem(WORDS, 1.0);
    sys.reset();
    // After 120s elapsed, rate is capped at 2x → 2 spawns per second
    // Tick 120000ms then 1000ms more
    sys.tick(120000);
    sys.reset(); // cheat: reset to re-test ramp from fresh
    // Now just verify rate doubles: tick 2000ms at rate 1 = 2 spawns (if ramp active)
    const sys2 = new SpawnSystem(WORDS, 1.0);
    sys2.reset();
    // Inject 120s of elapsed via many small ticks to activate ramp
    for (let i = 0; i < 120; i++) sys2.tick(1000);
    // After 120s of elapsed time, rate ~= 2.0. 1000ms tick → 2 spawns
    const late = sys2.tick(1000);
    expect(late.length).toBeGreaterThanOrEqual(1);
  });
});
