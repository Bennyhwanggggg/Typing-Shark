import { create } from 'zustand';
import {
  LEGACY_RUN_STORAGE_KEY,
  PROGRESS_SCHEMA_VERSION,
  PROGRESS_STORAGE_KEY,
  STARS_STORAGE_KEY,
  generateProgressRunId,
  progressRepository,
  resolveBonusContinuationForZone,
  resolvePostLevelResumeTarget,
  type PersistedCampaignProgress,
  type ResumeTarget,
} from '../progress';

export {
  LEGACY_RUN_STORAGE_KEY,
  PROGRESS_STORAGE_KEY,
  STARS_STORAGE_KEY,
  type ResumeTarget,
};

const MAX_SAFE_SCORE = 1_000_000_000;
const MAX_SAFE_CLEAR_SEC = 359_999.9;

export function generateRunId(): string {
  return generateProgressRunId();
}

/**
 * Backward-compatibly loads persisted campaign progress (`levelStars`,
 * `highestUnlocked`, per-level best scores/times, and optional `activeRun`)
 * without failing on legacy, malformed, or blocked storage.
 */
export function loadPersistedRunMeta(): {
  levelStars: Record<number, 1 | 2 | 3>;
  highestUnlocked: number;
  campaignBestScores: Record<number, number>;
  campaignBestClearTimes: Record<number, number>;
  activeRun: PersistedCampaignProgress['activeRun'];
} {
  const loaded = progressRepository.load();
  return {
    levelStars: loaded.levelStars,
    highestUnlocked: loaded.highestUnlocked,
    campaignBestScores: loaded.campaignBestScores,
    campaignBestClearTimes: loaded.campaignBestClearTimes,
    activeRun: loaded.activeRun,
  };
}

interface RunDataSnapshot {
  runId: string;
  score: number;
  levelBestScores: Record<number, number>;
  bonusBestScores: Record<number, number>;
  levelBestClearTimes: Record<number, number>;
  totalClearTimeSec: number;
  levelStars: Record<number, 1 | 2 | 3>;
  campaignBestScores: Record<number, number>;
  campaignBestClearTimes: Record<number, number>;
  levelIndex: number;
  lives: number;
  canResume: boolean;
  resumeTarget: ResumeTarget;
  highestUnlocked: number;
  totalCorrectChars: number;
  totalKeystrokes: number;
}

export interface RunState extends RunDataSnapshot {
  /** Starts a fresh score run from Level 1 while preserving unlocked levels, stars & all-time bests. */
  startRun: () => void;
  /** Marks a level, bonus stage, or boss stage as the active resumable run point and saves immediately. */
  beginStage: (
    target: ResumeTarget,
    options?: { preserveLives?: boolean },
  ) => void;
  /** Updates remaining lives (1..3) for the active resumable run and saves immediately. */
  setActiveRunLives: (lives: number) => void;
  /** Preserves campaign progress & active run retry state on Game Over (with 3 lives for retry). */
  recordRunLoss: () => void;
  /** Marks the active campaign run as completed after defeating the Final Boss while keeping all unlocks. */
  completeCampaignRun: () => void;
  /** Destructively wipes unlocked levels, stars, best scores & active run back to factory defaults. */
  resetProgress: () => void;
  /** Clears persisted `levelStars` (used by unit/fuzz tests). */
  resetStars: () => void;
  /** Reloads persisted campaign progress and active run state from storage. */
  hydrateFromStorage: () => void;
  recordLevelWin: (
    earned: number,
    clearTimeSec: number,
    correctChars: number,
    keystrokes: number,
    stars?: 1 | 2 | 3,
  ) => void;
  recordBonusScore: (zoneNumber: number, earned: number) => number;
  setLevelIndex: (n: number) => void;
  cumulativeAccuracy: () => number;
}

