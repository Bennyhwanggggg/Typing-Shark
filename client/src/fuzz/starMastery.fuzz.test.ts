import { describe, expect, it } from 'vitest';
import { assertFiniteNumber, createSeededRng } from './prng';
import {
  THREE_STAR_MIN_ACCURACY,
  TWO_STAR_MIN_ACCURACY,
  computeStarTargetsFromLevel,
  describeStarVerdict,
  getBossStarTargets,
  getStarTargetsForLevel,
  levelCatalog,
  roundAccuracyToTenthsPct,
} from '../catalog';
import { calculateStageMastery } from '../game/systems/ScoringSystem';

const EXTREME_NUMBERS: readonly number[] = [
  Number.NaN,
  Number.NEGATIVE_INFINITY,
  Number.POSITIVE_INFINITY,
  -Number.MAX_VALUE,
  -1e9,
  -1,
  -0.0001,
  -0,
  0,
  1e-12,
  0.04,
  0.05,
  0.06,
  0.929999,
  0.93,
  0.95,
  0.969999,
  0.97,
  0.999999,
  1,
  1.5,
  20.95,
  21.04,
  21.06,
  28.95,
  29.04,
  29.06,
  65,
  75,
  359_999.9,
  1e20,
  Number.MAX_VALUE,
];

