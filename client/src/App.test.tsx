import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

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
vi.mock('./game/PhaserGame', () => ({
  PhaserGame: ({ onEnd }: { onEnd: (r: { won: boolean; score: number; wpm: number; accuracy: number }) => void }) => (
    <div>
      <button onClick={() => onEnd({ won: true, score: 500, wpm: 60, accuracy: 0.95 })}>
        Trigger Win
      </button>
      <button onClick={() => onEnd({ won: false, score: 100, wpm: 30, accuracy: 0.7 })}>
        Trigger Lose
      </button>
    </div>
  ),
}));

// Mock api so level fetches don't hit network
vi.mock('./net/api', () => ({
  getLevel: vi.fn().mockResolvedValue({
    id: 'level-1',
    name: 'Surface Shallows 1',
    difficulty: 'easy',
    durationSeconds: 60,
    spawnRate: 0.6,
    words: ['fish', 'wave'],
  }),
  getLevels: vi.fn().mockResolvedValue([
    { id: 'level-1', name: 'Surface Shallows 1', difficulty: 'easy', fishQuota: 15 },
  ]),
}));

afterEach(() => {
  cleanup();
});

describe('<App /> smoke render', () => {
  beforeEach(() => {
    // Default to the supported-device branch.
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

  it('renders the menu with a "New Run" button', async () => {
    const { App } = await import('./App');
    render(<App />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /new run/i })).toBeInTheDocument(),
    );
  });

  it('renders the "Ping server" button on the menu', async () => {
    const { App } = await import('./App');
    render(<App />);
    expect(
      screen.getByRole('button', { name: /ping server/i }),
    ).toBeInTheDocument();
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

describe('<App /> win/lose flow', () => {
  beforeEach(() => {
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

    // Wait for menu to load, then click the level-1 tile
    await waitFor(() =>
      expect(screen.getByTitle('Surface Shallows 1')).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByTitle('Surface Shallows 1'));

    // Now in playing state — trigger a win
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /trigger win/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /trigger win/i }));

    // Should show the WinScreen heading
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/you pass level/i),
    );
    // Should NOT show GameOver heading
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

  it('"Next Level" click transitions back to playing', async () => {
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
      expect(screen.getByRole('button', { name: /next level/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /next level/i }));

    // Should be back in playing state (PhaserGame mock rendered)
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /trigger win/i })).toBeInTheDocument(),
    );
  });

  it('"Main Menu" from win screen resets to menu', async () => {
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
      expect(screen.getByRole('button', { name: /main menu/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /main menu/i }));

    // Should be back at menu
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /new run/i })).toBeInTheDocument(),
    );
  });
});
