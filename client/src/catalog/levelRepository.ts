import type {
  Difficulty,
  Level,
  LevelSummary,
  VariantWeights,
  WordsByLength,
} from '../types/dto';
import { MasterWordList } from './masterWordList';
import {
  buildWaveScript,
  getZoneProfileForLevel,
  type WaveScript,
  type ZoneProfile,
} from './waveScripts';
import { partitionIntoTertiles, type WordTier } from './wordDifficulty';

/** Fixed seed for deterministic shuffles across every boot/build. */
export const SHUFFLE_SEED = 8675309;

type WordLength = 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

interface CellDraw {
  len: WordLength;
  tier: WordTier;
  count: number;
}

interface LevelBlueprint {
  levelNumber: number;
  name: string;
  difficulty: Difficulty;
  durationSeconds: number;
  fishQuota: number;
  maxActive: number;
  baseSpeed: number;
  spawnRate: number;
  variantWeights: VariantWeights;
  shortDraws: readonly CellDraw[];
  mediumDraws: readonly CellDraw[];
  longDraws: readonly CellDraw[];
  xlongDraws: readonly CellDraw[];
}

function d(len: WordLength, tier: WordTier, count: number): CellDraw {
  return { len, tier, count };
}

/**
 * Explicit 30-level progression table across the 6 Depth Zones (`5` levels/zone).
 *
 * Guarantees:
 * - `fishQuota` climbs strictly every level (`5 -> 78`, gentler convex slope across Zones 3–5)
 * - `baseSpeed` climbs strictly every level (`54 -> 208 px/s`, `+3.0..+5.5 px/s`/lvl in Zones 3–5)
 * - `spawnRate` climbs strictly every level (`0.46 -> 1.85 /s`, wider intervals across Zones 3–5)
 * - `maxActive` climbs monotonically across zones (`2 -> 4 -> 5 -> 6 -> 6 -> 7 -> 10`)
 * - Level 1 contains ONLY 3–4 letter `T1` words (`medium = [], long = [], xlong = []`)
 * - Word length & biomechanical complexity escalate smoothly through `13`-char `T3` words in Zone 6
 */
