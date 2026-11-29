/**
 * SpawnSystem — pure TypeScript, no Phaser dependency.
 * Decides when and what sea creature archetype to spawn based on elapsed time,
 * optional 4-beat wave scripts, depth-zone unlock gating, variant weights,
 * multi-plate word queues, piranha schools (3–5 unique single-letter fish),
 * empty-bucket fallback chains, and prefix-collision avoidance.
 */

import {
  CREATURE_ARCHETYPES,
  unlockedArchetypesForLevel,
  type CreatureArchetypeKey,
  type WordBucketName,
} from '../creatures/archetypes';

export type Variant = 'blue' | 'orange' | 'green' | 'jelly';

export type NonPiranhaArchetypeKey = Exclude<CreatureArchetypeKey, 'piranha'>;

export type SpawnRequest =
  | {
      type: 'shark';
      variant: Variant;
      archetype: NonPiranhaArchetypeKey;
      word: string;
      wordsQueue: string[];
    }
  | {
      type: 'piranha';
      archetype: 'piranha';
      word: string;
      wordsQueue: [string];
      schoolId?: number;
      schoolSize?: number;
      schoolIndex?: number;
    };

export interface SpawnVariantWeights {
  blueShark: number;
  orangeShark: number;
  greenShark: number;
  jelly: number;
  piranha: number;
}

export interface SpawnWaveBeat {
  waveIndex: number;
  quota: number;
  spawnRateMultiplier: number;
  breatherAfterMs: number;
  variantWeights?: SpawnVariantWeights;
}

export interface SpawnConfig {
  wordsByLength: {
    short: string[];
    medium: string[];
    long: string[];
    xlong?: string[];
  };
  variantWeights: SpawnVariantWeights;
  baseSpawnRate: number;
  fishQuota: number;
  maxActive: number;
  /**
   * 1-indexed campaign level number (1..30). When provided, enables 8-species
   * progressive depth-zone unlock gating, multi-word Hammerhead/Tiger queues,
   * and 3–5 fish Piranha Schools. When omitted, preserves legacy 1-request
   * variant behavior for unit-test backward compatibility.
   */
  levelNumber?: number;
  /** Optional explicit per-archetype weights (used by wave scripts & E2E suites). */
  archetypeWeights?: Partial<Record<CreatureArchetypeKey, number>>;
  /** Optional 4-beat wave script (`buildWaveScript`); omit for continuous trickle mode. */
  waveBeats?: readonly SpawnWaveBeat[];
}

