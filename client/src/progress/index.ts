export {
  LEGACY_RUN_STORAGE_KEY,
  PROGRESS_SCHEMA_VERSION,
  PROGRESS_STORAGE_KEY,
  STARS_STORAGE_KEY,
  type PersistedActiveRun,
  type PersistedCampaignProgress,
  type ProgressRepository,
  type ProgressStorageLike,
  type ResumeTarget,
} from './types';
export {
  LocalStorageProgressRepository,
  createDefaultCampaignProgress,
  deriveBonusSeed,
  generateProgressRunId,
  isPristineProgress,
  normalizeCampaignProgress,
  progressRepository,
  resolveBonusContinuationForZone,
  resolvePostLevelResumeTarget,
  sanitizeStarsMap,
} from './localStorageProgressRepository';
