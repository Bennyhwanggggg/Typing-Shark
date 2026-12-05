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

type MockEndResult = {
  won: boolean;
  score: number;
  clearTimeSec: number;
  accuracy: number;
};

let latestCapturedOnEnd: ((r: MockEndResult) => void) | null = null;
let latestInitialLives = 3;
vi.mock('./game/PhaserGame', () => ({
  PhaserGame: ({
    level,
    initialLives = 3,
    active,
    onEnd,
  }: {
    level: { id: string; name: string };
    initialLives?: number;
    active?: boolean;
    onEnd: (r: MockEndResult) => void;
  }) => {
    latestCapturedOnEnd = onEnd;
    latestInitialLives = initialLives;
    if (active === false) {
      return <div data-testid="phaser-paused-warm" data-level={level.id} />;
    }
    return (
      <div
        data-testid="phaser-active"
        data-level={level.id}
        data-initial-lives={initialLives}
      >
        <button onClick={() => onEnd({ won: true, score: 500, clearTimeSec: 18.2, accuracy: 0.98 })}>
          Trigger Win
        </button>
        <button onClick={() => onEnd({ won: false, score: 100, clearTimeSec: 27.5, accuracy: 0.7 })}>
          Trigger Lose
        </button>
      </div>
    );
  },
}));

vi.mock('./game/BossGame', () => ({
  BossGame: ({ onEnd }: { onEnd: (r: MockEndResult) => void }) => (
    <div data-testid="boss-game-active">
      <button onClick={() => onEnd({ won: true, score: 1200, clearTimeSec: 24.6, accuracy: 0.98 })}>
        Trigger Boss Win
      </button>
    </div>
  ),
}));

vi.mock('./game/BonusGame', () => ({
  BonusGame: ({
    zoneNumber,
    seed,
    onEnd,
  }: {
    zoneNumber: number;
    seed?: number;
    onEnd: (s: {
      zoneNumber: 1 | 2 | 3 | 4 | 5 | 6;
      zoneName: string;
      totalClams: number;
      clamsOpened: number;
      totalPearls: number;
      pearlsFound: number;
      shellPoints: number;
      pearlBonusPoints: number;
      totalBonusPoints: number;
      durationSec: number;
      remainingSec: number;
      endReason: 'all_opened';
    }) => void;
  }) => (
    <div
      data-testid="bonus-game-active"
      data-zone={zoneNumber}
      data-seed={seed ?? ''}
    >
      <button
        onClick={() =>
          onEnd({
            zoneNumber: zoneNumber as 1 | 2 | 3 | 4 | 5 | 6,
            zoneName: 'Hadal Trench',
            totalClams: 24,
            clamsOpened: 24,
            totalPearls: 6,
            pearlsFound: 6,
            shellPoints: 0,
            pearlBonusPoints: 900,
            totalBonusPoints: 900,
            durationSec: 30,
            remainingSec: 5.0,
            endReason: 'all_opened',
          })
        }
      >
        Trigger Bonus Complete
      </button>
    </div>
  ),
}));

afterEach(async () => {
  cleanup();
  window.localStorage.clear();
  await leaderboardService.clear();
  useRunStore.getState().resetProgress();
});

describe('<App /> smoke render', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await leaderboardService.clear();
    useRunStore.getState().resetProgress();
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

  it('renders the menu with "New Run", all 30 static levels, and no "Ping server" or WPM text', async () => {
    const { App } = await import('./App');
    const { container } = render(<App />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /new run/i })).toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByTitle('Surface Shallows 1')).toBeInTheDocument(),
    );
    expect(screen.queryByRole('button', { name: /ping server/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId('menu-bonus-stage')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /bonus/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /high scores/i })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\bwpm\b/i);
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

