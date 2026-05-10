import { describe, it, expect, vi, afterEach } from 'vitest';
import { getLevel } from './api';
import type { Level } from '../types/dto';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('getLevel', () => {
  it('resolves with parsed Level on 200', async () => {
    const mockLevel: Level = {
      id: 'level-1',
      name: 'Shallow Waters',
      durationSeconds: 60,
      spawnRate: 0.8,
      words: ['fish', 'crab'],
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockLevel),
    } as Response);

    const result = await getLevel('level-1');
    expect(result).toEqual(mockLevel);
    expect(fetchSpy).toHaveBeenCalledWith('/api/levels/level-1');
  });

  it('throws on non-2xx response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 404,
    } as Response);

    await expect(getLevel('unknown')).rejects.toThrow('404');
  });
});
