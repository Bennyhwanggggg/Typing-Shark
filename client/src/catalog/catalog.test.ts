import { describe, it, expect } from 'vitest';
import {
  levelCatalog,
  LevelRepository,
  classifyWordTier,
  maxWordLength,
  meanWordComplexity,
  meanWordLength,
  mulberry32,
  scoreWordComplexity,
} from './index';
import { BONUS_MILESTONE_LEVELS, shouldTriggerBonusAfterLevel } from '../game/systems/ClamBonus';
import { SpawnSystem } from '../game/systems/SpawnSystem';

describe('Campaign progression invariants (catalog.test.ts)', () => {
  const levels = levelCatalog.findAll();

  it('Level 1 has fishQuota === 5, maxActive === 2, and EVERY word has length <= 4 (T1 only)', () => {
    const l1 = levelCatalog.findById('level-1')!;
    expect(l1.fishQuota).toBe(5);
    expect(l1.maxActive).toBe(2);
    expect(l1.baseSpeed).toBe(54);
    expect(l1.spawnRate).toBe(0.46);

    expect(l1.wordsByLength?.medium).toEqual([]);
    expect(l1.wordsByLength?.long).toEqual([]);
    expect(l1.wordsByLength?.xlong).toEqual([]);
    expect(l1.words.length).toBeGreaterThanOrEqual(5);

    for (const word of l1.words) {
      expect(word.length).toBeGreaterThanOrEqual(3);
      expect(word.length).toBeLessThanOrEqual(4);
      expect(classifyWordTier(word)).toBe('T1');
    }
  });

  it('matches exact per-level fishQuota schedule across all 6 Depth Zones (5 -> 78)', () => {
    const expectedQuotas = [
      // Zone 1 (L1–5)
      5, 7, 9, 12, 15,
      // Zone 2 (L6–10)
      17, 19, 22, 24, 27,
      // Zone 3 (L11–15 — gentler Kelp Forest step-up)
      28, 30, 32, 34, 36,
      // Zone 4 (L16–20 — gentler Twilight Drop-off step-up)
      38, 40, 42, 44, 46,
      // Zone 5 (L21–25 — smoother Midnight Abyss ramp)
      48, 50, 52, 55, 58,
      // Zone 6 (L26–30 — climatic Hadal Trench finale)
      65, 68, 71, 74, 78,
    ];
    expect(levels.map((l) => l.fishQuota)).toEqual(expectedQuotas);

    const expectedZ1MaxActive = [2, 3, 3, 4, 4];
    expect(levels.slice(0, 5).map((l) => l.maxActive)).toEqual(expectedZ1MaxActive);

    // Mandatory Zone-End Clam & Pearl Bonus rounds stay strictly at [5, 10, 15, 20, 25, 30]
    expect([...BONUS_MILESTONE_LEVELS]).toEqual([5, 10, 15, 20, 25, 30]);
    for (let lv = 1; lv <= 30; lv++) {
      expect(shouldTriggerBonusAfterLevel(lv)).toBe(lv % 5 === 0);
    }
  });

  it('fishQuota, baseSpeed, and spawnRate are strictly increasing across all 30 levels (1..30)', () => {
    for (let i = 0; i < levels.length - 1; i++) {
      const curr = levels[i];
      const next = levels[i + 1];
      expect(next.fishQuota!).toBeGreaterThan(curr.fishQuota!);
      expect(next.baseSpeed!).toBeGreaterThan(curr.baseSpeed!);
      expect(next.baseSpeed! - curr.baseSpeed!).toBeGreaterThanOrEqual(3.0);
      expect(next.spawnRate).toBeGreaterThan(curr.spawnRate);
      expect(next.maxActive!).toBeGreaterThanOrEqual(curr.maxActive!);
    }

    // Check Zone 1–6 speed & spawnRate endpoints
    const zoneEndpoints: Array<[number, number, number, number, number]> = [
      [1, 5, 54, 72, 0.46],
      [6, 10, 78, 98, 0.68],
      [11, 15, 101, 113, 0.89],
      [16, 20, 117, 133, 1.05],
      [21, 25, 138, 160, 1.24],
      [26, 30, 184, 208, 1.64],
    ];
    for (const [startLv, endLv, startSpeed, endSpeed, startRate] of zoneEndpoints) {
      expect(levels[startLv - 1].baseSpeed).toBe(startSpeed);
      expect(levels[endLv - 1].baseSpeed).toBe(endSpeed);
      expect(levels[startLv - 1].spawnRate).toBeCloseTo(startRate, 4);
    }
    expect(levels[4].spawnRate).toBeCloseTo(0.62, 4);
    expect(levels[9].spawnRate).toBeCloseTo(0.86, 4);
    expect(levels[14].spawnRate).toBeCloseTo(1.01, 4);
    expect(levels[19].spawnRate).toBeCloseTo(1.19, 4);
    expect(levels[24].spawnRate).toBeCloseTo(1.42, 4);
    expect(levels[29].spawnRate).toBeCloseTo(1.85, 4);

    // Smooth step out of Zone 2 (L10 -> L11) and convex step-up across Zones 1..6
    const l10 = levels[9];
    const l11 = levels[10];
    expect(l11.fishQuota! - l10.fishQuota!).toBeLessThanOrEqual(2);
    expect(l11.baseSpeed! - l10.baseSpeed!).toBeLessThanOrEqual(4);
    expect(l11.spawnRate - l10.spawnRate).toBeLessThanOrEqual(0.04);
    expect(l11.maxActive).toBe(5);

    const avg = (nums: number[]) => nums.reduce((a, b) => a + b, 0) / nums.length;
    const zoneAvgSpeeds = Array.from({ length: 6 }, (_, z) =>
      avg(levels.slice(z * 5, z * 5 + 5).map((l) => l.baseSpeed!)),
    );
    const zoneAvgRates = Array.from({ length: 6 }, (_, z) =>
      avg(levels.slice(z * 5, z * 5 + 5).map((l) => l.spawnRate)),
    );
    const zoneAvgMaxActive = Array.from({ length: 6 }, (_, z) =>
      avg(levels.slice(z * 5, z * 5 + 5).map((l) => l.maxActive!)),
    );
    const zoneAvgQuotas = Array.from({ length: 6 }, (_, z) =>
      avg(levels.slice(z * 5, z * 5 + 5).map((l) => l.fishQuota!)),
    );
    const zoneAvgOrangeShare = Array.from({ length: 6 }, (_, z) =>
      avg(levels.slice(z * 5, z * 5 + 5).map((l) => l.variantWeights!.orangeShark)),
    );

    for (let z = 0; z < 5; z++) {
      expect(zoneAvgSpeeds[z + 1]).toBeGreaterThan(zoneAvgSpeeds[z]);
      expect(zoneAvgRates[z + 1]).toBeGreaterThan(zoneAvgRates[z]);
      expect(zoneAvgMaxActive[z + 1]).toBeGreaterThan(zoneAvgMaxActive[z]);
      expect(zoneAvgQuotas[z + 1]).toBeGreaterThan(zoneAvgQuotas[z]);
      expect(zoneAvgOrangeShare[z + 1]).toBeGreaterThan(zoneAvgOrangeShare[z]);
    }
    // Zones 3–5 remain noticeably gentler than the Zone 6 Hadal Trench finale
    expect(zoneAvgSpeeds[5] - zoneAvgSpeeds[4]).toBeGreaterThan(zoneAvgSpeeds[3] - zoneAvgSpeeds[2]);
    expect(zoneAvgRates[5] - zoneAvgRates[4]).toBeGreaterThan(zoneAvgRates[3] - zoneAvgRates[2]);
  });

  it('escalates max word length, declining 3-letter share in Zone 1, mean word length, and biomechanical complexity cleanly', () => {
    // Zone 1 (L1–5) exact word-length unlock progression & declining 3-letter share
    expect(maxWordLength(levels[0].words)).toBe(4);
    expect(maxWordLength(levels[1].words)).toBe(5);
    expect(maxWordLength(levels[2].words)).toBe(5);
    expect(maxWordLength(levels[3].words)).toBe(6);
    expect(maxWordLength(levels[4].words)).toBe(6);

    let prevThreeCharShare = 1.0;
    for (let n = 1; n <= 5; n++) {
      const words = levels[n - 1].words;
      const threeShare = words.filter((w) => w.length === 3).length / words.length;
      expect(threeShare).toBeLessThan(prevThreeCharShare);
      prevThreeCharShare = threeShare;
    }

    // Zone 2 (L6–10) unlocks 7–8 char LONG words without XLONG
    expect(maxWordLength(levels[5].words)).toBe(7);
    expect(maxWordLength(levels[9].words)).toBe(8);

    // Zones 3–4 (L11–20) unlock 10–11 char XLONG words while keeping breathing-room 4–6 char pools
    expect(maxWordLength(levels[10].words)).toBe(10);
    expect(maxWordLength(levels[19].words)).toBe(11);
    for (let n = 11; n <= 20; n++) {
      const wbl = levels[n - 1].wordsByLength!;
      expect(wbl.short.length + wbl.medium.length).toBeGreaterThanOrEqual(15);
    }

    // Zone 5 (L21–25) unlocks 12–13 char XLONG words as a smoother bridge into Zone 6
    expect(maxWordLength(levels[20].words)).toBe(12);
    expect(maxWordLength(levels[24].words)).toBe(13);
    for (let n = 21; n <= 25; n++) {
      const w = levels[n - 1].words;
      const shortRatio = w.filter((word) => word.length <= 4).length / w.length;
      const longOrXlongRatio = w.filter((word) => word.length >= 8).length / w.length;
      expect(shortRatio).toBeLessThanOrEqual(0.05);
      expect(longOrXlongRatio).toBeGreaterThanOrEqual(0.70);
    }

    // Zone 6 (L26–30) climatic Hadal Trench apex: 85%+ >= 8-char T3 words & <= 4% shorts
    expect(maxWordLength(levels[29].words)).toBe(13);
    for (let n = 26; n <= 30; n++) {
      const w = levels[n - 1].words;
      const shortRatio = w.filter((word) => word.length <= 4).length / w.length;
      const longOrXlongRatio = w.filter((word) => word.length >= 8).length / w.length;
      expect(shortRatio).toBeLessThanOrEqual(0.04);
      expect(longOrXlongRatio).toBeGreaterThanOrEqual(0.85);
    }

    // Max word length never regresses across 1..30
    for (let i = 0; i < levels.length - 1; i++) {
      expect(maxWordLength(levels[i + 1].words)).toBeGreaterThanOrEqual(
        maxWordLength(levels[i].words),
      );
    }

    // Mean word length and mean biomechanical complexity climb strictly across all 6 zones
    const zoneMeanLengths: number[] = [];
    const zoneMeanComplexities: number[] = [];
    for (let z = 0; z < 6; z++) {
      const zoneWords = levels.slice(z * 5, z * 5 + 5).flatMap((l) => l.words);
      zoneMeanLengths.push(meanWordLength(zoneWords));
      zoneMeanComplexities.push(meanWordComplexity(zoneWords));
    }
    for (let z = 0; z < 5; z++) {
      expect(zoneMeanLengths[z + 1]).toBeGreaterThan(zoneMeanLengths[z] + 0.6);
      expect(zoneMeanComplexities[z + 1]).toBeGreaterThan(zoneMeanComplexities[z] + 4.0);
    }

    // Mean word length AND mean biomechanical complexity increase strictly on every single level 1..30
    for (let i = 0; i < levels.length - 1; i++) {
      expect(meanWordLength(levels[i + 1].words)).toBeGreaterThan(
        meanWordLength(levels[i].words),
      );
      expect(meanWordComplexity(levels[i + 1].words)).toBeGreaterThan(
        meanWordComplexity(levels[i].words),
      );
    }
  });

  it('scores biomechanical word complexity deterministically (short home-row < clusters/xlong)', () => {
    expect(scoreWordComplexity('sea')).toBeLessThan(scoreWordComplexity('shark'));
    expect(scoreWordComplexity('shark')).toBeLessThan(scoreWordComplexity('strength'));
    expect(scoreWordComplexity('strength')).toBeLessThan(
      scoreWordComplexity('bioluminesce'),
    );
  });

  it('SpawnSystem never crashes and falls back cleanly to <= 4-char words when medium/long/xlong are empty on Level 1', () => {
    const l1 = levelCatalog.findById('level-1')!;
    const rng = mulberry32(42);

    // Exercise ALL four shark variants (including orange & green whose primary buckets are empty on L1)
    const sys = new SpawnSystem(
      {
        wordsByLength: l1.wordsByLength!,
        variantWeights: {
          blueShark: 0.25,
          orangeShark: 0.25,
          greenShark: 0.25,
          jelly: 0.25,
          piranha: 0,
        },
        baseSpawnRate: l1.spawnRate,
        fishQuota: l1.fishQuota!,
        maxActive: 4,
      },
      rng,
    );

    const spawned: string[] = [];
    for (let step = 0; step < 60; step++) {
      const reqs = sys.tick(1000, 0);
      for (const req of reqs) {
        expect(req.type).toBe('shark');
        expect(req.word.length).toBeGreaterThanOrEqual(3);
        expect(req.word.length).toBeLessThanOrEqual(4);
        expect(l1.words).toContain(req.word);
        spawned.push(req.word);
      }
    }
    expect(spawned.length).toBeGreaterThanOrEqual(20);
  });

  it('preserves 100% strict cross-level word uniqueness across all 30 levels (R4)', () => {
    const repo = new LevelRepository();
    const seen = new Set<string>();
    let totalCount = 0;

    for (const lvl of repo.findAll()) {
      for (const word of lvl.words) {
        expect(seen.has(word)).toBe(false);
        seen.add(word);
        totalCount++;
      }
    }

    expect(seen.size).toBe(totalCount);
  });
});