const LEVEL_BLUEPRINTS: readonly LevelBlueprint[] = Object.freeze([
  // ── Zone 1: Surface Shallows (Levels 1–5) ────────────────────────────────
  {
    levelNumber: 1,
    name: 'Surface Shallows 1',
    difficulty: 'easy',
    durationSeconds: 60,
    fishQuota: 5,
    maxActive: 2,
    baseSpeed: 54,
    spawnRate: 0.46,
    variantWeights: { blueShark: 0.85, greenShark: 0.15, orangeShark: 0.0, jelly: 0.0, piranha: 0.0 },
    shortDraws: [d(3, 'T1', 9), d(4, 'T1', 5)],
    mediumDraws: [],
    longDraws: [],
    xlongDraws: [],
  },
  {
    levelNumber: 2,
    name: 'Surface Shallows 2',
    difficulty: 'easy',
    durationSeconds: 60,
    fishQuota: 7,
    maxActive: 3,
    baseSpeed: 58.5,
    spawnRate: 0.50,
    variantWeights: { blueShark: 0.62, greenShark: 0.23, orangeShark: 0.0, jelly: 0.0, piranha: 0.15 },
    shortDraws: [d(3, 'T1', 7), d(4, 'T1', 6)],
    mediumDraws: [d(5, 'T1', 4)],
    longDraws: [],
    xlongDraws: [],
  },
  {
    levelNumber: 3,
    name: 'Surface Shallows 3',
    difficulty: 'easy',
    durationSeconds: 60,
    fishQuota: 9,
    maxActive: 3,
    baseSpeed: 63,
    spawnRate: 0.54,
    variantWeights: { blueShark: 0.52, greenShark: 0.30, orangeShark: 0.0, jelly: 0.0, piranha: 0.18 },
    shortDraws: [d(3, 'T1', 5), d(4, 'T1', 7)],
    mediumDraws: [d(5, 'T1', 8)],
    longDraws: [],
    xlongDraws: [],
  },
  {
    levelNumber: 4,
    name: 'Surface Shallows 4',
    difficulty: 'easy',
    durationSeconds: 60,
    fishQuota: 12,
    maxActive: 4,
    baseSpeed: 67.5,
    spawnRate: 0.58,
    variantWeights: { blueShark: 0.42, greenShark: 0.33, orangeShark: 0.0, jelly: 0.08, piranha: 0.17 },
    shortDraws: [d(3, 'T1', 3), d(4, 'T1', 8)],
    mediumDraws: [d(5, 'T1', 8), d(6, 'T1', 5)],
    longDraws: [],
    xlongDraws: [],
  },
  {
    levelNumber: 5,
    name: 'Surface Shallows 5',
    difficulty: 'easy',
    durationSeconds: 60,
    fishQuota: 15,
    maxActive: 4,
    baseSpeed: 72,
    spawnRate: 0.62,
    variantWeights: { blueShark: 0.36, greenShark: 0.38, orangeShark: 0.0, jelly: 0.10, piranha: 0.16 },
    shortDraws: [d(3, 'T1', 1), d(4, 'T1', 9)],
    mediumDraws: [d(5, 'T1', 9), d(6, 'T1', 9)],
    longDraws: [],
    xlongDraws: [],
  },

  // ── Zone 2: Coral Gardens (Levels 6–10; Menu Easy 6–10) ──────────────────
  {
    levelNumber: 6,
    name: 'Surface Shallows 6',
    difficulty: 'easy',
    durationSeconds: 65,
    fishQuota: 17,
    maxActive: 4,
    baseSpeed: 78,
    spawnRate: 0.68,
    variantWeights: { blueShark: 0.30, greenShark: 0.36, orangeShark: 0.12, jelly: 0.08, piranha: 0.14 },
    shortDraws: [d(4, 'T1', 6), d(4, 'T2', 2)],
    mediumDraws: [d(5, 'T1', 8), d(5, 'T2', 3), d(6, 'T1', 5), d(6, 'T2', 2)],
    longDraws: [d(7, 'T1', 6)],
    xlongDraws: [],
  },
  {
    levelNumber: 7,
    name: 'Surface Shallows 7',
    difficulty: 'easy',
    durationSeconds: 65,
    fishQuota: 19,
    maxActive: 4,
    baseSpeed: 83,
    spawnRate: 0.725,
    variantWeights: { blueShark: 0.27, greenShark: 0.36, orangeShark: 0.15, jelly: 0.08, piranha: 0.14 },
    shortDraws: [d(4, 'T1', 4), d(4, 'T2', 3)],
    mediumDraws: [d(5, 'T1', 5), d(5, 'T2', 5), d(6, 'T1', 5), d(6, 'T2', 4)],
    longDraws: [d(7, 'T1', 6), d(7, 'T2', 3)],
    xlongDraws: [],
  },
  {
    levelNumber: 8,
    name: 'Surface Shallows 8',
    difficulty: 'easy',
    durationSeconds: 65,
    fishQuota: 22,
    maxActive: 5,
    baseSpeed: 88,
    spawnRate: 0.77,
    variantWeights: { blueShark: 0.24, greenShark: 0.34, orangeShark: 0.20, jelly: 0.09, piranha: 0.13 },
    shortDraws: [d(4, 'T1', 2), d(4, 'T2', 4)],
    mediumDraws: [d(5, 'T1', 3), d(5, 'T2', 6), d(6, 'T1', 4), d(6, 'T2', 7)],
    longDraws: [d(7, 'T1', 3), d(7, 'T2', 6), d(8, 'T1', 3)],
    xlongDraws: [],
  },
  {
    levelNumber: 9,
    name: 'Surface Shallows 9',
    difficulty: 'easy',
    durationSeconds: 65,
    fishQuota: 24,
    maxActive: 5,
    baseSpeed: 93,
    spawnRate: 0.815,
    variantWeights: { blueShark: 0.20, greenShark: 0.34, orangeShark: 0.24, jelly: 0.10, piranha: 0.12 },
    shortDraws: [d(4, 'T2', 5)],
    mediumDraws: [d(5, 'T2', 7), d(6, 'T1', 3), d(6, 'T2', 10)],
    longDraws: [d(7, 'T2', 9), d(8, 'T1', 3), d(8, 'T2', 3)],
    xlongDraws: [],
  },
  {
    levelNumber: 10,
    name: 'Surface Shallows 10',
    difficulty: 'easy',
    durationSeconds: 65,
    fishQuota: 27,
    maxActive: 5,
    baseSpeed: 98,
    spawnRate: 0.86,
    variantWeights: { blueShark: 0.17, greenShark: 0.33, orangeShark: 0.28, jelly: 0.10, piranha: 0.12 },
    shortDraws: [d(4, 'T2', 4)],
    mediumDraws: [d(5, 'T2', 5), d(6, 'T2', 15)],
    longDraws: [d(7, 'T2', 10), d(8, 'T2', 9)],
    xlongDraws: [],
  },

  // ── Zone 3: Kelp Forest (Levels 11–15; Menu Medium 1–5) ──────────────────
  {
    levelNumber: 11,
    name: 'Reef Run 1',
    difficulty: 'medium',
    durationSeconds: 75,
    fishQuota: 28,
    maxActive: 5,
    baseSpeed: 101,
    spawnRate: 0.89,
    variantWeights: { blueShark: 0.22, greenShark: 0.34, orangeShark: 0.22, jelly: 0.10, piranha: 0.12 },
    shortDraws: [d(4, 'T2', 5)],
    mediumDraws: [d(5, 'T2', 7), d(6, 'T1', 4), d(6, 'T2', 7)],
    longDraws: [d(7, 'T2', 10), d(8, 'T1', 2), d(8, 'T2', 7), d(9, 'T1', 1)],
    xlongDraws: [d(10, 'T1', 4)],
  },
  {
    levelNumber: 12,
    name: 'Reef Run 2',
    difficulty: 'medium',
    durationSeconds: 75,
    fishQuota: 30,
    maxActive: 5,
    baseSpeed: 104,
    spawnRate: 0.92,
    variantWeights: { blueShark: 0.20, greenShark: 0.34, orangeShark: 0.24, jelly: 0.10, piranha: 0.12 },
    shortDraws: [d(4, 'T2', 5)],
    mediumDraws: [d(5, 'T2', 6), d(6, 'T1', 4), d(6, 'T2', 8)],
    longDraws: [d(7, 'T2', 9), d(8, 'T1', 2), d(8, 'T2', 8), d(9, 'T1', 2)],
    xlongDraws: [d(10, 'T1', 4)],
  },
  {
    levelNumber: 13,
    name: 'Reef Run 3',
    difficulty: 'medium',
    durationSeconds: 75,
    fishQuota: 32,
    maxActive: 5,
    baseSpeed: 107,
    spawnRate: 0.95,
    variantWeights: { blueShark: 0.19, greenShark: 0.33, orangeShark: 0.26, jelly: 0.11, piranha: 0.11 },
    shortDraws: [d(4, 'T2', 5)],
    mediumDraws: [d(5, 'T2', 6), d(6, 'T1', 3), d(6, 'T2', 8)],
    longDraws: [d(7, 'T1', 1), d(7, 'T2', 8), d(8, 'T1', 2), d(8, 'T2', 7), d(9, 'T1', 4)],
    xlongDraws: [d(10, 'T1', 3), d(10, 'T2', 2)],
  },
  {
    levelNumber: 14,
    name: 'Reef Run 4',
    difficulty: 'medium',
    durationSeconds: 75,
    fishQuota: 34,
    maxActive: 5,
    baseSpeed: 110,
    spawnRate: 0.98,
    variantWeights: { blueShark: 0.18, greenShark: 0.32, orangeShark: 0.28, jelly: 0.11, piranha: 0.11 },
    shortDraws: [d(4, 'T2', 4)],
    mediumDraws: [d(5, 'T2', 5), d(6, 'T1', 3), d(6, 'T2', 8)],
    longDraws: [d(7, 'T2', 7), d(8, 'T1', 3), d(8, 'T2', 7), d(9, 'T1', 4), d(9, 'T2', 3)],
    xlongDraws: [d(10, 'T1', 3), d(10, 'T2', 2), d(11, 'T1', 1)],
  },
  {
    levelNumber: 15,
    name: 'Reef Run 5',
    difficulty: 'medium',
    durationSeconds: 75,
    fishQuota: 36,
    maxActive: 6,
    baseSpeed: 113,
    spawnRate: 1.01,
    variantWeights: { blueShark: 0.17, greenShark: 0.31, orangeShark: 0.30, jelly: 0.11, piranha: 0.11 },
    shortDraws: [d(4, 'T2', 4)],
    mediumDraws: [d(5, 'T2', 4), d(6, 'T1', 2), d(6, 'T2', 9)],
    longDraws: [d(7, 'T2', 6), d(8, 'T1', 2), d(8, 'T2', 8), d(9, 'T1', 4), d(9, 'T2', 5)],
    xlongDraws: [d(10, 'T1', 2), d(10, 'T2', 3), d(11, 'T1', 2)],
  },

  // ── Zone 4: Twilight Drop-off (Levels 16–20; Menu Medium 6–10) ───────────
  {
    levelNumber: 16,
    name: 'Reef Run 6',
    difficulty: 'medium',
    durationSeconds: 80,
    fishQuota: 38,
    maxActive: 6,
    baseSpeed: 117,
    spawnRate: 1.05,
    variantWeights: { blueShark: 0.16, greenShark: 0.30, orangeShark: 0.32, jelly: 0.11, piranha: 0.11 },
    shortDraws: [d(4, 'T2', 4)],
    mediumDraws: [d(5, 'T2', 4), d(6, 'T2', 10), d(6, 'T3', 1)],
    longDraws: [d(7, 'T2', 6), d(8, 'T2', 9), d(9, 'T1', 4), d(9, 'T2', 6)],
    xlongDraws: [d(10, 'T1', 2), d(10, 'T2', 4), d(11, 'T1', 2)],
  },
  {
    levelNumber: 17,
    name: 'Reef Run 7',
    difficulty: 'medium',
    durationSeconds: 80,
    fishQuota: 40,
    maxActive: 6,
    baseSpeed: 121,
    spawnRate: 1.085,
    variantWeights: { blueShark: 0.15, greenShark: 0.29, orangeShark: 0.34, jelly: 0.11, piranha: 0.11 },
    shortDraws: [d(4, 'T2', 3), d(4, 'T3', 1)],
    mediumDraws: [d(5, 'T2', 3), d(6, 'T2', 9), d(6, 'T3', 2)],
    longDraws: [d(7, 'T2', 5), d(8, 'T2', 9), d(8, 'T3', 2), d(9, 'T1', 3), d(9, 'T2', 8)],
    xlongDraws: [d(10, 'T2', 5), d(11, 'T1', 2), d(11, 'T2', 2)],
  },
  {
    levelNumber: 18,
    name: 'Reef Run 8',
    difficulty: 'medium',
    durationSeconds: 80,
    fishQuota: 42,
    maxActive: 6,
    baseSpeed: 125,
    spawnRate: 1.12,
    variantWeights: { blueShark: 0.14, greenShark: 0.28, orangeShark: 0.36, jelly: 0.12, piranha: 0.10 },
    shortDraws: [d(4, 'T2', 3), d(4, 'T3', 1)],
    mediumDraws: [d(5, 'T2', 3), d(6, 'T2', 8), d(6, 'T3', 3)],
    longDraws: [d(7, 'T2', 5), d(8, 'T2', 9), d(8, 'T3', 3), d(9, 'T2', 10), d(9, 'T3', 2)],
    xlongDraws: [d(10, 'T2', 5), d(11, 'T1', 2), d(11, 'T2', 3)],
  },
  {
    levelNumber: 19,
    name: 'Reef Run 9',
    difficulty: 'medium',
    durationSeconds: 80,
    fishQuota: 44,
    maxActive: 6,
    baseSpeed: 129,
    spawnRate: 1.155,
    variantWeights: { blueShark: 0.13, greenShark: 0.27, orangeShark: 0.38, jelly: 0.12, piranha: 0.10 },
    shortDraws: [d(4, 'T2', 2), d(4, 'T3', 1)],
    mediumDraws: [d(5, 'T2', 2), d(6, 'T2', 7), d(6, 'T3', 4)],
    longDraws: [d(7, 'T2', 4), d(8, 'T2', 8), d(8, 'T3', 5), d(9, 'T2', 10), d(9, 'T3', 4)],
    xlongDraws: [d(10, 'T2', 5), d(10, 'T3', 1), d(11, 'T1', 2), d(11, 'T2', 4)],
  },
  {
    levelNumber: 20,
    name: 'Reef Run 10',
    difficulty: 'medium',
    durationSeconds: 80,
    fishQuota: 46,
    maxActive: 6,
    baseSpeed: 133,
    spawnRate: 1.19,
    variantWeights: { blueShark: 0.12, greenShark: 0.26, orangeShark: 0.40, jelly: 0.12, piranha: 0.10 },
    shortDraws: [d(4, 'T2', 2), d(4, 'T3', 1)],
    mediumDraws: [d(5, 'T2', 2), d(6, 'T2', 6), d(6, 'T3', 4)],
    longDraws: [d(7, 'T2', 4), d(8, 'T2', 7), d(8, 'T3', 6), d(9, 'T2', 10), d(9, 'T3', 6)],
    xlongDraws: [d(10, 'T2', 4), d(10, 'T3', 2), d(11, 'T2', 6), d(11, 'T3', 1)],
  },

  // ── Zone 5: Midnight Abyss (Levels 21–25; Menu Hard 1–5) ─────────────────
  {
    levelNumber: 21,
    name: 'Twilight Trench 1',
    difficulty: 'hard',
    durationSeconds: 90,
    fishQuota: 48,
    maxActive: 6,
    baseSpeed: 138,
    spawnRate: 1.24,
    variantWeights: { blueShark: 0.11, greenShark: 0.24, orangeShark: 0.43, jelly: 0.12, piranha: 0.10 },
    shortDraws: [d(4, 'T2', 1), d(4, 'T3', 2)],
    mediumDraws: [d(5, 'T2', 1), d(6, 'T2', 5), d(6, 'T3', 5)],
    longDraws: [d(7, 'T2', 3), d(8, 'T2', 6), d(8, 'T3', 7), d(9, 'T2', 10), d(9, 'T3', 7)],
    xlongDraws: [d(10, 'T2', 3), d(10, 'T3', 3), d(11, 'T2', 5), d(11, 'T3', 2), d(12, 'T1', 3)],
  },
  {
    levelNumber: 22,
    name: 'Twilight Trench 2',
    difficulty: 'hard',
    durationSeconds: 90,
    fishQuota: 50,
    maxActive: 7,
    baseSpeed: 143.5,
    spawnRate: 1.285,
    variantWeights: { blueShark: 0.10, greenShark: 0.23, orangeShark: 0.45, jelly: 0.13, piranha: 0.09 },
    shortDraws: [d(4, 'T3', 3)],
    mediumDraws: [d(6, 'T2', 4), d(6, 'T3', 6)],
    longDraws: [d(7, 'T2', 2), d(8, 'T2', 5), d(8, 'T3', 8), d(9, 'T2', 10), d(9, 'T3', 9)],
    xlongDraws: [d(10, 'T2', 2), d(10, 'T3', 4), d(11, 'T2', 4), d(11, 'T3', 3), d(12, 'T1', 3), d(12, 'T2', 3)],
  },
  {
    levelNumber: 23,
    name: 'Twilight Trench 3',
    difficulty: 'hard',
    durationSeconds: 90,
    fishQuota: 52,
    maxActive: 7,
    baseSpeed: 149,
    spawnRate: 1.33,
    variantWeights: { blueShark: 0.09, greenShark: 0.22, orangeShark: 0.47, jelly: 0.13, piranha: 0.09 },
    shortDraws: [d(4, 'T3', 2)],
    mediumDraws: [d(6, 'T2', 3), d(6, 'T3', 6)],
    longDraws: [d(7, 'T3', 2), d(8, 'T2', 4), d(8, 'T3', 9), d(9, 'T2', 10), d(9, 'T3', 10)],
    xlongDraws: [d(10, 'T3', 4), d(11, 'T2', 3), d(11, 'T3', 4), d(12, 'T1', 3), d(12, 'T2', 6)],
  },
  {
    levelNumber: 24,
    name: 'Twilight Trench 4',
    difficulty: 'hard',
    durationSeconds: 90,
    fishQuota: 55,
    maxActive: 7,
    baseSpeed: 154.5,
    spawnRate: 1.375,
    variantWeights: { blueShark: 0.08, greenShark: 0.20, orangeShark: 0.49, jelly: 0.14, piranha: 0.09 },
    shortDraws: [d(4, 'T3', 2)],
    mediumDraws: [d(6, 'T2', 2), d(6, 'T3', 6)],
    longDraws: [d(8, 'T2', 3), d(8, 'T3', 10), d(9, 'T2', 10), d(9, 'T3', 12)],
    xlongDraws: [d(10, 'T3', 4), d(11, 'T2', 2), d(11, 'T3', 5), d(12, 'T2', 7), d(12, 'T3', 4), d(13, 'T1', 2)],
  },
  {
    levelNumber: 25,
    name: 'Twilight Trench 5',
    difficulty: 'hard',
    durationSeconds: 90,
    fishQuota: 58,
    maxActive: 7,
    baseSpeed: 160,
    spawnRate: 1.42,
    variantWeights: { blueShark: 0.07, greenShark: 0.19, orangeShark: 0.51, jelly: 0.14, piranha: 0.09 },
    shortDraws: [d(4, 'T3', 2)],
    mediumDraws: [d(6, 'T2', 1), d(6, 'T3', 6)],
    longDraws: [d(8, 'T2', 2), d(8, 'T3', 10), d(9, 'T2', 10), d(9, 'T3', 14)],
    xlongDraws: [d(10, 'T3', 3), d(11, 'T3', 6), d(12, 'T2', 6), d(12, 'T3', 8), d(13, 'T1', 2), d(13, 'T2', 2)],
  },

  // ── Zone 6: Hadal Trench (Levels 26–30; Menu Hard 6–10) ──────────────────
  {
    levelNumber: 26,
    name: 'Twilight Trench 6',
    difficulty: 'hard',
    durationSeconds: 95,
    fishQuota: 65,
    maxActive: 8,
    baseSpeed: 184,
    spawnRate: 1.64,
    variantWeights: { blueShark: 0.04, greenShark: 0.12, orangeShark: 0.60, jelly: 0.16, piranha: 0.08 },
    shortDraws: [d(4, 'T3', 1)],
    mediumDraws: [d(6, 'T3', 4)],
    longDraws: [d(8, 'T3', 9), d(9, 'T2', 11), d(9, 'T3', 20)],
    xlongDraws: [d(11, 'T3', 6), d(12, 'T3', 20), d(13, 'T2', 5), d(13, 'T3', 4)],
  },
  {
    levelNumber: 27,
    name: 'Twilight Trench 7',
    difficulty: 'hard',
    durationSeconds: 95,
    fishQuota: 68,
    maxActive: 9,
    baseSpeed: 190,
    spawnRate: 1.6925,
    variantWeights: { blueShark: 0.04, greenShark: 0.11, orangeShark: 0.61, jelly: 0.16, piranha: 0.08 },
    shortDraws: [d(4, 'T3', 1)],
    mediumDraws: [d(6, 'T3', 3)],
    longDraws: [d(8, 'T3', 8), d(9, 'T2', 13), d(9, 'T3', 20)],
    xlongDraws: [d(11, 'T3', 6), d(12, 'T3', 21), d(13, 'T2', 4), d(13, 'T3', 7)],
  },
  {
    levelNumber: 28,
    name: 'Twilight Trench 8',
    difficulty: 'hard',
    durationSeconds: 95,
    fishQuota: 71,
    maxActive: 9,
    baseSpeed: 196,
    spawnRate: 1.745,
    variantWeights: { blueShark: 0.04, greenShark: 0.10, orangeShark: 0.62, jelly: 0.16, piranha: 0.08 },
    shortDraws: [d(4, 'T3', 1)],
    mediumDraws: [d(6, 'T3', 3)],
    longDraws: [d(8, 'T3', 7), d(9, 'T2', 14), d(9, 'T3', 20)],
    xlongDraws: [d(11, 'T3', 5), d(12, 'T3', 23), d(13, 'T2', 3), d(13, 'T3', 10)],
  },
  {
    levelNumber: 29,
    name: 'Twilight Trench 9',
    difficulty: 'hard',
    durationSeconds: 95,
    fishQuota: 74,
    maxActive: 10,
    baseSpeed: 202,
    spawnRate: 1.7975,
    variantWeights: { blueShark: 0.03, greenShark: 0.10, orangeShark: 0.63, jelly: 0.16, piranha: 0.08 },
    shortDraws: [d(4, 'T3', 1)],
    mediumDraws: [d(6, 'T3', 2)],
    longDraws: [d(8, 'T3', 6), d(9, 'T2', 15), d(9, 'T3', 21)],
    xlongDraws: [d(11, 'T3', 5), d(12, 'T3', 24), d(13, 'T3', 15)],
  },
  {
    levelNumber: 30,
    name: 'Twilight Trench 10',
    difficulty: 'hard',
    durationSeconds: 95,
    fishQuota: 78,
    maxActive: 10,
    baseSpeed: 208,
    spawnRate: 1.85,
    variantWeights: { blueShark: 0.03, greenShark: 0.09, orangeShark: 0.64, jelly: 0.16, piranha: 0.08 },
    shortDraws: [d(4, 'T3', 1)],
    mediumDraws: [d(6, 'T3', 2)],
    longDraws: [d(8, 'T3', 5), d(9, 'T2', 15), d(9, 'T3', 23)],
    xlongDraws: [d(11, 'T3', 4), d(12, 'T3', 25), d(13, 'T3', 18)],
  },
]);

