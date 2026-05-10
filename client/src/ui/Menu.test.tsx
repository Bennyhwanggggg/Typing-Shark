import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// Mock api module
vi.mock('../net/api', () => ({
  getLevels: vi.fn(),
  getLevel: vi.fn(),
}));

// Mock ws module
vi.mock('../net/ws', () => ({
  pingEcho: vi.fn(),
}));

// Mock runStore so we can inspect calls
vi.mock('../state/runStore', () => {
  const startRun = vi.fn();
  const setLevelIndex = vi.fn();
  let highestUnlocked = 1;

  return {
    useRunStore: (selector: (s: {
      highestUnlocked: number;
      startRun: typeof startRun;
      setLevelIndex: typeof setLevelIndex;
    }) => unknown) =>
      selector({ highestUnlocked, startRun, setLevelIndex }),
    __setHighestUnlocked: (n: number) => { highestUnlocked = n; },
    __getStartRun: () => startRun,
    __getSetLevelIndex: () => setLevelIndex,
  };
});

import { getLevels, getLevel } from '../net/api';
import type { LevelSummary } from '../types/dto';

const mockSummaries: LevelSummary[] = [
  { id: 'level-1', name: 'Level 1', difficulty: 'easy', fishQuota: 15 },
  { id: 'level-2', name: 'Level 2', difficulty: 'easy', fishQuota: 17 },
  { id: 'level-3', name: 'Level 3', difficulty: 'easy', fishQuota: 19 },
];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('<Menu />', () => {
  beforeEach(() => {
    vi.mocked(getLevels).mockResolvedValue(mockSummaries);
    vi.mocked(getLevel).mockResolvedValue({
      id: 'level-1',
      name: 'Level 1',
      durationSeconds: 60,
      spawnRate: 0.6,
      words: ['fish'],
    });
  });

  it('renders level tiles after loading', async () => {
    const { Menu } = await import('./Menu');
    render(<Menu onPlay={vi.fn()} />);
    await waitFor(() => expect(screen.getAllByRole('button').length).toBeGreaterThan(1));
    // Level 1 tile should be present
    expect(screen.getByTitle('Level 1')).toBeInTheDocument();
  });

  it('locked levels (> highestUnlocked=1) are disabled', async () => {
    const { Menu } = await import('./Menu');
    render(<Menu onPlay={vi.fn()} />);
    await waitFor(() => expect(screen.getAllByRole('button').length).toBeGreaterThan(1));

    // Level 2 and 3 should be locked (disabled) — use getAllByTitle since multiple are locked
    const lockedBtns = screen.getAllByTitle(/locked/i);
    expect(lockedBtns.length).toBeGreaterThan(0);
    expect(lockedBtns[0]).toBeDisabled();
  });

  it('clicking a locked level does NOT call onPlay', async () => {
    const onPlay = vi.fn();
    const { Menu } = await import('./Menu');
    render(<Menu onPlay={onPlay} />);
    await waitFor(() => expect(screen.getAllByRole('button').length).toBeGreaterThan(1));

    // Find all disabled buttons (locked levels)
    const disabledBtns = screen.getAllByRole('button').filter((b) => b.hasAttribute('disabled'));
    expect(disabledBtns.length).toBeGreaterThan(0);
    await userEvent.click(disabledBtns[0]);
    expect(onPlay).not.toHaveBeenCalled();
  });

  it('clicking an unlocked level calls onPlay', async () => {
    const onPlay = vi.fn();
    const { Menu } = await import('./Menu');
    render(<Menu onPlay={onPlay} />);
    await waitFor(() => expect(screen.getAllByRole('button').length).toBeGreaterThan(1));

    // Level 1 tile (highestUnlocked=1)
    await userEvent.click(screen.getByTitle('Level 1'));
    await waitFor(() => expect(onPlay).toHaveBeenCalledOnce());
  });

  it('"New Run" button calls startRun', async () => {
    const runStoreMod = await import('../state/runStore');
    const startRun = (runStoreMod as unknown as { __getStartRun: () => ReturnType<typeof vi.fn> }).__getStartRun();

    const { Menu } = await import('./Menu');
    render(<Menu onPlay={vi.fn()} />);

    const newRunBtn = screen.getByRole('button', { name: /new run/i });
    await userEvent.click(newRunBtn);
    expect(startRun).toHaveBeenCalledOnce();
  });
});
