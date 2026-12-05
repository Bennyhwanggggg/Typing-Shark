/**
 * Calibrated 1–3 Star Mastery clear-time & precision thresholds (`starTargets.ts`).
 *
 * Derives each level's 2-Star and 3-Star par clear times (`1..30`) from BOTH:
 *   1. Its `WaveDirector` 4-beat spawn floor + inter-wave / `2.0 s` Diver Descent
 *      breathers + full-`WordPill` on-screen viewport entry (`68 + halfPill`) across
 *      `waitForActiveAtMost` drain gates + small-`maxActive` Piranha School stalls, AND
 *   2. Concurrent typing + Shark Zapper screen-wipe cadence with smooth saturating
 *      `maxActive` backpressure calibrated to mortal-diver human paces along the
 *      convex `getReferenceHumanWpm` curve (`~42 -> 90 WPM` brisk for `3★`,
 *      `~32 -> 72 WPM` steady for `2★`),
 * gated jointly with tenths-aligned typing precision (`>= 97.0%` for `3★`, `>= 93.0%` for `2★`)
 * across all 30 campaign levels and the Megalodon Final Boss.
 */
import type {
  Level,
  LevelStarTargets,
  StageMasteryBreakdown,
  WordsByLength,
} from '../types/dto';
import { levelCatalog } from './levelRepository';
import {
  buildWaveScript,
  type CreatureArchetypeKey,
  type WaveScript,
} from './waveScripts';
import { meanWordLength } from './wordDifficulty';

/** Minimum precision (accuracy) required for 2-Star Mastery (`93.0%`). */
export const TWO_STAR_MIN_ACCURACY = 0.93;

/** Minimum precision (accuracy) required for 3-Star Mastery (`97.0%`). */
export const THREE_STAR_MIN_ACCURACY = 0.97;

/** Right-edge off-screen spawn margin (`spawnX = viewportW + 68` in `GameScene.ts`). */
const OFF_SCREEN_SPAWN_MARGIN_PX = 68;

/**
 * Estimates half of a `21px` `WordPill`'s rendered pixel width (`CreatureRig.ts`)
 * for a word of `wordLen` characters so par times and simulations only assume
 * readability once the full pill has entered `<= viewportW - halfPill`.
 */
export function estimateHalfWordPillWidthPx(wordLen: number): number {
  const safeLen = Number.isFinite(wordLen) ? Math.max(1, wordLen) : 4;
  const rawMeasuredW = Math.ceil(safeLen * 12.6 + 3);
  const pillWidth = Math.max(rawMeasuredW + 24, 36);
  return pillWidth / 2;
}

/**
 * Rounds an accuracy ratio `[0, 1]` to tenths-of-a-percent precision (`0.001` steps,
 * e.g. `0.9699 -> 0.970`) matching `formatAccuracyPct` (`"97.0%"`), so players never
 * see `"97.0% accuracy was below 97%"` on borderline integer keystroke ratios.
 */
export function roundAccuracyToTenthsPct(accuracy: number): number {
  if (Number.isNaN(accuracy)) return 0;
  const clamped = Math.max(0, Math.min(1, accuracy));
  return Math.round(clamped * 1000) / 1000;
}

/**
 * Formats an accuracy ratio `[0, 1]` to `0.1%` precision (e.g. `"97.0%"`, `"100.0%"`)
 * using the exact same `Math.round(clamped * 1000)` tenths-percent integer as
 * `roundAccuracyToTenthsPct`.
 */
export function formatAccuracyPct(accuracy: number): string {
  const tenthsPct = Math.round(roundAccuracyToTenthsPct(accuracy) * 1000);
  return `${(tenthsPct / 10).toFixed(1)}%`;
}

/**
 * Convex human reference typing paces (`3★` brisk vs `2★` steady WPM) across
 * Levels `1..30`, easing mid-campaign Zones 3–5 (`11..25`) relative to linear
 * interpolation while preserving Zone 1–2 onboarding (`38/28 -> 54.1/40.4 WPM`)
 * and the Zone 6 Hadal Trench climax (`90/68 WPM` at Level 30).
 */
