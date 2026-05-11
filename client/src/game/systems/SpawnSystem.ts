/**
 * SpawnSystem — pure TypeScript, no Phaser dependency.
 * Decides when and what type of enemy to spawn based on elapsed time,
 * variant weights, word-length affinities, and an anti-repeat ring buffer.
 */

export type Variant = 'blue' | 'orange' | 'green' | 'jelly';

export type SpawnRequest =
  | { type: 'shark'; variant: Variant; word: string }
  | { type: 'piranha'; word: string }; // single letter, no variant

export interface SpawnConfig {
  wordsByLength: { short: string[]; medium: string[]; long: string[]; xlong?: string[] };
  variantWeights: { blueShark: number; orangeShark: number; greenShark: number; jelly: number; piranha: number };
  baseSpawnRate: number;
  fishQuota: number;
  maxActive: number;
}

/** Weighted pick: weights need not sum to 1. Returns index into weights array. */
function weightedIndex(weights: number[], rng: () => number): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

/** Pick a random letter a–z. */
function pickLetter(rng: () => number): string {
  return String.fromCharCode(97 + Math.floor(rng() * 26));
}

export class SpawnSystem {
  private acc = 0;
  private elapsedMs = 0;
  private ring: string[] = [];
  private ringSize: number;

  private readonly cfg: SpawnConfig;
  private readonly rng: () => number;

  constructor(cfg: SpawnConfig, rng: () => number = Math.random) {
    this.cfg = cfg;
    this.rng = rng;
    const poolSize =
      cfg.wordsByLength.short.length +
      cfg.wordsByLength.medium.length +
      cfg.wordsByLength.long.length +
      (cfg.wordsByLength.xlong?.length ?? 0);
    this.ringSize = Math.min(8, Math.floor(poolSize / 3));
    this.ring = [];
  }

  reset(): void {
    this.acc = 0;
    this.elapsedMs = 0;
    this.ring = [];
  }

  /**
   * Advance the system by deltaMs milliseconds.
   * Returns zero or more SpawnRequests.
   * Returns [] if activeCount >= maxActive.
   */
  tick(deltaMs: number, activeCount: number): SpawnRequest[] {
    if (activeCount >= this.cfg.maxActive) return [];

    this.elapsedMs += deltaMs;
    const elapsedSec = this.elapsedMs / 1000;

    // Rate doubles by t=120s, capped at 2x base.
    const rate = this.cfg.baseSpawnRate * Math.min(1 + 0.5 * (elapsedSec / 60), 2.0);
    this.acc += rate * (deltaMs / 1000);

    const spawns: SpawnRequest[] = [];
    while (this.acc >= 1) {
      this.acc -= 1;
      spawns.push(this.nextRequest());
    }
    return spawns;
  }

  private nextRequest(): SpawnRequest {
    const { blueShark, orangeShark, greenShark, jelly, piranha } = this.cfg.variantWeights;
    const variantNames = ['blue', 'orange', 'green', 'jelly', 'piranha'] as const;
    const weights = [blueShark, orangeShark, greenShark, jelly, piranha];

    const picked = variantNames[weightedIndex(weights, this.rng)];

    if (picked === 'piranha') {
      return { type: 'piranha', word: pickLetter(this.rng) };
    }

    const word = this.pickWordForVariant(picked);
    return { type: 'shark', variant: picked, word };
  }

  /**
   * Per-variant fallback chains:
   *   blue:   short → medium → long → xlong
   *   orange: xlong → long → medium → short  (highest-difficulty bias)
   *   green:  medium → short → long → xlong
   *   jelly:  union of all (no affinity priority)
   */
  private pickWordForVariant(variant: Variant): string {
    const { short, medium, long, xlong = [] } = this.cfg.wordsByLength;

    let buckets: string[][];
    if (variant === 'blue') {
      buckets = [short, medium, long, xlong];
    } else if (variant === 'orange') {
      buckets = [xlong, long, medium, short];
    } else if (variant === 'green') {
      buckets = [medium, short, long, xlong];
    } else {
      // jelly: union
      buckets = [[...short, ...medium, ...long, ...xlong]];
    }

    // Try each bucket in order, filtering ring-buffer recent picks.
    for (const bucket of buckets) {
      const candidates = bucket.filter((w) => !this.ring.includes(w));
      if (candidates.length > 0) {
        const word = candidates[Math.floor(this.rng() * candidates.length)];
        this.pushRing(word);
        return word;
      }
    }

    // Escape hatch: all candidates blocked — bypass ring buffer.
    const allWords = [...short, ...medium, ...long, ...xlong];
    if (allWords.length === 0) {
      // Absolute fallback — should never happen with a valid config.
      return 'fish';
    }
    const word = allWords[Math.floor(this.rng() * allWords.length)];
    this.pushRing(word);
    return word;
  }

  private pushRing(word: string): void {
    if (this.ringSize <= 0) return;
    this.ring.push(word);
    if (this.ring.length > this.ringSize) {
      this.ring.shift();
    }
  }
}
