import { describe, it, expect, vi, afterEach } from 'vitest';
import { getLevel, getLevels } from './api';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('static catalog api (getLevels / getLevel)', () => {
  it('getLevels resolves all 30 deterministic LevelSummary items with zero HTTP fetch calls', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const summaries = await getLevels();
    expect(summaries).toHaveLength(30);
    expect(summaries[0]).toEqual({
      id: 'level-1',
      name: 'Surface Shallows 1',
      difficulty: 'easy',
      fishQuota: 5,
    });
    expect(summaries[14].name).toBe('Reef Run 5');
    expect(summaries[29].name).toBe('Twilight Trench 10');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('getLevel resolves distinct full Level payloads across all tiers without HTTP calls', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const l1 = await getLevel('level-1');
    const l15 = await getLevel('level-15');
    const l30 = await getLevel('level-30');

    expect(l1.id).toBe('level-1');
    expect(l1.difficulty).toBe('easy');
    expect(l1.wordsByLength?.xlong).toEqual([]);

    expect(l15.id).toBe('level-15');
    expect(l15.difficulty).toBe('medium');
    expect(l15.wordsByLength?.xlong?.length).toBe(10);

    expect(l30.id).toBe('level-30');
    expect(l30.difficulty).toBe('hard');
    expect(l30.wordsByLength?.xlong?.length).toBe(47);

    // Regression check: levels 2–30 must NOT collapse to level-1 words
    expect(l15.words).not.toEqual(l1.words);
    expect(l30.words).not.toEqual(l15.words);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects cleanly when requesting an unknown level id', async () => {
    await expect(getLevel('unknown')).rejects.toThrow(/Level not found: unknown/);
    await expect(getLevel('level-99')).rejects.toThrow(/Level not found: level-99/);
  });
});
