import { create } from 'zustand';

export const STARS_STORAGE_KEY = 'typing_shark_stars_v1';
export const LEGACY_RUN_STORAGE_KEY = 'typing_shark_run_v1';

const MAX_SAFE_SCORE = 1_000_000_000;
const MAX_SAFE_CLEAR_SEC = 359_999.9;

function resolveRunStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage;
    }
  } catch {
    // Blocked storage (e.g. SecurityError in sandboxed/private contexts) falls back to memory.
  }
  return null;
}

export function generateRunId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const rand = Math.random().toString(36).slice(2, 10);
  return `run-${Date.now()}-${rand}`;
}

function sanitizeStarsMap(raw: unknown): Record<number, 1 | 2 | 3> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const out: Record<number, 1 | 2 | 3> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d+$/.test(k)) continue;
    const lv = Number(k);
    const num = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : Number.NaN;
    if (Number.isInteger(lv) && lv >= 1 && lv <= 30 && num >= 1 && num <= 3) {
      out[lv] = Math.max(out[lv] ?? 0, num) as 1 | 2 | 3;
    }
  }
  return out;
}

/**
 * Backward-compatibly loads persisted `levelStars` (and optional `highestUnlocked`
 * from `typing_shark_run_v1` if present, ignoring obsolete legacy fields such as `bestWpm`)
 * without failing on legacy, malformed, or blocked storage.
 */
export function loadPersistedRunMeta(): {
  levelStars: Record<number, 1 | 2 | 3>;
  highestUnlocked: number;
} {
  let stars: Record<number, 1 | 2 | 3> = {};
  let highestUnlocked = 1;

  const storage = resolveRunStorage();
  if (!storage) {
    return { levelStars: stars, highestUnlocked };
  }

  try {
    const legacyRaw = storage.getItem(LEGACY_RUN_STORAGE_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as {
        state?: { levelStars?: unknown; highestUnlocked?: unknown };
        levelStars?: unknown;
        highestUnlocked?: unknown;
      };
      const container =
        parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? parsed.state && typeof parsed.state === 'object' && !Array.isArray(parsed.state)
            ? parsed.state
            : parsed
          : null;
      if (container) {
        stars = { ...stars, ...sanitizeStarsMap(container.levelStars) };
        const hu = Number(container.highestUnlocked);
        if (Number.isInteger(hu) && hu >= 1 && hu <= 30) {
          highestUnlocked = hu;
        }
      }
    }
  } catch {
    // Ignore malformed legacy storage payloads
  }

  try {
    const starsRaw = storage.getItem(STARS_STORAGE_KEY);
    if (starsRaw) {
      const parsed = JSON.parse(starsRaw) as { levelStars?: unknown } | Record<string, unknown>;
      const source =
        parsed && typeof parsed === 'object' && !Array.isArray(parsed) && 'levelStars' in parsed
          ? (parsed as { levelStars?: unknown }).levelStars
          : parsed;
      const loaded = sanitizeStarsMap(source);
      for (const [k, v] of Object.entries(loaded)) {
        const lv = Number(k);
        const prev = stars[lv] ?? 0;
        stars[lv] = Math.max(prev, v) as 1 | 2 | 3;
      }
    }
  } catch {
    // Ignore malformed stars payloads
  }

  return { levelStars: stars, highestUnlocked };
}

function savePersistedStars(levelStars: Record<number, 1 | 2 | 3>): void {
  const storage = resolveRunStorage();
  if (!storage) return;
  try {
    storage.setItem(STARS_STORAGE_KEY, JSON.stringify(levelStars));
  } catch {
    // Ignore quota/security storage errors
  }
}

export interface RunState {
  runId: string;                              // unique ID per run for leaderboard upsert
  score: number;                              // sum of best per-level + bonus scores in this run
  levelBestScores: Record<number, number>;    // guards against replay score inflation
  bonusBestScores: Record<number, number>;    // best Clam & Pearl Bonus score per depth zone (1..6)
  levelBestClearTimes: Record<number, number>; // best clear time (sec) per cleared level in this run
  totalClearTimeSec: number;                  // sum of best per-level clear times in this run
  levelStars: Record<number, 1 | 2 | 3>;      // persistent best 1–3 star mastery per level
  levelIndex: number;                         // 1..30, current level number
  highestUnlocked: number;                    // highest level the user can play (= max won + 1)
  totalCorrectChars: number;
  totalKeystrokes: number;

