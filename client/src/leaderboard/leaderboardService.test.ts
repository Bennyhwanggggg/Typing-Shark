import { describe, it, expect, beforeEach } from 'vitest';
import {
  LeaderboardService,
  LocalStorageLeaderboardRepository,
  type LeaderboardEntry,
  type LeaderboardRepository,
  type StorageLike,
} from './index';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('LeaderboardService & LocalStorageLeaderboardRepository', () => {
  let storage: StorageLike;
  let repo: LocalStorageLeaderboardRepository;
  let service: LeaderboardService;

  beforeEach(() => {
    storage = createMemoryStorage();
    repo = new LocalStorageLeaderboardRepository({ storage, maxEntries: 10 });
    service = new LeaderboardService(repo);
  });

  it('upserts intermediate checkpoints of the same runId into a single leaderboard row', async () => {
    // Win Level 1 -> Win Level 2 -> Game Over on Level 3 within a single run ('run-alpha')
    await service.recordRun({
      runId: 'run-alpha',
      score: 320,
      wpm: 52.4,
      accuracy: 0.94,
      maxLevel: 1,
      date: '2026-11-29T00:10:00.000Z',
    });
    await service.recordRun({
      runId: 'run-alpha',
      score: 790,
      wpm: 61.2,
      accuracy: 0.96,
      maxLevel: 2,
      date: '2026-11-29T00:12:00.000Z',
    });
    await service.recordRun({
      runId: 'run-alpha',
      score: 860,
      wpm: 58.0,
      accuracy: 0.93,
      maxLevel: 3,
      date: '2026-11-29T00:14:00.000Z',
    });

    const afterFirstRun = await service.getTopRuns(10);
    expect(afterFirstRun).toHaveLength(1);
    expect(afterFirstRun[0]).toMatchObject({
      runId: 'run-alpha',
      score: 860,
      wpm: 61.2, // preserves best WPM achieved in the run
      accuracy: 0.93,
      maxLevel: 3,
    });

    // Starting a New Run ('run-beta') creates a 2nd distinct leaderboard entry
    await service.recordRun({
      runId: 'run-beta',
      score: 510,
      wpm: 68.5,
      accuracy: 0.98,
      maxLevel: 2,
      date: '2026-11-29T00:20:00.000Z',
    });

    const afterSecondRun = await service.getTopRuns(10);
    expect(afterSecondRun).toHaveLength(2);
    expect(afterSecondRun.map((r) => r.runId)).toEqual(['run-alpha', 'run-beta']);
  });

  it('sorts runs by score descending, caps at maxEntries, and skips zero-score runs', async () => {
    expect(
      await service.recordRun({
        runId: 'zero-run',
        score: 0,
        wpm: 0,
        accuracy: 1,
        maxLevel: 1,
      }),
    ).toBeNull();

    for (let i = 1; i <= 12; i++) {
      await service.recordRun({
        runId: `run-${i}`,
        score: i * 100,
        wpm: 40 + i,
        accuracy: 0.9,
        maxLevel: i,
        date: `2026-11-29T00:${String(i).padStart(2, '0')}:00.000Z`,
      });
    }

    const top10 = await service.getTopRuns(10);
    expect(top10).toHaveLength(10);
    expect(top10[0].score).toBe(1200);
    expect(top10[9].score).toBe(300);

    const top3 = await service.getTopRuns(3);
    expect(top3.map((e) => e.score)).toEqual([1200, 1100, 1000]);
  });

  it('recovers gracefully from corrupt JSON or throwing storage (memory fallback)', async () => {
    storage.setItem('typing_shark_leaderboard_v1', '{not-valid-json');
    expect(await service.getTopRuns(5)).toEqual([]);

    const brokenStorage: StorageLike = {
      getItem: () => {
        throw new Error('Blocked');
      },
      setItem: () => {
        throw new Error('Blocked');
      },
      removeItem: () => {
        throw new Error('Blocked');
      },
    };
    const fallbackService = new LeaderboardService(
      new LocalStorageLeaderboardRepository({ storage: brokenStorage }),
    );
    await fallbackService.recordRun({
      runId: 'mem-1',
      score: 440,
      wpm: 55,
      accuracy: 0.95,
      maxLevel: 2,
    });
    const entries = await fallbackService.getTopRuns(5);
    expect(entries).toHaveLength(1);
    expect(entries[0].runId).toBe('mem-1');
  });

  it('supports swapping in an async remote LeaderboardRepository (Phase 2 Cloudflare D1 seam)', async () => {
    const remoteRows: LeaderboardEntry[] = [];
    const mockCloudflareRepo: LeaderboardRepository = {
      async listTopRuns(limit = 5) {
        return remoteRows.slice(0, limit);
      },
      async recordRun(entry) {
        const row: LeaderboardEntry = {
          runId: entry.runId ?? 'cf-1',
          playerName: entry.playerName ?? 'Diver',
          score: entry.score,
          wpm: entry.wpm,
          accuracy: entry.accuracy,
          maxLevel: entry.maxLevel,
          defeatedBoss: Boolean(entry.defeatedBoss),
          date: entry.date ?? '2026-11-29T00:00:00.000Z',
        };
        remoteRows.push(row);
        return row;
      },
      async clear() {
        remoteRows.length = 0;
      },
    };

    const cfService = new LeaderboardService(mockCloudflareRepo);
    await cfService.recordRun({
      runId: 'cf-run-1',
      playerName: 'SharkSlayer',
      score: 2450,
      wpm: 88.4,
      accuracy: 0.985,
      maxLevel: 14,
    });

    const top = await cfService.getTopRuns(5);
    expect(top).toHaveLength(1);
    expect(top[0].playerName).toBe('SharkSlayer');
    expect(top[0].runId).toBe('cf-run-1');
  });
});
