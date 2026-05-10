/**
 * ZapperSystem — pure TypeScript, no Phaser dependency.
 * Tracks the Shark Zapper charge per mechanics-rules.md §7.
 */

export class ZapperSystem {
  charge = 0; // 0..100

  /**
   * Gain charge after zapping an enemy.
   * +word.length * 2 per zap (single letter = +2).
   */
  gainOnZap(word: string): void {
    this.charge = Math.min(100, this.charge + word.length * 2);
  }

  /** True when the zapper is ready to fire (charge >= 100). */
  isFull(): boolean {
    return this.charge >= 100;
  }

  /** Discharge — reset charge to 0. */
  discharge(): void {
    this.charge = 0;
  }

  /** Percentage as 0-100 number (same as charge, kept for semantic clarity). */
  chargePct(): number {
    return this.charge;
  }
}