function sumDraws(draws: readonly CellDraw[]): number {
  let total = 0;
  for (const item of draws) total += item.count;
  return total;
}

function getBlueprint(n: number): LevelBlueprint {
  const bp = LEVEL_BLUEPRINTS[n - 1];
  if (!bp) {
    throw new Error(`Level number out of range (1..30): ${n}`);
  }
  return bp;
}

/**
 * Deterministic 32-bit PRNG (Mulberry32). Produces identical float sequences in
 * `[0, 1)` across every JavaScript runtime given the same integer seed.
 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic Fisher–Yates shuffle returning a new array. */
export function shuffleCopy(src: readonly string[], seed: number): string[] {
  const copy = [...src];
  const rng = mulberry32(seed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/** Short-word (`3–4` char) pool size for level `n` (`1..30`). */
export function sliceShort(n: number): number {
  return sumDraws(getBlueprint(n).shortDraws);
}

/** Medium-word (`5–6` char) pool size for level `n` (`1..30`; `0` on Level 1). */
export function sliceMedium(n: number): number {
  return sumDraws(getBlueprint(n).mediumDraws);
}

/** Long-word (`7–9` char) pool size for level `n` (`1..30`; `0` on Zone 1 L1–5). */
export function sliceLong(n: number): number {
  return sumDraws(getBlueprint(n).longDraws);
}

/** XLong-word (`10–13` char) pool size for level `n` (`1..30`; `0` on Zones 1–2 L1–10). */
export function sliceXlong(n: number): number {
  return sumDraws(getBlueprint(n).xlongDraws);
}

function cloneLevel(level: Level): Level {
  return {
    ...level,
    words: [...level.words],
    wordsByLength: level.wordsByLength
      ? {
          short: [...level.wordsByLength.short],
          medium: [...level.wordsByLength.medium],
          long: [...level.wordsByLength.long],
          xlong: level.wordsByLength.xlong ? [...level.wordsByLength.xlong] : [],
        }
      : undefined,
    variantWeights: level.variantWeights ? { ...level.variantWeights } : undefined,
  };
}

function buildRecord(
  bp: LevelBlueprint,
  shortW: readonly string[],
  medW: readonly string[],
  longW: readonly string[],
  xlongW: readonly string[],
): Level {
  const wordsByLength: WordsByLength = {
    short: [...shortW],
    medium: [...medW],
    long: [...longW],
    xlong: [...xlongW],
  };
  const words = [...shortW, ...medW, ...longW, ...xlongW];

  return {
    id: `level-${bp.levelNumber}`,
    name: bp.name,
    difficulty: bp.difficulty,
    durationSeconds: bp.durationSeconds,
    spawnRate: Number(bp.spawnRate.toFixed(6)),
    fishQuota: bp.fishQuota,
    baseSpeed: bp.baseSpeed,
    maxActive: bp.maxActive,
    words,
    wordsByLength,
    variantWeights: { ...bp.variantWeights },
  };
}

type CellMap = Map<string, { words: string[]; cursor: number }>;

function cellKey(len: WordLength, tier: WordTier): string {
  return `${len}:${tier}`;
}

function buildDisjointCells(seed: number): CellMap {
  const allWords = [
    ...MasterWordList.SHORT,
    ...MasterWordList.MEDIUM,
    ...MasterWordList.LONG,
    ...MasterWordList.XLONG,
  ];

  const byLen = new Map<WordLength, string[]>();
  for (let len = 3 as WordLength; len <= 13; len = (len + 1) as WordLength) {
    byLen.set(len, []);
  }
  for (const w of allWords) {
    const bucket = byLen.get(w.length as WordLength);
    if (!bucket) {
      throw new Error(`Unexpected word length ${w.length} for '${w}'`);
    }
    bucket.push(w);
  }

  const cells: CellMap = new Map();
  const tiers: readonly WordTier[] = ['T1', 'T2', 'T3'];

  for (const [len, wordsOfLen] of byLen.entries()) {
    const tertiles = partitionIntoTertiles(wordsOfLen);
    tiers.forEach((tier, tierIdx) => {
      const cellSeed = (seed + len * 97 + tierIdx * 13) >>> 0;
      cells.set(cellKey(len, tier), {
        words: shuffleCopy(tertiles[tier], cellSeed),
        cursor: 0,
      });
    });
  }

  return cells;
}

function drawFromCells(
  cells: CellMap,
  draws: readonly CellDraw[],
  levelNumber: number,
  bucketLabel: string,
): string[] {
  const out: string[] = [];
  for (const req of draws) {
    if (req.count <= 0) continue;
    const key = cellKey(req.len, req.tier);
    const cell = cells.get(key);
    if (!cell) {
      throw new Error(`Missing word cell ${key} for ${bucketLabel} at level ${levelNumber}`);
    }
    if (cell.cursor + req.count > cell.words.length) {
      throw new Error(
        `${bucketLabel} cell (${key}) exhausted at level ${levelNumber}: need ${req.count} but only ${
          cell.words.length - cell.cursor
        } remain`,
      );
    }
    out.push(...cell.words.slice(cell.cursor, cell.cursor + req.count));
    cell.cursor += req.count;
  }
  return out;
}

/**
 * In-memory deterministic catalog of all 30 single-player Adventure levels.
 *
 * Strict cross-level word uniqueness (`R4`) is guaranteed by partitioning
 * `MasterWordList` into 33 mutually disjoint `(exactLength, complexityTier)`
 * cells and advancing a single monotonic cursor per cell across Levels 1–30.
 */
export class LevelRepository {
  private readonly levelsById = new Map<string, Level>();
  private readonly waveScriptsById = new Map<string, WaveScript>();
  private readonly orderedLevels: Level[] = [];

  constructor(seed: number = SHUFFLE_SEED) {
    const cells = buildDisjointCells(seed);

    for (const bp of LEVEL_BLUEPRINTS) {
      const shortSlice = drawFromCells(cells, bp.shortDraws, bp.levelNumber, 'SHORT');
      const mediumSlice = drawFromCells(cells, bp.mediumDraws, bp.levelNumber, 'MEDIUM');
      const longSlice = drawFromCells(cells, bp.longDraws, bp.levelNumber, 'LONG');
      const xlongSlice = drawFromCells(cells, bp.xlongDraws, bp.levelNumber, 'XLONG');

      const level = buildRecord(bp, shortSlice, mediumSlice, longSlice, xlongSlice);
      const waveScript = buildWaveScript(
        bp.levelNumber,
        bp.fishQuota,
        bp.variantWeights,
      );

      this.levelsById.set(level.id, level);
      this.waveScriptsById.set(level.id, waveScript);
      this.orderedLevels.push(level);
    }
  }

  findById(id: string): Level | undefined {
    const level = this.levelsById.get(id);
    return level ? cloneLevel(level) : undefined;
  }

  findWaveScript(idOrNumber: string | number): WaveScript | undefined {
    const id = typeof idOrNumber === 'number' ? `level-${idOrNumber}` : idOrNumber;
    return this.waveScriptsById.get(id);
  }

  getZoneProfile(levelNumber: number): ZoneProfile {
    return getZoneProfileForLevel(levelNumber);
  }

  findAll(): Level[] {
    return this.orderedLevels.map(cloneLevel);
  }

  findAllSummaries(): LevelSummary[] {
    return this.orderedLevels.map((l) => ({
      id: l.id,
      name: l.name,
      difficulty: l.difficulty ?? 'easy',
      fishQuota: l.fishQuota ?? 5,
    }));
  }
}

export const levelCatalog = new LevelRepository();
