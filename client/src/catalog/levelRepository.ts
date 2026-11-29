import type {
  Difficulty,
  Level,
  LevelSummary,
  VariantWeights,
  WordsByLength,
} from '../types/dto';
import { MasterWordList } from './masterWordList';

/** Fixed seed for deterministic shuffles across every boot/build. */
export const SHUFFLE_SEED = 8675309;

const EASY_WEIGHTS: Readonly<VariantWeights> = Object.freeze({
  blueShark: 0.45,
  orangeShark: 0.10,
  greenShark: 0.20,
  jelly: 0.05,
  piranha: 0.20,
});

const MEDIUM_WEIGHTS: Readonly<VariantWeights> = Object.freeze({
  blueShark: 0.20,
  orangeShark: 0.30,
  greenShark: 0.25,
  jelly: 0.10,
  piranha: 0.15,
});

const HARD_WEIGHTS: Readonly<VariantWeights> = Object.freeze({
  blueShark: 0.10,
  orangeShark: 0.45,
  greenShark: 0.20,
  jelly: 0.15,
  piranha: 0.10,
});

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

/** Short-word pool size for level n (total across 30 levels = 480). */
export function sliceShort(n: number): number {
  return n <= 10 ? 22 : n <= 20 ? 16 : 10;
}

/** Medium-word pool size for level n (total across 30 levels = 620). */
export function sliceMedium(n: number): number {
  return n <= 10 ? 18 : n <= 20 ? 24 : 20;
}

/** Long-word pool size for level n (total across 30 levels = 500). */
export function sliceLong(n: number): number {
  return n <= 10 ? 10 : n <= 20 ? 18 : 22;
}

/**
 * XLong-word pool size for level n (10–12 char words; total across 30 levels = 160).
 * Easy levels intentionally receive 0 xlong words to keep the beginner curve gentle.
 */
export function sliceXlong(n: number): number {
  return n <= 10 ? 0 : n <= 20 ? 6 : 10;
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
  id: string,
  name: string,
  difficulty: Difficulty,
  durationSeconds: number,
  spawnRate: number,
  fishQuota: number,
  baseSpeed: number,
  maxActive: number,
  shortW: readonly string[],
  medW: readonly string[],
  longW: readonly string[],
  xlongW: readonly string[],
  weights: Readonly<VariantWeights>,
): Level {
  const wordsByLength: WordsByLength = {
    short: [...shortW],
    medium: [...medW],
    long: [...longW],
    xlong: [...xlongW],
  };
  const words = [...shortW, ...medW, ...longW, ...xlongW];

  return {
    id,
    name,
    difficulty,
    durationSeconds,
    spawnRate: Number(spawnRate.toFixed(6)),
    fishQuota,
    baseSpeed,
    maxActive,
    words,
    wordsByLength,
    variantWeights: { ...weights },
  };
}

function buildLevel(
  n: number,
  shortSlice: readonly string[],
  mediumSlice: readonly string[],
  longSlice: readonly string[],
  xlongSlice: readonly string[],
): Level {
  const id = `level-${n}`;

  if (n <= 10) {
    // Easy — Surface Shallows (1–10): gentle ramp from 38 -> 65 px/s.
    const ti = n - 1;
    const name = `Surface Shallows ${n}`;
    const spawnRate = 0.35 + ti * 0.025;
    const baseSpeed = 38 + ti * 3;
    const fishQuota = 10 + ti * 2;
    const durationSeconds = 60;
    const maxActive = 3 + Math.floor(ti / 4);
    return buildRecord(
      id,
      name,
      'easy',
      durationSeconds,
      spawnRate,
      fishQuota,
      baseSpeed,
      maxActive,
      shortSlice,
      mediumSlice,
      longSlice,
      xlongSlice,
      EASY_WEIGHTS,
    );
  }

  if (n <= 20) {
    // Medium — Reef Run (11–20): picks up smoothly from Easy (68 -> 95 px/s).
    const ti = n - 11;
    const name = `Reef Run ${ti + 1}`;
    const spawnRate = 0.60 + ti * 0.03;
    const baseSpeed = 68 + ti * 3;
    const fishQuota = 20 + ti * 2;
    const durationSeconds = 75;
    const maxActive = 5 + Math.floor(ti / 5);
    return buildRecord(
      id,
      name,
      'medium',
      durationSeconds,
      spawnRate,
      fishQuota,
      baseSpeed,
      maxActive,
      shortSlice,
      mediumSlice,
      longSlice,
      xlongSlice,
      MEDIUM_WEIGHTS,
    );
  }

  // Hard — Twilight Trench (21–30): demanding climax (95 -> 122 px/s).
  const ti = n - 21;
  const name = `Twilight Trench ${ti + 1}`;
  const spawnRate = 0.90 + ti * 0.03;
  const baseSpeed = 95 + ti * 3;
  const fishQuota = 32 + ti * 2;
  const durationSeconds = 90;
  const maxActive = 7 + Math.floor(ti / 5);
  return buildRecord(
    id,
    name,
    'hard',
    durationSeconds,
    spawnRate,
    fishQuota,
    baseSpeed,
    maxActive,
    shortSlice,
    mediumSlice,
    longSlice,
    xlongSlice,
    HARD_WEIGHTS,
  );
}