export function getReferenceHumanWpm(levelNumber: number): {
  briskWpm: number;
  steadyWpm: number;
} {
  const clampedLv = Number.isFinite(levelNumber)
    ? Math.min(30, Math.max(1, Math.floor(levelNumber || 1)))
    : 1;
  let progress01 = (clampedLv - 1) / 29;
  if (clampedLv >= 11 && clampedLv <= 25) {
    // Gentle mid-campaign relief across Zones 3, 4, and 5 (peaks at L18–20, reconnects smoothly toward Zone 6)
    const midWindow = Math.sin(((clampedLv - 10) / 16) * Math.PI);
    progress01 = Math.max(9 / 29, progress01 - 0.085 * midWindow);
  }
  return {
    briskWpm: 38 + progress01 * 52,
    steadyWpm: 28 + progress01 * 40,
  };
}

type BucketKey = 'short' | 'medium' | 'long' | 'xlong';

const ARCHETYPE_PLATE_SPECS: Readonly<
  Record<
    Exclude<CreatureArchetypeKey, 'piranha'>,
    {
      readonly chains: readonly (readonly BucketKey[])[];
      readonly killZapOverride: number | null;
      readonly plateZapGain: number;
    }
  >
> = {
  reef_shark: {
    chains: [['short', 'medium', 'long', 'xlong']],
    killZapOverride: null,
    plateZapGain: 0,
  },
  electric_jellyfish: {
    chains: [['short', 'medium', 'long', 'xlong']],
    killZapOverride: 12,
    plateZapGain: 0,
  },
  barracuda: {
    chains: [['medium', 'short', 'long', 'xlong']],
    killZapOverride: null,
    plateZapGain: 0,
  },
  great_white: {
    chains: [['long', 'xlong', 'medium', 'short']],
    killZapOverride: null,
    plateZapGain: 0,
  },
  hammerhead: {
    chains: [
      ['short', 'medium', 'long', 'xlong'],
      ['medium', 'long', 'short', 'xlong'],
    ],
    killZapOverride: null,
    plateZapGain: 4,
  },
  tiger_shark: {
    chains: [
      ['medium', 'short', 'long', 'xlong'],
      ['long', 'medium', 'xlong', 'short'],
      ['xlong', 'long', 'medium', 'short'],
    ],
    killZapOverride: 12,
    plateZapGain: 4,
  },
  anglerfish: {
    chains: [['xlong', 'long', 'medium', 'short']],
    killZapOverride: null,
    plateZapGain: 0,
  },
};

function resolveBucketMeanLength(
  wbl: WordsByLength | undefined,
  chain: readonly BucketKey[],
  fallbackMean: number,
): number {
  if (!wbl) return fallbackMean;
  for (const key of chain) {
    const bucket = wbl[key];
    if (bucket && bucket.length > 0) {
      return meanWordLength(bucket);
    }
  }
  return fallbackMean;
}

export const MAX_DISPLAY_SECONDS = 359_999.9;

/**
 * Formats an elapsed clear time in seconds as `M:SS.d` (e.g. `0:00.0`, `0:17.4`, `1:05.8`),
 * rounding in integer tenths so `59.96s` rolls cleanly to `1:00.0` (never `0:60.0`),
 * and clamping extreme finite values so `1e308` never overflows to `Infinity:NaN.NaN`.
 */
export function formatClearTime(seconds: number): string {
  const safeSec = Number.isFinite(seconds)
    ? Math.min(MAX_DISPLAY_SECONDS, Math.max(0, seconds))
    : 0;
  const totalTenths = Math.round(safeSec * 10);
  const minutes = Math.floor(totalTenths / 600);
  const remTenths = totalTenths % 600;
  const wholeSeconds = Math.floor(remTenths / 10);
  const tenths = remTenths % 10;
  return `${minutes}:${String(wholeSeconds).padStart(2, '0')}.${tenths}`;
}

/**
 * Formats an integer par clear-time threshold in seconds as `M:SS` (e.g. `0:26`, `1:17`).
 */
export function formatParTime(seconds: number): string {
  const safeSec = Number.isFinite(seconds)
    ? Math.min(359_999, Math.max(0, Math.round(seconds)))
    : 0;
  const minutes = Math.floor(safeSec / 60);
  const remSeconds = safeSec % 60;
  return `${minutes}:${String(remSeconds).padStart(2, '0')}`;
}

