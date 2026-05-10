/**
 * SpawnSimulation.test.ts
 *
 * Deterministic simulation of SpawnSystem over a fixed duration with a seeded
 * RNG.  Asserts qualitative length-distribution properties:
 *   - Easy level 1: long words (≥7 chars) appear 10-45% of the time; mid+long ≥30%
 *   - Hard level 30: long words ≥40%, short (≤4 chars) ≤30%
 *
 * Single-letter piranha words are excluded from length-distribution analysis
 * because they represent a distinct gameplay mode (letter typing) rather than
 * word difficulty — including them would artificially inflate the "short" ratio.
 */

import { describe, it, expect } from 'vitest';
import { SpawnSystem } from './SpawnSystem';
import type { SpawnConfig } from './SpawnSystem';

// ---------------------------------------------------------------------------
// Tiny seedable RNG — mulberry32 algorithm
// ---------------------------------------------------------------------------
function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Inline level configs (shaped like real DTOs; no network fetch needed)
// ---------------------------------------------------------------------------

/** Easy level pool: 18 short / 14 medium / 8 long — ratios ~45/35/20 */
const EASY_CONFIG: SpawnConfig = {
  wordsByLength: {
    short: [
      'sea', 'fin', 'oar', 'bay', 'rod', 'eel', 'net', 'bow', 'ray', 'koi',
      'jet', 'ore', 'ink', 'woe', 'tug', 'pod', 'sag', 'rut',
    ],
    medium: [
      'coral', 'ocean', 'beach', 'brine', 'shell', 'pearl', 'drift', 'jelly',
      'trout', 'fluke', 'swell', 'shark', 'perch', 'troll',
    ],
    long: [
      'current', 'dolphin', 'captain', 'harpoon', 'octopus', 'seaweed', 'manatee', 'flounder',
    ],
  },
  variantWeights: { blueShark: 0.45, orangeShark: 0.10, greenShark: 0.20, jelly: 0.05, piranha: 0.20 },
  baseSpawnRate: 0.6,
  fishQuota: 15,
  maxActive: 4,
};

/** Hard level pool: 8 short / 16 medium / 22 long — ratios ~17/35/48 */
const HARD_CONFIG: SpawnConfig = {
  wordsByLength: {
    short: [
      'swim', 'fish', 'dive', 'wave', 'kelp', 'reef', 'salt', 'surf',
    ],
    medium: [
      'coral', 'ocean', 'beach', 'brine', 'shell', 'pearl', 'drift', 'jelly',
      'trout', 'fluke', 'swell', 'shark', 'perch', 'troll', 'vessel', 'zenith',
    ],
    long: [
      'current', 'dolphin', 'captain', 'harpoon', 'octopus', 'seaweed', 'manatee', 'flounder',
      'starfish', 'seahorse', 'seashell', 'seashore', 'seawater', 'sediment', 'sentinel',
      'skylight', 'smoothly', 'southern', 'sparkled', 'spawning', 'spectrum', 'spillway',
    ],
  },
  variantWeights: { blueShark: 0.10, orangeShark: 0.45, greenShark: 0.20, jelly: 0.15, piranha: 0.10 },
  baseSpawnRate: 1.4,
  fishQuota: 40,
  maxActive: 8,
};

// ---------------------------------------------------------------------------
// Simulation runner
// ---------------------------------------------------------------------------

/**
 * Simulates SpawnSystem ticks for `durationSec` seconds at 50 ms increments.
 * Periodically "consumes" fish to prevent activeCount locking spawns.
 * Returns all words spawned (including single-letter piranha words).
 */
function simulate(cfg: SpawnConfig, durationSec: number, seed: number): string[] {
  const rng = mulberry32(seed);
  const spawn = new SpawnSystem(cfg, rng);
  spawn.reset();

  const words: string[] = [];
  let activeCount = 0;

  for (let t = 0; t < durationSec * 1000; t += 50) {
    const reqs = spawn.tick(50, activeCount);
    for (const r of reqs) {
      words.push(r.word);
      activeCount = Math.min(activeCount + 1, cfg.maxActive);
    }
    // Periodically consume a fish to free slots
    if (t % 1500 === 0 && activeCount > 0) {
      activeCount--;
    }
  }

  return words;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Spawn simulation', () => {
  it('Easy level 1: word-length distribution gives 10-45% long, 30-85% mid+long', () => {
    const allWords = simulate(EASY_CONFIG, 60, 42);
    expect(allWords.length).toBeGreaterThan(20);

    // Exclude single-letter piranha words from length-distribution analysis
    const words = allWords.filter((w) => w.length > 1);

    const long = words.filter((w) => w.length >= 7).length / words.length;
    const midPlus = words.filter((w) => w.length >= 5).length / words.length;

    expect(long).toBeGreaterThanOrEqual(0.10);
    expect(long).toBeLessThanOrEqual(0.45);
    expect(midPlus).toBeGreaterThanOrEqual(0.30);
    expect(midPlus).toBeLessThanOrEqual(0.85);
  });

  it('Hard level 30: long words dominate (>= 40%) and very-short are rare (<= 30%)', () => {
    const allWords = simulate(HARD_CONFIG, 90, 42);
    expect(allWords.length).toBeGreaterThan(30);

    // Exclude single-letter piranha words from length-distribution analysis
    const words = allWords.filter((w) => w.length > 1);

    const long = words.filter((w) => w.length >= 7).length / words.length;
    const tinyShort = words.filter((w) => w.length <= 4).length / words.length;

    expect(long).toBeGreaterThanOrEqual(0.40);
    expect(tinyShort).toBeLessThanOrEqual(0.30);
  });

  it('Longest word seen on Easy 1 is at least 7 chars', () => {
    const words = simulate(EASY_CONFIG, 60, 42);
    const realWords = words.filter((w) => w.length > 1);
    const maxLen = Math.max(...realWords.map((w) => w.length));
    expect(maxLen).toBeGreaterThanOrEqual(7);
  });
});
