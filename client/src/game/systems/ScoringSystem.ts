/**
 * ScoringSystem — pure TypeScript, no Phaser dependency.
 * Implements scoring, combo/multiplier, WPM (net), and accuracy per
 * mechanics-rules.md §8–§10, PR 3 species multipliers and school-wipe bonuses,
 * and PR 4 end-of-stage Accuracy Bonus, WPM Speed Bonus, and 1–3 Star Mastery.
 */

import type { StageMasteryBreakdown } from '../../types/dto';
import {
  getTargetWpmForLevel,
  getZoneProfileForLevel,
} from '../../catalog/waveScripts';

export interface StageMasteryInput {
  combatScore: number;
  wpm: number;
  accuracy: number;
  charsTyped?: number;
  livesRemaining: number;
  levelNumber: number;
}

/**
 * Computes classic *Typer Shark!* end-of-stage Accuracy Bonus, WPM Speed Bonus,
 * and 1–3 Star Mastery rating (`Levels_And_Progression_Spec.md` §3.3):
 * - Accuracy Bonus: `100% Flawless` -> `+600`, `>= 95%` -> `+250`, else `+0`
 * - WPM Speed Bonus: `Math.round(wpm * 5 * zoneNumber)`
 * - Stars:
 *   - `1★`: Cleared the level
 *   - `2★`: `>= 90%` accuracy OR `>= targetWpm`
 *   - `3★`: `>= 95%` accuracy AND `>= targetWpm` AND `3/3` lives remaining
 */
export function calculateStageMastery(
  input: StageMasteryInput,
): StageMasteryBreakdown {
  const safeLv = Math.min(30, Math.max(1, Math.floor(input.levelNumber || 1)));
  const zone = getZoneProfileForLevel(safeLv);
  const targetWpm = getTargetWpmForLevel(safeLv);
  const hasTyped = input.charsTyped === undefined ? input.accuracy > 0 || input.wpm > 0 : input.charsTyped > 0;
  const safeAcc = Math.max(0, Math.min(1, input.accuracy));
  const safeWpm = Math.max(0, input.wpm);

  let accuracyBonus = 0;
  let accuracyTier: 'flawless' | 'precision' | 'none' = 'none';
  if (hasTyped && safeAcc >= 0.999999) {
    accuracyBonus = 600;
    accuracyTier = 'flawless';
  } else if (hasTyped && safeAcc >= 0.95) {
    accuracyBonus = 250;
    accuracyTier = 'precision';
  }

  const wpmBonus = hasTyped
    ? Math.round(Math.min(safeWpm, 180) * 5 * zone.zoneNumber)
    : 0;

  let stars: 1 | 2 | 3 = 1;
  if (
    safeAcc >= 0.95 &&
    safeWpm >= targetWpm &&
    input.livesRemaining >= 3
  ) {
    stars = 3;
  } else if (safeAcc >= 0.9 || safeWpm >= targetWpm) {
    stars = 2;
  }

  const combatScore = Math.max(0, Math.round(input.combatScore));
  return {
    combatScore,
    accuracyBonus,
    accuracyTier,
    wpmBonus,
    totalScore: combatScore + accuracyBonus + wpmBonus,
    stars,
    targetWpm,
    livesRemaining: Math.max(0, input.livesRemaining),
  };
}

export class ScoringSystem {
  score = 0;
  charsTyped = 0;
  charsCorrect = 0;
  combo = 0;
  multiplier = 1;
  startTime = 0;

  /** Track whether the last zap was "clean" (no miss since last zap). §8 */
  private cleanSinceLastZap = false;

  /** Call once when the match starts. */
  start(now: number): void {
    this.score = 0;
    this.charsTyped = 0;
    this.charsCorrect = 0;
    this.combo = 0;
    this.multiplier = 1;
    this.startTime = now;
    this.cleanSinceLastZap = false;
  }

  /** Called for every correct character (progress + completions). */
  onCorrectChar(): void {
    this.charsTyped++;
    this.charsCorrect++;
  }

  /** Called for every wrong character (miss). */
  onMiss(): void {
    this.charsTyped++;
    this.cleanSinceLastZap = false;
    this.combo = 0;
    this.multiplier = 1;
  }

  /**
   * Award points for successfully typing a word/plate.
   * mechanics-rules.md §8: combo only advances when cleanSinceLastZap === true.
   * Optional `speciesMultiplier` supports apex kill bonuses (e.g. Tiger Shark 1.5x).
   */
  onZap(word: string, type: 'shark' | 'piranha', speciesMultiplier = 1): void {
    const rawBase = type === 'shark' ? 10 * word.length : 5;
    const base = Math.round(rawBase * speciesMultiplier);
    if (this.cleanSinceLastZap) {
      this.combo++;
      this.multiplier = this.calcMultiplier(this.combo);
    }
    this.score += base * this.multiplier;
    // Next zap will be clean only if no miss occurs between now and then.
    this.cleanSinceLastZap = true;
  }

  /** Award flat bonus points (e.g. +25 pts "SCHOOL CLEARED! +25" piranha school wipe). */
  awardBonus(points: number): void {
    if (points <= 0) return;
    this.score += Math.round(points);
  }

  /**
   * Award points for a Zapper kill.
   * mechanics-rules.md §7: base score, no multiplier applied, but combo increments.
   */
  awardZapperKill(word: string, type: 'shark' | 'piranha'): void {
    const base = type === 'shark' ? 10 * word.length : 5;
    // Zapper kills are always clean per §8.
    this.combo++;
    this.multiplier = this.calcMultiplier(this.combo);
    this.score += base; // no multiplier
  }

  /**
   * Reset combo & multiplier on life lost (called by GameScene on enemy reaching diver).
   * mechanics-rules.md §6.
   */
  onEnemyReachedDiver(): void {
    this.cleanSinceLastZap = false;
    this.combo = 0;
    this.multiplier = 1;
  }

  /** Snapshot current stats for event emission. */
  snapshot(now: number): {
    score: number;
    wpm: number;
    accuracy: number;
    combo: number;
    multiplier: number;
  } {
    return {
      score: this.score,
      wpm: this.calcWpm(now),
      accuracy: this.calcAccuracy(),
      combo: this.combo,
      multiplier: this.multiplier,
    };
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  private calcMultiplier(combo: number): number {
    if (combo >= 20) return 4;
    if (combo >= 10) return 3;
    if (combo >= 5) return 2;
    return 1;
  }

  private calcWpm(now: number): number {
    const minutes = Math.max((now - this.startTime) / 60000, 1 / 60);
    // Net WPM formula from mechanics-rules.md §9:
    // wpm = max(0, ((2*charsCorrect - charsTyped) / 5) / minutes)
    return Math.max(0, ((2 * this.charsCorrect - this.charsTyped) / 5) / minutes);
  }

  private calcAccuracy(): number {
    // Per mechanics-rules.md §10: accuracy = charsCorrect / max(charsTyped, 1).
    // At startup (charsTyped===0) this yields 0/1 = 0 by design.
    return this.charsCorrect / Math.max(this.charsTyped, 1);
  }
}