/**
 * Produces a concise player-facing explanation of why a completed stage earned
 * `1★`, `2★`, or `3★`, highlighting whether clear time, accuracy, or both
 * gated the next star tier.
 */
export function describeStarVerdict(
  mastery: Pick<
    StageMasteryBreakdown,
    | 'stars'
    | 'clearTimeSec'
    | 'accuracy'
    | 'threeStarMaxClearSec'
    | 'twoStarMaxClearSec'
    | 'threeStarMinAccuracy'
    | 'twoStarMinAccuracy'
    | 'metThreeStarTime'
    | 'metThreeStarAccuracy'
    | 'metTwoStarTime'
    | 'metTwoStarAccuracy'
  >,
  options?: { isBoss?: boolean },
): string {
  const stageNoun = options?.isBoss ? 'Boss' : 'Stage';
  const threePar = formatParTime(mastery.threeStarMaxClearSec);
  const twoPar = formatParTime(mastery.twoStarMaxClearSec);
  const threeAccPct = Math.round(mastery.threeStarMinAccuracy * 100);
  const twoAccPct = Math.round(mastery.twoStarMinAccuracy * 100);
  const actualAccPct = formatAccuracyPct(mastery.accuracy);
  const roundedClearSec = Number.isFinite(mastery.clearTimeSec)
    ? Math.round(Math.max(0, mastery.clearTimeSec) * 10) / 10
    : mastery.twoStarMaxClearSec + 1;

  if (mastery.stars >= 3) {
    return `3★ ${stageNoun} Mastery! Cleared in ≤${threePar} with ≥${threeAccPct}% accuracy.`;
  }

  if (mastery.stars === 2) {
    if (!mastery.metThreeStarTime && mastery.metThreeStarAccuracy) {
      const overSec = Math.max(0.1, roundedClearSec - mastery.threeStarMaxClearSec).toFixed(1);
      return `2★ — High accuracy (${actualAccPct}), but +${overSec}s over the ${threePar} 3★ time target.`;
    }
    if (
      mastery.metThreeStarTime &&
      !mastery.metThreeStarAccuracy &&
      roundAccuracyToTenthsPct(mastery.accuracy) < mastery.threeStarMinAccuracy
    ) {
      return `2★ — Beat the ${threePar} 3★ time target, but ${actualAccPct} accuracy was below ${threeAccPct}%.`;
    }
    return `2★ — Reach ≤${threePar} clear time and ≥${threeAccPct}% accuracy for 3★.`;
  }

  if (!mastery.metTwoStarTime && mastery.metTwoStarAccuracy) {
    const overSec = Math.max(0.1, roundedClearSec - mastery.twoStarMaxClearSec).toFixed(1);
    return `1★ — Solid accuracy (${actualAccPct}), but +${overSec}s over the ${twoPar} 2★ time target.`;
  }
  if (
    mastery.metTwoStarTime &&
    !mastery.metTwoStarAccuracy &&
    roundAccuracyToTenthsPct(mastery.accuracy) < mastery.twoStarMinAccuracy
  ) {
    return `1★ — Beat the ${twoPar} 2★ time target, but ${actualAccPct} accuracy was below ${twoAccPct}%.`;
  }
  return `1★ — Clear in ≤${twoPar} with ≥${twoAccPct}% accuracy for 2★ (≤${threePar} & ≥${threeAccPct}% for 3★).`;
}

/**
 * Computes calibrated 2-Star and 3-Star par clear-time targets directly from
 * a `Level` and its 4-beat `WaveScript`, modeling:
 *   - Unconstrained `WaveDirector` emission + inter-wave / `2.0 s` Diver Descent breathers,
 *   - Full-`WordPill` on-screen viewport entry (`68 + halfPill`) on `waitForActiveAtMost === 0`
 *     gates + small-`maxActive` Piranha School stalls, and
 *   - Concurrent typing + Shark Zapper screen-wipe throughput with smooth saturating `maxActive`
 *     backpressure calibrated to convex human typing paces (`getReferenceHumanWpm`).
 */
