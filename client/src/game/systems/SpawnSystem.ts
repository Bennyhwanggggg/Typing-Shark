/**
 * SpawnSystem — pure TypeScript, no Phaser dependency.
 * Decides when and what type of enemy to spawn based on elapsed time and
 * the difficulty ramp defined in mechanics-rules.md §11.
 */

import { pickWord, pickLetter } from './words';

export type SpawnRequest = { type: 'shark' | 'piranha'; word: string };

export class SpawnSystem {
  /** Fractional accumulator of "spawns owed". */
  private acc = 0;
  /** Wall-clock ms at last reset (set via reset()). */
  private startMs = 0;
  /** Elapsed ms tracked via tick() — used for difficulty ramp. */
  private elapsedMs = 0;

  constructor(
    private readonly words: string[],
    private readonly baseSpawnRate: number, // spawns per second
    private readonly rng: () => number = Math.random,
  ) {}

  /** Call once before the match starts (or on restart). */
  reset(): void {
    this.acc = 0;
    this.startMs = 0;
    this.elapsedMs = 0;
  }

  /**
   * Advance the system by `deltaMs` milliseconds.
   * Returns zero or more SpawnRequests following mechanics-rules.md §11.
   */
  tick(deltaMs: number): SpawnRequest[] {
    this.elapsedMs += deltaMs;
    const elapsedSec = this.elapsedMs / 1000;

    // Rate doubles by t=120s, capped at 2x base.
    const rate = this.baseSpawnRate * Math.min(1 + 0.5 * (elapsedSec / 60), 2.0);
    this.acc += rate * (deltaMs / 1000);

    const spawns: SpawnRequest[] = [];
    while (this.acc >= 1) {
      this.acc -= 1;
      spawns.push(
        this.rng() < 0.25 ? this.piranhaRequest() : this.sharkRequest(),
      );
    }
    return spawns;
  }

  private sharkRequest(): SpawnRequest {
    return { type: 'shark', word: pickWord(this.words, this.rng) };
  }

  private piranhaRequest(): SpawnRequest {
    return { type: 'piranha', word: pickLetter(this.rng) };
  }
}
