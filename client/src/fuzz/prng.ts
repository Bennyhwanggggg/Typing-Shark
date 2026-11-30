/**
 * Deterministic seeded PRNG (Mulberry32) & fuzz data generators for Vitest
 * property/fuzz suites. Zero `Math.random()` usage guarantees 100% reproducible
 * runs in local dev and CI.
 */

export interface SeededRng {
  /** Uniform float in `[0, 1)`. */
  nextFloat(): number;
  /** Uniform integer in `[minIncl, maxIncl]`. */
  nextInt(minIncl: number, maxIncl: number): number;
  /** True with probability `p` (`0..1`). */
  chance(p: number): boolean;
  /** Pick one element from a non-empty array. */
  pick<T>(items: readonly T[]): T;
  /** Return a deterministically shuffled copy of `items`. */
  shuffle<T>(items: readonly T[]): T[];
}

export function createSeededRng(seed: number): SeededRng {
  let state = (Math.imul(Math.trunc(seed) || 1, 0x9e3779b9) ^ 0x85ebca6b) >>> 0;
  if (state === 0) state = 0x6d2b79f5;

  const nextFloat = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const nextInt = (minIncl: number, maxIncl: number): number => {
    const lo = Math.ceil(Math.min(minIncl, maxIncl));
    const hi = Math.floor(Math.max(minIncl, maxIncl));
    return lo + Math.floor(nextFloat() * (hi - lo + 1));
  };

  const chance = (p: number): boolean => nextFloat() < p;

  const pick = <T>(items: readonly T[]): T => {
    if (items.length === 0) {
      throw new Error('SeededRng.pick called with empty array');
    }
    return items[Math.floor(nextFloat() * items.length)];
  };

  const shuffle = <T>(items: readonly T[]): T[] => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(nextFloat() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  };

  return { nextFloat, nextInt, chance, pick, shuffle };
}

export function assertFiniteNumber(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Expected finite number for ${label}, got ${String(value)}`);
  }
}

type AnyListener = (...args: never[]) => void;

interface ListenerEntry {
  readonly fn: AnyListener;
  readonly ctx: unknown;
  readonly once: boolean;
}

/**
 * Multi-listener EventEmitter for mock Phaser `scene.events`, `scene.scale`,
 * and `scene.input.keyboard` so subsystems registering additional listeners
 * (e.g. `CombatFx` calling `scene.events.once('shutdown', ...)`) never overwrite
 * scene-level `SHUTDOWN` or `RESIZE` handlers.
 */
export function createMockEventBus() {
  const map = new Map<string, ListenerEntry[]>();

  const add = (ev: string, fn: AnyListener, ctx: unknown, once: boolean) => {
    if (typeof fn !== 'function') return;
    const list = map.get(ev) ?? [];
    list.push({ fn, ctx, once });
    map.set(ev, list);
  };

  const off = (ev: string, fn?: AnyListener, ctx?: unknown) => {
    if (!fn) {
      map.delete(ev);
      return;
    }
    const list = map.get(ev);
    if (!list) return;
    const remaining = list.filter(
      (entry) => !(entry.fn === fn && (ctx === undefined || entry.ctx === ctx)),
    );
    if (remaining.length > 0) {
      map.set(ev, remaining);
    } else {
      map.delete(ev);
    }
  };

  const emit = (ev: string, ...args: unknown[]) => {
    const list = map.get(ev);
    if (!list || list.length === 0) return;
    const snapshot = [...list];
    const kept = list.filter((entry) => !entry.once);
    if (kept.length > 0) {
      map.set(ev, kept);
    } else {
      map.delete(ev);
    }
    for (const entry of snapshot) {
      (entry.fn as (...a: unknown[]) => void).apply(entry.ctx, args);
    }
  };

  return {
    on: (ev: string, fn: AnyListener, ctx?: unknown) => add(ev, fn, ctx, false),
    once: (ev: string, fn: AnyListener, ctx?: unknown) => add(ev, fn, ctx, true),
    off,
    emit,
    listenerCount: (ev: string) => map.get(ev)?.length ?? 0,
  };
}
