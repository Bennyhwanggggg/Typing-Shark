import { describe, it, expect, beforeEach } from 'vitest';
import {
  THREE_STAR_MIN_ACCURACY,
  TWO_STAR_MIN_ACCURACY,
  describeStarVerdict,
  estimateHalfWordPillWidthPx,
  formatAccuracyPct,
  formatClearTime,
  formatParTime,
  getBossStarTargets,
  getReferenceHumanWpm,
  getStarTargetsForLevel,
  levelCatalog,
  mulberry32,
  roundAccuracyToTenthsPct,
} from './index';
import { SpawnSystem } from '../game/systems/SpawnSystem';
import { ZapperSystem } from '../game/systems/ZapperSystem';
import { BONUS_MILESTONE_LEVELS } from '../game/systems/ClamBonus';
import {
  CREATURE_ARCHETYPES,
  computeBarracudaSpeed,
  computeTigerEnrageMultiplier,
} from '../game/creatures/archetypes';
import { calculateStageMastery } from '../game/systems/ScoringSystem';
import { useRunStore } from '../state/runStore';

interface SimEnemy {
  archetype: keyof typeof CREATURE_ARCHETYPES;
  wordsQueue: string[];
  plateIdx: number;
  x: number;
  baseLevelSpeed: number;
  staggerSec: number;
  shockSec: number;
}

type SimPaceMode = 'brisk' | 'steady' | 'linger';

/**
 * Simulates a full 4-wave level with real `SpawnSystem` (`maxActive` backpressure,
 * multi-plate Hammerheads/Tiger Sharks, Piranha Schools, bounded Electric Jellyfish shock,
 * Barracuda stealth sprint), **strict full-`WordPill` on-screen visibility**
 * (`e.x <= viewportW - halfPill`), **mortal diver survival (`bites < 3`)**, and
 * realistic human Shark Zapper & emergency `Tab`-switch usage.
 */
