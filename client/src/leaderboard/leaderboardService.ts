import {
  LocalStorageLeaderboardRepository,
  createRunId,
} from './localStorageLeaderboardRepository';
import type {
  LeaderboardEntry,
  LeaderboardRepository,
  NewLeaderboardEntry,
} from './types';

/**
 * High-score leaderboard facade decoupled from storage transport via
 * `LeaderboardRepository`.
 *
 * Uses `LocalStorageLeaderboardRepository` by default in the static build and
 * accepts any async `LeaderboardRepository` (e.g. a future Cloudflare Workers +
 * D1 REST client over CORS).
 */
export class LeaderboardService {
  private readonly repository: LeaderboardRepository;

  constructor(
    repository: LeaderboardRepository = new LocalStorageLeaderboardRepository(),
  ) {
    this.repository = repository;
  }

  async getTopRuns(limit = 5): Promise<LeaderboardEntry[]> {
    return this.repository.listTopRuns(limit);
  }

  async recordRun(entry: NewLeaderboardEntry): Promise<LeaderboardEntry | null> {
    if (!Number.isFinite(entry.score) || entry.score <= 0) {
      return null;
    }
    return this.repository.recordRun(entry);
  }

  async clear(): Promise<void> {
    await this.repository.clear();
  }
}

export const leaderboardService = new LeaderboardService();
export { createRunId };
