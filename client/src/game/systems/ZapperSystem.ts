/**
 * ZapperSystem — pure TypeScript, no Phaser dependency.
 * Tracks the Shark Zapper charge per mechanics-rules.md §7 and PR 3 archetype bonuses.
 */

export class ZapperSystem {
  charge = 0; // 0..100

  /**
   * Gain charge after zapping an enemy.
   * Defaults to `+word.length * 2` per zap, or uses `overridePct` when an
   * archetype specifies an explicit battery reward (e.g. Electric Jellyfish +12%,
   * Tiger Shark final kill +12%).
   */
  gainOnZap(word: string, overridePct?: number | null): void {
    const delta = overridePct !== undefined && overridePct !== null ? overridePct : word.length * 2;
    this.gainAmount(delta);
  }

  /** Add an explicit charge percentage (e.g. +4% on multi-word armor plate break). */
  gainAmount(pct: number): void {
    if (!Number.isFinite(pct) || pct <= 0) return;
    this.charge = Math.min(100, this.charge + pct);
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
