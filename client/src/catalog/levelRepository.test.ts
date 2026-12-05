import { describe, it, expect } from 'vitest';
import {
  LevelRepository,
  MasterWordList,
  sliceShort,
  sliceMedium,
  sliceLong,
  sliceXlong,
} from './index';

describe('LevelRepository', () => {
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
      fishQuota: 5,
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

  it('scales fishQuota, baseSpeed, spawnRate, and integer maxActive strictly across all 6 zones', () => {
    let prevQuota = 0;
    let prevSpeed = 0;
    let prevSpawnRate = 0;
    let prevMaxActive = 0;
    for (let n = 1; n <= 30; n++) {
      const lvl = repository.findById(`level-${n}`)!;
      expect(lvl.fishQuota!).toBeGreaterThan(prevQuota);
      expect(lvl.baseSpeed!).toBeGreaterThan(prevSpeed);
      expect(lvl.spawnRate).toBeGreaterThan(prevSpawnRate);
      expect(Number.isInteger(lvl.maxActive)).toBe(true);
      expect(lvl.maxActive!).toBeGreaterThanOrEqual(prevMaxActive);
      prevQuota = lvl.fishQuota!;
      prevSpeed = lvl.baseSpeed!;
      prevSpawnRate = lvl.spawnRate;
      prevMaxActive = lvl.maxActive!;
    }

    const l1 = repository.findById('level-1')!;
    const l5 = repository.findById('level-5')!;
    const l6 = repository.findById('level-6')!;
    const l10 = repository.findById('level-10')!;
    const l11 = repository.findById('level-11')!;
    const l15 = repository.findById('level-15')!;
    const l16 = repository.findById('level-16')!;
    const l20 = repository.findById('level-20')!;
    const l21 = repository.findById('level-21')!;
    const l25 = repository.findById('level-25')!;
    const l26 = repository.findById('level-26')!;
    const l30 = repository.findById('level-30')!;

    expect(l1.fishQuota).toBe(5);
    expect(l5.fishQuota).toBe(15);
    expect(l6.fishQuota).toBe(17);
    expect(l10.fishQuota).toBe(27);
    expect(l11.fishQuota).toBe(28);
    expect(l15.fishQuota).toBe(36);
    expect(l16.fishQuota).toBe(38);
    expect(l20.fishQuota).toBe(46);
    expect(l21.fishQuota).toBe(48);
    expect(l25.fishQuota).toBe(58);
    expect(l26.fishQuota).toBe(65);
    expect(l30.fishQuota).toBe(78);

    expect(l1.baseSpeed).toBe(54);
    expect(l5.baseSpeed).toBe(72);
    expect(l6.baseSpeed).toBe(78);
    expect(l10.baseSpeed).toBe(98);
    expect(l11.baseSpeed).toBe(101);
    expect(l15.baseSpeed).toBe(113);
    expect(l16.baseSpeed).toBe(117);
    expect(l20.baseSpeed).toBe(133);
    expect(l21.baseSpeed).toBe(138);
    expect(l25.baseSpeed).toBe(160);
    expect(l26.baseSpeed).toBe(184);
    expect(l30.baseSpeed).toBe(208);

    expect(l1.maxActive).toBe(2);
    expect(l5.maxActive).toBe(4);
    expect(l10.maxActive).toBe(5);
    expect(repository.findById('level-14')!.maxActive).toBe(5);
    expect(l15.maxActive).toBe(6);
    expect(l20.maxActive).toBe(6);
    expect(l21.maxActive).toBe(6);
    expect(l25.maxActive).toBe(7);
    expect(l26.maxActive).toBe(8);
    expect(l30.maxActive).toBe(10);
  });

  it('ensures variantWeights sum to 1.0 ± 0.001 on every level', () => {
    for (let n = 1; n <= 30; n++) {
      const w = repository.findById(`level-${n}`)!.variantWeights!;
      const sum = w.blueShark + w.orangeShark + w.greenShark + w.jelly + w.piranha;
      expect(sum).toBeCloseTo(1.0, 3);
    }
  });

  it('keeps cursor slice sums within MasterWordList bucket bounds', () => {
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

    expect(shortTotal).toBeLessThanOrEqual(MasterWordList.SHORT.length);
    expect(mediumTotal).toBeLessThanOrEqual(MasterWordList.MEDIUM.length);
    expect(longTotal).toBeLessThanOrEqual(MasterWordList.LONG.length);
    expect(xlongTotal).toBeLessThanOrEqual(MasterWordList.XLONG.length);
  });

  it('enforces progressive bucket unlocking and character-length bounds across levels 1–30', () => {
    for (let n = 1; n <= 30; n++) {
      const lvl = repository.findById(`level-${n}`)!;
      const wbl = lvl.wordsByLength!;
      expect(lvl.words.length).toBeGreaterThanOrEqual(lvl.fishQuota!);

      for (const word of wbl.short) {
        expect(word.length).toBeGreaterThanOrEqual(3);
        expect(word.length).toBeLessThanOrEqual(4);
      }
      for (const word of wbl.medium) {
        expect(word.length).toBeGreaterThanOrEqual(5);
        expect(word.length).toBeLessThanOrEqual(6);
      }
      for (const word of wbl.long) {
        expect(word.length).toBeGreaterThanOrEqual(7);
        expect(word.length).toBeLessThanOrEqual(9);
      }
      const xlong = wbl.xlong ?? [];
      for (const word of xlong) {
        expect(word.length).toBeGreaterThanOrEqual(10);
        expect(word.length).toBeLessThanOrEqual(13);
      }

      if (n === 1) {
        expect(wbl.medium).toHaveLength(0);
        expect(wbl.long).toHaveLength(0);
        expect(xlong).toHaveLength(0);
      } else if (n <= 5) {
        expect(wbl.medium.length).toBeGreaterThan(0);
        expect(wbl.long).toHaveLength(0);
        expect(xlong).toHaveLength(0);
      } else if (n <= 10) {
        expect(wbl.long.length).toBeGreaterThanOrEqual(6);
        expect(xlong).toHaveLength(0);
      } else {
        expect(wbl.long.length).toBeGreaterThanOrEqual(20);
        expect(xlong.length).toBeGreaterThanOrEqual(4);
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

  it('guarantees strict cross-level word uniqueness across all 30 levels (R4)', () => {
    const wordToLevel = new Map<string, number>();
    const violations: string[] = [];
    let expectedTotal = 0;

    for (let n = 1; n <= 30; n++) {
      expectedTotal += sliceShort(n) + sliceMedium(n) + sliceLong(n) + sliceXlong(n);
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
    expect(wordToLevel.size).toBe(expectedTotal);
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