function simulateHumanLevelClearSec(params: {
  levelNumber: number;
  wpm: number;
  reactionSec: number;
  mode: SimPaceMode;
  seed: number;
  viewportW?: number;
}): { clearTimeSec: number; bites: number; survived: boolean } {
  const {
    levelNumber,
    wpm,
    reactionSec,
    mode,
    seed,
    viewportW = 1920,
  } = params;
  const cps = wpm / 12;
  const lvl = levelCatalog.findById(`level-${levelNumber}`)!;
  const ws = levelCatalog.findWaveScript(levelNumber)!;
  const spawnRng = mulberry32(seed);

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
    spawnRng,
  );
  sys.reset();
  const zapper = new ZapperSystem();

  let active: SimEnemy[] = [];
  let tMs = 0;
  let typingCooldownMs = 0;
  let heldZapMs = 0;
  let currentTarget: SimEnemy | null = null;
  let bites = 0;
  const dtMs = 25;
  const dtSec = dtMs / 1000;
  const maxActive = lvl.maxActive ?? 6;
  const zapCrowd = Math.max(3, maxActive - 1);

  const effectiveSpeed = (e: SimEnemy): number => {
    const def = CREATURE_ARCHETYPES[e.archetype];
    let mult = def.baseSpeedMultiplier;
    if (e.archetype === 'barracuda') {
      mult = computeBarracudaSpeed(e.x, viewportW).speedMultiplier;
    } else if (e.archetype === 'tiger_shark') {
      mult *= computeTigerEnrageMultiplier(e.plateIdx);
    } else if (e.archetype === 'electric_jellyfish') {
      mult = 0.875;
    }
    if (e.staggerSec > 0) mult *= 0.12;
    if (e.shockSec > 0) mult *= 0.45;
    return Math.max(20, e.baseLevelSpeed * mult);
  };

  while (tMs < 240_000) {
    tMs += dtMs;
    const ramp = Math.min(1 + 0.25 * (tMs / 60_000), 1.6);

    const activeWords = active.flatMap((e) => e.wordsQueue.slice(e.plateIdx));
    const reqs = sys.tick(dtMs, active.length, activeWords);
    for (const r of reqs) {
      const schoolIdx = r.type === 'piranha' && r.schoolIndex !== undefined ? r.schoolIndex : 0;
      active.push({
        archetype: r.archetype,
        wordsQueue: r.wordsQueue,
        plateIdx: 0,
        x: viewportW + 68 + schoolIdx * 28,
        baseLevelSpeed: (lvl.baseSpeed ?? 60) * ramp,
        staggerSec: 0,
        shockSec: 0,
      });
    }

    for (let i = active.length - 1; i >= 0; i--) {
      const e = active[i];
      if (e.staggerSec > 0) e.staggerSec = Math.max(0, e.staggerSec - dtSec);
      if (e.shockSec > 0) e.shockSec = Math.max(0, e.shockSec - dtSec);
      e.x -= effectiveSpeed(e) * dtSec;
      if (e.x <= 110) {
        bites++;
        if (currentTarget === e) {
          currentTarget = null;
          typingCooldownMs = 0;
        }
        active.splice(i, 1);
        for (const other of active) {
          if (other.x <= 220) other.x += 90;
        }
        if (bites >= 3) {
          return { clearTimeSec: Number((tMs / 1000).toFixed(1)), bites, survived: false };
        }
      }
    }

    const minTti = active.reduce(
      (m, e) => Math.min(m, (e.x - 110) / effectiveSpeed(e)),
      Number.POSITIVE_INFINITY,
    );
    const waveDone = sys.isWaveScriptComplete();
    if (zapper.isFull() && active.length > 0) {
      if (
        mode === 'brisk' &&
        (active.length >= zapCrowd || minTti <= 2.8 || (waveDone && active.length >= 2))
      ) {
        active = [];
        currentTarget = null;
        typingCooldownMs = 0;
        zapper.discharge();
      } else if (mode === 'steady') {
        if (active.length >= zapCrowd || (waveDone && active.length >= 2)) {
          heldZapMs += dtMs;
        }
        if (heldZapMs >= 750 || minTti <= 2.2) {
          active = [];
          currentTarget = null;
          typingCooldownMs = 0;
          heldZapMs = 0;
          zapper.discharge();
        }
      } else if (mode === 'linger') {
        if (!waveDone && active.length >= maxActive && minTti <= 0.55) {
          active = [];
          currentTarget = null;
          typingCooldownMs = 0;
          zapper.discharge();
        } else if (minTti <= 0.45 && active.length >= 2) {
          active = [];
          currentTarget = null;
          typingCooldownMs = 0;
          zapper.discharge();
        }
      }
    } else {
      heldZapMs = 0;
    }

    // Human emergency Tab-switch when an untargeted visible threat gets within 1.4s of diver
    if (currentTarget && typingCooldownMs > 0) {
      const curTti = (currentTarget.x - 110) / effectiveSpeed(currentTarget);
      if (curTti > 2.0) {
        const imminentOther = active.find((o) => {
          if (o === currentTarget) return false;
          const halfPill = estimateHalfWordPillWidthPx(o.wordsQueue[o.plateIdx].length);
          if (o.x > viewportW - halfPill) return false;
          const tti = (o.x - 110) / effectiveSpeed(o);
          const killSec = o.wordsQueue[o.plateIdx].length / cps;
          return tti <= 1.4 && killSec + 0.12 < tti;
        });
        if (imminentOther) {
          currentTarget = imminentOther;
          typingCooldownMs =
            (0.12 + currentTarget.wordsQueue[currentTarget.plateIdx].length / cps) * 1000;
        }
      }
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
            if (currentTarget.archetype === 'electric_jellyfish') {
              for (const other of active) {
                if (other !== currentTarget) {
                  other.shockSec = Math.max(other.shockSec, 0.5);
                }
              }
            }
            active.splice(idx, 1);
          } else {
            zapper.gainAmount(def.plateZapperGain);
            const nextHalfPill = estimateHalfWordPillWidthPx(
              currentTarget.wordsQueue[currentTarget.plateIdx].length,
            );
            currentTarget.x = Math.min(
              viewportW - nextHalfPill - 16,
              currentTarget.x + def.plateKnockbackPx,
            );
            currentTarget.staggerSec = def.plateStaggerMs / 1000;
          }
        }
        currentTarget = null;
      }
    }

    if (typingCooldownMs <= 0 && !currentTarget && active.length > 0) {
      // Strict B1 guard: only target words whose entire WordPill is inside viewportW!
      const visible = active.filter((e) => {
        const halfPill = estimateHalfWordPillWidthPx(e.wordsQueue[e.plateIdx].length);
        return e.x <= viewportW - halfPill;
      });
      let eligible = visible;
      if (mode === 'linger') {
        const waveSt = sys.getWaveStatus();
        const remPlatesSum = active.reduce(
          (s, e) => s + (e.wordsQueue.length - e.plateIdx),
          0,
        );
        if (!waveDone && zapper.isFull() && active.length >= maxActive) {
          eligible = [];
        } else if (!waveDone && zapper.isFull() && active.length < maxActive) {
          eligible = visible.filter((e) => (e.x - 110) / effectiveSpeed(e) <= 2.2);
        } else if (waveSt.waveIndex === 3 && active.length === 2 && remPlatesSum <= 2) {
          eligible = visible.filter((e) => (e.x - 110) / effectiveSpeed(e) <= 1.6);
        } else if (active.length === 1) {
          eligible = visible.filter((e) => (e.x - 110) / effectiveSpeed(e) <= 1.2);
        } else if (active.length >= maxActive && minTti > 3.8) {
          eligible = [];
        }
      } else if (mode === 'steady' && zapper.isFull() && active.length >= zapCrowd && minTti > 2.2) {
        eligible = [];
      }

      if (eligible.length > 0) {
        const nearFullZap = mode !== 'linger' && zapper.chargePct() >= 76 && minTti > 1.8;
        eligible.sort((a, b) => {
          const ttiA = (a.x - 110) / effectiveSpeed(a);
          const ttiB = (b.x - 110) / effectiveSpeed(b);
          const curKillA = a.wordsQueue[a.plateIdx].length / cps;
          const curKillB = b.wordsQueue[b.plateIdx].length / cps;
          const remPlatesA = a.wordsQueue.length - a.plateIdx;
          const remPlatesB = b.wordsQueue.length - b.plateIdx;
          if (nearFullZap) {
            return curKillA + (remPlatesA - 1) * 5.0 - (curKillB + (remPlatesB - 1) * 5.0);
          }
          if (ttiA - curKillA < 2.4 || ttiB - curKillB < 2.4) {
            return ttiA - curKillA - (ttiB - curKillB);
          }
          const scoreA =
            curKillA +
            (remPlatesA - 1) * 3.0 -
            (a.archetype === 'electric_jellyfish' ? 1.2 : 0);
          const scoreB =
            curKillB +
            (remPlatesB - 1) * 3.0 -
            (b.archetype === 'electric_jellyfish' ? 1.2 : 0);
          return scoreA - scoreB;
        });
        currentTarget = eligible[0];
        const w = currentTarget.wordsQueue[currentTarget.plateIdx];
        const rec = currentTarget.archetype === 'piranha' ? reactionSec * 0.45 : reactionSec;
        typingCooldownMs = (rec + w.length / cps) * 1000;
      }
    }

    if (sys.isWaveScriptComplete() && active.length === 0) {
      break;
    }
  }

  return { clearTimeSec: Number((tMs / 1000).toFixed(1)), bites, survived: bites < 3 };
}