/** Weighted pick: weights need not sum to 1. Returns index into weights array. */
function weightedIndex(weights: readonly number[], rng: () => number): number {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return 0;
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

/** Pick a random letter a–z, avoiding prefix collisions with active words when possible. */
function pickLetter(rng: () => number, activeWords: readonly string[]): string {
  if (activeWords.length === 0) {
    return String.fromCharCode(97 + Math.floor(rng() * 26));
  }
  const safe: string[] = [];
  for (let code = 97; code <= 122; code++) {
    const ch = String.fromCharCode(code);
    if (!hasPrefixCollision(ch, activeWords)) {
      safe.push(ch);
    }
  }
  if (safe.length === 0) {
    return String.fromCharCode(97 + Math.floor(rng() * 26));
  }
  return safe[Math.floor(rng() * safe.length)];
}

/**
 * Pick `count` guaranteed-unique single letters (`a–z`) for a Piranha School,
 * prioritizing letters that do not prefix-collide with `activeWords`, then
 * falling back to remaining unused alphabet letters so intra-school uniqueness
 * is ALWAYS 100% guaranteed for schools of <= 26 fish.
 */
export function pickUniqueSchoolLetters(
  count: number,
  rng: () => number,
  activeWords: readonly string[],
): string[] {
  const safePool: string[] = [];
  const fallbackPool: string[] = [];

  for (let code = 97; code <= 122; code++) {
    const ch = String.fromCharCode(code);
    if (!hasPrefixCollision(ch, activeWords)) {
      safePool.push(ch);
    } else {
      fallbackPool.push(ch);
    }
  }

  const pickFromPool = (pool: string[]): string | null => {
    if (pool.length === 0) return null;
    const idx = Math.floor(rng() * pool.length);
    const [picked] = pool.splice(idx, 1);
    return picked ?? null;
  };

  const letters: string[] = [];
  for (let i = 0; i < count; i++) {
    const ch =
      pickFromPool(safePool) ??
      pickFromPool(fallbackPool) ??
      String.fromCharCode(97 + (i % 26));
    letters.push(ch);
  }
  return letters;
}

/**
 * Returns true if `candidate` is an exact duplicate or strict prefix-substring
 * of any active word (e.g. "cat" vs "catch", or single-letter "s" vs "shark"),
 * while allowing sibling prefixes like "shark" and "shell".
 */
export function hasPrefixCollision(candidate: string, activeWords: readonly string[]): boolean {
  const c = candidate.toLowerCase();
  for (const raw of activeWords) {
    const a = raw.toLowerCase();
    if (a.startsWith(c) || c.startsWith(a)) {
      return true;
    }
  }
  return false;
}

function variantForArchetype(archetype: NonPiranhaArchetypeKey): Variant {
  switch (archetype) {
    case 'reef_shark':
      return 'blue';
    case 'electric_jellyfish':
      return 'jelly';
    case 'barracuda':
    case 'hammerhead':
      return 'green';
    case 'great_white':
    case 'tiger_shark':
    case 'anglerfish':
      return 'orange';
  }
}

export class SpawnSystem {
  private acc = 0;
  private elapsedMs = 0;
  private ring: string[] = [];
  private ringSize: number;
  private nextSchoolId = 1;

  private waveCursor = 0;
  private spawnedInWave = 0;
  private breatherRemainingMs = 0;
  private totalSpawned = 0;

  private readonly cfg: SpawnConfig;
  private readonly rng: () => number;

  constructor(cfg: SpawnConfig, rng: () => number = Math.random) {
    this.cfg = cfg;
    this.rng = rng;
    const short = cfg.wordsByLength.short ?? [];
    const medium = cfg.wordsByLength.medium ?? [];
    const long = cfg.wordsByLength.long ?? [];
    const xlong = cfg.wordsByLength.xlong ?? [];
    const poolSize = short.length + medium.length + long.length + xlong.length;
    this.ringSize = Math.min(8, Math.floor(poolSize / 3));
    this.ring = [];
  }

  reset(): void {
    this.acc = 0;
    this.elapsedMs = 0;
    this.ring = [];
    this.nextSchoolId = 1;
    this.waveCursor = 0;
    this.spawnedInWave = 0;
    this.breatherRemainingMs = 0;
    this.totalSpawned = 0;
  }

  getCurrentWaveNumber(): number {
    const beats = this.cfg.waveBeats;
    if (!beats || beats.length === 0) return 1;
    return Math.min(this.waveCursor + 1, beats.length);
  }

  getTotalSpawned(): number {
    return this.totalSpawned;
  }

  isWaveScriptComplete(): boolean {
    const beats = this.cfg.waveBeats;
    if (!beats || beats.length === 0) return false;
    return this.waveCursor >= beats.length;
  }

  /**
   * Advance the system by deltaMs milliseconds.
   * Returns zero or more SpawnRequests.
   * Returns [] if activeCount >= maxActive or deltaMs <= 0.
   * Optional `activeWords` avoids spawning strict prefix-substring collisions
   * (including hidden queued plates on multi-word Hammerhead / Tiger Sharks).
   */
  tick(deltaMs: number, activeCount: number, activeWords?: readonly string[]): SpawnRequest[] {
    if (deltaMs <= 0 || !Number.isFinite(deltaMs)) return [];
    if (activeCount >= this.cfg.maxActive) return [];

    const beats = this.cfg.waveBeats;
    if (beats && beats.length > 0) {
      return this.tickWaveScript(deltaMs, activeCount, activeWords, beats);
    }

    this.elapsedMs += deltaMs;
    const elapsedSec = this.elapsedMs / 1000;

    // Rate doubles by t=120s, capped at 2x base.
    const rate = this.cfg.baseSpawnRate * Math.min(1 + 0.5 * (elapsedSec / 60), 2.0);
    this.acc += rate * (deltaMs / 1000);

    const spawns: SpawnRequest[] = [];
    const trackActive = activeWords !== undefined;
    const pendingActive = trackActive ? [...activeWords] : [];
    const archetypeMode = this.cfg.levelNumber !== undefined;

    while (this.acc >= 1 && (!trackActive || activeCount + spawns.length < this.cfg.maxActive)) {
      this.acc -= 1;

      if (archetypeMode) {
        const batch = this.nextArchetypeBatch(
          this.cfg.levelNumber!,
          pendingActive,
          this.cfg.variantWeights,
        );
        for (const req of batch) {
          spawns.push(req);
          this.totalSpawned++;
          pendingActive.push(...req.wordsQueue);
        }
        // If a coordinated 3–5 Piranha School just spawned, finish this tick cleanly
        if (batch.length > 1) {
          break;
        }
      } else {
        const req = this.nextLegacyRequest(pendingActive, this.cfg.variantWeights);
        spawns.push(req);
        this.totalSpawned++;
        if (trackActive) {
          pendingActive.push(...req.wordsQueue);
        }
      }
    }
    return spawns;
  }

  private tickWaveScript(
    deltaMs: number,
    activeCount: number,
    activeWords: readonly string[] | undefined,
    beats: readonly SpawnWaveBeat[],
  ): SpawnRequest[] {
    if (this.waveCursor >= beats.length) return [];

    let remainingMs = deltaMs;
    if (this.breatherRemainingMs > 0) {
      if (remainingMs <= this.breatherRemainingMs) {
        this.breatherRemainingMs -= remainingMs;
        return [];
      }
      remainingMs -= this.breatherRemainingMs;
      this.breatherRemainingMs = 0;
    }

    this.elapsedMs += remainingMs;
    const currentBeat = beats[this.waveCursor];
    const rate = this.cfg.baseSpawnRate * currentBeat.spawnRateMultiplier;
    this.acc += rate * (remainingMs / 1000);

    const spawns: SpawnRequest[] = [];
    const trackActive = activeWords !== undefined;
    const pendingActive = trackActive ? [...activeWords] : [];
    const archetypeMode = this.cfg.levelNumber !== undefined;

    while (
      this.acc >= 1 &&
      this.waveCursor < beats.length &&
      this.breatherRemainingMs === 0 &&
      activeCount + spawns.length < this.cfg.maxActive
    ) {
      const beat = beats[this.waveCursor];
      this.acc -= 1;
      const weights = beat.variantWeights ?? this.cfg.variantWeights;
      const remainingInWave = Math.max(1, beat.quota - this.spawnedInWave);

      const batch = archetypeMode
        ? this.nextArchetypeBatch(this.cfg.levelNumber!, pendingActive, weights).slice(
            0,
            remainingInWave,
          )
        : [this.nextLegacyRequest(pendingActive, weights)];

      for (const req of batch) {
        spawns.push(req);
        this.totalSpawned++;
        this.spawnedInWave++;
        if (trackActive || archetypeMode) {
          pendingActive.push(...req.wordsQueue);
        }
      }

      if (this.spawnedInWave >= beat.quota) {
        this.waveCursor++;
        this.spawnedInWave = 0;
        this.acc = 0;
        if (this.waveCursor < beats.length && beat.breatherAfterMs > 0) {
          this.breatherRemainingMs = beat.breatherAfterMs;
        }
      } else if (batch.length > 1) {
        break;
      }
    }

    return spawns;
  }

  private nextArchetypeBatch(
    levelNum: number,
    activeWords: readonly string[],
    variantWeights: SpawnVariantWeights,
  ): SpawnRequest[] {
    const unlocked = unlockedArchetypesForLevel(levelNum);
    const { blueShark, orangeShark, greenShark, jelly, piranha } = variantWeights;
    const explicit = this.cfg.archetypeWeights;

    const weights = unlocked.map((key) => {
      if (explicit) {
        return Math.max(0, explicit[key] ?? 0);
      }
      switch (key) {
        case 'reef_shark':
          return Math.max(0, blueShark);
        case 'piranha':
          return Math.max(0, piranha);
        case 'electric_jellyfish':
          return Math.max(0, jelly);
        case 'barracuda':
          return Math.max(0, greenShark * 0.65);
        case 'great_white':
          return Math.max(0, orangeShark * 0.55 + greenShark * 0.35);
        case 'hammerhead':
          return Math.max(0, greenShark * 0.5 + orangeShark * 0.35);
        case 'tiger_shark':
          return Math.max(0, orangeShark * 0.55);
        case 'anglerfish':
          return Math.max(0, orangeShark * 0.45 + jelly * 0.45);
      }
    });

    const totalWeight = weights.reduce((a, b) => a + b, 0);
    const picked =
      totalWeight > 0 ? unlocked[weightedIndex(weights, this.rng)] : unlocked[0];

    if (picked === 'piranha') {
      const [minS, maxS] = CREATURE_ARCHETYPES.piranha.schoolSizeRange ?? [3, 5];
      const schoolSize = minS + Math.floor(this.rng() * (maxS - minS + 1));
      const schoolId = this.nextSchoolId++;
      const letters = pickUniqueSchoolLetters(schoolSize, this.rng, activeWords);
      return letters.map((letter, idx) => ({
        type: 'piranha' as const,
        archetype: 'piranha' as const,
        word: letter,
        wordsQueue: [letter] as [string],
        schoolId,
        schoolSize,
        schoolIndex: idx,
      }));
    }

    const def = CREATURE_ARCHETYPES[picked];
    const wordsQueue: string[] = [];
    const localBlocked = [...activeWords];

    for (let plateIdx = 0; plateIdx < def.plateCount; plateIdx++) {
      const bucketOrder = def.plateBuckets[plateIdx] ?? ['medium', 'short', 'long', 'xlong'];
      const chosen = this.pickWordFromBucketChain(bucketOrder, localBlocked);
      wordsQueue.push(chosen);
      localBlocked.push(chosen);
    }

    return [
      {
        type: 'shark',
        variant: variantForArchetype(picked),
        archetype: picked,
        word: wordsQueue[0],
        wordsQueue,
      },
    ];
  }

  private nextLegacyRequest(
    activeWords: readonly string[],
    variantWeights: SpawnVariantWeights,
  ): SpawnRequest {
    const { blueShark, orangeShark, greenShark, jelly, piranha } = variantWeights;
    const variantNames = ['blue', 'orange', 'green', 'jelly', 'piranha'] as const;
    const weights = [blueShark, orangeShark, greenShark, jelly, piranha];

    const picked = variantNames[weightedIndex(weights, this.rng)];

    if (picked === 'piranha') {
      const letter = pickLetter(this.rng, activeWords);
      return {
        type: 'piranha',
        archetype: 'piranha',
        word: letter,
        wordsQueue: [letter],
      };
    }

    const word = this.pickWordForVariant(picked, activeWords);
    const archetype: NonPiranhaArchetypeKey =
      picked === 'blue'
        ? 'reef_shark'
        : picked === 'green'
          ? 'barracuda'
          : picked === 'orange'
            ? 'great_white'
            : 'electric_jellyfish';

    return {
      type: 'shark',
      variant: picked,
      archetype,
      word,
      wordsQueue: [word],
    };
  }

  private pickWordFromBucketChain(
    bucketNames: readonly WordBucketName[],
    activeWords: readonly string[],
  ): string {
    const short = this.cfg.wordsByLength.short ?? [];
    const medium = this.cfg.wordsByLength.medium ?? [];
    const long = this.cfg.wordsByLength.long ?? [];
    const xlong = this.cfg.wordsByLength.xlong ?? [];
    const bucketMap: Record<WordBucketName, string[]> = { short, medium, long, xlong };
    const buckets = bucketNames.map((b) => bucketMap[b]);
    return this.selectFromBuckets(buckets, activeWords);
  }

  /**
   * Per-variant fallback chains (skips empty buckets seamlessly, e.g. on Level 1
   * when `medium`, `long`, and `xlong` are empty `[]`, all variants fall back
   * cleanly to `short`):
   *   blue:   short → medium → long → xlong
   *   orange: xlong → long → medium → short  (highest-difficulty bias)
   *   green:  medium → short → long → xlong
   *   jelly:  union of all non-empty buckets
   */
  private pickWordForVariant(variant: Variant, activeWords: readonly string[]): string {
    const short = this.cfg.wordsByLength.short ?? [];
    const medium = this.cfg.wordsByLength.medium ?? [];
    const long = this.cfg.wordsByLength.long ?? [];
    const xlong = this.cfg.wordsByLength.xlong ?? [];

    let buckets: string[][];
    if (variant === 'blue') {
      buckets = [short, medium, long, xlong];
    } else if (variant === 'orange') {
      buckets = [xlong, long, medium, short];
    } else if (variant === 'green') {
      buckets = [medium, short, long, xlong];
    } else {
      buckets = [[...short, ...medium, ...long, ...xlong]];
    }

    return this.selectFromBuckets(buckets, activeWords);
  }

  private selectFromBuckets(buckets: readonly string[][], activeWords: readonly string[]): string {
    const nonEmptyBuckets = buckets.filter((b) => b.length > 0);

    // Pass 1: try each non-empty bucket in affinity order, filtering ring-buffer
    // recent picks AND active prefix-substring collisions.
    for (const bucket of nonEmptyBuckets) {
      const candidates = bucket.filter(
        (w) => !this.ring.includes(w) && !hasPrefixCollision(w, activeWords),
      );
      if (candidates.length > 0) {
        const word = candidates[Math.floor(this.rng() * candidates.length)];
        this.pushRing(word);
        return word;
      }
    }

    // Pass 2: if activeWords were supplied, bypass ring buffer before allowing
    // an on-screen prefix-substring collision.
    if (activeWords.length > 0) {
      for (const bucket of nonEmptyBuckets) {
        const safeCandidates = bucket.filter((w) => !hasPrefixCollision(w, activeWords));
        if (safeCandidates.length > 0) {
          const word = safeCandidates[Math.floor(this.rng() * safeCandidates.length)];
          this.pushRing(word);
          return word;
        }
      }
    }

    // Pass 3: bypass both ring buffer and collision filter in bucket affinity order.
    for (const bucket of nonEmptyBuckets) {
      const word = bucket[Math.floor(this.rng() * bucket.length)];
      this.pushRing(word);
      return word;
    }

    // Absolute fallback — only reached if all supplied word buckets are empty.
    return 'fish';
  }

  private pushRing(word: string): void {
    if (this.ringSize <= 0) return;
    this.ring.push(word);
    if (this.ring.length > this.ringSize) {
      this.ring.shift();
    }
  }
}
