import { describe, it, expect } from 'vitest';
import {
  THREE_STAR_MIN_ACCURACY,
  TWO_STAR_MIN_ACCURACY,
  formatClearTime,
  formatParTime,
  getBossStarTargets,
  getReferenceHumanWpm,
  getStarTargetsForLevel,
  levelCatalog,
  mulberry32,
} from './index';
import { SpawnSystem } from '../game/systems/SpawnSystem';
import { ZapperSystem } from '../game/systems/ZapperSystem';
import { CREATURE_ARCHETYPES } from '../game/creatures/archetypes';
import { calculateStageMastery } from '../game/systems/ScoringSystem';

interface SimEnemy {
  archetype: keyof typeof CREATURE_ARCHETYPES;
  wordsQueue: string[];
  plateIdx: number;
  x: number;
  y: number;
  vy: number;
  speed: number;
}

/**
 * Simulates a full 4-wave level with real `SpawnSystem` (`maxActive` backpressure,
 * multi-plate Hammerheads/Tiger Sharks, Piranha Schools, Electric Jellyfish top-exits)
 * and non-frame-perfect human Shark Zapper usage at `wpm` words-per-minute (`cps = wpm / 12`).
 */
function simulateHumanLevelClearSec(params: {
  levelNumber: number;
  wpm: number;
  reactionSec: number;
  zapperMinActive: number;
  zapperReactionMs: number;
  seed: number;
}): number {
  const { levelNumber, wpm, reactionSec, zapperMinActive, zapperReactionMs, seed } = params;
  const cps = wpm / 12; // 1 standard word = 5 chars => wpm * 5 / 60 = wpm / 12 chars/sec
  const lvl = levelCatalog.findById(`level-${levelNumber}`)!;
  const ws = levelCatalog.findWaveScript(levelNumber)!;
  const rng = mulberry32(seed);

  const sys = new SpawnSystem(
    {
      wordsByLength: lvl.wordsByLength!,
      variantWeights: lvl.variantWeights!,
      baseSpawnRate: lvl.spawnRate,
      fishQuota: lvl.fishQuota!,
      maxActive: lvl.maxActive!,
      levelNumber,
      waveBeats: ws.waves,
    },
    rng,
  );
  sys.reset();
  const zapper = new ZapperSystem();

  let active: SimEnemy[] = [];
  let tMs = 0;
  let typingCooldownMs = 0;
  let zapperNoticeMs = 0;
  let currentTarget: SimEnemy | null = null;
  const dtMs = 25;

  while (tMs < 300_000) {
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

    // Realistic non-frame-perfect Zapper usage (waits for notice delay & crowd density)
    if (zapper.isFull() && active.length >= zapperMinActive) {
      zapperNoticeMs += dtMs;
      if (zapperNoticeMs >= zapperReactionMs) {
        active = [];
        currentTarget = null;
        typingCooldownMs = 0;
        zapperNoticeMs = 0;
        zapper.discharge();
      }
    } else {
      zapperNoticeMs = 0;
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
            typingCooldownMs = (0.20 + nextW.length / cps) * 1000;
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
      const rec = currentTarget.archetype === 'piranha' ? reactionSec * 0.45 : reactionSec;
      typingCooldownMs = (rec + w.length / cps) * 1000;
    }

    if (sys.isWaveScriptComplete() && active.length === 0) {
      break;
    }
  }

  return tMs / 1000;
}

