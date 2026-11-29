import { describe, it, expect } from 'vitest';
import {
  THREE_STAR_MIN_ACCURACY,
  TWO_STAR_MIN_ACCURACY,
  formatClearTime,
  formatParTime,
  getBossStarTargets,
  getStarTargetsForLevel,
  levelCatalog,
  mulberry32,
} from './index';
import { SpawnSystem } from '../game/systems/SpawnSystem';
import { ZapperSystem } from '../game/systems/ZapperSystem';
import { CREATURE_ARCHETYPES } from '../game/creatures/archetypes';
import { calculateStageMastery } from '../game/systems/ScoringSystem';

describe('Clear-Time + Precision 1–3 Star Calibration across Levels 1–30 & Boss (starTargets.test.ts)', () => {
  it('formats elapsed clear times (M:SS.d) and integer par times (M:SS) cleanly without 0:60.0 rollover bugs', () => {
    expect(formatClearTime(0)).toBe('0:00.0');
    expect(formatClearTime(-3)).toBe('0:00.0');
    expect(formatClearTime(Number.NaN)).toBe('0:00.0');
    expect(formatClearTime(14.24)).toBe('0:14.2');
    expect(formatClearTime(59.96)).toBe('1:00.0');
    expect(formatClearTime(65.8)).toBe('1:05.8');

    expect(formatParTime(23)).toBe('0:23');
    expect(formatParTime(60)).toBe('1:00');
    expect(formatParTime(67)).toBe('1:07');
  });

  it('calibrates every level 1..30 above its unavoidable WaveDirector spawn+breather floor with strict 3★ < 2★ separation', () => {
    for (let n = 1; n <= 30; n++) {
      const targets = getStarTargetsForLevel(n);
      const ws = levelCatalog.findWaveScript(n)!;
      const lvl = levelCatalog.findById(`level-${n}`)!;

      let exactWaveFloor = 0;
      for (const beat of ws.waves) {
        exactWaveFloor += beat.quota / (lvl.spawnRate * beat.spawnRateMultiplier);
        exactWaveFloor += beat.breatherAfterMs / 1000;
      }

      expect(targets.levelNumber).toBe(n);
      expect(targets.spawnFloorSec).toBeCloseTo(exactWaveFloor, 1);
      // 3★ par must give >= 7.5s human typing headroom on top of unavoidable spawn + breather waits
      expect(targets.threeStarMaxClearSec).toBeGreaterThanOrEqual(exactWaveFloor + 7.5);
      // 2★ par must give >= 9s additional headroom above 3★ par
      expect(targets.twoStarMaxClearSec).toBeGreaterThanOrEqual(
        targets.threeStarMaxClearSec + 9,
      );
      expect(targets.threeStarMinAccuracy).toBe(THREE_STAR_MIN_ACCURACY);
      expect(targets.twoStarMinAccuracy).toBe(TWO_STAR_MIN_ACCURACY);
    }

    // Megalodon Final Boss 3-phase par targets
    const bossTargets = getBossStarTargets();
    expect(bossTargets.spawnFloorSec).toBeGreaterThanOrEqual(16);
    expect(bossTargets.threeStarMaxClearSec).toBeGreaterThan(bossTargets.spawnFloorSec + 15);
    expect(bossTargets.twoStarMaxClearSec).toBeGreaterThan(bossTargets.threeStarMaxClearSec + 10);
    expect(bossTargets.threeStarMinAccuracy).toBe(0.95);
    expect(bossTargets.twoStarMinAccuracy).toBe(0.90);
  });

  it('idle spawn-wait fairness: brisk accurate play clears within 3★ par across ALL 30 levels despite inter-wave & Diver Descent waits', () => {
    for (let n = 1; n <= 30; n++) {
      const lvl = levelCatalog.findById(`level-${n}`)!;
      const ws = levelCatalog.findWaveScript(n)!;
      const targets = getStarTargetsForLevel(n);
      const rng = mulberry32(500 + n);
      const sys = new SpawnSystem(
        {
          wordsByLength: lvl.wordsByLength!,
          variantWeights: lvl.variantWeights!,
          baseSpawnRate: lvl.spawnRate,
          fishQuota: lvl.fishQuota!,
          maxActive: lvl.maxActive!,
          levelNumber: n,
          waveBeats: ws.waves,
        },
        rng,
      );
      sys.reset();
      const zapper = new ZapperSystem();

      interface SimEnemy {
        archetype: keyof typeof CREATURE_ARCHETYPES;
        wordsQueue: string[];
        plateIdx: number;
        x: number;
        y: number;
        vy: number;
        speed: number;
      }

      let active: SimEnemy[] = [];
      let tMs = 0;
      let typingCooldownMs = 0;
      let currentTarget: SimEnemy | null = null;
      const briskCps = 4.2 + n * 0.45;
      const dtMs = 25;

      while (tMs < 180_000) {
        tMs += dtMs;
        const dtSec = dtMs / 1000;
        const ramp = Math.min(1 + 0.25 * (tMs / 60_000), 1.6);

        const activeWords = active.flatMap((e) => e.wordsQueue.slice(e.plateIdx));
        const reqs = sys.tick(dtMs, active.length, activeWords);
        for (const r of reqs) {
          const def = CREATURE_ARCHETYPES[r.archetype];
          active.push({
            archetype: r.archetype,
            wordsQueue: r.wordsQueue,
            plateIdx: 0,
            x: 1280 + 68,
            y: 360,
            vy: r.archetype === 'electric_jellyfish' ? -(lvl.baseSpeed ?? 60) * 0.42 : 0,
            speed: (lvl.baseSpeed ?? 60) * def.baseSpeedMultiplier * ramp,
          });
        }

        for (let i = active.length - 1; i >= 0; i--) {
          active[i].x -= active[i].speed * dtSec;
          active[i].y += active[i].vy * dtSec;
          if (active[i].archetype === 'electric_jellyfish' && active[i].y < -40) {
            if (currentTarget === active[i]) currentTarget = null;
            active.splice(i, 1);
          }
        }

        if (zapper.isFull() && active.length >= 3) {
          active = [];
          currentTarget = null;
          typingCooldownMs = 0;
          zapper.discharge();
        }

        if (typingCooldownMs > 0) {
          typingCooldownMs -= dtMs;
          if (typingCooldownMs <= 0 && currentTarget) {
            const idx = active.indexOf(currentTarget);
            if (idx !== -1) {
              const def = CREATURE_ARCHETYPES[currentTarget.archetype];
              const w = currentTarget.wordsQueue[currentTarget.plateIdx];
              currentTarget.plateIdx++;
              if (currentTarget.plateIdx >= currentTarget.wordsQueue.length) {
                zapper.gainOnZap(w, def.killZapperOverride ?? undefined);
                active.splice(idx, 1);
                currentTarget = null;
              } else {
                zapper.gainAmount(def.plateZapperGain);
                currentTarget.x = Math.min(1200, currentTarget.x + def.plateKnockbackPx);
                const nextW = currentTarget.wordsQueue[currentTarget.plateIdx];
                typingCooldownMs = (0.14 + nextW.length / briskCps) * 1000;
              }
            } else {
              currentTarget = null;
            }
          }
        }

        if (typingCooldownMs <= 0 && !currentTarget && active.length > 0) {
          active.sort((a, b) => a.x - b.x);
          currentTarget = active[0];
          const w = currentTarget.wordsQueue[currentTarget.plateIdx];
          const rec = currentTarget.archetype === 'piranha' ? 0.12 : 0.24;
          typingCooldownMs = (rec + w.length / briskCps) * 1000;
        }

        if (sys.isWaveScriptComplete() && active.length === 0) {
          break;
        }
      }

      const simulatedClearSec = tMs / 1000;
      expect(simulatedClearSec).toBeLessThanOrEqual(targets.threeStarMaxClearSec);

      const mastery = calculateStageMastery({
        combatScore: 500,
        clearTimeSec: simulatedClearSec,
        accuracy: 0.97,
        charsTyped: 40,
        levelNumber: n,
      });
      expect(mastery.stars).toBe(3);
    }
  });

  it('gates BOTH precision and clear time for 2★ and 3★ across campaign levels and Megalodon Boss', () => {
    for (const [lv, isBoss] of [
      [1, false],
      [15, false],
      [30, false],
      [30, true],
    ] as const) {
      const t = isBoss ? getBossStarTargets() : getStarTargetsForLevel(lv);

      // 3★: meets BOTH 3★ clear time AND >=95% accuracy
      expect(
        calculateStageMastery({
          combatScore: 400,
          clearTimeSec: t.threeStarMaxClearSec,
          accuracy: 0.95,
          charsTyped: 40,
          livesRemaining: 2,
          levelNumber: lv,
          isBoss,
        }).stars,
      ).toBe(3);

      // Fast clear time (<= 3★ par) + 92% accuracy (<95%, >=90%) -> capped at 2★ by precision
      const accCapped2 = calculateStageMastery({
        combatScore: 400,
        clearTimeSec: t.threeStarMaxClearSec - 3,
        accuracy: 0.92,
        charsTyped: 40,
        levelNumber: lv,
        isBoss,
      });
      expect(accCapped2.stars).toBe(2);
      expect(accCapped2.metThreeStarTime).toBe(true);
      expect(accCapped2.metThreeStarAccuracy).toBe(false);
      expect(accCapped2.metTwoStarTime).toBe(true);
      expect(accCapped2.metTwoStarAccuracy).toBe(true);

      // Fast clear time (<= 3★ par) + 89% accuracy (<90%) -> capped at 1★ by precision!
      const accCapped1 = calculateStageMastery({
        combatScore: 400,
        clearTimeSec: t.threeStarMaxClearSec - 5,
        accuracy: 0.89,
        charsTyped: 40,
        levelNumber: lv,
        isBoss,
      });
      expect(accCapped1.stars).toBe(1);
      expect(accCapped1.metTwoStarTime).toBe(true);
      expect(accCapped1.metTwoStarAccuracy).toBe(false);

      // Flawless 100% accuracy + steady clear time (between 3★ and 2★ par) -> 2★
      const timeCapped2 = calculateStageMastery({
        combatScore: 400,
        clearTimeSec: t.threeStarMaxClearSec + 3,
        accuracy: 1.0,
        charsTyped: 40,
        levelNumber: lv,
        isBoss,
      });
      expect(timeCapped2.stars).toBe(2);
      expect(timeCapped2.metThreeStarTime).toBe(false);
      expect(timeCapped2.metThreeStarAccuracy).toBe(true);

      // Flawless 100% accuracy + slow clear time (> 2★ par) -> 1★ (clearing always gives >= 1★)
      const timeCapped1 = calculateStageMastery({
        combatScore: 400,
        clearTimeSec: t.twoStarMaxClearSec + 4,
        accuracy: 1.0,
        charsTyped: 40,
        levelNumber: lv,
        isBoss,
      });
      expect(timeCapped1.stars).toBe(1);
      expect(timeCapped1.metTwoStarTime).toBe(false);
      expect(timeCapped1.metTwoStarAccuracy).toBe(true);
    }
  });
});