function buildPersistedProgressFromSnapshot(
  snap: RunDataSnapshot,
): PersistedCampaignProgress {
  return {
    version: PROGRESS_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    highestUnlocked: snap.highestUnlocked,
    levelStars: { ...snap.levelStars },
    campaignBestScores: { ...snap.campaignBestScores },
    campaignBestClearTimes: { ...snap.campaignBestClearTimes },
    activeRun: snap.canResume
      ? {
          resumable: true,
          runId: snap.runId,
          levelIndex: snap.levelIndex,
          lives: snap.lives,
          score: snap.score,
          levelBestScores: { ...snap.levelBestScores },
          bonusBestScores: { ...snap.bonusBestScores },
          levelBestClearTimes: { ...snap.levelBestClearTimes },
          totalClearTimeSec: snap.totalClearTimeSec,
          totalCorrectChars: snap.totalCorrectChars,
          totalKeystrokes: snap.totalKeystrokes,
          target: snap.resumeTarget,
        }
      : null,
  };
}

function snapshotFromPersistedProgress(
  loaded: PersistedCampaignProgress,
): RunDataSnapshot {
  const active = loaded.activeRun;
  if (active && active.resumable) {
    const resolvedLevelIndex =
      active.target.kind === 'level'
        ? active.target.levelNumber
        : active.target.kind === 'boss'
          ? 30
          : active.levelIndex;
    return {
      runId: active.runId,
      score: active.score,
      levelBestScores: { ...active.levelBestScores },
      bonusBestScores: { ...active.bonusBestScores },
      levelBestClearTimes: { ...active.levelBestClearTimes },
      totalClearTimeSec: active.totalClearTimeSec,
      levelStars: { ...loaded.levelStars },
      campaignBestScores: { ...loaded.campaignBestScores },
      campaignBestClearTimes: { ...loaded.campaignBestClearTimes },
      levelIndex: resolvedLevelIndex,
      lives: active.lives,
      canResume: true,
      resumeTarget: active.target,
      highestUnlocked: loaded.highestUnlocked,
      totalCorrectChars: active.totalCorrectChars,
      totalKeystrokes: active.totalKeystrokes,
    };
  }

  return {
    runId: generateRunId(),
    score: 0,
    levelBestScores: {},
    bonusBestScores: {},
    levelBestClearTimes: {},
    totalClearTimeSec: 0,
    levelStars: { ...loaded.levelStars },
    campaignBestScores: { ...loaded.campaignBestScores },
    campaignBestClearTimes: { ...loaded.campaignBestClearTimes },
    levelIndex: 1,
    lives: 3,
    canResume: false,
    resumeTarget: { kind: 'level', levelNumber: 1 },
    highestUnlocked: loaded.highestUnlocked,
    totalCorrectChars: 0,
    totalKeystrokes: 0,
  };
}

function clampLevel(n: number): number {
  return Number.isFinite(n) ? Math.min(30, Math.max(1, Math.round(n))) : 1;
}

function clampLives(n: number): number {
  return Number.isFinite(n) ? Math.min(3, Math.max(1, Math.round(n))) : 3;
}

function sanitizeTarget(target: ResumeTarget): ResumeTarget {
  if (target.kind === 'boss') {
    return { kind: 'boss' };
  }
  if (target.kind === 'bonus') {
    const z = (
      Number.isFinite(target.zoneNumber)
        ? Math.min(6, Math.max(1, Math.round(target.zoneNumber)))
        : 1
    ) as 1 | 2 | 3 | 4 | 5 | 6;
    return {
      kind: 'bonus',
      zoneNumber: z,
      continuation: resolveBonusContinuationForZone(z),
    };
  }
  return {
    kind: 'level',
    levelNumber: clampLevel(target.levelNumber),
  };
}

const initialSnapshot = snapshotFromPersistedProgress(progressRepository.load());

