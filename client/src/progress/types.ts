import type { BonusContinuation } from '../types/dto';

export const PROGRESS_STORAGE_KEY = 'typing_shark_progress_v1';
export const STARS_STORAGE_KEY = 'typing_shark_stars_v1';
export const LEGACY_RUN_STORAGE_KEY = 'typing_shark_run_v1';
export const PROGRESS_SCHEMA_VERSION = 1 as const;

export interface ProgressStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type ResumeTarget =
  | { kind: 'level'; levelNumber: number }
  | {
      kind: 'bonus';
      zoneNumber: 1 | 2 | 3 | 4 | 5 | 6;
      continuation: BonusContinuation;
      seed?: number;
    }
  | { kind: 'boss' };

export interface PersistedActiveRun {
  resumable: boolean;
  runId: string;
  levelIndex: number;
  lives: number;
  score: number;
  levelBestScores: Record<number, number>;
  bonusBestScores: Record<number, number>;
  levelBestClearTimes: Record<number, number>;
  totalClearTimeSec: number;
  totalCorrectChars: number;
  totalKeystrokes: number;
  target: ResumeTarget;
}

export interface PersistedCampaignProgress {
  version: typeof PROGRESS_SCHEMA_VERSION;
  updatedAt: string;
  highestUnlocked: number;
  levelStars: Record<number, 1 | 2 | 3>;
  campaignBestScores: Record<number, number>;
  campaignBestClearTimes: Record<number, number>;
  activeRun: PersistedActiveRun | null;
}

export interface ProgressRepository {
  load(): PersistedCampaignProgress;
  save(progress: PersistedCampaignProgress): PersistedCampaignProgress;
  clear(): void;
}