  startRun: () => void;                       // resets run stats & mints fresh runId (keeps levelStars)
  resetStars: () => void;                     // clears persisted levelStars (used by tests)
  hydrateFromStorage: () => void;             // safely reloads persisted levelStars & highestUnlocked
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

function createInitialRunData(
  preserveStars?: Record<number, 1 | 2 | 3>,
  initialHighestUnlocked = 1,
) {
  return {
    runId: generateRunId(),
    score: 0,
    levelBestScores: {} as Record<number, number>,
    bonusBestScores: {} as Record<number, number>,
    levelBestClearTimes: {} as Record<number, number>,
    totalClearTimeSec: 0,
    levelStars: preserveStars ? { ...preserveStars } : ({} as Record<number, 1 | 2 | 3>),
    levelIndex: 1,
    highestUnlocked: initialHighestUnlocked,
    totalCorrectChars: 0,
    totalKeystrokes: 0,
  };
}

const bootMeta = loadPersistedRunMeta();

export const useRunStore = create<RunState>((set, get) => ({
  ...createInitialRunData(bootMeta.levelStars, bootMeta.highestUnlocked),

  startRun: () =>
    set((state) => createInitialRunData(state.levelStars, 1)),

  resetStars: () => {
    const storage = resolveRunStorage();
    if (storage) {
      try {
        storage.removeItem(STARS_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    set({ levelStars: {} });
  },

  hydrateFromStorage: () => {
    const meta = loadPersistedRunMeta();
    set({
      levelStars: { ...meta.levelStars },
      highestUnlocked: meta.highestUnlocked,
    });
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

      const safeClearSec = Number.isFinite(clearTimeSec)
        ? Math.min(MAX_SAFE_CLEAR_SEC, Math.max(0, clearTimeSec))
        : 0;
      const prevClearTime = state.levelBestClearTimes[state.levelIndex];
      const nextBestClearTime =
        prevClearTime === undefined ? safeClearSec : Math.min(prevClearTime, safeClearSec);
      const nextLevelBestClearTimes: Record<number, number> = {
        ...state.levelBestClearTimes,
        [state.levelIndex]: nextBestClearTime,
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
      savePersistedStars(nextLevelStars);

      const safeKeystrokes = Number.isFinite(keystrokes)
        ? Math.min(MAX_SAFE_SCORE, Math.max(0, Math.round(keystrokes)))
        : 0;
      const safeCorrect = Math.min(
        safeKeystrokes,
        Number.isFinite(correctChars)
          ? Math.min(MAX_SAFE_SCORE, Math.max(0, Math.round(correctChars)))
          : 0,
      );

      return {
        score: Math.min(MAX_SAFE_SCORE, state.score + scoreDelta),
        levelBestScores: {
          ...state.levelBestScores,
          [state.levelIndex]: nextBest,
        },
        levelBestClearTimes: nextLevelBestClearTimes,
        totalClearTimeSec,
        levelStars: nextLevelStars,
        totalCorrectChars: state.totalCorrectChars + safeCorrect,
        totalKeystrokes: state.totalKeystrokes + safeKeystrokes,
        highestUnlocked: Math.min(30, Math.max(state.highestUnlocked, state.levelIndex + 1)),
      };
    }),

  setLevelIndex: (n: number) =>
    set({
      levelIndex: Number.isFinite(n) ? Math.min(30, Math.max(1, Math.round(n))) : 1,
    }),

  recordBonusScore: (zoneNumber: number, earned: number) => {
    const safeZone = Number.isFinite(zoneNumber)
      ? Math.max(1, Math.min(6, Math.round(zoneNumber)))
      : 1;
    const safeEarned = Number.isFinite(earned)
      ? Math.min(MAX_SAFE_SCORE, Math.max(0, Math.round(earned)))
      : 0;
    let delta = 0;
    set((state) => {
      const prevBest = state.bonusBestScores[safeZone] ?? 0;
      const nextBest = Math.max(prevBest, safeEarned);
      delta = nextBest - prevBest;
      return {
        score: Math.min(MAX_SAFE_SCORE, state.score + delta),
        bonusBestScores: {
          ...state.bonusBestScores,
          [safeZone]: nextBest,
        },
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
