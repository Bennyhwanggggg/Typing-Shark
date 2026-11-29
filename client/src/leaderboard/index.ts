export type {
  LeaderboardEntry,
  LeaderboardRepository,
  NewLeaderboardEntry,
} from './types';

export {
  DEFAULT_MAX_STORED_RUNS,
  LEADERBOARD_STORAGE_KEY,
  LocalStorageLeaderboardRepository,
  compareLeaderboardEntries,
  createRunId,
} from './localStorageLeaderboardRepository';
export type { StorageLike } from './localStorageLeaderboardRepository';

export { LeaderboardService, leaderboardService } from './leaderboardService';
