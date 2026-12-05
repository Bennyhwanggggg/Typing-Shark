import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { leaderboardService } from '../leaderboard';

// Mock api module
vi.mock('../net/api', () => ({
  getLevels: vi.fn(),
  getLevel: vi.fn(),
}));

// Mock runStore so we can inspect calls
vi.mock('../state/runStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../state/runStore')>();
  const startRun = vi.fn();
  const setLevelIndex = vi.fn();
  let highestUnlocked = 1;

  return {
    ...actual,
    useRunStore: (selector: (s: {
      highestUnlocked: number;
      startRun: typeof startRun;
      setLevelIndex: typeof setLevelIndex;
    }) => unknown) =>
      selector({ highestUnlocked, startRun, setLevelIndex }),
    __setHighestUnlocked: (n: number) => {
      highestUnlocked = n;
    },
    __getStartRun: () => startRun,
    __getSetLevelIndex: () => setLevelIndex,
  };
});

import { getLevels, getLevel } from '../net/api';
import { AUDIO_STORAGE_KEY, DEFAULT_MASTER_VOLUME, useAudioStore } from '../state/audioStore';
import type { LevelSummary } from '../types/dto';

const mockSummaries: LevelSummary[] = [
  { id: 'level-1', name: 'Level 1', difficulty: 'easy', fishQuota: 10 },
  { id: 'level-2', name: 'Level 2', difficulty: 'easy', fishQuota: 12 },
  { id: 'level-3', name: 'Level 3', difficulty: 'easy', fishQuota: 14 },
];

afterEach(async () => {
  cleanup();
  await leaderboardService.clear();
  vi.clearAllMocks();
});

describe('<Menu />', () => {
  beforeEach(async () => {
    window.localStorage.removeItem(AUDIO_STORAGE_KEY);
    useAudioStore.setState({ muted: false, masterVolume: DEFAULT_MASTER_VOLUME });
    await leaderboardService.clear();
    vi.mocked(getLevels).mockResolvedValue(mockSummaries);
    vi.mocked(getLevel).mockResolvedValue({
      id: 'level-1',
      name: 'Level 1',
      durationSeconds: 60,
      spawnRate: 0.6,
      words: ['fish'],
    });
  });

  it('renders level tiles with 3★ par clear-time hint and without Bonus Stage button, "Ping server", or WPM text', async () => {
    const { Menu } = await import('./Menu');
    const { container } = render(<Menu onPlay={vi.fn()} />);
    await waitFor(() => expect(screen.getByTitle('Level 1')).toBeInTheDocument());
    expect(screen.getByTestId('level-par-1')).toHaveTextContent('3★ ≤0:26 · ≥97%');
    expect(screen.queryByTestId('menu-bonus-stage')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /bonus/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ping server/i })).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\bwpm\b/i);
  });

  it('locked levels (> highestUnlocked=1) are disabled', async () => {
    const { Menu } = await import('./Menu');
    render(<Menu onPlay={vi.fn()} />);
    await waitFor(() => expect(screen.getByTitle('Level 1')).toBeInTheDocument());

    const lockedBtns = screen.getAllByTitle(/locked/i);
    expect(lockedBtns.length).toBeGreaterThan(0);
    expect(lockedBtns[0]).toBeDisabled();
  });

  it('clicking a locked level does NOT call onPlay', async () => {
    const onPlay = vi.fn();
    const { Menu } = await import('./Menu');
    render(<Menu onPlay={onPlay} />);
    await waitFor(() => expect(screen.getByTitle('Level 1')).toBeInTheDocument());

    const disabledBtns = screen.getAllByRole('button').filter((b) => b.hasAttribute('disabled'));
    expect(disabledBtns.length).toBeGreaterThan(0);
    await userEvent.click(disabledBtns[0]);
    expect(onPlay).not.toHaveBeenCalled();
  });

  it('clicking an unlocked level calls onPlay', async () => {
    const onPlay = vi.fn();
    const { Menu } = await import('./Menu');
    render(<Menu onPlay={onPlay} />);
    await waitFor(() => expect(screen.getByTitle('Level 1')).toBeInTheDocument());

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

  it('renders Clear Time + Acc leaderboard rows and gracefully renders legacy localStorage rows without clearTimeSec', async () => {
    const { Menu } = await import('./Menu');
    const { unmount } = render(<Menu onPlay={vi.fn()} />);
    await waitFor(() =>
      expect(screen.getByText(/no runs recorded yet/i)).toBeInTheDocument(),
    );
    unmount();

    // Seed both a legacy pre-existing entry (with wpm, no clearTimeSec) and a new Clear-Time entry
    window.localStorage.setItem(
      'typing_shark_leaderboard_v1',
      JSON.stringify([
        {
          runId: 'legacy-saved-run',
          playerName: 'Diver',
          score: 990,
          wpm: 72.5,
          accuracy: 0.941,
          maxLevel: 6,
          date: '2026-11-28T00:00:00.000Z',
        },
      ]),
    );
    await leaderboardService.recordRun({
      runId: 'menu-test-run',
      score: 1280,
      clearTimeSec: 138.4,
      accuracy: 0.964,
      maxLevel: 8,
      date: '2026-11-29T00:00:00.000Z',
    });

    const { container } = render(<Menu onPlay={vi.fn()} />);
    await waitFor(() =>
      expect(screen.getByRole('table', { name: /high scores/i })).toBeInTheDocument(),
    );
    expect(screen.getByText('Clear Time')).toBeInTheDocument();
    expect(screen.getByText('1280')).toBeInTheDocument();
    expect(screen.getByText('2:18.4')).toBeInTheDocument();
    expect(screen.getByText('96.4%')).toBeInTheDocument();
    expect(screen.getByText('Lv 8')).toBeInTheDocument();
    // Legacy row renders cleanly with '—' in Clear Time column
    expect(screen.getByText('990')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\bwpm\b/i);
  });

  it('toggles Menu sound button and persists muted preference', async () => {
    const { Menu } = await import('./Menu');
    render(<Menu onPlay={vi.fn()} />);

    const toggle = screen.getByTestId('menu-mute-toggle');
    expect(toggle).toHaveTextContent('🔊 Sound On');
    await userEvent.click(toggle);
    expect(toggle).toHaveTextContent('🔇 Muted');
    expect(useAudioStore.getState().muted).toBe(true);
  });
});
