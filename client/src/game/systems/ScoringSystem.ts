/**
 * ScoringSystem — pure TypeScript, no Phaser dependency.
 * Implements combat scoring, combo/multiplier, active unpaused clear time,
 * precision/accuracy, end-of-stage Precision Bonus, Clear-Time Bonus, and
 * 1–3 Star Mastery calibrated against per-level `WaveDirector` / `BossScene` par times.
 */

import type { StageMasteryBreakdown } from '../../types/dto';
import { getZoneProfileForLevel } from '../../catalog/waveScripts';
import {
  MAX_DISPLAY_SECONDS,
  getBossStarTargets,
  getStarTargetsForLevel,
  roundAccuracyToTenthsPct,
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
 * - Precision Bonus: `100% Flawless` -> `+600`, `>= 97%` (`threeStarMinAccuracy`) -> `+250`, else `+0`
 * - Clear-Time Bonus: scaled by `zoneNumber` when clearing at or faster than `twoStarMaxClearSec`
 * - 1–3 Star Mastery (evaluated on tenths-rounded `clearTimeSec` matching `formatClearTime`):
 *   - `1★`: Awarded on level / boss clear when accuracy or clear time misses the `2★` standard
 *   - `2★`: Requires BOTH `roundedTenthsSec <= twoStarMaxClearSec` AND `accuracy >= 93%`
 *   - `3★`: Requires BOTH `roundedTenthsSec <= threeStarMaxClearSec` AND `accuracy >= 97%`
 */
export function calculateStageMastery(
  input: StageMasteryInput,
): StageMasteryBreakdown {
  const safeLv = Number.isFinite(input.levelNumber)
    ? Math.min(30, Math.max(1, Math.floor(input.levelNumber || 1)))
    : 1;
  const zone = input.isBoss ? getZoneProfileForLevel(30) : getZoneProfileForLevel(safeLv);
  const targets = input.isBoss ? getBossStarTargets() : getStarTargetsForLevel(safeLv);

  const hasValidAccuracy = !Number.isNaN(input.accuracy);
  const rawClampedAcc = hasValidAccuracy
    ? Math.max(0, Math.min(1, input.accuracy))
    : 0;
  const hasTyped =
    input.charsTyped === undefined
      ? rawClampedAcc > 0
      : !Number.isNaN(input.charsTyped) && input.charsTyped > 0;
  const safeAcc = hasTyped ? rawClampedAcc : 0;

  const isTimeNaN = Number.isNaN(input.clearTimeSec);
  const safeClearSec = isTimeNaN
    ? 0
    : input.clearTimeSec <= 0
      ? 0
      : Math.min(MAX_DISPLAY_SECONDS, input.clearTimeSec);
  // Compare on tenths-rounded seconds ("0:26.0") and tenths-of-a-percent accuracy ("97.0%")
  // so displayed values never contradict Time ✓/✗ or Acc ✓/✗ verdicts.
  const roundedClearSec = Math.round(safeClearSec * 10) / 10;
  const roundedAcc = roundAccuracyToTenthsPct(safeAcc);

  let accuracyBonus = 0;
  let accuracyTier: 'flawless' | 'precision' | 'none' = 'none';
  if (hasTyped && safeAcc >= 0.999999) {
    accuracyBonus = 600;
    accuracyTier = 'flawless';
  } else if (hasTyped && roundedAcc + 1e-9 >= targets.threeStarMinAccuracy) {
    accuracyBonus = 250;
    accuracyTier = 'precision';
  }

  const metThreeStarTime = !isTimeNaN && roundedClearSec <= targets.threeStarMaxClearSec;
  const metThreeStarAccuracy =
    hasTyped && roundedAcc + 1e-9 >= targets.threeStarMinAccuracy;
  const metTwoStarTime = !isTimeNaN && roundedClearSec <= targets.twoStarMaxClearSec;
  const metTwoStarAccuracy =
    hasTyped && roundedAcc + 1e-9 >= targets.twoStarMinAccuracy;

  let timeBonus = 0;
  if (hasTyped) {
    if (metThreeStarTime) {
      const span = Math.max(1, targets.threeStarMaxClearSec - targets.spawnFloorSec);
      const margin01 = Math.max(
        0,
        Math.min(1, (targets.threeStarMaxClearSec - roundedClearSec) / span),
      );
      timeBonus = Math.round((250 + 150 * margin01) * zone.zoneNumber);
    } else if (metTwoStarTime) {
      const span = Math.max(1, targets.twoStarMaxClearSec - targets.threeStarMaxClearSec);
      const band01 = Math.max(
        0,
        Math.min(1, (targets.twoStarMaxClearSec - roundedClearSec) / span),
      );
      timeBonus = Math.round((100 + 150 * band01) * zone.zoneNumber);
    }
  }

  let stars: 1 | 2 | 3 = 1;
  if (metThreeStarTime && metThreeStarAccuracy) {
    stars = 3;
  } else if (metTwoStarTime && metTwoStarAccuracy) {
    stars = 2;
  }

  const combatScore = Number.isFinite(input.combatScore)
    ? Math.min(1_000_000_000, Math.max(0, Math.round(input.combatScore)))
    : 0;
  const safeLives =
    input.livesRemaining !== undefined && Number.isFinite(input.livesRemaining)
      ? Math.min(99, Math.max(0, Math.round(input.livesRemaining)))
      : 3;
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
    livesRemaining: safeLives,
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
  /** Accumulated active unpaused battle time (ms), immune to hidden-tab wall-clock jumps. */
  elapsedMs = 0;

  private usesTickClock = false;
  /** Track whether the last zap was "clean" (no miss since last zap). */
  private cleanSinceLastZap = false;

  /** Call once when active gameplay starts. */
  start(now = 0): void {
    this.score = 0;
    this.charsTyped = 0;
    this.charsCorrect = 0;
    this.combo = 0;
    this.multiplier = 1;
    this.startTime = now;
    this.elapsedMs = 0;
    this.usesTickClock = false;
    this.cleanSinceLastZap = false;
  }

  /**
   * Switches this instance into frame-stepped delta accumulation mode so
   * `snapshot()` reports `this.elapsedMs` regardless of `performance.now()` jumps
   * while a browser tab is hidden or minimized.
   */
  enableTickClock(): void {
    this.usesTickClock = true;
    this.elapsedMs = 0;
  }

  /** Advances accumulated active battle time by `deltaMs` (called with clamped frame delta). */
  tick(deltaMs: number): void {
    this.usesTickClock = true;
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
    this.elapsedMs += deltaMs;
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
    const safeMult =
      Number.isFinite(speciesMultiplier) && speciesMultiplier >= 0
        ? speciesMultiplier
        : 1;
    const rawBase = type === 'shark' ? 10 * word.length : 5;
    const base = Math.round(rawBase * safeMult);
    if (this.cleanSinceLastZap) {
      this.combo++;
      this.multiplier = this.calcMultiplier(this.combo);
    }
    this.score += base * this.multiplier;
    this.cleanSinceLastZap = true;
  }

  /** Award flat bonus points (e.g. +25 pts "SCHOOL CLEARED! +25" piranha school wipe). */
  awardBonus(points: number): void {
    if (!Number.isFinite(points) || points <= 0) return;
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
  snapshot(now?: number): {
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

  private calcElapsedMs(now?: number): number {
    if (this.usesTickClock) return this.elapsedMs;
    if (this.startTime < 0 || now === undefined || !Number.isFinite(now)) return 0;
    return Math.max(0, now - this.startTime);
  }

  private calcAccuracy(): number {
    return this.charsCorrect / Math.max(this.charsTyped, 1);
  }
}
