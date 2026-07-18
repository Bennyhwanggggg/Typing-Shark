import type { Level, LevelSummary } from '../types/dto';

const BASE = import.meta.env.BASE_URL ?? '/';
const OFFLINE = import.meta.env.VITE_OFFLINE_DEMO === 'true';
// Backend origin for prod. Default '' → relative /api (dev via Vite proxy, or a
// same-origin Vercel rewrite). Set VITE_API_BASE to the Cloud Run URL to call
// the backend directly (CORS is enabled server-side via APP_ALLOWED_ORIGINS).
const API_BASE = import.meta.env.VITE_API_BASE ?? '';

export async function getLevel(id: string): Promise<Level> {
  const url = OFFLINE ? `${BASE}demo/level-1.json` : `${API_BASE}/api/levels/${id}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch level ${id}: ${res.status}`);
  }
  return res.json() as Promise<Level>;
}

export async function getLevels(): Promise<LevelSummary[]> {
  const url = OFFLINE ? `${BASE}demo/levels.json` : `${API_BASE}/api/levels`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch levels: ${res.status}`);
  }
  return res.json() as Promise<LevelSummary[]>;
}