export function computeStarTargetsFromLevel(
  levelNumber: number,
  level: Pick<
    Level,
    'spawnRate' | 'baseSpeed' | 'fishQuota' | 'maxActive' | 'words' | 'wordsByLength' | 'variantWeights'
  >,
  waveScript?: WaveScript,
): LevelStarTargets {
  const clampedLv = Number.isFinite(levelNumber)
    ? Math.min(30, Math.max(1, Math.floor(levelNumber || 1)))
    : 1;
  const quota =
    level.fishQuota !== undefined && Number.isFinite(level.fishQuota)
      ? Math.max(1, Math.round(level.fishQuota))
      : 5;
  const maxActive =
    level.maxActive !== undefined && Number.isFinite(level.maxActive)
      ? Math.max(2, Math.round(level.maxActive))
      : 6;
  const vw = level.variantWeights ?? {
    blueShark: 0.4,
    orangeShark: 0.2,
    greenShark: 0.2,
    jelly: 0.1,
    piranha: 0.1,
  };
  const script = waveScript ?? buildWaveScript(clampedLv, quota, vw);
  const baseRate = Number.isFinite(level.spawnRate) ? Math.max(0.1, level.spawnRate) : 0.5;
  const baseSpeed =
    level.baseSpeed !== undefined && Number.isFinite(level.baseSpeed)
      ? Math.max(20, level.baseSpeed)
      : 60;
  const fallbackMeanLen =
    Array.isArray(level.words) && level.words.length > 0 ? meanWordLength(level.words) : 4;

  // 1. Exact WaveDirector unconstrained spawn floor + expected per-beat typing & Zapper workload
  let rawSpawnFloorSec = 0;
  let interWaveBreathersSec = 0;
  let gatedTransitions = 0;
  let zeroGateTransitions = 0;
  let expectedTypedChars = 0;
  let expectedWordSwitches = 0;
  let expectedPlateSwitches = 0;
  let expectedPiranhaSlots = 0;
  let expectedZapperPct = 0;

  for (const beat of script.waves) {
    const effectiveRate = baseRate * beat.spawnRateMultiplier;
    rawSpawnFloorSec += beat.quota / effectiveRate;
    rawSpawnFloorSec += beat.breatherAfterMs / 1000;
    interWaveBreathersSec += beat.breatherAfterMs / 1000;
    if (beat.waitForActiveAtMost !== null && beat.waitForActiveAtMost !== undefined) {
      gatedTransitions += 1;
      if (beat.waitForActiveAtMost === 0) {
        zeroGateTransitions += 1;
      }
    }

    const aw = beat.archetypeWeights ?? {};
    const entries = (Object.entries(aw) as Array<[CreatureArchetypeKey, number | undefined]>).filter(
      ([, w]) => (w ?? 0) > 0,
    );
    const weightSum = entries.reduce((sum, [, w]) => sum + (w ?? 0), 0);

    const accumulateArchetypeSlot = (arch: CreatureArchetypeKey, slotWeight: number): void => {
      if (arch === 'piranha') {
        expectedTypedChars += 4.0 * slotWeight;
        expectedPiranhaSlots += slotWeight;
        expectedZapperPct += 8.0 * slotWeight;
        return;
      }
      const spec = ARCHETYPE_PLATE_SPECS[arch] ?? ARCHETYPE_PLATE_SPECS.reef_shark;
      let creatureChars = 0;
      let finalPlateLen = fallbackMeanLen;
      for (const chain of spec.chains) {
        finalPlateLen = resolveBucketMeanLength(level.wordsByLength, chain, fallbackMeanLen);
        creatureChars += finalPlateLen;
      }
      const extraPlates = Math.max(0, spec.chains.length - 1);
      const zapGain =
        extraPlates * spec.plateZapGain + (spec.killZapOverride ?? finalPlateLen * 2);
      // Multi-plate apex sharks are preferentially cleared by full-screen Shark Zapper discharges
      const plateZapBias = extraPlates > 0 ? 0.82 : 1.0;

      expectedTypedChars += creatureChars * plateZapBias * slotWeight;
      expectedWordSwitches += slotWeight;
      expectedPlateSwitches += extraPlates * plateZapBias * slotWeight;
      expectedZapperPct += zapGain * slotWeight;
    };

    const guaranteed = beat.guaranteedArchetypes ?? [];
    const guaranteedCount = Math.min(beat.quota, guaranteed.length);
    for (let i = 0; i < guaranteedCount; i++) {
      accumulateArchetypeSlot(guaranteed[i], 1);
    }
    const remainingQuota = beat.quota - guaranteedCount;
    if (remainingQuota > 0 && weightSum > 0) {
      for (const [arch, w] of entries) {
        accumulateArchetypeSlot(arch, remainingQuota * ((w ?? 0) / weightSum));
      }
    } else if (remainingQuota > 0) {
      accumulateArchetypeSlot('reef_shark', remainingQuota);
    }
  }

  // 2. Shark Zapper screen-wipe fraction across dense waves
  const totalSlots = Math.max(1, script.totalQuota);
  const avgZapPerSlot = expectedZapperPct / totalSlots;
  const wipedSlotsPerDischarge =
    maxActive <= 3 ? 0 : Math.min(maxActive * 0.58, (maxActive - 2.2) * 0.82);
  const effectiveDischarges =
    wipedSlotsPerDischarge > 0
      ? expectedZapperPct / (100 + wipedSlotsPerDischarge * avgZapPerSlot)
      : 0;
  const zapperRetention = Math.max(
    0.44,
    Math.min(1.0, 1 - (effectiveDischarges * wipedSlotsPerDischarge) / totalSlots),
  );

  const effectiveChars = expectedTypedChars * zapperRetention;
  const effectiveSwitches = expectedWordSwitches * zapperRetention;
  const effectivePlates = expectedPlateSwitches * zapperRetention;
  const effectivePiranhas = expectedPiranhaSlots * 4.0 * zapperRetention;

  // 3. Convex human reference paces (`getReferenceHumanWpm`: gentler across Zones 3–5):
  //    - 3★ Brisk:  42 WPM in Level 1 -> 90 WPM in Level 30
  //    - 2★ Steady: 32 WPM in Level 1 -> 72 WPM in Level 30
  const { briskWpm: refBrisk } = getReferenceHumanWpm(clampedLv);
  const p01 = (refBrisk - 38) / 52;
  const briskCps = (42 + p01 * 48) / 12;
  const steadyCps = (32 + p01 * 40) / 12;

  const firstSpawnLeadSec =
    script.waves.length > 0 ? 1 / (baseRate * script.waves[0].spawnRateMultiplier) : 1.5;
  // Full WordPill viewport entry distance (`spawnX = viewportW + 68` -> `x <= viewportW - halfPill`)
  const fullPillEntryPx =
    OFF_SCREEN_SPAWN_MARGIN_PX + estimateHalfWordPillWidthPx(fallbackMeanLen);
  const fullPillEntrySec = fullPillEntryPx / baseSpeed;
  const smallCapSchoolStallSec =
    maxActive <= 4
      ? expectedPiranhaSlots * (1.10 + Math.max(0, 4.5 - maxActive) * 0.52)
      : 0;
  const activeEmissionSec = Math.max(
    1,
    rawSpawnFloorSec - interWaveBreathersSec - firstSpawnLeadSec,
  );

  const briskWorkSec =
    effectiveChars / briskCps +
    effectiveSwitches * 0.25 +
    effectivePlates * 0.18 +
    effectivePiranhas * 0.10 +
    effectiveDischarges * 0.22;
  const briskExcess = Math.max(0, briskWorkSec - activeEmissionSec * 0.78);
  const briskBackpressureSec = 20.8 * (1 - Math.exp(-briskExcess / 19.0));

  const avgBriskThreatSec = fallbackMeanLen / briskCps + 0.30;
  const threeStarRawSec =
    rawSpawnFloorSec +
    (zeroGateTransitions + 1) * fullPillEntrySec +
    smallCapSchoolStallSec +
    (gatedTransitions + 0.95) * avgBriskThreatSec +
    briskBackpressureSec;

  const steadyWorkSec =
    effectiveChars / steadyCps +
    effectiveSwitches * 0.33 +
    effectivePlates * 0.22 +
    effectivePiranhas * 0.13 +
    effectiveDischarges * 0.25;
  const steadyExcess = Math.max(0, steadyWorkSec - activeEmissionSec * 0.88);
  const steadyBackpressureSec = 24.5 * (1 - Math.exp(-steadyExcess / 21.5));

  const avgSteadyThreatSec = fallbackMeanLen / steadyCps + 0.35;
  const minTwoStarGapSec = clampedLv <= 5 ? 7 : clampedLv <= 15 ? 9 : clampedLv <= 25 ? 7 : 6;
  const twoStarRawSec = Math.max(
    threeStarRawSec + minTwoStarGapSec,
    rawSpawnFloorSec +
      (zeroGateTransitions + 1) * fullPillEntrySec +
      smallCapSchoolStallSec * 1.10 +
      (gatedTransitions + 1.15) * avgSteadyThreatSec +
      steadyBackpressureSec,
  );

  const threeStarMaxClearSec = Math.round(threeStarRawSec);
  const twoStarMaxClearSec = Math.max(
    threeStarMaxClearSec + minTwoStarGapSec,
    Math.round(twoStarRawSec),
  );

  return Object.freeze({
    levelNumber: clampedLv,
    spawnFloorSec: Number(rawSpawnFloorSec.toFixed(1)),
    threeStarMaxClearSec,
    twoStarMaxClearSec,
    threeStarMinAccuracy: THREE_STAR_MIN_ACCURACY,
    twoStarMinAccuracy: TWO_STAR_MIN_ACCURACY,
  });
}

