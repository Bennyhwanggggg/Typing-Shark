import { create } from 'zustand';

export function generateRunId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const rand = Math.random().toString(36).slice(2, 10);
  return `run-${Date.now()}-${rand}`;
}

export interface RunState {
  runId: string;                         // unique ID per run for leaderboard upsert
  score: number;                         // sum of best per-level scores in this run
  levelBestScores: Record<number, number>; // guards against replay score inflation
  levelIndex: number;                    // 1..30, current level number
  highestUnlocked: number;               // highest level the user can play (= max won + 1)
  bestWpm: number;
  totalCorrectChars: number;
  totalKeystrokes: number;

  startRun: () => void;                  // resets all and mints a fresh runId
  recordLevelWin: (earned: number, wpm: number, correctChars: number, keystrokes: number) => void;
  setLevelIndex: (n: number) => void;
  cumulativeAccuracy: () => number;
}

function createInitialRunData() {
  return {
    runId: generateRunId(),
    score: 0,
    levelBestScores: {} as Record<number, number>,
    levelIndex: 1,
    highestUnlocked: 1,
    bestWpm: 0,
    totalCorrectChars: 0,
    totalKeystrokes: 0,
  };
}

export const useRunStore = create<RunState>((set, get) => ({
  ...createInitialRunData(),

  startRun: () => set(createInitialRunData()),

  recordLevelWin: (earned: number, wpm: number, correctChars: number, keystrokes: number) =>
    set((state) => {
      const prevBest = state.levelBestScores[state.levelIndex] ?? 0;
      const nextBest = Math.max(prevBest, earned);
      const scoreDelta = nextBest - prevBest;
      return {
        score: state.score + scoreDelta,
        levelBestScores: {
          ...state.levelBestScores,
          [state.levelIndex]: nextBest,
        },
        bestWpm: Math.max(state.bestWpm, wpm),
        totalCorrectChars: state.totalCorrectChars + correctChars,
        totalKeystrokes: state.totalKeystrokes + keystrokes,
        highestUnlocked: Math.min(30, Math.max(state.highestUnlocked, state.levelIndex + 1)),
      };
    }),

  setLevelIndex: (n: number) => set({ levelIndex: n }),

  cumulativeAccuracy: () => {
    const { totalCorrectChars, totalKeystrokes } = get();
    if (totalKeystrokes === 0) return 1;
    return totalCorrectChars / totalKeystrokes;
  },
}));

if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __runStore?: typeof useRunStore }).__runStore = useRunStore;
}
