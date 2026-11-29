import { describe, it, expect } from 'vitest';
import { SpawnSystem, hasPrefixCollision } from './SpawnSystem';
import type { SpawnConfig, SpawnRequest } from './SpawnSystem';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const SHORT_WORDS = ['cat', 'dog', 'ant', 'bat', 'eel', 'cod', 'ray', 'koi'];
const MEDIUM_WORDS = ['whale', 'shark', 'trout', 'bream', 'perch', 'tench'];
const LONG_WORDS = ['barracuda', 'swordfish', 'jellyfish', 'piranhoid', 'stingray'];

function makeConfig(overrides: Partial<SpawnConfig> = {}): SpawnConfig {
  return {
    wordsByLength: { short: SHORT_WORDS, medium: MEDIUM_WORDS, long: LONG_WORDS },
    variantWeights: { blueShark: 1, orangeShark: 1, greenShark: 1, jelly: 1, piranha: 1 },
    baseSpawnRate: 1.0,
    fishQuota: 20,
    maxActive: 8,
    ...overrides,
  };
}

/** Tick enough to get N spawns total. */
function collectN(sys: SpawnSystem, n: number): SpawnRequest[] {
  sys.reset();
  const results: SpawnRequest[] = [];
  let ticks = 0;
  while (results.length < n && ticks < 100_000) {
    results.push(...sys.tick(1000, 0));
    ticks++;
  }
  return results.slice(0, n);
}

// ---------------------------------------------------------------------------
// Variant weight tests
// ---------------------------------------------------------------------------

