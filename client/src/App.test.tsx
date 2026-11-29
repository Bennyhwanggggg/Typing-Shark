import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { leaderboardService } from './leaderboard';
import { useRunStore } from './state/runStore';

// Mock Phaser at the package level so jsdom doesn't choke on its top-level
// device detection (canvas/WebGL APIs not implemented under jsdom).
vi.mock('phaser', () => ({
  default: {
    AUTO: 0,
    Game: class {
      destroy() {}
      scene = { start: () => {} };
    },
    Scene: class {},
    GameObjects: { Container: class {} },
  },
}));

// Mock the PhaserGame component so the playing screen doesn't try to
// instantiate a real Phaser.Game inside jsdom.
let latestCapturedOnEnd: ((r: { won: boolean; score: number; wpm: number; accuracy: number }) => void) | null = null;
vi.mock('./game/PhaserGame', () => ({
  PhaserGame: ({ onEnd }: { onEnd: (r: { won: boolean; score: number; wpm: number; accuracy: number }) => void }) => {
    latestCapturedOnEnd = onEnd;
    return (
      <div>
        <button onClick={() => onEnd({ won: true, score: 500, wpm: 60, accuracy: 0.95 })}>
          Trigger Win
        </button>
        <button onClick={() => onEnd({ won: false, score: 100, wpm: 30, accuracy: 0.7 })}>
          Trigger Lose
        </button>
      </div>
    );
  },
}));

afterEach(async () => {
  cleanup();
  await leaderboardService.clear();
  useRunStore.getState().startRun();
});

describe('<App /> smoke render', () => {
  beforeEach(async () => {
    await leaderboardService.clear();
    useRunStore.getState().startRun();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: false,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });
  });

  it('renders the menu with "New Run", all 30 static levels, and no "Ping server" button', async () => {
    const { App } = await import('./App');
    render(<App />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /new run/i })).toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByTitle('Surface Shallows 1')).toBeInTheDocument(),
    );
    expect(screen.queryByRole('button', { name: /ping server/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /high scores/i })).toBeInTheDocument();
  });

  it('shows the unsupported-device overlay on coarse-pointer devices', async () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: true,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });
    const { App } = await import('./App');
    render(<App />);
    expect(
      screen.getByText(/requires a pc or laptop/i),
    ).toBeInTheDocument();
  });
});

describe('<App /> win/lose & single-row-per-run leaderboard flow', () => {
  beforeEach(async () => {
    await leaderboardService.clear();
    useRunStore.getState().startRun();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: false,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });
  });

  it('navigates to win screen (not gameover) when result.won = true', async () => {
    const { App } = await import('./App');
    render(<App />);

    await waitFor(() =>
      expect(screen.getByTitle('Surface Shallows 1')).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByTitle('Surface Shallows 1'));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /trigger win/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /trigger win/i }));

    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/you pass level/i),
    );
    expect(screen.queryByText(/game over/i)).not.toBeInTheDocument();
  });

  it('navigates to gameover screen when result.won = false', async () => {
    const { App } = await import('./App');
    render(<App />);

    await waitFor(() =>
      expect(screen.getByTitle('Surface Shallows 1')).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByTitle('Surface Shallows 1'));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /trigger lose/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /trigger lose/i }));

    await waitFor(() =>
      expect(screen.getByText(/game over/i)).toBeInTheDocument(),
    );
    expect(screen.queryByText(/you pass level/i)).not.toBeInTheDocument();
  });

  it('upserts L1 win -> L2 win -> L3 Game Over into 1 leaderboard row, then creates a 2nd row after New Run', async () => {
    const { App } = await import('./App');
    render(<App />);

    // Start Run 1: Level 1 Win (+500)
    await waitFor(() =>
      expect(screen.getByTitle('Surface Shallows 1')).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByTitle('Surface Shallows 1'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /trigger win/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /trigger win/i }));

    // Advance to Level 2 Win (+500 -> 1000 cumulative)
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /next level/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /next level/i }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /trigger win/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /trigger win/i }));

    // Advance to Level 3 and Game Over (+100 -> 1100 total, maxLevel 3)
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /next level/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /next level/i }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /trigger lose/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /trigger lose/i }));

    await waitFor(() =>
      expect(screen.getByText(/game over/i)).toBeInTheDocument(),
    );

    const afterRun1 = await leaderboardService.getTopRuns(10);
    expect(afterRun1).toHaveLength(1);
    expect(afterRun1[0].score).toBe(1100);
    expect(afterRun1[0].maxLevel).toBe(3);

    // Return to Main Menu (resets run & mints a new runId) and click New Run + play Level 1
    await userEvent.click(screen.getByRole('button', { name: /main menu/i }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /new run/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /new run/i }));
    await userEvent.click(screen.getByTitle('Surface Shallows 1'));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /trigger win/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /trigger win/i }));

    const afterRun2 = await leaderboardService.getTopRuns(10);
    expect(afterRun2).toHaveLength(2);
    expect(afterRun2.map((r) => r.score)).toEqual([1100, 500]);
  });

  it('does not inflate cumulative run score when replaying an already-cleared level', async () => {
    const { App } = await import('./App');
    render(<App />);

    await waitFor(() =>
      expect(screen.getByTitle('Surface Shallows 1')).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByTitle('Surface Shallows 1'));

    // Win Level 1 (+500)
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /trigger win/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /trigger win/i }));

    // Click "Play Again" on Level 1 and win with the same 500 score
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /play again/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /play again/i }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /trigger win/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /trigger win/i }));

    const entries = await leaderboardService.getTopRuns(10);
    expect(entries).toHaveLength(1);
    expect(entries[0].score).toBe(500);
  });

  it('clicking "Quit" mid-level unmounts PhaserGame cleanly and never records phantom GameOver on Menu', async () => {
    const { App } = await import('./App');
    render(<App />);

    await waitFor(() =>
      expect(screen.getByTitle('Surface Shallows 1')).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByTitle('Surface Shallows 1'));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /quit/i })).toBeInTheDocument(),
    );
    const staleOnEnd = latestCapturedOnEnd;
    expect(staleOnEnd).not.toBeNull();

    // Quit mid-level back to Menu
    await userEvent.click(screen.getByRole('button', { name: /quit/i }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /new run/i })).toBeInTheDocument(),
    );
    expect(screen.queryByRole('button', { name: /trigger lose/i })).not.toBeInTheDocument();

    // Even if a stale callback fires after quitting, Menu stays active and 0 phantom runs are saved
    staleOnEnd?.({ won: false, score: 0, wpm: 0, accuracy: 0 });
    expect(screen.queryByText(/game over/i)).not.toBeInTheDocument();
    expect(await leaderboardService.getTopRuns(10)).toHaveLength(0);
  });
});
