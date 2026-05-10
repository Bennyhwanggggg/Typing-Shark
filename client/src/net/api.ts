import type { Level, LevelSummary } from '../types/dto';

const BASE = import.meta.env.BASE_URL ?? '/';
const OFFLINE = import.meta.env.VITE_OFFLINE_DEMO === 'true';

export async function getLevel(id: string): Promise<Level> {
  const url = OFFLINE ? `${BASE}demo/level-1.json` : `/api/levels/${id}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch level ${id}: ${res.status}`);
  }
  return res.json() as Promise<Level>;
}

export async function getLevels(): Promise<LevelSummary[]> {
  const url = OFFLINE ? `${BASE}demo/levels.json` : `/api/levels`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch levels: ${res.status}`);
  }
  return res.json() as Promise<LevelSummary[]>;
}
