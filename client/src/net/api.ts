import type { Level } from '../types/dto';

export async function getLevel(id: string): Promise<Level> {
  const res = await fetch(`/api/levels/${id}`);
  if (!res.ok) {
    throw new Error(`Failed to fetch level ${id}: ${res.status}`);
  }
  return res.json() as Promise<Level>;
}