describe('Deterministic Fuzz Suite 4 — Star Rating Monotonicity, Quadrant Gating & IEEE-754 Edge Cases', () => {
  it('enforces strict 2D monotonicity (accuracy ↑ and/or clearTime ↓ never reduces stars, bonuses, or totalScore) across 3,500+ seeded pairs', () => {
    const rng = createSeededRng(0x57a42026);

    for (let i = 0; i < 3500; i++) {
      const isBoss = rng.chance(0.12);
      const levelNumber = rng.nextInt(1, 30);
      const targets = isBoss ? getBossStarTargets() : getStarTargetsForLevel(levelNumber);

      const sampleTime = (): number => {
        if (rng.chance(0.15)) {
          return rng.pick([
            Number.NEGATIVE_INFINITY,
            -5,
            0,
            targets.threeStarMaxClearSec - 0.05,
            targets.threeStarMaxClearSec + 0.04,
            targets.threeStarMaxClearSec + 0.06,
            targets.twoStarMaxClearSec + 0.04,
            targets.twoStarMaxClearSec + 0.06,
            1e9,
            Number.POSITIVE_INFINITY,
          ]);
        }
        return rng.nextFloat() * (targets.twoStarMaxClearSec + 25);
      };

      const sampleAcc = (): number => {
        if (rng.chance(0.2)) {
          return rng.pick([
            Number.NEGATIVE_INFINITY,
            -0.5,
            0,
            0.899,
            0.9299,
            0.93,
            0.95,
            0.9699,
            0.97,
            0.999999,
            1.0,
            Number.POSITIVE_INFINITY,
          ]);
        }
        return 0.8 + rng.nextFloat() * 0.2;
      };

      const rawT1 = sampleTime();
      const rawT2 = sampleTime();
      // worseTime >= betterTime
      const betterTime = rawT1 <= rawT2 ? rawT1 : rawT2;
      const worseTime = rawT1 <= rawT2 ? rawT2 : rawT1;

      const rawA1 = sampleAcc();
      const rawA2 = sampleAcc();
      // betterAcc >= worseAcc
      const worseAcc = rawA1 <= rawA2 ? rawA1 : rawA2;
      const betterAcc = rawA1 <= rawA2 ? rawA2 : rawA1;

      const combatScore = rng.nextInt(0, 5000);
      const charsTyped = rng.pick([1, 18, 45, 220]);

      const worseRun = calculateStageMastery({
        combatScore,
        clearTimeSec: worseTime,
        accuracy: worseAcc,
        charsTyped,
        levelNumber,
        isBoss,
      });

      const betterRun = calculateStageMastery({
        combatScore,
        clearTimeSec: betterTime,
        accuracy: betterAcc,
        charsTyped,
        levelNumber,
        isBoss,
      });

      expect([1, 2, 3]).toContain(worseRun.stars);
      expect([1, 2, 3]).toContain(betterRun.stars);
      expect(betterRun.stars).toBeGreaterThanOrEqual(worseRun.stars);
      expect(betterRun.accuracyBonus).toBeGreaterThanOrEqual(worseRun.accuracyBonus);
      expect(betterRun.timeBonus).toBeGreaterThanOrEqual(worseRun.timeBonus);
      expect(betterRun.totalScore).toBeGreaterThanOrEqual(worseRun.totalScore);
    }
  });

  it('fuzzes hostile IEEE-754 inputs across calculateStageMastery, computeStarTargetsFromLevel, and describeStarVerdict with zero NaN/Infinity leaks', () => {
    const rng = createSeededRng(0x99ef1234);

    for (let i = 0; i < 1500; i++) {
      const clearTimeSec = rng.pick(EXTREME_NUMBERS);
      const accuracy = rng.pick(EXTREME_NUMBERS);
      const combatScore = rng.pick(EXTREME_NUMBERS);
      const charsTyped = rng.chance(0.2) ? undefined : rng.pick(EXTREME_NUMBERS);
      const livesRemaining = rng.chance(0.2) ? undefined : rng.pick(EXTREME_NUMBERS);
      const levelNumber = rng.pick(EXTREME_NUMBERS);
      const isBoss = rng.chance(0.25);

      const m = calculateStageMastery({
        combatScore,
        clearTimeSec,
        accuracy,
        charsTyped,
        livesRemaining,
        levelNumber,
        isBoss,
      });

      expect(Number.isInteger(m.stars)).toBe(true);
      expect(m.stars).toBeGreaterThanOrEqual(1);
      expect(m.stars).toBeLessThanOrEqual(3);

      assertFiniteNumber(m.combatScore, 'combatScore');
      assertFiniteNumber(m.accuracyBonus, 'accuracyBonus');
      assertFiniteNumber(m.timeBonus, 'timeBonus');
      assertFiniteNumber(m.totalScore, 'totalScore');
      assertFiniteNumber(m.clearTimeSec, 'clearTimeSec');
      assertFiniteNumber(m.accuracy, 'accuracy');
      assertFiniteNumber(m.livesRemaining, 'livesRemaining');

      expect(m.accuracy).toBeGreaterThanOrEqual(0);
      expect(m.accuracy).toBeLessThanOrEqual(1);
      expect(m.clearTimeSec).toBeGreaterThanOrEqual(0);

      if (Number.isNaN(clearTimeSec) || clearTimeSec === Number.POSITIVE_INFINITY) {
        expect(m.stars).toBe(1);
        expect(m.metTwoStarTime).toBe(false);
        expect(m.metThreeStarTime).toBe(false);
        expect(m.timeBonus).toBe(0);
      }

      if (
        Number.isNaN(accuracy) ||
        roundAccuracyToTenthsPct(accuracy) < TWO_STAR_MIN_ACCURACY ||
        (charsTyped !== undefined && (Number.isNaN(charsTyped) || charsTyped <= 0))
      ) {
        expect(m.stars).toBe(1);
      }

      const verdict = describeStarVerdict(m, { isBoss });
      expect(verdict.length).toBeGreaterThan(10);
      expect(verdict).not.toContain('NaN');
      expect(verdict).not.toContain('Infinity');
      expect(verdict).not.toContain('97.0% accuracy was below 97%');
      expect(verdict).not.toContain('93.0% accuracy was below 93%');
    }

    // Fuzz computeStarTargetsFromLevel and getStarTargetsForLevel with hostile level DTOs
    const baseLevel = levelCatalog.findById('level-10')!;
    for (const badNum of EXTREME_NUMBERS) {
      const pre = getStarTargetsForLevel(badNum);
      expect(pre.levelNumber).toBeGreaterThanOrEqual(1);
      expect(pre.levelNumber).toBeLessThanOrEqual(30);
      assertFiniteNumber(pre.threeStarMaxClearSec, 'pre.threeStarMaxClearSec');
      assertFiniteNumber(pre.twoStarMaxClearSec, 'pre.twoStarMaxClearSec');

      const computed = computeStarTargetsFromLevel(badNum, {
        ...baseLevel,
        spawnRate: badNum,
        baseSpeed: badNum,
        fishQuota: Math.min(80, Math.max(1, Number.isFinite(badNum) ? Math.round(badNum) : 5)),
        maxActive: badNum,
      });
      assertFiniteNumber(computed.spawnFloorSec, 'computed.spawnFloorSec');
      assertFiniteNumber(computed.threeStarMaxClearSec, 'computed.threeStarMaxClearSec');
      assertFiniteNumber(computed.twoStarMaxClearSec, 'computed.twoStarMaxClearSec');
      expect(computed.twoStarMaxClearSec).toBeGreaterThan(computed.threeStarMaxClearSec);
      expect(computed.threeStarMinAccuracy).toBe(THREE_STAR_MIN_ACCURACY);
      expect(computed.twoStarMinAccuracy).toBe(TWO_STAR_MIN_ACCURACY);
    }
  });

  it('verifies all 4 accuracy x clear-time quadrants across all 30 levels and Boss', () => {
    for (let lv = 1; lv <= 30; lv++) {
      for (const isBoss of lv === 30 ? [false, true] : [false]) {
        const t = isBoss ? getBossStarTargets() : getStarTargetsForLevel(lv);
        const midTime = (t.threeStarMaxClearSec + t.twoStarMaxClearSec) / 2;

        // Fast + Accurate => 3★
        expect(
          calculateStageMastery({
            combatScore: 300,
            clearTimeSec: t.threeStarMaxClearSec - 0.5,
            accuracy: THREE_STAR_MIN_ACCURACY,
            charsTyped: 40,
            levelNumber: lv,
            isBoss,
          }).stars,
        ).toBe(3);

        // Accurate + Slow (between 3★ and 2★ par) => 2★ (< 3★)
        expect(
          calculateStageMastery({
            combatScore: 300,
            clearTimeSec: midTime,
            accuracy: 1.0,
            charsTyped: 40,
            levelNumber: lv,
            isBoss,
          }).stars,
        ).toBe(2);

        // Fast + Sloppy (95% < 97%, >= 93%) => 2★ (< 3★)
        expect(
          calculateStageMastery({
            combatScore: 300,
            clearTimeSec: t.threeStarMaxClearSec - 4,
            accuracy: 0.95,
            charsTyped: 40,
            levelNumber: lv,
            isBoss,
          }).stars,
        ).toBe(2);

        // Accurate + Very Slow (> 2★ par) => 1★
        expect(
          calculateStageMastery({
            combatScore: 300,
            clearTimeSec: t.twoStarMaxClearSec + 0.2,
            accuracy: 1.0,
            charsTyped: 40,
            levelNumber: lv,
            isBoss,
          }).stars,
        ).toBe(1);

        // Fast + Low Accuracy (< 93%) => 1★
        expect(
          calculateStageMastery({
            combatScore: 300,
            clearTimeSec: t.threeStarMaxClearSec - 5,
            accuracy: TWO_STAR_MIN_ACCURACY - 0.01,
            charsTyped: 40,
            levelNumber: lv,
            isBoss,
          }).stars,
        ).toBe(1);
      }
    }
  });
});