describe('Clear-Time + Precision 1–3 Star Calibration across Levels 1–30 & Boss (starTargets.test.ts)', () => {
  it('formats elapsed clear times (M:SS.d) and integer par times (M:SS) cleanly without 0:60.0 rollover bugs', () => {
    expect(formatClearTime(0)).toBe('0:00.0');
    expect(formatClearTime(-3)).toBe('0:00.0');
    expect(formatClearTime(Number.NaN)).toBe('0:00.0');
    expect(formatClearTime(14.24)).toBe('0:14.2');
    expect(formatClearTime(23.04)).toBe('0:23.0');
    expect(formatClearTime(59.96)).toBe('1:00.0');
    expect(formatClearTime(65.8)).toBe('1:05.8');

    expect(formatParTime(23)).toBe('0:23');
    expect(formatParTime(60)).toBe('1:00');
    expect(formatParTime(105)).toBe('1:45');
  });

  it('calibrates every level 1..30 monotonically above WaveDirector spawn+breather floor with >= 11s 3★/2★ separation', () => {
    let prev3Star = 0;
    let prev2Star = 0;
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
      expect(targets.threeStarMaxClearSec).toBeGreaterThanOrEqual(exactWaveFloor + 6.5);
      expect(targets.threeStarMaxClearSec).toBeGreaterThanOrEqual(prev3Star);
      expect(targets.twoStarMaxClearSec).toBeGreaterThanOrEqual(prev2Star);
      expect(targets.twoStarMaxClearSec).toBeGreaterThanOrEqual(
        targets.threeStarMaxClearSec + 11,
      );
      expect(targets.threeStarMinAccuracy).toBe(THREE_STAR_MIN_ACCURACY);
      expect(targets.twoStarMinAccuracy).toBe(TWO_STAR_MIN_ACCURACY);

      prev3Star = targets.threeStarMaxClearSec;
      prev2Star = targets.twoStarMaxClearSec;
    }

    const bossTargets = getBossStarTargets();
    expect(bossTargets.spawnFloorSec).toBeGreaterThanOrEqual(16);
    expect(bossTargets.threeStarMaxClearSec).toBeGreaterThan(bossTargets.spawnFloorSec + 15);
    expect(bossTargets.twoStarMaxClearSec).toBeGreaterThan(bossTargets.threeStarMaxClearSec + 10);
    expect(bossTargets.threeStarMinAccuracy).toBe(0.95);
    expect(bossTargets.twoStarMinAccuracy).toBe(0.90);
  });

  it('multi-seed human WPM fairness: convex reference WPM (38->90 WPM brisk, gentler across Zones 3–5) earns 3★ and steady play earns >= 2★ across ALL 30 levels', () => {
    const seeds = [101, 202, 303, 404, 505, 606, 707, 808];

    // Verify convex reference WPM is strictly monotonic across 1..30 and gentler than linear across Zones 3–5
    expect(getReferenceHumanWpm(1)).toEqual({ briskWpm: 38, steadyWpm: 28 });
    expect(getReferenceHumanWpm(30)).toEqual({ briskWpm: 90, steadyWpm: 68 });
    for (let n = 1; n < 30; n++) {
      expect(getReferenceHumanWpm(n + 1).briskWpm).toBeGreaterThan(
        getReferenceHumanWpm(n).briskWpm,
      );
      expect(getReferenceHumanWpm(n + 1).steadyWpm).toBeGreaterThan(
        getReferenceHumanWpm(n).steadyWpm,
      );
    }
    for (let n = 11; n <= 25; n++) {
      const linearBrisk = 38 + ((n - 1) / 29) * 52;
      expect(getReferenceHumanWpm(n).briskWpm).toBeLessThan(linearBrisk);
    }

    // Zone-mean 3★ and 2★ par times increase strictly across Zones 1 < 2 < 3 < 4 < 5 < 6
    const zoneAvg3Star = Array.from({ length: 6 }, (_, z) => {
      let sum = 0;
      for (let lv = z * 5 + 1; lv <= z * 5 + 5; lv++) {
        sum += getStarTargetsForLevel(lv).threeStarMaxClearSec;
      }
      return sum / 5;
    });
    for (let z = 0; z < 5; z++) {
      expect(zoneAvg3Star[z + 1]).toBeGreaterThan(zoneAvg3Star[z]);
    }

    for (let n = 1; n <= 30; n++) {
      const targets = getStarTargetsForLevel(n);
      const { briskWpm: briskHumanWpm, steadyWpm: steadyHumanWpm } =
        getReferenceHumanWpm(n);

      const briskTimes = seeds
        .map((s) =>
          simulateHumanLevelClearSec({
            levelNumber: n,
            wpm: briskHumanWpm,
            reactionSec: 0.30,
            zapperMinActive: 5,
            zapperReactionMs: 350,
            seed: s * 31 + n,
          }),
        )
        .sort((a, b) => a - b);

      const steadyTimes = seeds
        .map((s) =>
          simulateHumanLevelClearSec({
            levelNumber: n,
            wpm: steadyHumanWpm,
            reactionSec: 0.45,
            zapperMinActive: 5,
            zapperReactionMs: 350,
            seed: s * 31 + n,
          }),
        )
        .sort((a, b) => a - b);

      // Upper-quartile / p87.5 seed (index 6 of 8) must still earn 3★ for brisk and >= 2★ for steady
      const briskP88 = briskTimes[6];
      const steadyP88 = steadyTimes[6];

      expect(briskP88).toBeLessThanOrEqual(targets.threeStarMaxClearSec);
      expect(steadyP88).toBeLessThanOrEqual(targets.twoStarMaxClearSec);

      expect(
        calculateStageMastery({
          combatScore: 500,
          clearTimeSec: briskP88,
          accuracy: 0.96,
          charsTyped: 40,
          levelNumber: n,
        }).stars,
      ).toBe(3);

      expect(
        calculateStageMastery({
          combatScore: 500,
          clearTimeSec: steadyP88,
          accuracy: 0.91,
          charsTyped: 40,
          levelNumber: n,
        }).stars,
      ).toBeGreaterThanOrEqual(2);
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
