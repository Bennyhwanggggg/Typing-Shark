/**
 * ScoringSystem — pure TypeScript, no Phaser dependency.
 * Implements combat scoring, combo/multiplier, elapsed clear time, accuracy,
 * end-of-stage Precision Bonus, Clear-Time Bonus, and 1–3 Star Mastery
 * calibrated against per-level `WaveDirector` / `BossScene` par clear times.
 */

import type { StageMasteryBreakdown } from '../../types/dto';
import { getZoneProfileForLevel } from '../../catalog/waveScripts';
import {
  getBossStarTargets,
  getStarTargetsForLevel,
} from '../../catalog/starTargets';

export interface StageMasteryInput {
  combatScore: number;
  clearTimeSec: number;
  accuracy: number;
  charsTyped?: number;
  livesRemaining?: number;
  levelNumber: number;
  isBoss?: boolean;
}

/**
 * Computes end-of-stage Precision Bonus, Clear-Time Bonus, and 1–3 Star Mastery:
 * - Precision Bonus: `100% Flawless` -> `+600`, `>= 95%` -> `+250`, else `+0`
 * - Clear-Time Bonus: scaled by `zoneNumber` when clearing at or faster than `twoStarMaxClearSec`
 * - 1–3 Star Mastery:
 *   - `1★`: Always awarded on level / boss clear
 *   - `2★`: Requires BOTH `clearTimeSec <= twoStarMaxClearSec` AND `accuracy >= 90%`
 *   - `3★`: Requires BOTH `clearTimeSec <= threeStarMaxClearSec` AND `accuracy >= 95%`
 */
export function calculateStageMastery(
  input: StageMasteryInput,
): StageMasteryBreakdown {
  const safeLv = Math.min(30, Math.max(1, Math.floor(input.levelNumber || 1)));
  const zone = input.isBoss ? getZoneProfileForLevel(30) : getZoneProfileForLevel(safeLv);
  const targets = input.isBoss ? getBossStarTargets() : getStarTargetsForLevel(safeLv);

  const hasTyped =
    input.charsTyped === undefined ? input.accuracy > 0 : input.charsTyped > 0;
  const safeAcc = Math.max(
    0,
    Math.min(1, Number.isFinite(input.accuracy) ? input.accuracy : 0),
  );
  const safeClearSec = Math.max(
    0,
    Number.isFinite(input.clearTimeSec) ? input.clearTimeSec : 0,
  );

  let accuracyBonus = 0;
  let accuracyTier: 'flawless' | 'precision' | 'none' = 'none';
  if (hasTyped && safeAcc >= 0.999999) {
    accuracyBonus = 600;
    accuracyTier = 'flawless';
  } else if (hasTyped && safeAcc >= 0.95) {
    accuracyBonus = 250;
    accuracyTier = 'precision';
  }

  let timeBonus = 0;
  if (hasTyped) {
    if (safeClearSec <= targets.threeStarMaxClearSec) {
      const span = Math.max(1, targets.threeStarMaxClearSec - targets.spawnFloorSec);
      const margin01 = Math.max(
        0,
        Math.min(1, (targets.threeStarMaxClearSec - safeClearSec) / span),
      );
      timeBonus = Math.round((250 + 150 * margin01) * zone.zoneNumber);
    } else if (safeClearSec <= targets.twoStarMaxClearSec) {
      const span = Math.max(1, targets.twoStarMaxClearSec - targets.threeStarMaxClearSec);
      const band01 = Math.max(
        0,
        Math.min(1, (targets.twoStarMaxClearSec - safeClearSec) / span),
      );
      timeBonus = Math.round((100 + 150 * band01) * zone.zoneNumber);
    }
  }

  const metThreeStarTime = safeClearSec <= targets.threeStarMaxClearSec + 1e-6;
  const metThreeStarAccuracy =
    hasTyped && safeAcc + 1e-9 >= targets.threeStarMinAccuracy;
  const metTwoStarTime = safeClearSec <= targets.twoStarMaxClearSec + 1e-6;
  const metTwoStarAccuracy =
    hasTyped && safeAcc + 1e-9 >= targets.twoStarMinAccuracy;

  let stars: 1 | 2 | 3 = 1;
  if (metThreeStarTime && metThreeStarAccuracy) {
    stars = 3;
  } else if (metTwoStarTime && metTwoStarAccuracy) {
    stars = 2;
  }

  const combatScore = Math.max(0, Math.round(input.combatScore));
  return {
    combatScore,
    accuracyBonus,
    accuracyTier,
    timeBonus,
    totalScore: combatScore + accuracyBonus + timeBonus,
    stars,
    clearTimeSec: safeClearSec,
    accuracy: safeAcc,
    threeStarMaxClearSec: targets.threeStarMaxClearSec,
    twoStarMaxClearSec: targets.twoStarMaxClearSec,
    threeStarMinAccuracy: targets.threeStarMinAccuracy,
    twoStarMinAccuracy: targets.twoStarMinAccuracy,
    metThreeStarTime,
    metThreeStarAccuracy,
    metTwoStarTime,
    metTwoStarAccuracy,
    livesRemaining: Math.max(0, input.livesRemaining ?? 3),
  };
}

export class ScoringSystem {
  score = 0;
  charsTyped = 0;
  charsCorrect = 0;
  combo = 0;
  multiplier = 1;
  /** R1: `-1` sentinel until `start(now)` rebases on the first active battle tick. */
  startTime = -1;

  /** Track whether the last zap was "clean" (no miss since last zap). */
  private cleanSinceLastZap = false;

  /** Call once when active gameplay starts. */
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
   * Combo advances when `cleanSinceLastZap === true`.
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
    this.cleanSinceLastZap = true;
  }

  /** Award flat bonus points (e.g. +25 pts "SCHOOL CLEARED! +25" piranha school wipe). */
  awardBonus(points: number): void {
    if (points <= 0) return;
    this.score += Math.round(points);
  }

  /**
   * Award points for a Shark Zapper kill: base score, no multiplier applied,
   * while combo increments cleanly.
   */
  awardZapperKill(word: string, type: 'shark' | 'piranha'): void {
    const base = type === 'shark' ? 10 * word.length : 5;
    this.combo++;
    this.multiplier = this.calcMultiplier(this.combo);
    this.score += base;
  }

  /** Reset combo & multiplier on life lost (enemy reaching diver). */
  onEnemyReachedDiver(): void {
    this.cleanSinceLastZap = false;
    this.combo = 0;
    this.multiplier = 1;
  }

  /** Snapshot current stats for HUD & end-of-match event emission. */
  snapshot(now: number): {
    score: number;
    elapsedMs: number;
    clearTimeSec: number;
    accuracy: number;
    combo: number;
    multiplier: number;
  } {
    const elapsedMs = this.calcElapsedMs(now);
    return {
      score: this.score,
      elapsedMs,
      clearTimeSec: elapsedMs / 1000,
      accuracy: this.calcAccuracy(),
      combo: this.combo,
      multiplier: this.multiplier,
    };
  }

  private calcMultiplier(combo: number): number {
    if (combo >= 20) return 4;
    if (combo >= 10) return 3;
    if (combo >= 5) return 2;
    return 1;
  }

  private calcElapsedMs(now: number): number {
    if (this.startTime < 0 || !Number.isFinite(now)) return 0;
    return Math.max(0, now - this.startTime);
  }

  private calcAccuracy(): number {
    return this.charsCorrect / Math.max(this.charsTyped, 1);
  }
}