const PRECOMPUTED_LEVEL_STAR_TARGETS: ReadonlyArray<LevelStarTargets> = (() => {
  const out: LevelStarTargets[] = [];
  let prev3Star = 0;
  let prev2Star = 0;
  for (let n = 1; n <= 30; n++) {
    const lvl = levelCatalog.findById(`level-${n}`)!;
    const ws = levelCatalog.findWaveScript(n)!;
    const raw = computeStarTargetsFromLevel(n, lvl, ws);
    const minGap = n <= 5 ? 7 : n <= 15 ? 9 : n <= 25 ? 7 : 6;
    const threeStarMaxClearSec = Math.max(prev3Star, raw.threeStarMaxClearSec);
    const twoStarMaxClearSec = Math.max(
      prev2Star,
      threeStarMaxClearSec + minGap,
      raw.twoStarMaxClearSec,
    );
    prev3Star = threeStarMaxClearSec;
    prev2Star = twoStarMaxClearSec;
    out.push(
      Object.freeze({
        ...raw,
        threeStarMaxClearSec,
        twoStarMaxClearSec,
      }),
    );
  }
  return Object.freeze(out);
})();

/**
 * Megalodon Final Boss 1–3 Star targets calibrated from `BossScene`'s 3 HP tiers
 * (`12` HP total: `0.55s` initial fire + `3` Tier 1 `2.25s` intervals + `3` Tier 2 `1.65s`
 * intervals + `5` Tier 3 `1.20s` intervals + `0.21s` deflection flight = `18.5s` floor,
 * measured from `'battle'` phase start).
 */
const BOSS_STAR_TARGETS: LevelStarTargets = Object.freeze({
  levelNumber: 30,
  spawnFloorSec: Number((0.55 + 3 * 2.25 + 3 * 1.65 + 5 * 1.2 + 0.21).toFixed(1)),
  threeStarMaxClearSec: 28,
  twoStarMaxClearSec: 36,
  threeStarMinAccuracy: THREE_STAR_MIN_ACCURACY,
  twoStarMinAccuracy: TWO_STAR_MIN_ACCURACY,
});

/**
 * Returns calibrated 2-Star and 3-Star clear-time & precision targets for
 * campaign `levelNumber` (`1..30`).
 */
export function getStarTargetsForLevel(levelNumber: number): LevelStarTargets {
  const clamped = Number.isFinite(levelNumber)
    ? Math.min(30, Math.max(1, Math.floor(levelNumber || 1)))
    : 1;
  return PRECOMPUTED_LEVEL_STAR_TARGETS[clamped - 1];
}

/**
 * Returns calibrated 2-Star and 3-Star clear-time & precision targets for the
 * Megalodon Final Boss encounter (`BossScene`).
 */
export function getBossStarTargets(): LevelStarTargets {
  return BOSS_STAR_TARGETS;
}
