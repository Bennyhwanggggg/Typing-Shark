import { generateRunId } from '../state/runStore';
import type {
  LeaderboardEntry,
  LeaderboardRepository,
  NewLeaderboardEntry,
} from './types';

export const LEADERBOARD_STORAGE_KEY = 'typing_shark_leaderboard_v1';
export const DEFAULT_MAX_STORED_RUNS = 10;

const MAX_SAFE_SCORE = 1_000_000_000;
const MAX_SAFE_CLEAR_SEC = 359_999.9;
const MAX_PLAYER_NAME_LENGTH = 64;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createRunId(): string {
  return generateRunId();
}

export function compareLeaderboardEntries(
  a: LeaderboardEntry,
  b: LeaderboardEntry,
): number {
  if (b.score !== a.score) return b.score - a.score;
  const bossDiff = (b.defeatedBoss ? 1 : 0) - (a.defeatedBoss ? 1 : 0);
  if (bossDiff !== 0) return bossDiff;
  if (b.maxLevel !== a.maxLevel) return b.maxLevel - a.maxLevel;
  if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
  if (
    typeof a.clearTimeSec === 'number' &&
    a.clearTimeSec > 0 &&
    typeof b.clearTimeSec === 'number' &&
    b.clearTimeSec > 0 &&
    a.clearTimeSec !== b.clearTimeSec
  ) {
    return a.clearTimeSec - b.clearTimeSec;
  }
  return b.date.localeCompare(a.date);
}

/**
 * Parses and normalizes both current `LeaderboardEntry` records (with `clearTimeSec`)
 * and legacy `localStorage` records (which lacked `clearTimeSec` and stored a legacy
 * speed field) without throwing or dropping valid saved runs.
 */
function parseStoredEntry(raw: unknown): LeaderboardEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const candidate = raw as Record<string, unknown>;
  if (
    typeof candidate.runId !== 'string' ||
    candidate.runId.length === 0 ||
    typeof candidate.score !== 'number' ||
    !Number.isFinite(candidate.score) ||
    typeof candidate.accuracy !== 'number' ||
    !Number.isFinite(candidate.accuracy) ||
    typeof candidate.maxLevel !== 'number' ||
    !Number.isFinite(candidate.maxLevel) ||
    typeof candidate.date !== 'string' ||
    candidate.date.length === 0
  ) {
    return null;
  }

  const clearTimeSec =
    typeof candidate.clearTimeSec === 'number' &&
    Number.isFinite(candidate.clearTimeSec) &&
    candidate.clearTimeSec >= 0
      ? Number(Math.min(MAX_SAFE_CLEAR_SEC, candidate.clearTimeSec).toFixed(1))
      : undefined;

  const entry: LeaderboardEntry = {
    runId: candidate.runId.slice(0, 128),
    playerName:
      typeof candidate.playerName === 'string' && candidate.playerName.trim().length > 0
        ? candidate.playerName.trim().slice(0, MAX_PLAYER_NAME_LENGTH)
        : 'Diver',
    score: Math.min(MAX_SAFE_SCORE, Math.max(0, Math.round(candidate.score))),
    accuracy: Math.min(1, Math.max(0, candidate.accuracy)),
    maxLevel: Math.min(30, Math.max(1, Math.round(candidate.maxLevel))),
    defeatedBoss: Boolean(candidate.defeatedBoss),
    date: candidate.date.slice(0, 64),
  };
  if (clearTimeSec !== undefined) {
    entry.clearTimeSec = clearTimeSec;
  }
  return entry;
}

function normalizeEntry(input: NewLeaderboardEntry): LeaderboardEntry {
  const safeScore = Number.isFinite(input.score)
    ? Math.min(MAX_SAFE_SCORE, Math.max(0, Math.round(input.score)))
    : 0;
  const safeAccuracy = Number.isFinite(input.accuracy)
    ? Math.min(1, Math.max(0, input.accuracy))
    : 0;
  const safeMaxLevel = Number.isFinite(input.maxLevel)
    ? Math.min(30, Math.max(1, Math.round(input.maxLevel)))
    : 1;
  const safeDate =
    typeof input.date === 'string' && input.date.trim().length > 0
      ? input.date.trim().slice(0, 64)
      : new Date().toISOString();

  const entry: LeaderboardEntry = {
    runId:
      typeof input.runId === 'string' && input.runId.trim().length > 0
        ? input.runId.trim().slice(0, 128)
        : createRunId(),
    playerName:
      (typeof input.playerName === 'string' ? input.playerName.trim() : '').slice(
        0,
        MAX_PLAYER_NAME_LENGTH,
      ) || 'Diver',
    score: safeScore,
    accuracy: safeAccuracy,
    maxLevel: safeMaxLevel,
    defeatedBoss: Boolean(input.defeatedBoss),
    date: safeDate,
  };
  if (
    typeof input.clearTimeSec === 'number' &&
    Number.isFinite(input.clearTimeSec) &&
    input.clearTimeSec >= 0
  ) {
    entry.clearTimeSec = Number(
      Math.min(MAX_SAFE_CLEAR_SEC, input.clearTimeSec).toFixed(1),
    );
  }
  return entry;
}

function resolveDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Blocked storage (e.g., strict privacy mode) falls back to memory.
  }
  return null;
}

export class LocalStorageLeaderboardRepository implements LeaderboardRepository {
  private readonly storageKey: string;
  private readonly maxEntries: number;
  private readonly customStorage?: StorageLike;
  private memoryFallback: LeaderboardEntry[] = [];

  constructor(options?: {
    storage?: StorageLike;
    storageKey?: string;
    maxEntries?: number;
  }) {
    this.customStorage = options?.storage;
    this.storageKey = options?.storageKey ?? LEADERBOARD_STORAGE_KEY;
    this.maxEntries = options?.maxEntries ?? DEFAULT_MAX_STORED_RUNS;
  }

  private getStorage(): StorageLike | null {
    return this.customStorage ?? resolveDefaultStorage();
  }

  private readAll(): LeaderboardEntry[] {
    const storage = this.getStorage();
    if (!storage) {
      return [...this.memoryFallback];
    }
    try {
      const raw = storage.getItem(this.storageKey);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const valid: LeaderboardEntry[] = [];
      for (const item of parsed) {
        const entry = parseStoredEntry(item);
        if (entry) valid.push(entry);
      }
      return valid.sort(compareLeaderboardEntries);
    } catch {
      return [...this.memoryFallback];
    }
  }

  private writeAll(entries: LeaderboardEntry[]): void {
    this.memoryFallback = [...entries];
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.setItem(this.storageKey, JSON.stringify(entries));
    } catch {
      // Keep in-memory copy if quota/storage write fails.
    }
  }

  async listTopRuns(limit: number = this.maxEntries): Promise<LeaderboardEntry[]> {
    const safeLimit = Number.isFinite(limit)
      ? Math.max(0, Math.floor(limit))
      : this.maxEntries;
    return this.readAll()
      .slice(0, safeLimit)
      .map((entry) => ({ ...entry }));
  }

  async recordRun(input: NewLeaderboardEntry): Promise<LeaderboardEntry> {
    const incoming = normalizeEntry(input);
    const existingList = this.readAll();
    const existingIdx = existingList.findIndex((e) => e.runId === incoming.runId);

    let saved: LeaderboardEntry;
    if (existingIdx >= 0) {
      const prev = existingList[existingIdx];
      const nextScore = Math.max(prev.score, incoming.score);
      const nextClearTimeSec =
        incoming.clearTimeSec !== undefined
          ? incoming.maxLevel > prev.maxLevel || incoming.score >= prev.score
            ? incoming.clearTimeSec
            : (prev.clearTimeSec ?? incoming.clearTimeSec)
          : prev.clearTimeSec;

      saved = {
        ...prev,
        ...incoming,
        score: nextScore,
        accuracy: incoming.score >= prev.score ? incoming.accuracy : prev.accuracy,
        maxLevel: Math.max(prev.maxLevel, incoming.maxLevel),
        defeatedBoss: Boolean(prev.defeatedBoss || incoming.defeatedBoss),
      };
      if (nextClearTimeSec !== undefined) {
        saved.clearTimeSec = nextClearTimeSec;
      } else {
        delete saved.clearTimeSec;
      }
      existingList[existingIdx] = saved;
    } else {
      saved = incoming;
      existingList.push(saved);
    }

    const sorted = existingList
      .sort(compareLeaderboardEntries)
      .slice(0, this.maxEntries);
    this.writeAll(sorted);
    return { ...saved };
  }

  async clear(): Promise<void> {
    this.memoryFallback = [];
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.removeItem(this.storageKey);
    } catch {
      // Ignore storage removal errors.
    }
  }
}
