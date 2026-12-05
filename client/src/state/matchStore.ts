import { create } from 'zustand';

export interface WaveTelemetryPayload {
  waveIndex: number;
  totalWaves: number;
  waveLabel?: string;
  depthMeters: number;
  zoneName?: string;
  threatsCleared: number;
  totalThreats: number;
  descending?: boolean;
}

interface MatchState {
  score: number;
  clearTimeSec: number;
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
  /** Live 4-beat WaveDirector & bathymetric depth telemetry for HUD.tsx. */
  waveIndex: number;
  totalWaves: number;
  waveLabel: string;
  depthMeters: number;
  zoneName: string;
  threatsCleared: number;
  totalThreats: number;
  descending: boolean;

  reset: () => void;
  setStats: (stats: {
    score: number;
    clearTimeSec: number;
    accuracy: number;
    combo: number;
    multiplier: number;
  }) => void;
  setWaveInfo: (info: WaveTelemetryPayload) => void;
  setLives: (n: number) => void;
  setZapper: (pct: number) => void;
  setPaused: (b: boolean) => void;
  end: (winner: boolean) => void;
  setFishProcessed: (n: number) => void;
}

const initialState = {
  score: 0,
  clearTimeSec: 0,
  accuracy: 1,
  lives: 3,
  combo: 0,
  multiplier: 1,
  zapperPct: 0,
  paused: false,
  status: 'idle' as const,
  winner: false,
  fishProcessed: 0,
  waveIndex: 1,
  totalWaves: 4,
  waveLabel: '',
  depthMeters: 0,
  zoneName: '',
  threatsCleared: 0,
  totalThreats: 0,
  descending: false,
};

export const useMatchStore = create<MatchState>((set) => ({
  ...initialState,
  reset: () => set({ ...initialState }),
  setStats: ({ score, clearTimeSec, accuracy, combo, multiplier }) =>
    set({ score, clearTimeSec, accuracy, combo, multiplier }),
  setWaveInfo: ({
    waveIndex,
    totalWaves,
    waveLabel = '',
    depthMeters,
    zoneName = '',
    threatsCleared,
    totalThreats,
    descending = false,
  }) =>
    set({
      waveIndex,
      totalWaves,
      waveLabel,
      depthMeters,
      zoneName,
      threatsCleared,
      totalThreats,
      descending,
    }),
  setLives: (n) => set({ lives: n }),
  setZapper: (pct) => set({ zapperPct: pct }),
  setPaused: (b) => set({ paused: b }),
  end: (winner) => set({ status: 'ended', winner, paused: false }),
  setFishProcessed: (n) => set({ fishProcessed: n }),
}));
