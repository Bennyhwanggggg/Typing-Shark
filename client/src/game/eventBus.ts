import type { BonusStageSummary, StageMasteryBreakdown } from '../types/dto';

export type AudioSfxName =
  | 'key_match'
  | 'key_miss'
  | 'backspace'
  | 'word_zap'
  | 'armor_break'
  | 'zapper_discharge'
  | 'school_cleared'
  | 'jellyfish_zap'
  | 'clam_open'
  | 'pearl_found'
  | 'diver_wounded'
  | 'diver_hit'
  | 'dive_deeper'
  | 'wave_descent'
  | 'boss_intro'
  | 'torpedo_launch'
  | 'torpedo_deflect'
  | 'boss_impact'
  | 'level_win'
  | 'champion'
  | 'game_over';

export type AudioSfxPayload =
  | AudioSfxName
  | { sfx: AudioSfxName; typedLength?: number };

export function extractAudioSfxName(payload: AudioSfxPayload): AudioSfxName {
  return typeof payload === 'string' ? payload : payload.sfx;
}

export type GameEvents = {
  'match:scoreChanged': {
    score: number;
    elapsedMs?: number;
    clearTimeSec: number;
    accuracy: number;
    combo: number;
    multiplier: number;
  };
  'match:waveChanged': {
    waveIndex: number;
    totalWaves: number;
    waveLabel: string;
    depthMeters: number;
    zoneName: string;
    threatsCleared: number;
    totalThreats: number;
    descending: boolean;
  };
  'match:livesChanged': { lives: number };
  'match:zapperChanged': { chargePct: number };
  'match:zapperRequested': undefined;
  'match:pauseRequested': undefined;
  'match:paused': { paused: boolean };
  'match:ended': {
    won: boolean;
    score: number;
    clearTimeSec: number;
    accuracy: number;
    charsCorrect?: number;
    charsTyped?: number;
    livesRemaining?: number;
    mastery?: StageMasteryBreakdown;
  };
  /** Boss encounter: current boss health as a 0–100 percentage. */
  'boss:hpChanged': { hpPct: number };
  /** Clam & Pearl Bonus Stage live HUD telemetry. */
  'bonus:stateChanged': BonusStageSummary;
  /** Clam & Pearl Bonus Stage completion summary. */
  'bonus:ended': BonusStageSummary;
  /** Live active/suggested target word & next expected key for Keyboard Assist Mode. */
  'typing:cueChanged': {
    targetWord: string | null;
    typedPrefix: string;
    nextKey: string | null;
    mode: 'locked' | 'suggested' | 'idle';
  };
  /** Live keystroke outcome feedback for Keyboard Assist Mode. */
  'typing:keyFeedback': {
    key: string;
    code?: string;
    outcome: 'correct' | 'wrong' | 'action';
    timestamp: number;
  };
  /** Decoupled procedural Web Audio SFX trigger from Phaser scenes or UI transitions. */
  'audio:sfx': { sfx: AudioSfxName; typedLength?: number };
};

type Handler<T> = (payload: T) => void;

class EventBus {
  private listeners: Map<string, Set<Handler<unknown>>> = new Map();

  on<K extends keyof GameEvents>(event: K, handler: Handler<GameEvents[K]>): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(handler as Handler<unknown>);
  }

  off<K extends keyof GameEvents>(event: K, handler: Handler<GameEvents[K]>): void {
    this.listeners.get(event)?.delete(handler as Handler<unknown>);
  }

  emit(event: 'audio:sfx', payload: AudioSfxPayload): void;
  emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void;
  emit<K extends keyof GameEvents>(
    event: K,
    payload: GameEvents[K] | AudioSfxPayload,
  ): void {
    const normalized =
      event === 'audio:sfx' && typeof payload === 'string'
        ? ({ sfx: payload } as GameEvents[K])
        : (payload as GameEvents[K]);
    this.listeners.get(event)?.forEach((h) => h(normalized));
  }

  listenerCount<K extends keyof GameEvents>(event: K): number {
    return this.listeners.get(event)?.size ?? 0;
  }
}

export const eventBus = new EventBus();
