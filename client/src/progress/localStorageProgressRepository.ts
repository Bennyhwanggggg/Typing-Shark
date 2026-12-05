import type { BonusContinuation } from '../types/dto';
import {
  LEGACY_RUN_STORAGE_KEY,
  PROGRESS_SCHEMA_VERSION,
  PROGRESS_STORAGE_KEY,
  STARS_STORAGE_KEY,
  type PersistedActiveRun,
  type PersistedCampaignProgress,
  type ProgressRepository,
  type ProgressStorageLike,
  type ResumeTarget,
} from './types';

const MAX_CAMPAIGN_LEVEL = 30;
const MAX_BONUS_ZONE = 6;
const MAX_LIVES = 3;
const MAX_SAFE_SCORE = 1_000_000_000;
const MAX_SAFE_CLEAR_SEC = 359_999.9;
const MAX_TOTAL_CLEAR_SEC = MAX_SAFE_CLEAR_SEC * MAX_CAMPAIGN_LEVEL;
const STRICT_UINT_KEY_RE = /^\d+$/;

export function deriveBonusSeed(runId: string, zoneNumber: number): number {
  const safeZone = Number.isFinite(zoneNumber)
    ? Math.min(MAX_BONUS_ZONE, Math.max(1, Math.round(zoneNumber)))
    : 1;
  const input = `${runId || 'default-run'}:zone-${safeZone}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const positive = (hash >>> 0) & 0x7fffffff;
  return positive > 0 ? positive : safeZone * 1_000_003;
}

export function resolveBonusContinuationForZone(
  zoneNumber: 1 | 2 | 3 | 4 | 5 | 6,
): BonusContinuation {
  if (zoneNumber >= MAX_BONUS_ZONE) {
    return { kind: 'final_boss' };
  }
  return { kind: 'next_level', levelNumber: zoneNumber * 5 + 1 };
}

export function resolvePostLevelResumeTarget(
  completedLevel: number,
  runId = '',
): ResumeTarget {
  const safeLevel = Math.min(
    MAX_CAMPAIGN_LEVEL,
    Math.max(1, Math.round(completedLevel)),
  );
  if (safeLevel % 5 === 0) {
    const zoneNumber = Math.min(
      MAX_BONUS_ZONE,
      Math.max(1, Math.round(safeLevel / 5)),
    ) as 1 | 2 | 3 | 4 | 5 | 6;
    return {
      kind: 'bonus',
      zoneNumber,
      continuation: resolveBonusContinuationForZone(zoneNumber),
      seed: deriveBonusSeed(runId, zoneNumber),
    };
  }
  return {
    kind: 'level',
    levelNumber: Math.min(MAX_CAMPAIGN_LEVEL, safeLevel + 1),
  };
}

export function generateProgressRunId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const rand = Math.random().toString(36).slice(2, 10);
  return `run-${Date.now()}-${rand}`;
}

function resolveDefaultStorage(): ProgressStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage;
    }
  } catch {
    // Blocked storage (e.g. SecurityError in private/sandboxed browsing) falls back cleanly.
  }
  return null;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function clampLevelNumber(raw: unknown, fallback = 1): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return fallback;
  }
  return Math.min(MAX_CAMPAIGN_LEVEL, Math.max(1, Math.round(raw)));
}

function clampLives(raw: unknown, fallback = MAX_LIVES): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return fallback;
  }
  return Math.min(MAX_LIVES, Math.max(1, Math.round(raw)));
}

function clampScore(raw: unknown, fallback = 0): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return fallback;
  }
  return Math.min(MAX_SAFE_SCORE, Math.max(0, Math.round(raw)));
}

export function sanitizeStarsMap(raw: unknown): Record<number, 1 | 2 | 3> {
  if (!isPlainRecord(raw)) {
    return {};
  }
  const out: Record<number, 1 | 2 | 3> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!STRICT_UINT_KEY_RE.test(k)) continue;
    const lv = Number(k);
    const num = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : Number.NaN;
    if (
      Number.isInteger(lv) &&
      lv >= 1 &&
      lv <= MAX_CAMPAIGN_LEVEL &&
      num >= 1 &&
      num <= 3
    ) {
      out[lv] = Math.max(out[lv] ?? 0, num) as 1 | 2 | 3;
    }
  }
  return out;
}

function sanitizeBoundedScoreMap(
  raw: unknown,
  maxKey: number,
): Record<number, number> {
  if (!isPlainRecord(raw)) {
    return {};
  }
  const out: Record<number, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!STRICT_UINT_KEY_RE.test(k)) continue;
    const keyNum = Number(k);
    if (
      !Number.isInteger(keyNum) ||
      keyNum < 1 ||
      keyNum > maxKey ||
      typeof v !== 'number' ||
      !Number.isFinite(v) ||
      v < 0
    ) {
      continue;
    }
    const clamped = Math.min(MAX_SAFE_SCORE, Math.round(v));
    out[keyNum] = Math.max(out[keyNum] ?? 0, clamped);
  }
  return out;
}

function sanitizeClearTimesMap(raw: unknown): Record<number, number> {
  if (!isPlainRecord(raw)) {
    return {};
  }
  const out: Record<number, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!STRICT_UINT_KEY_RE.test(k)) continue;
    const lv = Number(k);
    if (
      !Number.isInteger(lv) ||
      lv < 1 ||
      lv > MAX_CAMPAIGN_LEVEL ||
      typeof v !== 'number' ||
      !Number.isFinite(v) ||
      v < 0
    ) {
      continue;
    }
    const clamped = Math.min(MAX_SAFE_CLEAR_SEC, v);
    out[lv] = out[lv] === undefined ? clamped : Math.min(out[lv], clamped);
  }
  return out;
}

function sanitizeResumeTarget(
  raw: unknown,
  fallbackLevel: number,
  runId: string,
): ResumeTarget {
  if (!isPlainRecord(raw) || typeof raw.kind !== 'string') {
    return { kind: 'level', levelNumber: fallbackLevel };
  }
  if (raw.kind === 'boss') {
    return { kind: 'boss' };
  }
  if (raw.kind === 'bonus') {
    const zoneRaw =
      typeof raw.zoneNumber === 'number' && Number.isFinite(raw.zoneNumber)
        ? Math.round(raw.zoneNumber)
        : Number.NaN;
    if (zoneRaw >= 1 && zoneRaw <= MAX_BONUS_ZONE) {
      const zoneNumber = zoneRaw as 1 | 2 | 3 | 4 | 5 | 6;
      const seedRaw =
        typeof raw.seed === 'number' &&
        Number.isFinite(raw.seed) &&
        raw.seed >= 1 &&
        raw.seed <= 0x7fffffff
          ? Math.round(raw.seed)
          : deriveBonusSeed(runId, zoneNumber);
      return {
        kind: 'bonus',
        zoneNumber,
        continuation: resolveBonusContinuationForZone(zoneNumber),
        seed: seedRaw,
      };
    }
    return { kind: 'level', levelNumber: fallbackLevel };
  }
  if (raw.kind === 'level') {
    return {
      kind: 'level',
      levelNumber: clampLevelNumber(raw.levelNumber, fallbackLevel),
    };
  }
  return { kind: 'level', levelNumber: fallbackLevel };
}

function sanitizeActiveRun(raw: unknown): PersistedActiveRun | null {
  if (!isPlainRecord(raw)) {
    return null;
  }

  const resumable = typeof raw.resumable === 'boolean' ? raw.resumable : false;
  const levelIndex = clampLevelNumber(raw.levelIndex, 1);
  const lives = clampLives(raw.lives, MAX_LIVES);
  const levelBestScores = sanitizeBoundedScoreMap(
    raw.levelBestScores,
    MAX_CAMPAIGN_LEVEL,
  );
  const bonusBestScores = sanitizeBoundedScoreMap(
    raw.bonusBestScores,
    MAX_BONUS_ZONE,
  );
  const levelBestClearTimes = sanitizeClearTimesMap(raw.levelBestClearTimes);

  const summedLevelClearSec = Object.values(levelBestClearTimes).reduce(
    (sum, sec) => sum + sec,
    0,
  );
  const rawTotalClearSec =
    typeof raw.totalClearTimeSec === 'number' &&
    Number.isFinite(raw.totalClearTimeSec) &&
    raw.totalClearTimeSec >= 0
      ? Math.min(MAX_TOTAL_CLEAR_SEC, raw.totalClearTimeSec)
      : summedLevelClearSec;
  const totalClearTimeSec =
    Object.keys(levelBestClearTimes).length > 0
      ? Math.min(MAX_TOTAL_CLEAR_SEC, summedLevelClearSec)
      : rawTotalClearSec;

  const summedScore =
    Object.values(levelBestScores).reduce((sum, s) => sum + s, 0) +
    Object.values(bonusBestScores).reduce((sum, s) => sum + s, 0);
  const score = Math.min(
    MAX_SAFE_SCORE,
    Math.max(clampScore(raw.score, 0), summedScore),
  );

  const totalKeystrokes = clampScore(raw.totalKeystrokes, 0);
  const totalCorrectChars = Math.min(
    totalKeystrokes,
    clampScore(raw.totalCorrectChars, 0),
  );

  const runId =
    typeof raw.runId === 'string' && raw.runId.trim().length > 0
      ? raw.runId.trim().slice(0, 128)
      : generateProgressRunId();

  const target = sanitizeResumeTarget(raw.target, levelIndex, runId);

  return {
    resumable,
    runId,
    levelIndex,
    lives,
    score,
    levelBestScores,
    bonusBestScores,
    levelBestClearTimes,
    totalClearTimeSec,
    totalCorrectChars,
    totalKeystrokes,
    target,
  };
}

function mergeStarsMaps(
  a: Record<number, 1 | 2 | 3>,
  b: Record<number, 1 | 2 | 3>,
): Record<number, 1 | 2 | 3> {
  const merged: Record<number, 1 | 2 | 3> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const lv = Number(k);
    merged[lv] = Math.max(merged[lv] ?? 0, v) as 1 | 2 | 3;
  }
  return merged;
}

function mergeMaxMaps(
  a: Record<number, number>,
  b: Record<number, number>,
): Record<number, number> {
  const merged: Record<number, number> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const lv = Number(k);
    merged[lv] = Math.max(merged[lv] ?? 0, v);
  }
  return merged;
}

function mergeMinMaps(
  a: Record<number, number>,
  b: Record<number, number>,
): Record<number, number> {
  const merged: Record<number, number> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const lv = Number(k);
    merged[lv] = merged[lv] === undefined ? v : Math.min(merged[lv], v);
  }
  return merged;
}

function computeReconciledHighestUnlocked(
  rawHighestUnlocked: number,
  levelStars: Record<number, 1 | 2 | 3>,
  activeRun: PersistedActiveRun | null,
): number {
  let highest = clampLevelNumber(rawHighestUnlocked, 1);
  for (const k of Object.keys(levelStars)) {
    const lv = Number(k);
    if (Number.isInteger(lv) && lv >= 1 && lv <= MAX_CAMPAIGN_LEVEL) {
      // Zone-end milestones (5, 10, 15, 20, 25, 30) require completing the mandatory
      // Clam & Pearl Bonus Stage before unlocking the next zone's first level.
      const unlockedByStar =
        lv % 5 === 0 ? lv : Math.min(MAX_CAMPAIGN_LEVEL, lv + 1);
      highest = Math.max(highest, unlockedByStar);
    }
  }
  if (activeRun?.resumable) {
    if (activeRun.target.kind === 'level') {
      highest = Math.max(highest, activeRun.target.levelNumber);
    } else if (activeRun.target.kind === 'boss') {
      highest = MAX_CAMPAIGN_LEVEL;
    } else if (activeRun.target.kind === 'bonus') {
      highest = Math.max(
        highest,
        Math.min(MAX_CAMPAIGN_LEVEL, activeRun.target.zoneNumber * 5),
      );
    }
  }
  return Math.min(MAX_CAMPAIGN_LEVEL, Math.max(1, highest));
}

export function createDefaultCampaignProgress(): PersistedCampaignProgress {
  return {
    version: PROGRESS_SCHEMA_VERSION,
    updatedAt: new Date(0).toISOString(),
    highestUnlocked: 1,
    levelStars: {},
    campaignBestScores: {},
    campaignBestClearTimes: {},
    activeRun: null,
  };
}

export function normalizeCampaignProgress(
  raw: unknown,
): PersistedCampaignProgress {
  if (!isPlainRecord(raw)) {
    return createDefaultCampaignProgress();
  }

  // Unwrap optional Zustand-style `{ state: ... }` wrapper if present
  const container = isPlainRecord(raw.state) ? raw.state : raw;

  // Reject negative/zero/non-finite raw highestUnlocked cleanly to 1
  const boundedHighest =
    typeof container.highestUnlocked === 'number' &&
    Number.isFinite(container.highestUnlocked) &&
    container.highestUnlocked >= 1
      ? Math.min(MAX_CAMPAIGN_LEVEL, Math.round(container.highestUnlocked))
      : 1;

  const levelStars = sanitizeStarsMap(container.levelStars);
  const activeRun = sanitizeActiveRun(container.activeRun);

  const campaignBestScores = mergeMaxMaps(
    sanitizeBoundedScoreMap(container.campaignBestScores, MAX_CAMPAIGN_LEVEL),
    activeRun?.levelBestScores ?? {},
  );
  const campaignBestClearTimes = mergeMinMaps(
    sanitizeClearTimesMap(container.campaignBestClearTimes),
    activeRun?.levelBestClearTimes ?? {},
  );

  const highestUnlocked = computeReconciledHighestUnlocked(
    boundedHighest,
    levelStars,
    activeRun,
  );

  const updatedAt =
    typeof container.updatedAt === 'string' && container.updatedAt.trim().length > 0
      ? container.updatedAt.trim().slice(0, 64)
      : new Date().toISOString();

  return {
    version: PROGRESS_SCHEMA_VERSION,
    updatedAt,
    highestUnlocked,
    levelStars,
    campaignBestScores,
    campaignBestClearTimes,
    activeRun,
  };
}

function readLegacyMetaFromStorage(storage: ProgressStorageLike): {
  highestUnlocked: number;
  levelStars: Record<number, 1 | 2 | 3>;
} {
  let highestUnlocked = 1;
  let levelStars: Record<number, 1 | 2 | 3> = {};

  try {
    const legacyRaw = storage.getItem(LEGACY_RUN_STORAGE_KEY);
    if (legacyRaw) {
      const parsed: unknown = JSON.parse(legacyRaw);
      if (isPlainRecord(parsed)) {
        const container = isPlainRecord(parsed.state) ? parsed.state : parsed;
        levelStars = mergeStarsMaps(
          levelStars,
          sanitizeStarsMap(container.levelStars),
        );
        const hu = Number(container.highestUnlocked);
        if (Number.isInteger(hu) && hu >= 1 && hu <= MAX_CAMPAIGN_LEVEL) {
          highestUnlocked = Math.max(highestUnlocked, hu);
        }
      }
    }
  } catch {
    // Ignore malformed legacy storage payloads
  }

  try {
    const starsRaw = storage.getItem(STARS_STORAGE_KEY);
    if (starsRaw) {
      const parsed: unknown = JSON.parse(starsRaw);
      const source =
        isPlainRecord(parsed) && 'levelStars' in parsed
          ? parsed.levelStars
          : parsed;
      levelStars = mergeStarsMaps(levelStars, sanitizeStarsMap(source));
    }
  } catch {
    // Ignore malformed stars payloads
  }

  return { highestUnlocked, levelStars };
}

export function isPristineProgress(progress: PersistedCampaignProgress): boolean {
  return (
    progress.highestUnlocked <= 1 &&
    Object.keys(progress.levelStars).length === 0 &&
    Object.keys(progress.campaignBestScores).length === 0 &&
    Object.keys(progress.campaignBestClearTimes).length === 0 &&
    !progress.activeRun?.resumable
  );
}

export class LocalStorageProgressRepository implements ProgressRepository {
  private readonly storageKey: string;
  private readonly starsKey: string;
  private readonly legacyRunKey: string;
  private readonly customStorage?: ProgressStorageLike;
  private memoryFallback: PersistedCampaignProgress | null = null;
  private hasUnflushedMemoryFallback = false;

  constructor(options?: {
    storage?: ProgressStorageLike;
    storageKey?: string;
    starsKey?: string;
    legacyRunKey?: string;
  }) {
    this.customStorage = options?.storage;
    this.storageKey = options?.storageKey ?? PROGRESS_STORAGE_KEY;
    this.starsKey = options?.starsKey ?? STARS_STORAGE_KEY;
    this.legacyRunKey = options?.legacyRunKey ?? LEGACY_RUN_STORAGE_KEY;
  }

  private getStorage(): ProgressStorageLike | null {
    return this.customStorage ?? resolveDefaultStorage();
  }

  load(): PersistedCampaignProgress {
    const storage = this.getStorage();
    if (!storage) {
      return this.memoryFallback
        ? normalizeCampaignProgress(this.memoryFallback)
        : createDefaultCampaignProgress();
    }

    let baseProgress: PersistedCampaignProgress | null = null;
    try {
      const raw = storage.getItem(this.storageKey);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isPlainRecord(parsed)) {
          const ver = parsed.version;
          if (ver === undefined || ver === PROGRESS_SCHEMA_VERSION) {
            baseProgress = normalizeCampaignProgress(parsed);
          }
        }
      } else if (this.hasUnflushedMemoryFallback && this.memoryFallback) {
        baseProgress = normalizeCampaignProgress(this.memoryFallback);
      }
    } catch {
      // Malformed primary progress JSON or blocked getItem falls back cleanly.
      if (this.hasUnflushedMemoryFallback && this.memoryFallback) {
        baseProgress = normalizeCampaignProgress(this.memoryFallback);
      }
    }

    const legacy = this.readLegacyFrom(storage);
    const base = baseProgress ?? createDefaultCampaignProgress();
    const mergedStars = mergeStarsMaps(base.levelStars, legacy.levelStars);
    const mergedHighest = computeReconciledHighestUnlocked(
      Math.max(base.highestUnlocked, legacy.highestUnlocked),
      mergedStars,
      base.activeRun,
    );

    return {
      ...base,
      highestUnlocked: mergedHighest,
      levelStars: mergedStars,
    };
  }

  private readLegacyFrom(storage: ProgressStorageLike): {
    highestUnlocked: number;
    levelStars: Record<number, 1 | 2 | 3>;
  } {
    if (
      this.starsKey === STARS_STORAGE_KEY &&
      this.legacyRunKey === LEGACY_RUN_STORAGE_KEY
    ) {
      return readLegacyMetaFromStorage(storage);
    }

    let highestUnlocked = 1;
    let levelStars: Record<number, 1 | 2 | 3> = {};
    try {
      const legacyRaw = storage.getItem(this.legacyRunKey);
      if (legacyRaw) {
        const parsed: unknown = JSON.parse(legacyRaw);
        if (isPlainRecord(parsed)) {
          const container = isPlainRecord(parsed.state) ? parsed.state : parsed;
          levelStars = mergeStarsMaps(
            levelStars,
            sanitizeStarsMap(container.levelStars),
          );
          const hu = Number(container.highestUnlocked);
          if (Number.isInteger(hu) && hu >= 1 && hu <= MAX_CAMPAIGN_LEVEL) {
            highestUnlocked = Math.max(highestUnlocked, hu);
          }
        }
      }
    } catch {
      // Ignore malformed custom legacy payload
    }
    try {
      const starsRaw = storage.getItem(this.starsKey);
      if (starsRaw) {
        const parsed: unknown = JSON.parse(starsRaw);
        const source =
          isPlainRecord(parsed) && 'levelStars' in parsed
            ? parsed.levelStars
            : parsed;
        levelStars = mergeStarsMaps(levelStars, sanitizeStarsMap(source));
      }
    } catch {
      // Ignore malformed custom stars payload
    }
    return { highestUnlocked, levelStars };
  }

  save(progress: PersistedCampaignProgress): PersistedCampaignProgress {
    const normalized = normalizeCampaignProgress({
      ...progress,
      version: PROGRESS_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
    });
    this.memoryFallback = normalized;

    const storage = this.getStorage();
    if (!storage) {
      this.hasUnflushedMemoryFallback = true;
      return normalized;
    }

    try {
      if (isPristineProgress(normalized)) {
        storage.removeItem(this.storageKey);
      } else {
        storage.setItem(this.storageKey, JSON.stringify(normalized));
      }
      this.hasUnflushedMemoryFallback = false;
    } catch {
      // Keep in-memory copy when storage quota or privacy policy blocks writes.
      this.hasUnflushedMemoryFallback = true;
    }

    try {
      if (Object.keys(normalized.levelStars).length > 0) {
        storage.setItem(this.starsKey, JSON.stringify(normalized.levelStars));
      } else {
        storage.removeItem(this.starsKey);
      }
    } catch {
      // Ignore secondary stars key write/remove errors.
    }

    try {
      storage.removeItem(this.legacyRunKey);
    } catch {
      // Ignore legacy key cleanup errors.
    }

    return normalized;
  }

  clear(): void {
    this.memoryFallback = null;
    this.hasUnflushedMemoryFallback = false;
    const storage = this.getStorage();
    if (!storage) return;
    for (const key of [this.storageKey, this.starsKey, this.legacyRunKey]) {
      try {
        storage.removeItem(key);
      } catch {
        // Ignore blocked removeItem errors.
      }
    }
  }
}

export const progressRepository = new LocalStorageProgressRepository();
