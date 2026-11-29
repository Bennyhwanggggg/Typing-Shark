import { generateRunId } from '../state/runStore';
import type {
  LeaderboardEntry,
  LeaderboardRepository,
  NewLeaderboardEntry,
} from './types';

export const LEADERBOARD_STORAGE_KEY = 'typing_shark_leaderboard_v1';
export const DEFAULT_MAX_STORED_RUNS = 10;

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
  if (b.wpm !== a.wpm) return b.wpm - a.wpm;
  if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
  return b.date.localeCompare(a.date);
}

function isValidEntry(raw: unknown): raw is LeaderboardEntry {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Record<string, unknown>;
  return (
    typeof candidate.runId === 'string' &&
    candidate.runId.length > 0 &&
    typeof candidate.score === 'number' &&
    Number.isFinite(candidate.score) &&
    typeof candidate.wpm === 'number' &&
    Number.isFinite(candidate.wpm) &&
    typeof candidate.accuracy === 'number' &&
    Number.isFinite(candidate.accuracy) &&
    typeof candidate.maxLevel === 'number' &&
    Number.isFinite(candidate.maxLevel) &&
    typeof candidate.date === 'string' &&
    candidate.date.length > 0
  );
}

function normalizeEntry(input: NewLeaderboardEntry): LeaderboardEntry {
  return {
    runId: input.runId && input.runId.trim().length > 0 ? input.runId : createRunId(),
    playerName: input.playerName?.trim() || 'Diver',
    score: Math.max(0, Math.round(input.score)),
    wpm: Math.max(0, Number(input.wpm.toFixed(1))),
    accuracy: Math.min(1, Math.max(0, input.accuracy)),
    maxLevel: Math.min(30, Math.max(1, Math.round(input.maxLevel))),
    defeatedBoss: Boolean(input.defeatedBoss),
    date: input.date ?? new Date().toISOString(),
  };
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
      return parsed.filter(isValidEntry).sort(compareLeaderboardEntries);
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
    const safeLimit = Math.max(0, Math.floor(limit));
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
      saved = {
        ...prev,
        ...incoming,
        score: nextScore,
        wpm: Math.max(prev.wpm, incoming.wpm),
        accuracy: incoming.score >= prev.score ? incoming.accuracy : prev.accuracy,
        maxLevel: Math.max(prev.maxLevel, incoming.maxLevel),
        defeatedBoss: Boolean(prev.defeatedBoss || incoming.defeatedBoss),
      };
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
