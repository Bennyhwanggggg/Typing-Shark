/**
 * SpawnSystem / WaveDirector — pure TypeScript, no Phaser dependency.
 *
 * Drives 4-beat scripted waves (`Warm-Up Cruise` -> `Specialty Mix` ->
 * `Swarm Surge` + `2.0s` Diver Descent breather -> `Depth Climax`) as well as
 * continuous legacy/simulation spawning across all 8 sea creature archetypes:
 *   - Progressive depth-zone unlock gating (`levelNumber` 1..30)
 *   - 3–5 fish Piranha Schools with guaranteed intra-school unique letters
 *     and dynamic `extraEntitiesSpawned` tracking for exact `Cleared / Total` HUD counts
 *   - 2-word Hammerhead & 3-word Tiger Shark armor queues with hidden-plate
 *     prefix-collision protection and safe word-pool wrapping
 *   - High hand-alternation (`>= 0.65`) word preference for Barracuda sprints
 *   - Empty-bucket fallback chains (e.g. Level 1 `<= 4`-char `short`-only pool)
 */

import {
  CREATURE_ARCHETYPES,
  unlockedArchetypesForLevel,
  type CreatureArchetypeKey,
  type WordBucketName,
} from '../creatures/archetypes';
import { handAlternationRatio } from '../../catalog/wordDifficulty';
import type { WaveBeatKind } from '../../catalog/waveScripts';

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
  kind?: WaveBeatKind;
  label?: string;
  quota: number;
  spawnRateMultiplier: number;
  breatherAfterMs: number;
  waitForActiveAtMost?: number | null;
  isDiverDescentAfter?: boolean;
  variantWeights?: SpawnVariantWeights;
  archetypeWeights?: Partial<Record<CreatureArchetypeKey, number>>;
  guaranteedArchetypes?: readonly CreatureArchetypeKey[];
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
   * 1-indexed campaign level number (1..30). Enables 8-species depth-zone
   * unlock gating, multi-word Hammerhead/Tiger queues, and 3–5 fish Piranha Schools.
   */
  levelNumber?: number;
  /** Optional explicit per-archetype weights (used by custom test/E2E fixtures). */
  archetypeWeights?: Partial<Record<CreatureArchetypeKey, number>>;
  /** Optional 4-beat wave script (`buildWaveScript`); omit for continuous trickle mode. */
  waveBeats?: readonly SpawnWaveBeat[];
}

export interface WaveDirectorStatus {
  readonly waveIndex: number;
  readonly totalWaves: number;
  readonly waveLabel: string;
  readonly inBreather: boolean;
  readonly inDiverDescent: boolean;
  readonly breatherRemainingMs: number;
  readonly isComplete: boolean;
  readonly spawnSlotsEmitted: number;
  readonly totalEntitiesSpawned: number;
  readonly expectedTotalEntities: number;
}