export const useRunStore = create<RunState>((set, get) => ({
  ...initialSnapshot,

  startRun: () =>
    set((state) => {
      const next: RunDataSnapshot = {
        runId: generateRunId(),
        score: 0,
        levelBestScores: {},
        bonusBestScores: {},
        levelBestClearTimes: {},
        totalClearTimeSec: 0,
        levelStars: { ...state.levelStars },
        campaignBestScores: { ...state.campaignBestScores },
        campaignBestClearTimes: { ...state.campaignBestClearTimes },
        levelIndex: 1,
        lives: 3,
        canResume: false,
        resumeTarget: { kind: 'level', levelNumber: 1 },
        highestUnlocked: state.highestUnlocked,
        totalCorrectChars: 0,
        totalKeystrokes: 0,
      };
      progressRepository.save(buildPersistedProgressFromSnapshot(next));
      return next;
    }),

  beginStage: (target: ResumeTarget, options?: { preserveLives?: boolean }) =>
    set((state) => {
      const safeTarget = sanitizeTarget(target);
      const nextLevelIndex =
        safeTarget.kind === 'level'
          ? safeTarget.levelNumber
          : safeTarget.kind === 'boss'
            ? 30
            : state.levelIndex;
      const nextHighest =
        safeTarget.kind === 'level'
          ? Math.min(30, Math.max(state.highestUnlocked, safeTarget.levelNumber))
          : safeTarget.kind === 'boss'
            ? 30
            : state.highestUnlocked;
      const nextLives = options?.preserveLives ? clampLives(state.lives) : 3;

      const next: RunDataSnapshot = {
        runId: state.runId,
        score: state.score,
        levelBestScores: state.levelBestScores,
        bonusBestScores: state.bonusBestScores,
        levelBestClearTimes: state.levelBestClearTimes,
        totalClearTimeSec: state.totalClearTimeSec,
        levelStars: state.levelStars,
        campaignBestScores: state.campaignBestScores,
        campaignBestClearTimes: state.campaignBestClearTimes,
        levelIndex: nextLevelIndex,
        lives: nextLives,
        canResume: true,
        resumeTarget: safeTarget,
        highestUnlocked: nextHighest,
        totalCorrectChars: state.totalCorrectChars,
        totalKeystrokes: state.totalKeystrokes,
      };
      progressRepository.save(buildPersistedProgressFromSnapshot(next));
      return {
        levelIndex: next.levelIndex,
        lives: next.lives,
        canResume: true,
        resumeTarget: next.resumeTarget,
        highestUnlocked: next.highestUnlocked,
      };
    }),

  setActiveRunLives: (lives: number) =>
    set((state) => {
      if (!Number.isFinite(lives) || lives <= 0) {
        return state;
      }
      const clamped = clampLives(lives);
      if (state.lives === clamped) {
        return state;
      }
      const next: RunDataSnapshot = {
        runId: state.runId,
        score: state.score,
        levelBestScores: state.levelBestScores,
        bonusBestScores: state.bonusBestScores,
        levelBestClearTimes: state.levelBestClearTimes,
        totalClearTimeSec: state.totalClearTimeSec,
        levelStars: state.levelStars,
        campaignBestScores: state.campaignBestScores,
        campaignBestClearTimes: state.campaignBestClearTimes,
        levelIndex: state.levelIndex,
        lives: clamped,
        canResume: state.canResume,
        resumeTarget: state.resumeTarget,
        highestUnlocked: state.highestUnlocked,
        totalCorrectChars: state.totalCorrectChars,
        totalKeystrokes: state.totalKeystrokes,
      };
      if (state.canResume) {
        progressRepository.save(buildPersistedProgressFromSnapshot(next));
      }
      return { lives: clamped };
    }),

  recordRunLoss: () =>
    set((state) => {
      const next: RunDataSnapshot = {
        runId: state.runId,
        score: state.score,
        levelBestScores: state.levelBestScores,
        bonusBestScores: state.bonusBestScores,
        levelBestClearTimes: state.levelBestClearTimes,
        totalClearTimeSec: state.totalClearTimeSec,
        levelStars: state.levelStars,
        campaignBestScores: state.campaignBestScores,
        campaignBestClearTimes: state.campaignBestClearTimes,
        levelIndex: state.levelIndex,
        lives: 3,
        canResume: state.canResume,
        resumeTarget: state.resumeTarget,
        highestUnlocked: state.highestUnlocked,
        totalCorrectChars: state.totalCorrectChars,
        totalKeystrokes: state.totalKeystrokes,
      };
      progressRepository.save(buildPersistedProgressFromSnapshot(next));
      return { lives: 3 };
    }),

  completeCampaignRun: () =>
    set((state) => {
      const next: RunDataSnapshot = {
        runId: state.runId,
        score: state.score,
        levelBestScores: state.levelBestScores,
        bonusBestScores: state.bonusBestScores,
        levelBestClearTimes: state.levelBestClearTimes,
        totalClearTimeSec: state.totalClearTimeSec,
        levelStars: state.levelStars,
        campaignBestScores: state.campaignBestScores,
        campaignBestClearTimes: state.campaignBestClearTimes,
        levelIndex: 30,
        lives: 3,
        canResume: false,
        resumeTarget: { kind: 'level', levelNumber: 1 },
        highestUnlocked: 30,
        totalCorrectChars: state.totalCorrectChars,
        totalKeystrokes: state.totalKeystrokes,
      };
      progressRepository.save(buildPersistedProgressFromSnapshot(next));
      return {
        levelIndex: 30,
        lives: 3,
        canResume: false,
        resumeTarget: next.resumeTarget,
        highestUnlocked: 30,
      };
    }),

  resetProgress: () => {
    progressRepository.clear();
    set({
      runId: generateRunId(),
      score: 0,
      levelBestScores: {},
      bonusBestScores: {},
      levelBestClearTimes: {},
      totalClearTimeSec: 0,
      levelStars: {},
      campaignBestScores: {},
      campaignBestClearTimes: {},
      levelIndex: 1,
      lives: 3,
      canResume: false,
      resumeTarget: { kind: 'level', levelNumber: 1 },
      highestUnlocked: 1,
      totalCorrectChars: 0,
      totalKeystrokes: 0,
    });
  },

  resetStars: () =>
    set((state) => {
      const next: RunDataSnapshot = {
        runId: state.runId,
        score: state.score,
        levelBestScores: state.levelBestScores,
        bonusBestScores: state.bonusBestScores,
        levelBestClearTimes: state.levelBestClearTimes,
        totalClearTimeSec: state.totalClearTimeSec,
        levelStars: {},
        campaignBestScores: state.campaignBestScores,
        campaignBestClearTimes: state.campaignBestClearTimes,
        levelIndex: state.levelIndex,
        lives: state.lives,
        canResume: state.canResume,
        resumeTarget: state.resumeTarget,
        highestUnlocked: state.highestUnlocked,
        totalCorrectChars: state.totalCorrectChars,
        totalKeystrokes: state.totalKeystrokes,
      };
      progressRepository.save(buildPersistedProgressFromSnapshot(next));
      return { levelStars: {} };
    }),

  hydrateFromStorage: () => {
    const loaded = progressRepository.load();
    set(snapshotFromPersistedProgress(loaded));
  },

  recordLevelWin: (
    earned: number,
    clearTimeSec: number,
    correctChars: number,
    keystrokes: number,
    stars: 1 | 2 | 3 = 1,
  ) =>
    set((state) => {
      const safeEarned = Number.isFinite(earned)
        ? Math.min(MAX_SAFE_SCORE, Math.max(0, Math.round(earned)))
        : 0;
      const prevBest = state.levelBestScores[state.levelIndex] ?? 0;
      const nextBest = Math.max(prevBest, safeEarned);
      const scoreDelta = nextBest - prevBest;
      const nextLevelBestScores: Record<number, number> = {
        ...state.levelBestScores,
        [state.levelIndex]: nextBest,
      };
      const nextCampaignBestScores: Record<number, number> = {
        ...state.campaignBestScores,
        [state.levelIndex]: Math.max(
          state.campaignBestScores[state.levelIndex] ?? 0,
          nextBest,
        ),
      };

      const safeClearSec = Number.isFinite(clearTimeSec)
        ? Math.min(MAX_SAFE_CLEAR_SEC, Math.max(0, clearTimeSec))
        : 0;
      const prevClearTime = state.levelBestClearTimes[state.levelIndex];
      const nextBestClearTime =
        prevClearTime === undefined
          ? safeClearSec
          : Math.min(prevClearTime, safeClearSec);
      const nextLevelBestClearTimes: Record<number, number> = {
        ...state.levelBestClearTimes,
        [state.levelIndex]: nextBestClearTime,
      };
      const prevCampaignClear = state.campaignBestClearTimes[state.levelIndex];
      const nextCampaignBestClearTimes: Record<number, number> = {
        ...state.campaignBestClearTimes,
        [state.levelIndex]:
          prevCampaignClear === undefined
            ? nextBestClearTime
            : Math.min(prevCampaignClear, nextBestClearTime),
      };
      const totalClearTimeSec = Object.values(nextLevelBestClearTimes).reduce(
        (sum, t) => sum + t,
        0,
      );

      const safeStarsInput = Number.isFinite(stars) ? Math.round(stars) : 1;
      const clampedStars = Math.min(3, Math.max(1, safeStarsInput)) as 1 | 2 | 3;
      const prevStars = state.levelStars[state.levelIndex] ?? 0;
      const nextStars = Math.max(prevStars, clampedStars) as 1 | 2 | 3;
      const nextLevelStars: Record<number, 1 | 2 | 3> = {
        ...state.levelStars,
        [state.levelIndex]: nextStars,
      };

      const safeKeystrokes = Number.isFinite(keystrokes)
        ? Math.min(MAX_SAFE_SCORE, Math.max(0, Math.round(keystrokes)))
        : 0;
      const safeCorrect = Math.min(
        safeKeystrokes,
        Number.isFinite(correctChars)
          ? Math.min(MAX_SAFE_SCORE, Math.max(0, Math.round(correctChars)))
          : 0,
      );

      const nextHighestUnlocked = Math.min(
        30,
        Math.max(state.highestUnlocked, state.levelIndex + 1),
      );

      const nextResumeTarget: ResumeTarget = resolvePostLevelResumeTarget(
        state.levelIndex,
      );

      const nextScore = Math.min(MAX_SAFE_SCORE, state.score + scoreDelta);
      const nextTotalCorrect = Math.min(
        MAX_SAFE_SCORE,
        state.totalCorrectChars + safeCorrect,
      );
      const nextTotalKeys = Math.min(
        MAX_SAFE_SCORE,
        state.totalKeystrokes + safeKeystrokes,
      );

      const nextSnapshot: RunDataSnapshot = {
        runId: state.runId,
        score: nextScore,
        levelBestScores: nextLevelBestScores,
        bonusBestScores: state.bonusBestScores,
        levelBestClearTimes: nextLevelBestClearTimes,
        totalClearTimeSec,
        levelStars: nextLevelStars,
        campaignBestScores: nextCampaignBestScores,
        campaignBestClearTimes: nextCampaignBestClearTimes,
        levelIndex: state.levelIndex,
        lives: 3,
        canResume: true,
        resumeTarget: nextResumeTarget,
        highestUnlocked: nextHighestUnlocked,
        totalCorrectChars: nextTotalCorrect,
        totalKeystrokes: nextTotalKeys,
      };
      progressRepository.save(buildPersistedProgressFromSnapshot(nextSnapshot));

      return {
        score: nextScore,
        levelBestScores: nextLevelBestScores,
        campaignBestScores: nextCampaignBestScores,
        levelBestClearTimes: nextLevelBestClearTimes,
        campaignBestClearTimes: nextCampaignBestClearTimes,
        totalClearTimeSec,
        levelStars: nextLevelStars,
        lives: 3,
        canResume: true,
        resumeTarget: nextResumeTarget,
        totalCorrectChars: nextTotalCorrect,
        totalKeystrokes: nextTotalKeys,
        highestUnlocked: nextHighestUnlocked,
      };
    }),

  setLevelIndex: (n: number) =>
    set((state) => {
      const clamped = clampLevel(n);
      const nextTarget: ResumeTarget =
        state.canResume && state.resumeTarget.kind === 'level'
          ? { kind: 'level', levelNumber: clamped }
          : state.resumeTarget;
      const next: RunDataSnapshot = {
        runId: state.runId,
        score: state.score,
        levelBestScores: state.levelBestScores,
        bonusBestScores: state.bonusBestScores,
        levelBestClearTimes: state.levelBestClearTimes,
        totalClearTimeSec: state.totalClearTimeSec,
        levelStars: state.levelStars,
        campaignBestScores: state.campaignBestScores,
        campaignBestClearTimes: state.campaignBestClearTimes,
        levelIndex: clamped,
        lives: state.lives,
        canResume: state.canResume,
        resumeTarget: nextTarget,
        highestUnlocked: state.highestUnlocked,
        totalCorrectChars: state.totalCorrectChars,
        totalKeystrokes: state.totalKeystrokes,
      };
      if (state.canResume) {
        progressRepository.save(buildPersistedProgressFromSnapshot(next));
      }
      return { levelIndex: clamped, resumeTarget: nextTarget };
    }),

  recordBonusScore: (zoneNumber: number, earned: number) => {
    const safeZone = (
      Number.isFinite(zoneNumber)
        ? Math.max(1, Math.min(6, Math.round(zoneNumber)))
        : 1
    ) as 1 | 2 | 3 | 4 | 5 | 6;
    const safeEarned = Number.isFinite(earned)
      ? Math.min(MAX_SAFE_SCORE, Math.max(0, Math.round(earned)))
      : 0;
    let delta = 0;
    set((state) => {
      const prevBest = state.bonusBestScores[safeZone] ?? 0;
      const nextBest = Math.max(prevBest, safeEarned);
      delta = nextBest - prevBest;
      const nextScore = Math.min(MAX_SAFE_SCORE, state.score + delta);
      const nextBonusBestScores: Record<number, number> = {
        ...state.bonusBestScores,
        [safeZone]: nextBest,
      };
      const continuation = resolveBonusContinuationForZone(safeZone);
      const nextResumeTarget: ResumeTarget =
        continuation.kind === 'final_boss'
          ? { kind: 'boss' }
          : { kind: 'level', levelNumber: continuation.levelNumber };
      const nextHighest =
        continuation.kind === 'next_level'
          ? Math.min(30, Math.max(state.highestUnlocked, continuation.levelNumber))
          : 30;

      const nextSnapshot: RunDataSnapshot = {
        runId: state.runId,
        score: nextScore,
        levelBestScores: state.levelBestScores,
        bonusBestScores: nextBonusBestScores,
        levelBestClearTimes: state.levelBestClearTimes,
        totalClearTimeSec: state.totalClearTimeSec,
        levelStars: state.levelStars,
        campaignBestScores: state.campaignBestScores,
        campaignBestClearTimes: state.campaignBestClearTimes,
        levelIndex: state.levelIndex,
        lives: 3,
        canResume: true,
        resumeTarget: nextResumeTarget,
        highestUnlocked: nextHighest,
        totalCorrectChars: state.totalCorrectChars,
        totalKeystrokes: state.totalKeystrokes,
      };
      progressRepository.save(buildPersistedProgressFromSnapshot(nextSnapshot));

      return {
        score: nextScore,
        bonusBestScores: nextBonusBestScores,
        lives: 3,
        canResume: true,
        resumeTarget: nextResumeTarget,
        highestUnlocked: nextHighest,
      };
    });
    return delta;
  },

  cumulativeAccuracy: () => {
    const { totalCorrectChars, totalKeystrokes } = get();
    if (!Number.isFinite(totalKeystrokes) || totalKeystrokes <= 0) return 1;
    const ratio = totalCorrectChars / totalKeystrokes;
    return Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 1;
  },
}));

if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __runStore?: typeof useRunStore }).__runStore = useRunStore;
}