describe('<App /> win/lose, DiveTransition, Boss Champion & single-row-per-run leaderboard flow', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await leaderboardService.clear();
    useRunStore.getState().resetProgress();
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

  it('navigates to win screen with Clear Time + ★★★ Mastery (and zero WPM) when result.won = true', async () => {
    const { App } = await import('./App');
    const { container } = render(<App />);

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
    expect(screen.getByTestId('win-stars')).toHaveTextContent('★★★');
    expect(screen.getAllByText('0:18.2').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/game over/i)).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\bwpm\b/i);
  });

  it('navigates to gameover screen when result.won = false', async () => {
    const { App } = await import('./App');
    const { container } = render(<App />);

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
    expect(screen.getByText(/Survival Time: 0:27\.5/)).toBeInTheDocument();
    expect(screen.queryByText(/you pass level/i)).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\bwpm\b/i);
  });

  it('shows "DIVING DEEPER..." transition on Next Level (skippable via Enter/Space/click) and upserts L1 -> L2 -> L3 into 1 leaderboard row', async () => {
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
    await waitFor(() =>
      expect(screen.getByTestId('dive-transition')).toBeInTheDocument(),
    );
    expect(screen.getByText(/diving deeper/i)).toBeInTheDocument();
    expect(screen.getByTestId('dive-depth-range')).toHaveTextContent('DEPTH: 15m -> 35m');
    await userEvent.keyboard('{Enter}');

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /trigger win/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /trigger win/i }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /next level/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /next level/i }));
    await waitFor(() =>
      expect(screen.getByTestId('dive-transition')).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByTestId('dive-transition'));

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
    expect(afterRun1[0].clearTimeSec).toBeCloseTo(63.9, 1);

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

  it('transitions from Level 30 WinScreen -> Zone 6 Bonus -> BossGame -> Boss Champion with ★★★ Boss Mastery and Clear Time', async () => {
    const { App } = await import('./App');
    for (let lv = 1; lv < 30; lv++) {
      useRunStore.getState().setLevelIndex(lv);
      useRunStore.getState().recordLevelWin(100, 35, 50, 50);
    }
    useRunStore.getState().setLevelIndex(30);

    const { container } = render(<App />);
    await waitFor(() =>
      expect(screen.getByTitle('Twilight Trench 10')).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByTitle('Twilight Trench 10'));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /trigger win/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /trigger win/i }));

    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/you pass level 30/i),
    );
    await userEvent.click(screen.getByTestId('win-zone6-bonus-btn'));

    await waitFor(() =>
      expect(screen.getByTestId('bonus-game-active')).toHaveAttribute('data-zone', '6'),
    );
    await userEvent.click(screen.getByRole('button', { name: /trigger bonus complete/i }));

    const descendBtn = await screen.findByRole('button', { name: /descend to ocean floor/i });
    await userEvent.click(descendBtn);

    await waitFor(() =>
      expect(screen.getByText(/descending to the ocean floor/i)).toBeInTheDocument(),
    );
    await userEvent.keyboard(' ');

    await waitFor(() =>
      expect(screen.getByTestId('boss-game-active')).toBeInTheDocument(),
    );

    await userEvent.click(screen.getByRole('button', { name: /trigger boss win/i }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /champion/i })).toBeInTheDocument(),
    );
    expect(screen.getByTestId('boss-stars')).toHaveTextContent('★★★');
    expect(screen.getByTestId('boss-star-verdict')).toHaveTextContent(/3★ Boss Mastery!/);
    expect(screen.getByText('Boss Clear Time')).toBeInTheDocument();
    expect(screen.getAllByText('0:24.6').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('98.0%').length).toBeGreaterThanOrEqual(1);
    expect(container.textContent).not.toMatch(/\bwpm\b/i);
  });

  it('does not inflate cumulative run score when replaying an already-cleared level', async () => {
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

    await userEvent.click(screen.getByRole('button', { name: /quit/i }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /new run/i })).toBeInTheDocument(),
    );
    expect(screen.queryByRole('button', { name: /trigger lose/i })).not.toBeInTheDocument();

    staleOnEnd?.({ won: false, score: 0, clearTimeSec: 0, accuracy: 0 });
    expect(screen.queryByText(/game over/i)).not.toBeInTheDocument();
    expect(await leaderboardService.getTopRuns(10)).toHaveLength(0);
  });

  it('persists unlocked levels, stars, and resumable active run across reload, supports Resume Run & confirmed Reset Progress', async () => {
    const { App } = await import('./App');
    const firstRender = render(<App />);

    await waitFor(() =>
      expect(screen.getByTitle('Surface Shallows 1')).toBeInTheDocument(),
    );
    expect(screen.queryByTestId('resume-run-banner')).not.toBeInTheDocument();
    expect(screen.queryByTestId('reset-progress-btn')).not.toBeInTheDocument();

    // Beat Level 1 -> return to Main Menu -> progress & Resume Run remain intact!
    await userEvent.click(screen.getByTitle('Surface Shallows 1'));
    await userEvent.click(
      await screen.findByRole('button', { name: /trigger win/i }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: /main menu/i }),
    );

    expect(await screen.findByTestId('resume-run-banner')).toBeInTheDocument();
    expect(screen.getByTestId('resume-run-destination')).toHaveTextContent(
      /Level 2\/30/i,
    );
    expect(screen.getByTitle('Surface Shallows 2')).not.toBeDisabled();

    // Enter Level 2 via Resume Run, lose 1 life mid-level, and simulate closing/reopening browser
    await userEvent.click(screen.getByTestId('resume-run-btn'));
    const lv2Active = await screen.findByTestId('phaser-active');
    expect(lv2Active).toHaveAttribute('data-level', 'level-2');
    expect(latestInitialLives).toBe(3);

    useRunStore.getState().setActiveRunLives(2);
    firstRender.unmount();

    // Simulate cold reload in a fresh mount reading solely from localStorage
    useRunStore.setState({
      score: 0,
      levelIndex: 1,
      lives: 3,
      canResume: false,
      highestUnlocked: 1,
      levelStars: {},
    });
    useRunStore.getState().hydrateFromStorage();

    render(<App />);
    expect(await screen.findByTestId('resume-run-banner')).toBeInTheDocument();
    expect(screen.getByTestId('resume-run-stats')).toHaveTextContent('500');
    expect(screen.getByTestId('resume-run-stats')).toHaveTextContent('2/3');
    expect(screen.getByTitle('Surface Shallows 2')).not.toBeDisabled();
    expect(screen.getByTestId('level-stars-1')).toHaveTextContent('★★★');
    expect(screen.getByTestId('level-best-1')).toHaveTextContent('Best 500');

    // Resume into Level 2 with saved 2 lives!
    await userEvent.click(screen.getByTestId('resume-run-btn'));
    const resumedCanvas = await screen.findByTestId('phaser-active');
    expect(resumedCanvas).toHaveAttribute('data-level', 'level-2');
    expect(resumedCanvas).toHaveAttribute('data-initial-lives', '2');

    // Quit back to Menu -> New Run clears active run but preserves unlocked Level 2 & ★★★
    await userEvent.click(screen.getByRole('button', { name: /quit/i }));
    await userEvent.click(await screen.findByTestId('new-run-btn'));
    expect(screen.queryByTestId('resume-run-banner')).not.toBeInTheDocument();
    expect(screen.getByTitle('Surface Shallows 2')).not.toBeDisabled();
    expect(screen.getByTestId('level-stars-1')).toHaveTextContent('★★★');

    // Reset Progress -> Cancel keeps progress; Confirm Reset wipes everything back to Level 1
    await userEvent.click(screen.getByTestId('reset-progress-btn'));
    expect(screen.getByTestId('reset-progress-confirm')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('cancel-reset-progress-btn'));
    expect(screen.queryByTestId('reset-progress-confirm')).not.toBeInTheDocument();
    expect(screen.getByTitle('Surface Shallows 2')).not.toBeDisabled();

    await userEvent.click(screen.getByTestId('reset-progress-btn'));
    await userEvent.click(screen.getByTestId('confirm-reset-progress-btn'));
    expect(screen.queryByTestId('reset-progress-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('resume-run-banner')).not.toBeInTheDocument();
    expect(screen.getByTitle(/Locked — complete Level 1 first/i)).toBeDisabled();
  });

  it('prevents Game Over zombie runs, blocks Menu tile life-refill & bonus-skip exploits, and preserves deterministic BonusGame seed across reload', async () => {
    const { App } = await import('./App');
    const firstMount = render(<App />);

    await waitFor(() =>
      expect(screen.getByTitle('Surface Shallows 1')).toBeInTheDocument(),
    );

    // 1. Beat Level 1 (score = 500), enter Level 2, drop to 1 life, quit to Menu:
    //    clicking Level 2 tile MUST preserve 1 life (no free refill to 3/3)!
    await userEvent.click(screen.getByTitle('Surface Shallows 1'));
    await userEvent.click(
      await screen.findByRole('button', { name: /trigger win/i }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: /next level/i }),
    );
    await userEvent.keyboard('{Enter}');
    await screen.findByTestId('phaser-active');

    const runIdBeforeTileClick = useRunStore.getState().runId;
    useRunStore.getState().setActiveRunLives(1);

    await userEvent.click(screen.getByRole('button', { name: /quit/i }));
    await screen.findByTestId('resume-run-banner');

    // Clicking Surface Shallows 2 tile directly keeps runId, score=500, and lives=1!
    await userEvent.click(screen.getByTitle('Surface Shallows 2'));
    const lv2TileCanvas = await screen.findByTestId('phaser-active');
    expect(lv2TileCanvas).toHaveAttribute('data-initial-lives', '1');
    expect(useRunStore.getState().runId).toBe(runIdBeforeTileClick);
    expect(useRunStore.getState().score).toBe(500);

    // 2. Dying on Level 2 (`Trigger Lose` -> Game Over) terminates the dead run:
    //    Main Menu has NO zombie Resume banner, and Level 2 + ★★★ stay unlocked!
    await userEvent.click(
      screen.getByRole('button', { name: /trigger lose/i }),
    );
    await screen.findByText(/game over/i);
    expect(useRunStore.getState().canResume).toBe(false);
    expect(useRunStore.getState().score).toBe(0);
    expect(useRunStore.getState().runId).not.toBe(runIdBeforeTileClick);

    await userEvent.click(screen.getByRole('button', { name: /main menu/i }));
    await waitFor(() =>
      expect(screen.getByTitle('Surface Shallows 2')).not.toBeDisabled(),
    );
    expect(screen.queryByTestId('resume-run-banner')).not.toBeInTheDocument();
    expect(screen.getByTestId('level-stars-1')).toHaveTextContent('★★★');

    // 3. Mandatory Zone-End Clam Bonus gating & deterministic BonusGame seed across reload:
    //    Unlock through Level 5 (levels 1..4 cleared), beat Level 5 -> Level 6 MUST stay locked until Bonus finishes!
    firstMount.unmount();
    for (let lv = 1; lv <= 4; lv++) {
      useRunStore.getState().setLevelIndex(lv);
      useRunStore.getState().recordLevelWin(150, 20.0, 40, 40, 3);
    }
    const secondMount = render(<App />);

    await userEvent.click(await screen.findByTitle('Surface Shallows 5'));
    await userEvent.click(
      await screen.findByRole('button', { name: /trigger win/i }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: /main menu/i }),
    );

    // Level 6 (`Coral Gardens 1`) is still locked (disabled) before Zone 1 Bonus completes!
    expect(
      await screen.findByTitle(/Locked — complete Level 5 first/i),
    ).toBeDisabled();
    expect(screen.getByTestId('resume-run-destination')).toHaveTextContent(
      /Zone 1 Clam & Pearl Dive/i,
    );

    // Resume into Zone 1 Bonus and record seed
    await userEvent.click(screen.getByTestId('resume-run-btn'));
    const bonusFirst = await screen.findByTestId('bonus-game-active');
    const firstSeed = bonusFirst.getAttribute('data-seed');
    expect(firstSeed).toBeTruthy();
    expect(Number(firstSeed)).toBeGreaterThan(0);

    // Simulate mid-bonus browser reload -> Resume Run must pass the EXACT same seed!
    secondMount.unmount();
    useRunStore.getState().hydrateFromStorage();
    render(<App />);

    await userEvent.click(await screen.findByTestId('resume-run-btn'));
    const bonusAfterReload = await screen.findByTestId('bonus-game-active');
    expect(bonusAfterReload.getAttribute('data-seed')).toBe(firstSeed);

    // Completing Zone 1 Bonus unlocks Level 6 (`Surface Shallows 6`)!
    await userEvent.click(
      screen.getByRole('button', { name: /trigger bonus complete/i }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: /main menu/i }),
    );
    expect(await screen.findByTitle('Surface Shallows 6')).not.toBeDisabled();
  });
});
