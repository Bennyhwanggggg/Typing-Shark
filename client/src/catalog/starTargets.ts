/**
 * Calibrated 1–3 Star Mastery clear-time & precision thresholds (`starTargets.ts`).
 *
 * Derives each level's 2-Star and 3-Star par clear times (`1..30`) from BOTH:
 *   1. Its `WaveDirector` 4-beat spawn floor + inter-wave / `2.0 s` Diver Descent
 *      breathers + `waitForActiveAtMost` drain gates (`spawnPacedSec`), AND
 *   2. Its multi-plate / `LONG`+`XLONG` typing volume + `maxActive` backpressure +
 *      Shark Zapper discharge cadence at realistic human typing speeds
 *      (`~38 WPM` Zone 1 -> `~90 WPM` Zone 6 for `3★`; `~28 WPM` -> `~68 WPM` for `2★`),
 * plus Megalodon Boss 3-phase torpedo/overload cadence — so neither early-level wave
 * waits nor late-level `maxActive` backpressure unfairly penalizes the player.
 */
import type { Level, LevelStarTargets, WordsByLength } from '../types/dto';
import { levelCatalog } from './levelRepository';
import {
  buildWaveScript,
  type CreatureArchetypeKey,
  type WaveScript,
} from './waveScripts';
import { meanWordLength } from './wordDifficulty';

/** Minimum precision (accuracy) required for 2-Star Mastery (`90.0%`). */
export const TWO_STAR_MIN_ACCURACY = 0.90;

/** Minimum precision (accuracy) required for 3-Star Mastery (`95.0%`). */
export const THREE_STAR_MIN_ACCURACY = 0.95;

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
  const clampedLv = Math.min(30, Math.max(1, Math.floor(levelNumber || 1)));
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
/** Nominal horizontal distance (`spawnX` to `diverHitX`) on a desktop playfield. */
const PLAYFIELD_APPROACH_SPAN_PX = 1160;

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

const MAX_DISPLAY_SECONDS = 359_999.9;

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
 * Formats an integer par clear-time threshold in seconds as `M:SS` (e.g. `0:23`, `1:06`).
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
 * Computes calibrated 2-Star and 3-Star par clear-time targets directly from
 * a `Level` and its 4-beat `WaveScript`, taking the envelope of:
 *   - **Spawn-paced clear time** (early levels where `WaveDirector` emission + breathers govern time), and
 *   - **Typing-throughput + `maxActive` backpressure clear time** (mid/late levels where multi-plate
 *     Hammerheads/Tiger Sharks + `LONG`/`XLONG` words saturate `maxActive` at human typing speeds).
 */
