export interface LeaderboardEntry {
  /**
   * Stable client-generated run ID. Used to upsert intermediate checkpoints of
   * the same campaign run locally and via `ON CONFLICT(run_id) DO UPDATE` in
   * the planned Phase 2 Cloudflare Workers + D1 global leaderboard.
   */
  runId: string;
  /** Optional player display name (defaults to 'Diver' locally; used by global D1 leaderboard). */
  playerName?: string;
  /** Cumulative run score (best per-level sum, immune to level-replay farming). */
  score: number;
  /**
   * Cumulative clear time in seconds across the run (`undefined` only when
   * loading pre-existing legacy `localStorage` rows saved prior to Clear Time).
   */
  clearTimeSec?: number;
  /** Run precision / accuracy in [0, 1]. */
  accuracy: number;
  /** Highest Adventure level reached in the run (1..30). */
  maxLevel: number;
  /** True when the run also defeated the Level 30 Megalodon boss. */
  defeatedBoss?: boolean;
  /** ISO-8601 UTC timestamp when the entry was recorded/updated. */
  date: string;
}

export interface NewLeaderboardEntry {
  runId?: string;
  playerName?: string;
  score: number;
  clearTimeSec?: number;
  accuracy: number;
  maxLevel: number;
  defeatedBoss?: boolean;
  date?: string;
}

/**
 * Async repository contract for high-score leaderboard persistence.
 *
 * Phase 1 (current): `LocalStorageLeaderboardRepository` persists top local runs
 * in `window.localStorage` for the 100% static GitHub Pages build, upserting by
 * `runId` so one campaign run occupies at most one row.
 *
 * Phase 2 (planned): a `CloudflareLeaderboardRepository` can implement this
 * exact interface against Cloudflare Workers + D1 (`GET/POST /api/leaderboard`
 * over CORS from GitHub Pages with `ON CONFLICT(run_id) DO UPDATE`), paired with
 * Cloudflare Durable Objects for real-time multiplayer typing race rooms.
 */
export interface LeaderboardRepository {
  listTopRuns(limit?: number): Promise<LeaderboardEntry[]>;
  recordRun(entry: NewLeaderboardEntry): Promise<LeaderboardEntry>;
  clear(): Promise<void>;
}
