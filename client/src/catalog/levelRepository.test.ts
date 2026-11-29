import { describe, it, expect } from 'vitest';
import {
  LevelRepository,
  MasterWordList,
  sliceShort,
  sliceMedium,
  sliceLong,
  sliceXlong,
} from './index';

describe('LevelRepository (ported from backend catalog test suite)', () => {
  const repository = new LevelRepository();

  it('generates all 30 levels and returns undefined for out-of-range IDs', () => {
    for (let n = 1; n <= 30; n++) {
      expect(repository.findById(`level-${n}`)).toBeDefined();
    }
    expect(repository.findById('level-0')).toBeUndefined();
    expect(repository.findById('level-31')).toBeUndefined();
    expect(repository.findById('level-99')).toBeUndefined();
    expect(repository.findById('missing')).toBeUndefined();
  });

  it('findAll returns 30 sorted levels and findAllSummaries omits heavy word lists', () => {
    const all = repository.findAll();
    expect(all).toHaveLength(30);
    all.forEach((lvl, idx) => {
      expect(lvl.id).toBe(`level-${idx + 1}`);
    });

    const summaries = repository.findAllSummaries();
    expect(summaries).toHaveLength(30);
    expect(summaries[0]).toEqual({
      id: 'level-1',
      name: 'Surface Shallows 1',
      difficulty: 'easy',
      fishQuota: 10,
    });
    expect('words' in summaries[0]).toBe(false);
  });

  it('assigns difficulty and tier names across Surface Shallows, Reef Run, and Twilight Trench', () => {
    for (const n of [1, 2, 5, 10]) {
      expect(repository.findById(`level-${n}`)?.difficulty).toBe('easy');
    }
    for (const n of [11, 15, 20]) {
      expect(repository.findById(`level-${n}`)?.difficulty).toBe('medium');
    }
    for (const n of [21, 25, 30]) {
      expect(repository.findById(`level-${n}`)?.difficulty).toBe('hard');
    }

    expect(repository.findById('level-1')?.name).toBe('Surface Shallows 1');
    expect(repository.findById('level-10')?.name).toBe('Surface Shallows 10');
    expect(repository.findById('level-11')?.name).toBe('Reef Run 1');
    expect(repository.findById('level-20')?.name).toBe('Reef Run 10');
    expect(repository.findById('level-21')?.name).toBe('Twilight Trench 1');
    expect(repository.findById('level-30')?.name).toBe('Twilight Trench 10');
  });

  it('scales fishQuota, baseSpeed, spawnRate, durationSeconds, and integer maxActive smoothly per tier', () => {
    const checkMonotonicQuota = (start: number, end: number) => {
      let prev = 0;
      for (let n = start; n <= end; n++) {
        const lvl = repository.findById(`level-${n}`)!;
        expect(lvl.fishQuota!).toBeGreaterThan(prev);
        expect(Number.isInteger(lvl.maxActive)).toBe(true);
        prev = lvl.fishQuota!;
      }
    };

    checkMonotonicQuota(1, 10);
    checkMonotonicQuota(11, 20);
    checkMonotonicQuota(21, 30);

    const l1 = repository.findById('level-1')!;
    const l10 = repository.findById('level-10')!;
    const l11 = repository.findById('level-11')!;
    const l20 = repository.findById('level-20')!;
    const l21 = repository.findById('level-21')!;
    const l30 = repository.findById('level-30')!;

    expect(l1.baseSpeed).toBe(38);
    expect(l10.baseSpeed).toBe(65);
    expect(l11.baseSpeed).toBe(68);
    expect(l20.baseSpeed).toBe(95);
    expect(l21.baseSpeed).toBe(95);
    expect(l30.baseSpeed).toBe(122);

    expect(l1.durationSeconds).toBe(60);
    expect(l11.durationSeconds).toBe(75);
    expect(l21.durationSeconds).toBe(90);

    expect(l1.maxActive).toBe(3);
    expect(l10.maxActive).toBe(5);
    expect(l11.maxActive).toBe(5);
    expect(l20.maxActive).toBe(6);
    expect(l21.maxActive).toBe(7);
    expect(l30.maxActive).toBe(8);
  });

  it('ensures variantWeights sum to 1.0 ± 0.001 on every level', () => {
    for (let n = 1; n <= 30; n++) {
      const w = repository.findById(`level-${n}`)!.variantWeights!;
      const sum = w.blueShark + w.orangeShark + w.greenShark + w.jelly + w.piranha;
      expect(sum).toBeCloseTo(1.0, 3);
    }
  });

  it('keeps cursor slice sums within MasterWordList bucket bounds (480 / 620 / 500 / 160)', () => {
    let shortTotal = 0;
    let mediumTotal = 0;
    let longTotal = 0;
    let xlongTotal = 0;
    for (let n = 1; n <= 30; n++) {
      shortTotal += sliceShort(n);
      mediumTotal += sliceMedium(n);
      longTotal += sliceLong(n);
      xlongTotal += sliceXlong(n);
    }

    expect(shortTotal).toBe(480);
    expect(shortTotal).toBeLessThanOrEqual(MasterWordList.SHORT.length);

    expect(mediumTotal).toBe(620);
    expect(mediumTotal).toBeLessThanOrEqual(MasterWordList.MEDIUM.length);

    expect(longTotal).toBe(500);
    expect(longTotal).toBeLessThanOrEqual(MasterWordList.LONG.length);

    expect(xlongTotal).toBe(160);
    expect(xlongTotal).toBeLessThanOrEqual(MasterWordList.XLONG.length);
  });

  it('enforces per-level long and xlong word counts and length bounds', () => {
    for (let n = 1; n <= 30; n++) {
      const wbl = repository.findById(`level-${n}`)!.wordsByLength!;
      expect(wbl.long.length).toBeGreaterThanOrEqual(5);
      for (const word of wbl.long) {
        expect(word.length).toBeGreaterThanOrEqual(7);
        expect(word.length).toBeLessThanOrEqual(9);
      }

      const xlong = wbl.xlong ?? [];
      if (n <= 10) {
        expect(xlong).toHaveLength(0);
      } else {
        expect(xlong.length).toBeGreaterThanOrEqual(4);
      }
      for (const word of xlong) {
        expect(word.length).toBeGreaterThanOrEqual(10);
        expect(word.length).toBeLessThanOrEqual(12);
      }
    }
  });

  it('keeps legacy words array consistent with wordsByLength and subset of MasterWordList', () => {
    const master = new Set<string>([
      ...MasterWordList.SHORT,
      ...MasterWordList.MEDIUM,
      ...MasterWordList.LONG,
      ...MasterWordList.XLONG,
    ]);

    for (let n = 1; n <= 30; n++) {
      const lvl = repository.findById(`level-${n}`)!;
      const wbl = lvl.wordsByLength!;
      const union = [...wbl.short, ...wbl.medium, ...wbl.long, ...(wbl.xlong ?? [])];
      expect(lvl.words).toEqual(union);
      expect(new Set(lvl.words).size).toBe(lvl.words.length);
      for (const word of lvl.words) {
        expect(master.has(word)).toBe(true);
      }
    }
  });

  it('guarantees strict cross-level word uniqueness across all 30 levels', () => {
    const wordToLevel = new Map<string, number>();
    const violations: string[] = [];

    for (let n = 1; n <= 30; n++) {
      const lvl = repository.findById(`level-${n}`)!;
      for (const word of lvl.words) {
        const existing = wordToLevel.get(word);
        if (existing !== undefined) {
          violations.push(`Word '${word}' appeared in levels ${existing} and ${n}`);
        } else {
          wordToLevel.set(word, n);
        }
      }
    }

    expect(violations).toEqual([]);
    expect(wordToLevel.size).toBe(480 + 620 + 500 + 160);
  });

  it('is 100% deterministic across instantiations and returns defensive clones', () => {
    const repo1 = new LevelRepository();
    const repo2 = new LevelRepository();

    for (let n = 1; n <= 30; n++) {
      expect(repo1.findById(`level-${n}`)).toEqual(repo2.findById(`level-${n}`));
    }

    const mutated = repo1.findById('level-15')!;
    mutated.words.push('tampered');
    mutated.wordsByLength!.short.push('bad');
    expect(repo1.findById('level-15')!.words).not.toContain('tampered');
    expect(repo1.findById('level-15')!.wordsByLength!.short).not.toContain('bad');
  });
});