const MAX_SWARM_CLEAR_WAIT_MS = 9500;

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
  private guaranteedCursorInWave = 0;
  private waitingForClearThreshold: number | null = null;
  private clearWaitElapsedMs = 0;
  private pendingBreatherMs = 0;
  private pendingDiverDescent = false;
  private breatherRemainingMs = 0;
  private activeDiverDescent = false;

  private spawnSlotsEmitted = 0;
  private totalEntitiesSpawned = 0;
  private extraSchoolEntities = 0;

  public readonly cfg: SpawnConfig;
  private readonly rng: () => number;

  constructor(cfg: SpawnConfig, rng: () => number = Math.random) {
    this.cfg = {
      ...cfg,
      baseSpawnRate: Number.isFinite(cfg.baseSpawnRate) ? Math.max(0, cfg.baseSpawnRate) : 0.5,
      fishQuota: Number.isFinite(cfg.fishQuota) ? Math.max(1, Math.round(cfg.fishQuota)) : 10,
      maxActive: Number.isFinite(cfg.maxActive) ? Math.max(0, Math.floor(cfg.maxActive)) : 6,
    };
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
    this.guaranteedCursorInWave = 0;
    this.waitingForClearThreshold = null;
    this.clearWaitElapsedMs = 0;
    this.pendingBreatherMs = 0;
    this.pendingDiverDescent = false;
    this.breatherRemainingMs = 0;
    this.activeDiverDescent = false;
    this.spawnSlotsEmitted = 0;
    this.totalEntitiesSpawned = 0;
    this.extraSchoolEntities = 0;
  }

  getCurrentWaveNumber(): number {
    const beats = this.cfg.waveBeats;
    if (!beats || beats.length === 0) return 1;
    return Math.min(this.waveCursor + 1, beats.length);
  }

  getTotalWaves(): number {
    const beats = this.cfg.waveBeats;
    return beats && beats.length > 0 ? beats.length : 1;
  }

  getCurrentWaveLabel(): string {
    const beats = this.cfg.waveBeats;
    if (!beats || beats.length === 0) return 'Cruise';
    if (this.activeDiverDescent) return 'Diver Descent';
    const beat = beats[Math.min(this.waveCursor, beats.length - 1)];
    return beat?.label ?? `Wave ${this.getCurrentWaveNumber()}`;
  }

  getTotalSpawned(): number {
    return this.totalEntitiesSpawned;
  }

  /**
   * Returns total expected `Enemy` entities across the entire level, adjusting
   * dynamically by `+(schoolSize - 1)` whenever a coordinated 3–5 Piranha School
   * occupies a wave quota slot so `HUD` `Cleared / Total` always converges to `N / N`.
   */
  getExpectedTotalEntities(): number {
    const beats = this.cfg.waveBeats;
    const baseTotal =
      beats && beats.length > 0
        ? beats.reduce((sum, b) => sum + b.quota, 0)
        : this.cfg.fishQuota;
    return baseTotal + this.extraSchoolEntities;
  }

  isInBreather(): boolean {
    return this.breatherRemainingMs > 0;
  }

  isInDiverDescent(): boolean {
    return this.activeDiverDescent && this.breatherRemainingMs > 0;
  }

  getBreatherRemainingMs(): number {
    return this.breatherRemainingMs;
  }

  isWaveScriptComplete(): boolean {
    const beats = this.cfg.waveBeats;
    if (!beats || beats.length === 0) {
      return this.spawnSlotsEmitted >= this.cfg.fishQuota;
    }
    return this.waveCursor >= beats.length;
  }

  get isComplete(): boolean {
    return this.isWaveScriptComplete();
  }

  getWaveStatus(): WaveDirectorStatus {
    return {
      waveIndex: this.getCurrentWaveNumber(),
      totalWaves: this.getTotalWaves(),
      waveLabel: this.getCurrentWaveLabel(),
      inBreather: this.isInBreather(),
      inDiverDescent: this.isInDiverDescent(),
      breatherRemainingMs: this.breatherRemainingMs,
      isComplete: this.isWaveScriptComplete(),
      spawnSlotsEmitted: this.spawnSlotsEmitted,
      totalEntitiesSpawned: this.totalEntitiesSpawned,
      expectedTotalEntities: this.getExpectedTotalEntities(),
    };
  }

  /**
   * Advance the system by deltaMs milliseconds.
   * Returns zero or more SpawnRequests.
   * Optional `activeWords` avoids spawning strict prefix-substring collisions
   * (including hidden queued plates on multi-word Hammerhead / Tiger Sharks).
   */
  tick(deltaMs: number, activeCount: number, activeWords?: readonly string[]): SpawnRequest[] {
    if (deltaMs <= 0 || !Number.isFinite(deltaMs)) return [];

    const beats = this.cfg.waveBeats;
    if (beats && beats.length > 0) {
      return this.tickWaveScript(deltaMs, activeCount, activeWords, beats);
    }

    if (activeCount >= this.cfg.maxActive) return [];
    if (this.cfg.baseSpawnRate <= 0 && this.acc < 1) return [];

    this.elapsedMs += deltaMs;
    const elapsedSec = this.elapsedMs / 1000;

    // Rate doubles by t=120s, capped at 2x base.
    const rate = Math.max(0, this.cfg.baseSpawnRate) * Math.min(1 + 0.5 * (elapsedSec / 60), 2.0);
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
          this.cfg.archetypeWeights,
        );
        for (const req of batch) {
          spawns.push(req);
          pendingActive.push(...req.wordsQueue);
        }
        this.spawnSlotsEmitted += 1;
        this.totalEntitiesSpawned += batch.length;
        if (batch.length > 1) {
          this.extraSchoolEntities += batch.length - 1;
          break;
        }
      } else {
        const req = this.nextLegacyRequest(pendingActive, this.cfg.variantWeights);
        spawns.push(req);
        this.spawnSlotsEmitted += 1;
        this.totalEntitiesSpawned += 1;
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

    // 1. Post-swarm active-drain gate (waits until activeCount <= threshold, e.g. <= 1,
    //    or MAX_SWARM_CLEAR_WAIT_MS so the script can never deadlock).
    if (this.waitingForClearThreshold !== null) {
      if (activeCount <= this.waitingForClearThreshold) {
        this.startWaveTransitionBreather();
      } else {
        this.clearWaitElapsedMs += remainingMs;
        if (this.clearWaitElapsedMs < MAX_SWARM_CLEAR_WAIT_MS) {
          return [];
        }
        remainingMs = Math.max(0, this.clearWaitElapsedMs - MAX_SWARM_CLEAR_WAIT_MS);
        this.startWaveTransitionBreather();
      }
    }

    // 2. Inter-wave / Diver Descent breather countdown
    if (this.breatherRemainingMs > 0) {
      if (remainingMs < this.breatherRemainingMs) {
        this.breatherRemainingMs -= remainingMs;
        return [];
      }
      remainingMs -= this.breatherRemainingMs;
      this.breatherRemainingMs = 0;
      this.activeDiverDescent = false;
      this.waveCursor++;
      this.spawnedInWave = 0;
      this.guaranteedCursorInWave = 0;
      this.acc = 0;
      if (this.waveCursor >= beats.length) {
        return [];
      }
    }

    if (activeCount >= this.cfg.maxActive) return [];
    if (this.cfg.baseSpawnRate <= 0 && this.acc < 1) return [];
    if (remainingMs <= 0 && this.acc < 1) return [];

    this.elapsedMs += remainingMs;
    const currentBeat = beats[this.waveCursor];
    const rate = Math.max(0, this.cfg.baseSpawnRate) * currentBeat.spawnRateMultiplier;
    this.acc += rate * (remainingMs / 1000);

    const spawns: SpawnRequest[] = [];
    const trackActive = activeWords !== undefined;
    const pendingActive = trackActive ? [...activeWords] : [];
    const archetypeMode = this.cfg.levelNumber !== undefined;

    while (
      this.acc >= 1 &&
      this.waveCursor < beats.length &&
      this.waitingForClearThreshold === null &&
      this.breatherRemainingMs === 0 &&
      activeCount + spawns.length < this.cfg.maxActive
    ) {
      const beat = beats[this.waveCursor];
      this.acc -= 1;
      const weights = beat.variantWeights ?? this.cfg.variantWeights;

      let batch: SpawnRequest[];
      if (archetypeMode) {
        let forcedKey: CreatureArchetypeKey | undefined;
        if (
          !this.cfg.archetypeWeights &&
          beat.guaranteedArchetypes &&
          this.guaranteedCursorInWave < beat.guaranteedArchetypes.length
        ) {
          forcedKey = beat.guaranteedArchetypes[this.guaranteedCursorInWave++];
        }
        const effectiveArchWeights = this.cfg.archetypeWeights ?? beat.archetypeWeights;
        batch = this.nextArchetypeBatch(
          this.cfg.levelNumber!,
          pendingActive,
          weights,
          effectiveArchWeights,
          forcedKey,
        );
      } else {
        batch = [this.nextLegacyRequest(pendingActive, weights)];
      }

      for (const req of batch) {
        spawns.push(req);
        if (trackActive || archetypeMode) {
          pendingActive.push(...req.wordsQueue);
        }
      }

      this.spawnedInWave += 1;
      this.spawnSlotsEmitted += 1;
      this.totalEntitiesSpawned += batch.length;
      if (batch.length > 1) {
        this.extraSchoolEntities += batch.length - 1;
      }

      if (this.spawnedInWave >= beat.quota) {
        this.acc = 0;
        const isFinalWave = this.waveCursor + 1 >= beats.length;
        if (isFinalWave) {
          this.waveCursor = beats.length;
          break;
        }

        const effectiveActiveNow = activeCount + spawns.length;
        const waitThreshold = beat.waitForActiveAtMost ?? null;
        this.pendingBreatherMs = beat.breatherAfterMs;
        this.pendingDiverDescent = Boolean(beat.isDiverDescentAfter);

        if (waitThreshold !== null && effectiveActiveNow > waitThreshold) {
          this.waitingForClearThreshold = waitThreshold;
          this.clearWaitElapsedMs = 0;
        } else {
          this.startWaveTransitionBreather();
        }
        break;
      }

      // Finish this tick cleanly when a coordinated 3–5 Piranha School spawns
      if (batch.length > 1) {
        break;
      }
    }

    return spawns;
  }

  private startWaveTransitionBreather(): void {
    this.waitingForClearThreshold = null;
    this.clearWaitElapsedMs = 0;
    if (this.pendingBreatherMs > 0) {
      this.breatherRemainingMs = this.pendingBreatherMs;
      this.activeDiverDescent = this.pendingDiverDescent;
    } else {
      this.breatherRemainingMs = 0;
      this.activeDiverDescent = false;
      this.waveCursor++;
      this.spawnedInWave = 0;
      this.guaranteedCursorInWave = 0;
      this.acc = 0;
    }
    this.pendingBreatherMs = 0;
    this.pendingDiverDescent = false;
  }

  private nextArchetypeBatch(
    levelNum: number,
    activeWords: readonly string[],
    variantWeights: SpawnVariantWeights,
    explicitArchetypes?: Partial<Record<CreatureArchetypeKey, number>>,
    forcedArchetype?: CreatureArchetypeKey,
  ): SpawnRequest[] {
    const unlocked = unlockedArchetypesForLevel(levelNum);
    const { blueShark, orangeShark, greenShark, jelly, piranha } = variantWeights;

    let picked: CreatureArchetypeKey;
    if (forcedArchetype && unlocked.includes(forcedArchetype)) {
      picked = forcedArchetype;
    } else {
      const weights = unlocked.map((key) => {
        if (explicitArchetypes) {
          return Math.max(0, explicitArchetypes[key] ?? 0);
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
          case 'hammerhead': {
            const scale = levelNum <= 15 ? 0.58 : levelNum <= 20 ? 0.72 : levelNum <= 25 ? 0.85 : 1.0;
            return Math.max(0, (greenShark * 0.5 + orangeShark * 0.35) * scale);
          }
          case 'tiger_shark': {
            const scale = levelNum <= 20 ? 0.55 : levelNum <= 25 ? 0.75 : 1.0;
            return Math.max(0, orangeShark * 0.55 * scale);
          }
          case 'anglerfish': {
            const scale = levelNum <= 25 ? 0.7 : 1.0;
            return Math.max(0, (orangeShark * 0.45 + jelly * 0.45) * scale);
          }
        }
      });

      const totalWeight = weights.reduce((a, b) => a + b, 0);
      picked = totalWeight > 0 ? unlocked[weightedIndex(weights, this.rng)] : unlocked[0];
    }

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
    const preferHighAlternation = picked === 'barracuda';

    for (let plateIdx = 0; plateIdx < def.plateCount; plateIdx++) {
      const bucketOrder = def.plateBuckets[plateIdx] ?? ['medium', 'short', 'long', 'xlong'];
      const chosen = this.pickWordFromBucketChain(
        bucketOrder,
        localBlocked,
        preferHighAlternation,
      );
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
    preferHighAlternation = false,
  ): string {
    const short = this.cfg.wordsByLength.short ?? [];
    const medium = this.cfg.wordsByLength.medium ?? [];
    const long = this.cfg.wordsByLength.long ?? [];
    const xlong = this.cfg.wordsByLength.xlong ?? [];
    const bucketMap: Record<WordBucketName, string[]> = { short, medium, long, xlong };
    const buckets = bucketNames.map((b) => bucketMap[b]).filter((b) => b.length > 0);
    return this.selectFromBuckets(buckets, activeWords, preferHighAlternation);
  }

  /**
   * Per-variant fallback chains (skips empty buckets seamlessly, e.g. on Level 1
   * when `medium`, `long`, and `xlong` are empty `[]`, all variants fall back
   * cleanly to `short`):
   *   blue:   short → medium → long → xlong
   *   orange: xlong → long → medium → short
   *   green:  medium → short → long → xlong
   *   jelly:  union of all non-empty buckets
   */
  private pickWordForVariant(variant: Variant, activeWords: readonly string[]): string {
    const short = this.cfg.wordsByLength.short ?? [];
    const medium = this.cfg.wordsByLength.medium ?? [];
    const long = this.cfg.wordsByLength.long ?? [];
    const xlong = this.cfg.wordsByLength.xlong ?? [];

    let rawBuckets: string[][];
    if (variant === 'blue') {
      rawBuckets = [short, medium, long, xlong];
    } else if (variant === 'orange') {
      rawBuckets = [xlong, long, medium, short];
    } else if (variant === 'green') {
      rawBuckets = [medium, short, long, xlong];
    } else {
      rawBuckets = [[...short, ...medium, ...long, ...xlong]];
    }

    const buckets = rawBuckets.filter((b) => b.length > 0);
    return this.selectFromBuckets(buckets, activeWords, false);
  }

  private selectFromBuckets(
    buckets: readonly string[][],
    activeWords: readonly string[],
    preferHighAlternation: boolean,
  ): string {
    const pickCandidate = (candidates: string[]): string => {
      if (preferHighAlternation && candidates.length > 1) {
        const highFlow = candidates.filter((w) => handAlternationRatio(w) >= 0.65);
        if (highFlow.length > 0) {
          return highFlow[Math.floor(this.rng() * highFlow.length)];
        }
      }
      return candidates[Math.floor(this.rng() * candidates.length)];
    };

    // Pass 1: try each non-empty bucket in order, filtering ring-buffer recent
    // picks AND active prefix-substring collisions.
    for (const bucket of buckets) {
      const candidates = bucket.filter(
        (w) => !this.ring.includes(w) && !hasPrefixCollision(w, activeWords),
      );
      if (candidates.length > 0) {
        const word = pickCandidate(candidates);
        this.pushRing(word);
        return word;
      }
    }

    // Pass 2: wrap around ring buffer before allowing an on-screen prefix collision.
    if (activeWords.length > 0) {
      for (const bucket of buckets) {
        const safeCandidates = bucket.filter((w) => !hasPrefixCollision(w, activeWords));
        if (safeCandidates.length > 0) {
          const word = pickCandidate(safeCandidates);
          this.pushRing(word);
          return word;
        }
      }
    }

    // Pass 3: wrap around both ring buffer and collision filter in bucket affinity order.
    for (const bucket of buckets) {
      if (bucket.length > 0) {
        const word = pickCandidate(bucket);
        this.pushRing(word);
        return word;
      }
    }

    // Escape hatch if all buckets are empty.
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

export { SpawnSystem as WaveDirector };