describe('SpawnSystem — variant picking respects weights', () => {
  it('equal weights → each variant appears within 5% of 20% over 10000 picks', () => {
    const sys = new SpawnSystem(makeConfig());
    const requests = collectN(sys, 10000);
    const counts: Record<string, number> = {
      blue: 0, orange: 0, green: 0, jelly: 0, piranha: 0,
    };
    for (const r of requests) {
      if (r.type === 'piranha') counts.piranha++;
      else counts[r.variant]++;
    }
    for (const key of Object.keys(counts)) {
      const ratio = counts[key] / 10000;
      expect(ratio).toBeGreaterThan(0.15);
      expect(ratio).toBeLessThan(0.25);
    }
  });

  it('zero weight for piranha → no piranhas spawned', () => {
    const cfg = makeConfig({
      variantWeights: { blueShark: 1, orangeShark: 1, greenShark: 1, jelly: 1, piranha: 0 },
    });
    const sys = new SpawnSystem(cfg);
    const requests = collectN(sys, 200);
    expect(requests.every((r) => r.type !== 'piranha')).toBe(true);
  });

  it('all weight on blue → only blue sharks spawned', () => {
    const cfg = makeConfig({
      variantWeights: { blueShark: 1, orangeShark: 0, greenShark: 0, jelly: 0, piranha: 0 },
    });
    const sys = new SpawnSystem(cfg);
    const requests = collectN(sys, 100);
    expect(requests.every((r) => r.type === 'shark' && r.variant === 'blue')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Word affinity tests
// ---------------------------------------------------------------------------

describe('SpawnSystem — word affinity per variant', () => {
  function affinityConfig(): SpawnConfig {
    // Only one variant at a time — isolate by zeroing others.
    return makeConfig({
      variantWeights: { blueShark: 1, orangeShark: 0, greenShark: 0, jelly: 0, piranha: 0 },
    });
  }

  it('blue shark picks short words >= 70% of the time', () => {
    const sys = new SpawnSystem(affinityConfig());
    const requests = collectN(sys, 500).filter((r) => r.type === 'shark');
    const shortCount = requests.filter((r) =>
      r.type === 'shark' && SHORT_WORDS.includes(r.word),
    ).length;
    expect(shortCount / requests.length).toBeGreaterThanOrEqual(0.7);
  });

  it('orange shark picks long words >= 70% of the time', () => {
    const cfg = makeConfig({
      variantWeights: { blueShark: 0, orangeShark: 1, greenShark: 0, jelly: 0, piranha: 0 },
    });
    const sys = new SpawnSystem(cfg);
    const requests = collectN(sys, 500).filter((r) => r.type === 'shark');
    const longCount = requests.filter((r) =>
      r.type === 'shark' && LONG_WORDS.includes(r.word),
    ).length;
    expect(longCount / requests.length).toBeGreaterThanOrEqual(0.7);
  });

  it('green shark picks medium words >= 70% of the time', () => {
    const cfg = makeConfig({
      variantWeights: { blueShark: 0, orangeShark: 0, greenShark: 1, jelly: 0, piranha: 0 },
    });
    const sys = new SpawnSystem(cfg);
    const requests = collectN(sys, 500).filter((r) => r.type === 'shark');
    const medCount = requests.filter((r) =>
      r.type === 'shark' && MEDIUM_WORDS.includes(r.word),
    ).length;
    expect(medCount / requests.length).toBeGreaterThanOrEqual(0.7);
  });
});

// ---------------------------------------------------------------------------
// Fallback chain
// ---------------------------------------------------------------------------

describe('SpawnSystem — fallback chain', () => {
  it('blue shark falls back to medium when short bucket is empty', () => {
    const cfg = makeConfig({
      wordsByLength: { short: [], medium: MEDIUM_WORDS, long: LONG_WORDS },
      variantWeights: { blueShark: 1, orangeShark: 0, greenShark: 0, jelly: 0, piranha: 0 },
    });
    const sys = new SpawnSystem(cfg);
    const requests = collectN(sys, 20).filter((r) => r.type === 'shark');
    expect(requests.every((r) => r.type === 'shark' && MEDIUM_WORDS.includes(r.word))).toBe(true);
  });

  it('orange shark falls back to medium when long bucket is empty', () => {
    const cfg = makeConfig({
      wordsByLength: { short: SHORT_WORDS, medium: MEDIUM_WORDS, long: [] },
      variantWeights: { blueShark: 0, orangeShark: 1, greenShark: 0, jelly: 0, piranha: 0 },
    });
    const sys = new SpawnSystem(cfg);
    const requests = collectN(sys, 20).filter((r) => r.type === 'shark');
    expect(requests.every((r) => r.type === 'shark' && MEDIUM_WORDS.includes(r.word))).toBe(true);
  });

  it('all shark variants fall back cleanly to short when medium, long, and xlong are empty (Level 1 shape)', () => {
    for (const weights of [
      { blueShark: 1, orangeShark: 0, greenShark: 0, jelly: 0, piranha: 0 },
      { blueShark: 0, orangeShark: 1, greenShark: 0, jelly: 0, piranha: 0 },
      { blueShark: 0, orangeShark: 0, greenShark: 1, jelly: 0, piranha: 0 },
      { blueShark: 0, orangeShark: 0, greenShark: 0, jelly: 1, piranha: 0 },
    ]) {
      const cfg = makeConfig({
        wordsByLength: { short: SHORT_WORDS, medium: [], long: [], xlong: [] },
        variantWeights: weights,
      });
      const sys = new SpawnSystem(cfg);
      const requests = collectN(sys, 25);
      expect(requests).toHaveLength(25);
      expect(
        requests.every((r) => r.type === 'shark' && SHORT_WORDS.includes(r.word)),
      ).toBe(true);
    }
  });

  it('executes 4-beat waveBeats script cleanly for a 5-fish [1, 1, 1, 2] Level 1 warm-up', () => {
    const cfg = makeConfig({
      wordsByLength: { short: SHORT_WORDS, medium: [], long: [], xlong: [] },
      variantWeights: { blueShark: 0.85, orangeShark: 0, greenShark: 0.15, jelly: 0, piranha: 0 },
      baseSpawnRate: 1.0,
      fishQuota: 5,
      maxActive: 2,
      waveBeats: [
        { waveIndex: 1, quota: 1, spawnRateMultiplier: 1.0, breatherAfterMs: 1000 },
        { waveIndex: 2, quota: 1, spawnRateMultiplier: 1.0, breatherAfterMs: 1000 },
        { waveIndex: 3, quota: 1, spawnRateMultiplier: 1.0, breatherAfterMs: 1000 },
        { waveIndex: 4, quota: 2, spawnRateMultiplier: 1.0, breatherAfterMs: 0 },
      ],
    });
    const sys = new SpawnSystem(cfg);
    sys.reset();

    const spawned: SpawnRequest[] = [];
    for (let step = 0; step < 30 && !sys.isWaveScriptComplete(); step++) {
      spawned.push(...sys.tick(500, 0));
    }

    expect(sys.isWaveScriptComplete()).toBe(true);
    expect(sys.getTotalSpawned()).toBe(5);
    expect(spawned).toHaveLength(5);
    expect(
      spawned.every((r) => r.type === 'shark' && r.word.length <= 4),
    ).toBe(true);
    // Once complete, subsequent ticks emit zero spawns
    expect(sys.tick(2000, 0)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Ring buffer
// ---------------------------------------------------------------------------

describe('SpawnSystem — ring buffer prevents immediate repeats', () => {
  it('with a large pool, consecutive picks are not identical', () => {
    // Use only blue sharks to isolate the ring buffer behavior on short words.
    const cfg = makeConfig({
      wordsByLength: {
        short: ['aaa', 'bbb', 'ccc', 'ddd', 'eee', 'fff', 'ggg', 'hhh', 'iii', 'jjj', 'kkk', 'lll'],
        medium: [],
        long: [],
      },
      variantWeights: { blueShark: 1, orangeShark: 0, greenShark: 0, jelly: 0, piranha: 0 },
    });
    const sys = new SpawnSystem(cfg);
    const requests = collectN(sys, 100).filter((r) => r.type === 'shark');
    let repeats = 0;
    for (let i = 1; i < requests.length; i++) {
      if (requests[i].word === requests[i - 1].word) repeats++;
    }
    // With a pool of 12 and ringSize=4, consecutive repeats should be rare.
    expect(repeats).toBeLessThan(requests.length * 0.1);
  });
});

// ---------------------------------------------------------------------------
// Ring buffer escape hatch (tiny pool)
// ---------------------------------------------------------------------------

describe('SpawnSystem — ring buffer escape hatch', () => {
  it('always returns a word even when the entire pool fits in the ring buffer', () => {
    // 3-word pool: ringSize = min(8, floor(3/3)) = 1
    const cfg = makeConfig({
      wordsByLength: { short: ['aaa', 'bbb', 'ccc'], medium: [], long: [] },
      variantWeights: { blueShark: 1, orangeShark: 0, greenShark: 0, jelly: 0, piranha: 0 },
    });
    const sys = new SpawnSystem(cfg);
    const requests = collectN(sys, 30);
    // All requests must have a word — none should be undefined or empty.
    expect(requests.every((r) => r.type === 'shark' && r.word.length > 0)).toBe(true);
  });

  it('escape hatch: returns SOMETHING when all buckets are blocked by ring buffer', () => {
    // 2-word pool — ringSize = min(8, floor(6/3)) = 2, all words in buffer
    const cfg = makeConfig({
      wordsByLength: { short: ['aa', 'bb'], medium: [], long: [] },
      variantWeights: { blueShark: 1, orangeShark: 0, greenShark: 0, jelly: 0, piranha: 0 },
    });
    const sys = new SpawnSystem(cfg);
    const requests = collectN(sys, 20);
    expect(requests.every((r) => r.type === 'shark' && typeof r.word === 'string' && r.word.length > 0)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// maxActive throttle
// ---------------------------------------------------------------------------

describe('SpawnSystem — maxActive throttle', () => {
  it('returns [] when activeCount >= maxActive', () => {
    const cfg = makeConfig({ maxActive: 4 });
    const sys = new SpawnSystem(cfg);
    sys.reset();
    // Tick with high delta to ensure accumulator would fire.
    const result = sys.tick(5000, 4);
    expect(result).toHaveLength(0);
  });

  it('returns spawns when activeCount < maxActive', () => {
    const cfg = makeConfig({ maxActive: 4 });
    const sys = new SpawnSystem(cfg);
    sys.reset();
    const result = sys.tick(5000, 3);
    expect(result.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Basic accumulator behaviour (regression)
// ---------------------------------------------------------------------------

describe('SpawnSystem — accumulator behaviour', () => {
  it('produces exactly 1 spawn after 1000ms at rate 1.0', () => {
    const cfg = makeConfig({ baseSpawnRate: 1.0 });
    const sys = new SpawnSystem(cfg);
    sys.reset();
    const results = sys.tick(1000, 0);
    expect(results).toHaveLength(1);
  });

  it('produces 0 spawns before accumulator reaches 1', () => {
    const cfg = makeConfig({ baseSpawnRate: 1.0 });
    const sys = new SpawnSystem(cfg);
    sys.reset();
    const results = sys.tick(499, 0);
    expect(results).toHaveLength(0);
  });

  it('reset clears the accumulator', () => {
    const cfg = makeConfig({ baseSpawnRate: 1.0 });
    const sys = new SpawnSystem(cfg);
    sys.reset();
    sys.tick(900, 0); // 0.9 acc
    sys.reset();
    const results = sys.tick(200, 0); // 0.2 after reset
    expect(results).toHaveLength(0);
  });

  it('fishQuota signaling: match loop should end match when fishProcessed >= fishQuota', () => {
    // SpawnSystem itself doesn't track this — it's the caller's responsibility.
    // This test documents the contract: when the game loop detects
    // fishProcessed >= fishQuota, it ends the match (not SpawnSystem).
    const fishQuota = 5;
    let fishProcessed = 0;
    let matchEnded = false;

    // Simulate the game loop quota check.
    function gameLoopCheck() {
      if (fishProcessed >= fishQuota) {
        matchEnded = true;
      }
    }

    fishProcessed = 4;
    gameLoopCheck();
    expect(matchEnded).toBe(false);

    fishProcessed = 5;
    gameLoopCheck();
    expect(matchEnded).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Active prefix-substring collision avoidance
// ---------------------------------------------------------------------------

describe('SpawnSystem — prefix-substring collision avoidance', () => {
  it('hasPrefixCollision flags exact duplicates and strict prefix-substrings but allows sibling prefixes', () => {
    expect(hasPrefixCollision('cat', ['catch'])).toBe(true);
    expect(hasPrefixCollision('catch', ['cat'])).toBe(true);
    expect(hasPrefixCollision('cat', ['cat'])).toBe(true);
    expect(hasPrefixCollision('s', ['shark'])).toBe(true);
    expect(hasPrefixCollision('shark', ['s'])).toBe(true);

    // Sibling words sharing a non-full prefix are allowed so multi-word matching shines
    expect(hasPrefixCollision('shark', ['shell', 'shore'])).toBe(false);
    expect(hasPrefixCollision('cat', ['cab', 'coral'])).toBe(false);
  });

  it('avoids spawning "cat" while "catch" is active on screen when safe words exist', () => {
    const cfg = makeConfig({
      wordsByLength: {
        short: ['cat', 'dog', 'eel', 'cod', 'koi'],
        medium: [],
        long: [],
      },
      variantWeights: { blueShark: 1, orangeShark: 0, greenShark: 0, jelly: 0, piranha: 0 },
      baseSpawnRate: 1.0,
    });
    const sys = new SpawnSystem(cfg);
    sys.reset();

    const spawned: string[] = [];
    for (let i = 0; i < 20; i++) {
      const spawns = sys.tick(1000, 1, ['catch']);
      for (const s of spawns) {
        spawned.push(s.word);
        expect(s.word).not.toBe('cat');
      }
    }
    expect(spawned.length).toBeGreaterThanOrEqual(20);
  });

  it('avoids spawning single-letter piranhas that collide with active shark leading letters', () => {
    const cfg = makeConfig({
      variantWeights: { blueShark: 0, orangeShark: 0, greenShark: 0, jelly: 0, piranha: 1 },
      baseSpawnRate: 1.0,
    });
    const sys = new SpawnSystem(cfg);
    sys.reset();

    let count = 0;
    for (let i = 0; i < 50; i++) {
      const spawns = sys.tick(1000, 2, ['shark', 'coral', 'wave']);
      for (const s of spawns) {
        count++;
        expect(['s', 'c', 'w']).not.toContain(s.word);
      }
    }
    expect(count).toBeGreaterThanOrEqual(50);
  });
});

// ---------------------------------------------------------------------------
// PR 3: 8-Archetype Depth Gating, Piranha Schools & Multi-Word Plate Queues
// ---------------------------------------------------------------------------

describe('SpawnSystem — PR 3 depth-zone archetypes, piranha schools & multi-word queues', () => {
  it('gates Level 1 strictly to reef_shark even when piranha/jelly weights are positive', () => {
    const sys = new SpawnSystem(makeConfig({ levelNumber: 1, baseSpawnRate: 1.0 }));
    const spawns = collectN(sys, 60);
    expect(spawns.every((s) => s.archetype === 'reef_shark' && s.wordsQueue.length === 1)).toBe(
      true,
    );
  });

  it('spawns coordinated 3–5 piranha schools with guaranteed unique letters on Level 2+', () => {
    const sys = new SpawnSystem(
      makeConfig({
        levelNumber: 2,
        variantWeights: { blueShark: 0, orangeShark: 0, greenShark: 0, jelly: 0, piranha: 1 },
        baseSpawnRate: 1.0,
      }),
    );
    sys.reset();

    for (let i = 0; i < 25; i++) {
      const batch = sys.tick(1000, 0, ['shark', 'wave']);
      expect(batch.length).toBeGreaterThanOrEqual(3);
      expect(batch.length).toBeLessThanOrEqual(5);

      const letters = batch.map((b) => b.word);
      expect(new Set(letters).size).toBe(batch.length);
      for (const b of batch) {
        expect(b.type).toBe('piranha');
        if (b.type !== 'piranha') throw new Error('Expected piranha request');
        expect(b.archetype).toBe('piranha');
        expect(['s', 'w']).not.toContain(b.word);
        expect(b.schoolSize).toBe(batch.length);
        expect(b.schoolId).toBe(i + 1);
      }
    }
  });

  it('generates collision-free 2-word Hammerhead (L11+) and 3-word Tiger Shark (L16+) queues', () => {
    const hammerSys = new SpawnSystem(
      makeConfig({
        levelNumber: 11,
        archetypeWeights: { hammerhead: 1 },
        baseSpawnRate: 1.0,
      }),
    );
    hammerSys.reset();
    const [hammer] = hammerSys.tick(1000, 0, ['catch']);
    expect(hammer.archetype).toBe('hammerhead');
    expect(hammer.wordsQueue).toHaveLength(2);
    expect(hammer.word).toBe(hammer.wordsQueue[0]);
    expect(hasPrefixCollision(hammer.wordsQueue[0], [hammer.wordsQueue[1]])).toBe(false);
    expect(hasPrefixCollision(hammer.wordsQueue[0], ['catch'])).toBe(false);
    expect(hasPrefixCollision(hammer.wordsQueue[1], ['catch'])).toBe(false);

    const tigerSys = new SpawnSystem(
      makeConfig({
        levelNumber: 16,
        archetypeWeights: { tiger_shark: 1 },
        baseSpawnRate: 1.0,
      }),
    );
    tigerSys.reset();
    const [tiger] = tigerSys.tick(1000, 0);
    expect(tiger.archetype).toBe('tiger_shark');
    expect(tiger.wordsQueue).toHaveLength(3);
    expect(hasPrefixCollision(tiger.wordsQueue[0], [tiger.wordsQueue[1], tiger.wordsQueue[2]])).toBe(
      false,
    );
    expect(hasPrefixCollision(tiger.wordsQueue[1], [tiger.wordsQueue[2]])).toBe(false);
  });

  it('guards hidden queued plates (wordsQueue.slice(plateIndex)) from colliding with new spawns', () => {
    const sys = new SpawnSystem(
      makeConfig({
        levelNumber: 11,
        wordsByLength: {
          short: ['harp', 'reef', 'kelp', 'tide', 'wave'],
          medium: ['coral', 'shell'],
          long: ['harpoon'],
        },
        archetypeWeights: { reef_shark: 1 },
        baseSpawnRate: 1.0,
      }),
    );
    sys.reset();

    // Active Hammerhead currently displays "reef" (plate 0) with hidden queued plate "harpoon" (plate 1)
    const remainingQueuedPlates = ['reef', 'harpoon'];
    for (let i = 0; i < 30; i++) {
      const [spawned] = sys.tick(1000, 1, remainingQueuedPlates);
      expect(spawned.word).not.toBe('harp');
      expect(spawned.word).not.toBe('reef');
    }
  });
});
