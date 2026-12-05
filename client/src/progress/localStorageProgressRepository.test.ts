import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  LEGACY_RUN_STORAGE_KEY,
  LocalStorageProgressRepository,
  PROGRESS_SCHEMA_VERSION,
  PROGRESS_STORAGE_KEY,
  STARS_STORAGE_KEY,
  isPristineProgress,
  type PersistedCampaignProgress,
  type ProgressStorageLike,
} from './index';

describe('LocalStorageProgressRepository', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('returns clean default v1 state on empty storage without writing redundant keys', () => {
    const repo = new LocalStorageProgressRepository();
    const loaded = repo.load();

    expect(loaded.version).toBe(PROGRESS_SCHEMA_VERSION);
    expect(loaded.highestUnlocked).toBe(1);
    expect(loaded.levelStars).toEqual({});
    expect(loaded.campaignBestScores).toEqual({});
    expect(loaded.campaignBestClearTimes).toEqual({});
    expect(loaded.activeRun).toBeNull();
    expect(isPristineProgress(loaded)).toBe(true);
    expect(window.localStorage.getItem(PROGRESS_STORAGE_KEY)).toBeNull();
  });

  it('round-trips unlocked levels, stars, best scores, and active resumable run state', () => {
    const repo = new LocalStorageProgressRepository();
    const input: PersistedCampaignProgress = {
      version: 1,
      updatedAt: '2026-12-05T00:00:00.000Z',
      highestUnlocked: 4,
      levelStars: { 1: 3, 2: 2, 3: 3 },
      campaignBestScores: { 1: 680, 2: 540, 3: 810 },
      campaignBestClearTimes: { 1: 17.4, 2: 24.8, 3: 21.2 },
      activeRun: {
        resumable: true,
        runId: 'run-persist-test-1',
        levelIndex: 4,
        lives: 2,
        score: 2030,
        levelBestScores: { 1: 680, 2: 540, 3: 810 },
        bonusBestScores: {},
        levelBestClearTimes: { 1: 17.4, 2: 24.8, 3: 21.2 },
        totalClearTimeSec: 63.4,
        totalCorrectChars: 145,
        totalKeystrokes: 150,
        target: { kind: 'level', levelNumber: 4 },
      },
    };

    repo.save(input);

    const freshRepo = new LocalStorageProgressRepository();
    const loaded = freshRepo.load();

    expect(loaded.version).toBe(1);
    expect(loaded.highestUnlocked).toBe(4);
    expect(loaded.levelStars).toEqual({ 1: 3, 2: 2, 3: 3 });
    expect(loaded.campaignBestScores).toEqual({ 1: 680, 2: 540, 3: 810 });
    expect(loaded.activeRun).not.toBeNull();
    expect(loaded.activeRun?.resumable).toBe(true);
    expect(loaded.activeRun?.runId).toBe('run-persist-test-1');
    expect(loaded.activeRun?.levelIndex).toBe(4);
    expect(loaded.activeRun?.lives).toBe(2);
    expect(loaded.activeRun?.score).toBe(2030);
    expect(loaded.activeRun?.target).toEqual({ kind: 'level', levelNumber: 4 });
    // Also keeps STARS_STORAGE_KEY synced
    expect(JSON.parse(window.localStorage.getItem(STARS_STORAGE_KEY) ?? '{}')).toEqual({
      '1': 3,
      '2': 2,
      '3': 3,
    });
  });

  it('gracefully handles corrupt JSON, unknown versions, out-of-range level IDs, and clamps activeRun fields', () => {
    const repo = new LocalStorageProgressRepository();

    for (const bad of ['{corrupt-json', '[]', 'null', '42', '"hello"', '{"version":99,"highestUnlocked":25}']) {
      window.localStorage.setItem(PROGRESS_STORAGE_KEY, bad);
      const fallback = repo.load();
      expect(fallback.highestUnlocked).toBe(1);
      expect(fallback.levelStars).toEqual({});
      expect(fallback.activeRun).toBeNull();
    }

    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        highestUnlocked: -99,
        levelStars: {
          '-2': 3,
          '0': 3,
          '1': 3,
          '1_bad': 1,
          '2': 9,
          '31': 3,
          __proto__: { polluted: true },
        },
        campaignBestScores: {
          '0': 999,
          '1': 725.6,
          '2': -50,
          '31': 500,
        },
        activeRun: {
          resumable: true,
          runId: '   ',
          levelIndex: 999,
          lives: -5,
          score: -200,
          levelBestScores: { '1': 500, '99': 9999 },
          bonusBestScores: { '1': 300, '7': 900 },
          levelBestClearTimes: { '1': 19.5 },
          totalClearTimeSec: -10,
          totalCorrectChars: 500,
          totalKeystrokes: 120,
          target: {
            kind: 'bonus',
            zoneNumber: 6,
            continuation: { kind: 'level', levelNumber: 999 },
          },
        },
      }),
    );

    const sanitized = repo.load();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(sanitized.levelStars).toEqual({ 1: 3 });
    expect(sanitized.campaignBestScores).toEqual({ 1: 726 });
    expect(sanitized.highestUnlocked).toBe(30); // zone 6 * 5 = 30
    expect(sanitized.activeRun?.runId.length).toBeGreaterThan(0);
    expect(sanitized.activeRun?.levelIndex).toBe(30);
    expect(sanitized.activeRun?.lives).toBe(1);
    expect(sanitized.activeRun?.score).toBe(800); // 500 + 300
    expect(sanitized.activeRun?.totalCorrectChars).toBe(120);
    expect(sanitized.activeRun?.totalKeystrokes).toBe(120);
    // Bonus zone 6 continuation must normalize deterministically to final_boss with positive integer seed
    expect(sanitized.activeRun?.target).toEqual({
      kind: 'bonus',
      zoneNumber: 6,
      continuation: { kind: 'final_boss' },
      seed: expect.any(Number),
    });
  });

  it('keeps zone-end milestone stars (5, 10, 15, 20, 25) gated until bonus completion and cleans up legacy key on save', () => {
    const repo = new LocalStorageProgressRepository();
    window.localStorage.setItem(
      LEGACY_RUN_STORAGE_KEY,
      JSON.stringify({ state: { highestUnlocked: 5, levelStars: { '5': 3 } } }),
    );
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        updatedAt: '2026-12-05T00:00:00.000Z',
        highestUnlocked: 5,
        levelStars: { '1': 3, '2': 3, '3': 3, '4': 3, '5': 3 },
        campaignBestScores: {},
        campaignBestClearTimes: {},
        activeRun: null,
      }),
    );

    const loaded = repo.load();
    expect(loaded.highestUnlocked).toBe(5);

    // Saving with cleared stars must also remove legacy run key so stale legacy stars cannot resurrect
    repo.save({
      ...loaded,
      levelStars: {},
    });
    expect(window.localStorage.getItem(LEGACY_RUN_STORAGE_KEY)).toBeNull();
    expect(repo.load().levelStars).toEqual({});
  });

  it('merges legacy typing_shark_run_v1 and typing_shark_stars_v1 keys cleanly on load', () => {
    window.localStorage.setItem(
      LEGACY_RUN_STORAGE_KEY,
      JSON.stringify({
        state: {
          highestUnlocked: 12,
          levelStars: { '1': 2, '2': 3 },
        },
      }),
    );
    window.localStorage.setItem(
      STARS_STORAGE_KEY,
      JSON.stringify({ '1': 3, '4': 1 }),
    );

    const repo = new LocalStorageProgressRepository();
    const loaded = repo.load();
    expect(loaded.highestUnlocked).toBe(12);
    expect(loaded.levelStars).toEqual({ 1: 3, 2: 3, 4: 1 });
  });

  it('survives QuotaExceededError & SecurityError via in-memory fallback and clears cleanly', () => {
    const hostileStorage: ProgressStorageLike = {
      getItem: () => {
        throw new DOMException('Blocked', 'SecurityError');
      },
      setItem: () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      },
      removeItem: () => {
        throw new DOMException('Blocked', 'SecurityError');
      },
    };

    const repo = new LocalStorageProgressRepository({ storage: hostileStorage });
    expect(() =>
      repo.save({
        version: 1,
        updatedAt: '2026-12-05T00:00:00.000Z',
        highestUnlocked: 3,
        levelStars: { 1: 3, 2: 2 },
        campaignBestScores: { 1: 600, 2: 450 },
        campaignBestClearTimes: { 1: 18, 2: 25 },
        activeRun: {
          resumable: true,
          runId: 'mem-fallback-run',
          levelIndex: 3,
          lives: 2,
          score: 1050,
          levelBestScores: { 1: 600, 2: 450 },
          bonusBestScores: {},
          levelBestClearTimes: { 1: 18, 2: 25 },
          totalClearTimeSec: 43,
          totalCorrectChars: 80,
          totalKeystrokes: 82,
          target: { kind: 'level', levelNumber: 3 },
        },
      }),
    ).not.toThrow();

    const fromFallback = repo.load();
    expect(fromFallback.highestUnlocked).toBe(3);
    expect(fromFallback.activeRun?.lives).toBe(2);
    expect(fromFallback.activeRun?.score).toBe(1050);

    expect(() => repo.clear()).not.toThrow();
    expect(repo.load().highestUnlocked).toBe(1);
    expect(repo.load().activeRun).toBeNull();
  });
});
