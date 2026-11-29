export type AudioSfxName =
  | 'key_match'
  | 'key_miss'
  | 'backspace'
  | 'word_zap'
  | 'armor_break'
  | 'zapper_discharge'
  | 'school_cleared'
  | 'jellyfish_zap'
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

export type GameEvents = {
  'match:scoreChanged': {
    score: number;
    wpm: number;
    accuracy: number;
    combo: number;
    multiplier: number;
  };
  'match:livesChanged': { lives: number };
  'match:zapperChanged': { chargePct: number };
  'match:paused': { paused: boolean };
  'match:ended': { won: boolean; score: number; wpm: number; accuracy: number };
  /** Boss encounter: current boss health as a 0–100 percentage. */
  'boss:hpChanged': { hpPct: number };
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

  emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void {
    this.listeners.get(event)?.forEach((h) => h(payload));
  }
}

export const eventBus = new EventBus();