export function computeStarTargetsFromLevel(
  levelNumber: number,
  level: Pick<
    Level,
    'spawnRate' | 'baseSpeed' | 'fishQuota' | 'maxActive' | 'words' | 'wordsByLength' | 'variantWeights'
  >,
  waveScript?: WaveScript,
): LevelStarTargets {
  const clampedLv = Math.min(30, Math.max(1, Math.floor(levelNumber || 1)));
  const quota = Math.max(1, Math.round(level.fishQuota ?? 5));
  const maxActive = Math.max(2, Math.round(level.maxActive ?? 6));
  const vw = level.variantWeights ?? {
    blueShark: 0.4,
    orangeShark: 0.2,
    greenShark: 0.2,
    jelly: 0.1,
    piranha: 0.1,
  };
  const script = waveScript ?? buildWaveScript(clampedLv, quota, vw);
  const baseRate = Math.max(0.1, level.spawnRate);
  const baseSpeed = Math.max(20, level.baseSpeed ?? 60);
  const fallbackMeanLen = level.words.length > 0 ? meanWordLength(level.words) : 4;

  // 1. Exact WaveDirector unconstrained spawn floor + expected per-beat typing & Zapper workload
  let rawSpawnFloorSec = 0;
  let interWaveBreathersSec = 0;
  let gatedTransitions = 0;
  let expectedTypedChars = 0;
  let expectedWordSwitches = 0;
  let expectedPlateSwitches = 0;
  let expectedPiranhaSwitches = 0;
  let expectedZapperPct = 0;

  for (const beat of script.waves) {
    const effectiveRate = baseRate * beat.spawnRateMultiplier;
    rawSpawnFloorSec += beat.quota / effectiveRate;
    rawSpawnFloorSec += beat.breatherAfterMs / 1000;
    interWaveBreathersSec += beat.breatherAfterMs / 1000;
    if (beat.waitForActiveAtMost !== null && beat.waitForActiveAtMost !== undefined) {
      gatedTransitions += 1;
    }

    const aw = beat.archetypeWeights ?? {};
    const entries = (Object.entries(aw) as Array<[CreatureArchetypeKey, number | undefined]>).filter(
      ([, w]) => (w ?? 0) > 0,
    );
    const weightSum = entries.reduce((sum, [, w]) => sum + (w ?? 0), 0);

    const accumulateArchetypeSlot = (arch: CreatureArchetypeKey, slotWeight: number): void => {
      if (arch === 'piranha') {
        expectedTypedChars += 4.0 * slotWeight;
        expectedPiranhaSwitches += 4.0 * slotWeight;
        expectedZapperPct += 8.0 * slotWeight;
        return;
      }
      const spec = ARCHETYPE_PLATE_SPECS[arch] ?? ARCHETYPE_PLATE_SPECS.reef_shark;
      const nonTopExitShare = arch === 'electric_jellyfish' ? 0.85 : 1.0;
      let creatureChars = 0;
      let finalPlateLen = fallbackMeanLen;
      for (const chain of spec.chains) {
        finalPlateLen = resolveBucketMeanLength(level.wordsByLength, chain, fallbackMeanLen);
        creatureChars += finalPlateLen;
      }
      const extraPlates = Math.max(0, spec.chains.length - 1);
      const zapGain =
        extraPlates * spec.plateZapGain + (spec.killZapOverride ?? finalPlateLen * 2);

      expectedTypedChars += creatureChars * nonTopExitShare * slotWeight;
      expectedWordSwitches += 1.0 * nonTopExitShare * slotWeight;
      expectedPlateSwitches += extraPlates * nonTopExitShare * slotWeight;
      expectedZapperPct += zapGain * nonTopExitShare * slotWeight;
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

  // 2. Realistic Shark Zapper screen-wipe fraction + upper-seed RNG variance buffer
  const totalSlots = Math.max(1, script.totalQuota);
  const avgZapPerSlot = expectedZapperPct / totalSlots;
  const wipedSlotsPerDischarge =
    maxActive <= 4 ? 0 : Math.min(maxActive * 0.54, (maxActive - 3.5) * 0.85);
  const effectiveDischarges =
    wipedSlotsPerDischarge > 0
      ? expectedZapperPct / (100 + wipedSlotsPerDischarge * avgZapPerSlot)
      : 0;
  const zapperRetention = Math.max(
    0.50,
    Math.min(1.0, 1 - (effectiveDischarges * wipedSlotsPerDischarge) / totalSlots),
  );
  const seedVarianceFactor = totalSlots <= 10 ? 1.06 : 1.14;

  const effectiveChars = expectedTypedChars * zapperRetention * seedVarianceFactor;
  const effectiveSwitches = expectedWordSwitches * zapperRetention * seedVarianceFactor;
  const effectivePlates = expectedPlateSwitches * zapperRetention * seedVarianceFactor;
  const effectivePiranhas = expectedPiranhaSwitches * zapperRetention;

  // 3. Human reference paces (gentler convex curve across Zones 3–5):
  //    - 3★ Brisk:  38 WPM (3.17 chars/s) in Zone 1 -> 90 WPM (7.50 chars/s) in Zone 6
  //    - 2★ Steady: 28 WPM (2.33 chars/s) in Zone 1 -> 68 WPM (5.67 chars/s) in Zone 6
  const { briskWpm, steadyWpm } = getReferenceHumanWpm(clampedLv);
  const briskCps = briskWpm / 12;
  const steadyCps = steadyWpm / 12;

  const firstSpawnLeadSec =
    script.waves.length > 0 ? 1 / (baseRate * script.waves[0].spawnRateMultiplier) : 1.5;
  const approachWindowSec = PLAYFIELD_APPROACH_SPAN_PX / baseSpeed;

  const avgSingleThreatSec = fallbackMeanLen / briskCps + 0.32;
  const spawnPaced3StarSec =
    rawSpawnFloorSec +
    (gatedTransitions + 1.4) * avgSingleThreatSec +
    Math.min(approachWindowSec * 0.28, 3.6);

  const typingPaced3StarSec =
    firstSpawnLeadSec +
    interWaveBreathersSec +
    effectiveChars / briskCps +
    effectiveSwitches * 0.32 +
    effectivePlates * 0.22 +
    effectivePiranhas * 0.14 +
    effectiveDischarges * 0.40 +
    5.5;

  const spawnPaced2StarSec =
    spawnPaced3StarSec + Math.max(11, approachWindowSec * 0.45 + 4.5);

  const typingPaced2StarSec =
    firstSpawnLeadSec +
    interWaveBreathersSec +
    effectiveChars / steadyCps +
    effectiveSwitches * 0.45 +
    effectivePlates * 0.28 +
    effectivePiranhas * 0.18 +
    effectiveDischarges * 0.48 +
    7.5;

  const threeStarMaxClearSec = Math.round(Math.max(spawnPaced3StarSec, typingPaced3StarSec));
  const twoStarMaxClearSec = Math.max(
    threeStarMaxClearSec + 11,
    Math.round(Math.max(spawnPaced2StarSec, typingPaced2StarSec)),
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
    const threeStarMaxClearSec = Math.max(prev3Star, raw.threeStarMaxClearSec);
    const twoStarMaxClearSec = Math.max(
      prev2Star,
      threeStarMaxClearSec + 11,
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
 * (`12` HP total: `0.55s` initial fire + Tier 1 `2.25s` torpedoes + Tier 2 `1.65s`
 * torpedoes / `-1 HP` Electric Jellyfish overloads + Tier 3 `1.20s` torpedoes +
 * `0.21s` deflection flight, measured from `'battle'` phase start).
 */
const BOSS_STAR_TARGETS: LevelStarTargets = Object.freeze({
  levelNumber: 30,
  spawnFloorSec: Number((0.55 + 3 * 2.25 + 3 * 1.65 + 3 * 1.2 + 0.21).toFixed(1)),
  threeStarMaxClearSec: 36,
  twoStarMaxClearSec: 50,
  threeStarMinAccuracy: THREE_STAR_MIN_ACCURACY,
  twoStarMinAccuracy: TWO_STAR_MIN_ACCURACY,
});

/**
 * Returns calibrated 2-Star and 3-Star clear-time & precision targets for
 * campaign `levelNumber` (`1..30`).
 */
export function getStarTargetsForLevel(levelNumber: number): LevelStarTargets {
  const clamped = Math.min(30, Math.max(1, Math.floor(levelNumber || 1)));
  return PRECOMPUTED_LEVEL_STAR_TARGETS[clamped - 1];
}

/**
 * Returns calibrated 2-Star and 3-Star clear-time & precision targets for the
 * Megalodon Final Boss encounter (`BossScene`).
 */
export function getBossStarTargets(): LevelStarTargets {
  return BOSS_STAR_TARGETS;
}