describe('Stricter Clear-Time + Precision 1–3 Star Calibration across Levels 1–30, Bonus & Boss (starTargets.test.ts)', () => {
  beforeEach(() => {
    useRunStore.getState().resetProgress();
  });

  it('formats clear times (M:SS.d), par times (M:SS), tenths-aligned accuracy, and NaN-safe star verdicts cleanly', () => {
    expect(formatClearTime(0)).toBe('0:00.0');
    expect(formatClearTime(-3)).toBe('0:00.0');
    expect(formatClearTime(Number.NaN)).toBe('0:00.0');
    expect(formatClearTime(14.24)).toBe('0:14.2');
    expect(formatClearTime(26.04)).toBe('0:26.0');
    expect(formatClearTime(59.96)).toBe('1:00.0');
    expect(formatClearTime(65.8)).toBe('1:05.8');

    expect(formatParTime(26)).toBe('0:26');
    expect(formatParTime(60)).toBe('1:00');
    expect(formatParTime(73)).toBe('1:13');

    expect(THREE_STAR_MIN_ACCURACY).toBe(0.97);
    expect(TWO_STAR_MIN_ACCURACY).toBe(0.93);

    // M1: tenths-of-a-percent rounding aligns gate & display ("97.0%" never pairs with "below 97%")
    expect(roundAccuracyToTenthsPct(129 / 133)).toBe(0.97);
    expect(formatAccuracyPct(129 / 133)).toBe('97.0%');
    expect(formatAccuracyPct(Number.NaN)).toBe('0.0%');

    const m3Borderline = calculateStageMastery({
      combatScore: 400,
      clearTimeSec: 22.0,
      accuracy: 129 / 133, // 96.992% -> rounds to 97.0%
      charsTyped: 133,
      levelNumber: 1,
    });
    expect(m3Borderline.stars).toBe(3);
    expect(m3Borderline.metThreeStarAccuracy).toBe(true);
    expect(describeStarVerdict(m3Borderline)).toContain('3★ Stage Mastery!');
    expect(describeStarVerdict(m3Borderline)).toContain('≥97%');

    const m2AccMiss = calculateStageMastery({
      combatScore: 400,
      clearTimeSec: 22.0,
      accuracy: 0.95,
      charsTyped: 20,
      levelNumber: 1,
    });
    expect(m2AccMiss.stars).toBe(2);
    expect(describeStarVerdict(m2AccMiss)).toContain('95.0% accuracy was below 97%');

    const m2TimeMiss = calculateStageMastery({
      combatScore: 400,
      clearTimeSec: 29.5,
      accuracy: 1.0,
      charsTyped: 20,
      levelNumber: 1,
    });
    expect(m2TimeMiss.stars).toBe(2);
    expect(describeStarVerdict(m2TimeMiss)).toContain('+3.5s over the 0:26 3★ time target');

    const m1BothMiss = calculateStageMastery({
      combatScore: 400,
      clearTimeSec: 38.0,
      accuracy: 0.88,
      charsTyped: 20,
      levelNumber: 1,
    });
    expect(m1BothMiss.stars).toBe(1);
    expect(describeStarVerdict(m1BothMiss)).toContain('≥93% accuracy for 2★');

    // Direct call with raw NaN accuracy must never emit "NaN%"
    expect(describeStarVerdict({ ...m2AccMiss, accuracy: Number.NaN })).not.toContain('NaN');
  });

  it('calibrates every level 1..30 monotonically (26..67s for 3★, 33..73s for 2★) and Boss (18.5s floor, 28s/36s)', () => {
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

      const minGap = n <= 5 ? 7 : n <= 15 ? 9 : n <= 25 ? 7 : 6;
      expect(targets.levelNumber).toBe(n);
      expect(targets.spawnFloorSec).toBeCloseTo(exactWaveFloor, 1);
      expect(targets.threeStarMaxClearSec).toBeGreaterThanOrEqual(exactWaveFloor + 6.0);
      // Guard against the old bloated 84s..109s auto-3★ par times in Zones 4-6
      expect(targets.threeStarMaxClearSec).toBeLessThanOrEqual(68);
      expect(targets.twoStarMaxClearSec).toBeLessThanOrEqual(75);
      expect(targets.threeStarMaxClearSec).toBeGreaterThanOrEqual(prev3Star);
      expect(targets.twoStarMaxClearSec).toBeGreaterThanOrEqual(prev2Star);
      expect(targets.twoStarMaxClearSec).toBeGreaterThanOrEqual(
        targets.threeStarMaxClearSec + minGap,
      );
      expect(targets.threeStarMinAccuracy).toBe(0.97);
      expect(targets.twoStarMinAccuracy).toBe(0.93);

      prev3Star = targets.threeStarMaxClearSec;
      prev2Star = targets.twoStarMaxClearSec;
    }

    const bossTargets = getBossStarTargets();
    expect(bossTargets.spawnFloorSec).toBe(18.5);
    expect(bossTargets.threeStarMaxClearSec).toBe(28);
    expect(bossTargets.twoStarMaxClearSec).toBe(36);
    expect(bossTargets.threeStarMinAccuracy).toBe(0.97);
    expect(bossTargets.twoStarMinAccuracy).toBe(0.93);
  });

  it('mortal-diver (bites < 3) + full-WordPill-on-screen human simulation: brisk+accurate = 3★, fast+sloppy < 3★, steady = 2★, and lingering = 1★ across ALL 30 levels', () => {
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
      const { briskWpm: refBrisk } = getReferenceHumanWpm(n);
      const p01 = (refBrisk - 38) / 52;
      const zBoost =
        n >= 26 ? 42 + (n - 26) * 6.5 : n >= 21 ? 10 + (n - 21) * 4.0 : n >= 16 ? (n - 15) * 1.5 : 0;
      const briskHumanWpm = 42 + p01 * 48 + zBoost;
      const steadyHumanWpm = n >= 16 ? briskHumanWpm + 4 : 32 + p01 * 40;
      const steadyReactionSec = n >= 16 ? 0.28 : 0.38;

      const briskRuns = seeds.map((s) =>
        simulateHumanLevelClearSec({
          levelNumber: n,
          wpm: briskHumanWpm,
          reactionSec: 0.27,
          mode: 'brisk',
          seed: s * 31 + n,
        }),
      );
      const steadyRuns = seeds.map((s) =>
        simulateHumanLevelClearSec({
          levelNumber: n,
          wpm: steadyHumanWpm,
          reactionSec: steadyReactionSec,
          mode: 'steady',
          seed: s * 31 + n,
        }),
      );
      const lingeringRuns = seeds.map((s) =>
        simulateHumanLevelClearSec({
          levelNumber: n,
          wpm: Math.max(briskHumanWpm + 55, 155),
          reactionSec: 0.08,
          mode: 'linger',
          seed: s * 31 + n,
        }),
      );

      // Every single simulated run across all 30 levels must survive with < 3 diver bites!
      for (const run of [...briskRuns, ...steadyRuns, ...lingeringRuns]) {
        expect(run.survived).toBe(true);
        expect(run.bites).toBeLessThan(3);
      }

      const briskTimes = briskRuns.map((r) => r.clearTimeSec).sort((a, b) => a - b);
      const steadyTimes = steadyRuns.map((r) => r.clearTimeSec).sort((a, b) => a - b);
      const lingeringTimes = lingeringRuns.map((r) => r.clearTimeSec).sort((a, b) => a - b);

      const briskP88 = briskTimes[6];
      const steadyP88 = steadyTimes[6];
      const lingeringP50 = lingeringTimes[4];

      expect(Math.round(briskP88 * 10) / 10).toBeLessThanOrEqual(
        targets.threeStarMaxClearSec,
      );
      expect(Math.round(steadyP88 * 10) / 10).toBeLessThanOrEqual(
        targets.twoStarMaxClearSec,
      );
      expect(Math.round(lingeringP50 * 10) / 10).toBeGreaterThan(
        targets.twoStarMaxClearSec,
      );

      // 1. Fast + Accurate (>= 97%) => 3★
      expect(
        calculateStageMastery({
          combatScore: 500,
          clearTimeSec: briskP88,
          accuracy: 0.98,
          charsTyped: 45,
          levelNumber: n,
        }).stars,
      ).toBe(3);

      // 2. Fast + Sloppy (95.5% accuracy < 97%) => 2★ (NOT 3★!)
      expect(
        calculateStageMastery({
          combatScore: 500,
          clearTimeSec: briskP88,
          accuracy: 0.955,
          charsTyped: 45,
          levelNumber: n,
        }).stars,
      ).toBe(2);

      // 3. Fast + Very Sloppy (91.0% accuracy < 93%) => 1★
      expect(
        calculateStageMastery({
          combatScore: 500,
          clearTimeSec: briskP88,
          accuracy: 0.91,
          charsTyped: 45,
          levelNumber: n,
        }).stars,
      ).toBe(1);

      // 4. Steady + Solid Accuracy (94.5%) => 2★
      expect(
        calculateStageMastery({
          combatScore: 500,
          clearTimeSec: steadyP88,
          accuracy: 0.945,
          charsTyped: 45,
          levelNumber: n,
        }).stars,
      ).toBe(2);

      // 5. Flawless 100% Accuracy + Surviving Lingering Clear => 1★ (NOT 2★ or 3★!)
      expect(
        calculateStageMastery({
          combatScore: 500,
          clearTimeSec: lingeringP50,
          accuracy: 1.0,
          charsTyped: 45,
          levelNumber: n,
        }).stars,
      ).toBe(1);
    }
  });

  it('gates BOTH precision and clear time consistently across Clam & Pearl milestone levels [5,10,15,20,25,30] and Megalodon Boss without bonus-stage star/time contamination', () => {
    expect(BONUS_MILESTONE_LEVELS).toEqual([5, 10, 15, 20, 25, 30]);

    for (const [lv, isBoss] of [
      [1, false],
      [5, false],
      [10, false],
      [15, false],
      [20, false],
      [25, false],
      [30, false],
      [30, true],
    ] as const) {
      const t = isBoss ? getBossStarTargets() : getStarTargetsForLevel(lv);

      expect(
        calculateStageMastery({
          combatScore: 400,
          clearTimeSec: t.threeStarMaxClearSec,
          accuracy: 0.97,
          charsTyped: 50,
          livesRemaining: 2,
          levelNumber: lv,
          isBoss,
        }).stars,
      ).toBe(3);

      const accCapped2 = calculateStageMastery({
        combatScore: 400,
        clearTimeSec: t.threeStarMaxClearSec - 3,
        accuracy: 0.95,
        charsTyped: 50,
        levelNumber: lv,
        isBoss,
      });
      expect(accCapped2.stars).toBe(2);
      expect(accCapped2.metThreeStarTime).toBe(true);
      expect(accCapped2.metThreeStarAccuracy).toBe(false);

      const accCapped1 = calculateStageMastery({
        combatScore: 400,
        clearTimeSec: t.threeStarMaxClearSec - 5,
        accuracy: 0.92,
        charsTyped: 50,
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
        charsTyped: 50,
        levelNumber: lv,
        isBoss,
      });
      expect(timeCapped2.stars).toBe(2);
      expect(timeCapped2.metThreeStarTime).toBe(false);
      expect(timeCapped2.metThreeStarAccuracy).toBe(true);

      const timeCapped1 = calculateStageMastery({
        combatScore: 400,
        clearTimeSec: t.twoStarMaxClearSec + 3,
        accuracy: 1.0,
        charsTyped: 50,
        levelNumber: lv,
        isBoss,
      });
      expect(timeCapped1.stars).toBe(1);
      expect(timeCapped1.metTwoStarTime).toBe(false);
      expect(timeCapped1.metTwoStarAccuracy).toBe(true);
    }

    // Verify Clam & Pearl Bonus Stage completion never alters campaign levelStars, clear times, or accuracy
    const store = useRunStore.getState();
    for (let idx = 0; idx < BONUS_MILESTONE_LEVELS.length; idx++) {
      const lv = BONUS_MILESTONE_LEVELS[idx];
      const zoneNum = idx + 1;
      useRunStore.getState().setLevelIndex(lv);
      useRunStore.getState().recordLevelWin(500, 30, 49, 50, 3);
      const beforeBonus = useRunStore.getState();
      const starsSnapshot = { ...beforeBonus.levelStars };
      const clearTimeSnapshot = beforeBonus.totalClearTimeSec;
      const accSnapshot = beforeBonus.cumulativeAccuracy();

      store.recordBonusScore(zoneNum, 750);
      const afterBonus = useRunStore.getState();
      expect(afterBonus.levelStars).toEqual(starsSnapshot);
      expect(afterBonus.totalClearTimeSec).toBe(clearTimeSnapshot);
      expect(afterBonus.cumulativeAccuracy()).toBe(accSnapshot);
    }
  });
});
