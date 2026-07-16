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
