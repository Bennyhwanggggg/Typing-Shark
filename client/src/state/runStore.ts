import { create } from 'zustand';

interface RunState {
  score: number;               // cumulative across levels
  levelIndex: number;          // 1..30, current level number
  highestUnlocked: number;     // highest level the user can play (= max won + 1)
  bestWpm: number;
  totalCorrectChars: number;
  totalKeystrokes: number;

  startRun: () => void;        // resets all
  recordLevelWin: (earned: number, wpm: number, correctChars: number, keystrokes: number) => void;
  setLevelIndex: (n: number) => void;
  cumulativeAccuracy: () => number;
}

const initialRunState = {
  score: 0,
  levelIndex: 1,
  highestUnlocked: 1,
  bestWpm: 0,
  totalCorrectChars: 0,
  totalKeystrokes: 0,
};

export const useRunStore = create<RunState>((set, get) => ({
  ...initialRunState,

  startRun: () => set({ ...initialRunState }),

  recordLevelWin: (earned: number, wpm: number, correctChars: number, keystrokes: number) =>
    set((state) => ({
      score: state.score + earned,
      bestWpm: Math.max(state.bestWpm, wpm),
      totalCorrectChars: state.totalCorrectChars + correctChars,
      totalKeystrokes: state.totalKeystrokes + keystrokes,
      highestUnlocked: Math.min(30, Math.max(state.highestUnlocked, state.levelIndex + 1)),
    })),

  setLevelIndex: (n: number) => set({ levelIndex: n }),

  cumulativeAccuracy: () => {
    const { totalCorrectChars, totalKeystrokes } = get();
    if (totalKeystrokes === 0) return 1;
    return totalCorrectChars / totalKeystrokes;
  },
}));