/**
 * In-memory deterministic catalog of all 30 single-player Adventure levels.
 *
 * Strict cross-level word uniqueness is guaranteed by a single cursor-advance
 * partition over seeded shuffles of each `MasterWordList` bucket.
 */
export class LevelRepository {
  private readonly levelsById = new Map<string, Level>();
  private readonly orderedLevels: Level[] = [];

  constructor(seed: number = SHUFFLE_SEED) {
    const shortShuffled = shuffleCopy(MasterWordList.SHORT, seed);
    const mediumShuffled = shuffleCopy(MasterWordList.MEDIUM, seed + 1);
    const longShuffled = shuffleCopy(MasterWordList.LONG, seed + 2);
    const xlongShuffled = shuffleCopy(MasterWordList.XLONG, seed + 3);

    let shortCursor = 0;
    let mediumCursor = 0;
    let longCursor = 0;
    let xlongCursor = 0;

    for (let n = 1; n <= 30; n++) {
      const shortN = sliceShort(n);
      const mediumN = sliceMedium(n);
      const longN = sliceLong(n);
      const xlongN = sliceXlong(n);

      if (shortCursor + shortN > shortShuffled.length) {
        throw new Error(
          `SHORT bucket exhausted at level ${n}: need ${shortN} but only ${
            shortShuffled.length - shortCursor
          } remain`,
        );
      }
      if (mediumCursor + mediumN > mediumShuffled.length) {
        throw new Error(
          `MEDIUM bucket exhausted at level ${n}: need ${mediumN} but only ${
            mediumShuffled.length - mediumCursor
          } remain`,
        );
      }
      if (longCursor + longN > longShuffled.length) {
        throw new Error(
          `LONG bucket exhausted at level ${n}: need ${longN} but only ${
            longShuffled.length - longCursor
          } remain`,
        );
      }
      if (xlongCursor + xlongN > xlongShuffled.length) {
        throw new Error(
          `XLONG bucket exhausted at level ${n}: need ${xlongN} but only ${
            xlongShuffled.length - xlongCursor
          } remain`,
        );
      }

      const shortSlice = shortShuffled.slice(shortCursor, shortCursor + shortN);
      const mediumSlice = mediumShuffled.slice(mediumCursor, mediumCursor + mediumN);
      const longSlice = longShuffled.slice(longCursor, longCursor + longN);
      const xlongSlice = xlongShuffled.slice(xlongCursor, xlongCursor + xlongN);

      shortCursor += shortN;
      mediumCursor += mediumN;
      longCursor += longN;
      xlongCursor += xlongN;

      const level = buildLevel(n, shortSlice, mediumSlice, longSlice, xlongSlice);
      this.levelsById.set(level.id, level);
      this.orderedLevels.push(level);
    }
  }

  findById(id: string): Level | undefined {
    const level = this.levelsById.get(id);
    return level ? cloneLevel(level) : undefined;
  }

  findAll(): Level[] {
    return this.orderedLevels.map(cloneLevel);
  }

  findAllSummaries(): LevelSummary[] {
    return this.orderedLevels.map((l) => ({
      id: l.id,
      name: l.name,
      difficulty: l.difficulty ?? 'easy',
      fishQuota: l.fishQuota ?? 10,
    }));
  }
}

export const levelCatalog = new LevelRepository();
