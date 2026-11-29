/**
 * Calibrated 1–3 Star Mastery clear-time & precision thresholds (`starTargets.ts`).
 *
 * Derives each level's 2-Star and 3-Star par clear times directly from its
 * deterministic `LevelCatalog` + `WaveDirector` structure (`spawnRate`, 4-beat
 * `spawnRateMultiplier`s, inter-wave breathers including the `2.0s` Diver Descent,
 * `waitForActiveAtMost` drain gates, `baseSpeed` creature approach window, and
 * multi-plate Hammerhead / Tiger Shark armor shares) plus Megalodon Boss 3-phase
 * torpedo/overload cadence — so unavoidable spawn/wave waits never penalize the player.
 */
import type { Level, LevelStarTargets } from '../types/dto';
import { levelCatalog } from './levelRepository';
import {
  buildWaveScript,
  getAllowedCreaturesForLevel,
  type WaveScript,
} from './waveScripts';
import { meanWordLength } from './wordDifficulty';

/** Minimum precision (accuracy) required for 2-Star Mastery (`90.0%`). */
export const TWO_STAR_MIN_ACCURACY = 0.90;

/** Minimum precision (accuracy) required for 3-Star Mastery (`95.0%`). */
export const THREE_STAR_MIN_ACCURACY = 0.95;

/** Nominal horizontal distance (`spawnX` to `diverHitX`) on a desktop playfield. */
const PLAYFIELD_APPROACH_SPAN_PX = 1160;

/**
 * Formats an elapsed clear time in seconds as `M:SS.d` (e.g. `0:00.0`, `0:17.4`, `1:05.8`),
 * rounding in integer tenths so `59.96s` rolls cleanly to `1:00.0` (never `0:60.0`).
 */
export function formatClearTime(seconds: number): string {
  const safeSec = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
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
  const safeSec = Number.isFinite(seconds) ? Math.max(0, Math.round(seconds)) : 0;
  const minutes = Math.floor(safeSec / 60);
  const remSeconds = safeSec % 60;
  return `${minutes}:${String(remSeconds).padStart(2, '0')}`;
}

/**
 * Computes calibrated 2-Star and 3-Star par clear-time targets directly from
 * a `Level` and its 4-beat `WaveScript`.
 */
export function computeStarTargetsFromLevel(
  levelNumber: number,
  level: Pick<Level, 'spawnRate' | 'baseSpeed' | 'fishQuota' | 'words' | 'variantWeights'>,
  waveScript?: WaveScript,
): LevelStarTargets {
  const clampedLv = Math.min(30, Math.max(1, Math.floor(levelNumber || 1)));
  const quota = Math.max(1, Math.round(level.fishQuota ?? 5));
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

  // 1. Exact WaveDirector emission + inter-wave / Diver-Descent breather floor
  let rawSpawnFloorSec = 0;
  let gatedTransitions = 0;
  for (const beat of script.waves) {
    const effectiveRate = baseRate * beat.spawnRateMultiplier;
    rawSpawnFloorSec += beat.quota / effectiveRate;
    rawSpawnFloorSec += beat.breatherAfterMs / 1000;
    if (beat.waitForActiveAtMost !== null && beat.waitForActiveAtMost !== undefined) {
      gatedTransitions += 1;
    }
  }

  // 2. Per-level word length, multi-plate armor share, and creature swim window
  const avgWordLen = level.words.length > 0 ? meanWordLength(level.words) : 4;
  const allowed = getAllowedCreaturesForLevel(clampedLv);
  const multiPlateShare =
    (allowed.includes('hammerhead') ? vw.greenShark * 0.35 + vw.orangeShark * 0.2 : 0) +
    (allowed.includes('tiger_shark') ? vw.orangeShark * 0.45 * 2 : 0);

  const approachWindowSec = PLAYFIELD_APPROACH_SPAN_PX / baseSpeed;
  const briskCps = 3.4 + ((clampedLv - 1) / 29) * 5.1;
  const avgThreatTypeSec = (avgWordLen * (1 + multiPlateShare * 0.65)) / briskCps + 0.32;

  const briskClearBufferSec =
    (gatedTransitions + 1.6) * avgThreatTypeSec +
    Math.min(approachWindowSec * 0.32, 4.2) +
    multiPlateShare * 6.0 +
    (quota - 5) * 0.075;

  const steadyExtraBufferSec = Math.max(
    9.0,
    Math.min(
      13.0,
      approachWindowSec * 0.42 +
        (gatedTransitions + 1.4) * avgThreatTypeSec * 0.65 +
        multiPlateShare * 3.5,
    ),
  );

  const threeStarMaxClearSec = Math.round(rawSpawnFloorSec + briskClearBufferSec);
  const twoStarMaxClearSec = Math.max(
    threeStarMaxClearSec + 9,
    Math.round(threeStarMaxClearSec + steadyExtraBufferSec),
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

const PRECOMPUTED_LEVEL_STAR_TARGETS: ReadonlyArray<LevelStarTargets> = Object.freeze(
  Array.from({ length: 30 }, (_, idx) => {
    const n = idx + 1;
    const lvl = levelCatalog.findById(`level-${n}`)!;
    const ws = levelCatalog.findWaveScript(n)!;
    return computeStarTargetsFromLevel(n, lvl, ws);
  }),
);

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
