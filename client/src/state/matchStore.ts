import { create } from 'zustand';

interface MatchState {
  score: number;
  wpm: number;
  accuracy: number;
  lives: number;
  combo: number;
  multiplier: number;
  zapperPct: number;
  paused: boolean;
  status: 'idle' | 'playing' | 'ended';
  winner: boolean;
  /** Counts ONLY enemies whose word was fully and correctly typed. */
  fishProcessed: number;

  reset: () => void;
  setStats: (stats: {
    score: number;
    wpm: number;
    accuracy: number;
    combo: number;
    multiplier: number;
  }) => void;
  setLives: (n: number) => void;
  setZapper: (pct: number) => void;
  setPaused: (b: boolean) => void;
  end: (winner: boolean) => void;
  setFishProcessed: (n: number) => void;
}

const initialState = {
  score: 0,
  wpm: 0,
  accuracy: 1,
  lives: 3,
  combo: 0,
  multiplier: 1,
  zapperPct: 0,
  paused: false,
  status: 'idle' as const,
  winner: false,
  fishProcessed: 0,
};

export const useMatchStore = create<MatchState>((set) => ({
  ...initialState,
  reset: () => set({ ...initialState }),
  setStats: ({ score, wpm, accuracy, combo, multiplier }) =>
    set({ score, wpm, accuracy, combo, multiplier }),
  setLives: (n) => set({ lives: n }),
  setZapper: (pct) => set({ zapperPct: pct }),
  setPaused: (b) => set({ paused: b }),
  end: (winner) => set({ status: 'ended', winner }),
  setFishProcessed: (n) => set({ fishProcessed: n }),
}));
