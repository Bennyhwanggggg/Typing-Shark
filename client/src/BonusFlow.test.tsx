import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { leaderboardService } from './leaderboard';
import { useRunStore } from './state/runStore';
import type { BonusStageSummary } from './types/dto';

vi.mock('phaser', () => ({
  default: {
    AUTO: 0,
    Core: { Events: { READY: 'ready' } },
    Scale: { RESIZE: 3, CENTER_BOTH: 1 },
    Game: class {
      events = { once: vi.fn() };
      scene = { isActive: () => false, stop: vi.fn(), start: vi.fn() };
      destroy = vi.fn();
    },
    Scene: class {},
    GameObjects: { Container: class {} },
  },
}));

vi.mock('./game/PhaserGame', () => ({
  PhaserGame: ({
    level,
    active,
    onEnd,
  }: {
    level: { id: string; name: string };
    active?: boolean;
    onEnd: (r: { won: boolean; score: number; clearTimeSec: number; accuracy: number }) => void;
  }) => {
    if (active === false) {
      return <div data-testid="phaser-paused-warm" data-level={level.id} />;
    }
    return (
      <div data-testid="phaser-active" data-level={level.id}>
        <button
          type="button"
          onClick={() => onEnd({ won: true, score: 600, clearTimeSec: 28.4, accuracy: 0.96 })}
        >
          Trigger Level Win
        </button>
      </div>
    );
  },
}));

vi.mock('./game/BossGame', () => ({
  BossGame: ({
    onEnd,
  }: {
    onEnd: (r: { won: boolean; score: number; clearTimeSec: number; accuracy: number }) => void;
  }) => (
    <div data-testid="boss-game-active">
      <button
        type="button"
        onClick={() => onEnd({ won: true, score: 1200, clearTimeSec: 31.2, accuracy: 0.98 })}
      >
        Trigger Boss Win
      </button>
    </div>
  ),
}));

vi.mock('./game/BonusGame', () => ({
  BonusGame: ({
    zoneNumber,
    onQuit,
    onEnd,
  }: {
    zoneNumber: number;
    onQuit: () => void;
    onEnd: (s: BonusStageSummary) => void;
  }) => (
    <div data-testid="bonus-game-active" data-zone={zoneNumber}>
      <span>Active Bonus Zone {zoneNumber}</span>
      <button
        type="button"
        onClick={() =>
          onEnd({
            zoneNumber: zoneNumber as 1 | 2 | 3 | 4 | 5 | 6,
            zoneName: zoneNumber === 6 ? 'Hadal Trench' : 'Surface Shallows',
            totalClams: 24,
            clamsOpened: 24,
            totalPearls: 6,
            pearlsFound: 5,
            shellPoints: 0,
            pearlBonusPoints: 750,
            totalBonusPoints: 750,
            durationSec: 30,
            remainingSec: 4.2,
            endReason: 'all_opened',
          })
        }
      >
        Complete Bonus With Pearls
      </button>
      <button
        type="button"
        onClick={() =>
          onEnd({
            zoneNumber: zoneNumber as 1 | 2 | 3 | 4 | 5 | 6,
            zoneName: 'Surface Shallows',
            totalClams: 24,
            clamsOpened: 18,
            totalPearls: 6,
            pearlsFound: 0,
            shellPoints: 0,
            pearlBonusPoints: 0,
            totalBonusPoints: 0,
            durationSec: 30,
            remainingSec: 0,
            endReason: 'timeout',
          })
        }
      >
        Complete Bonus Empty Clams Only
      </button>
      <button type="button" onClick={onQuit}>
        Quit Bonus
      </button>
    </div>
  ),
}));

describe('Clam & Pearl Bonus Stage — Mandatory Zone-End Flow, Zero Empty Points & Zone 6 Boss Continuation', () => {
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

  afterEach(async () => {
    cleanup();
    window.localStorage.clear();
    await leaderboardService.clear();
    useRunStore.getState().resetProgress();
  });

  it('exposes zero standalone Bonus Stage buttons on Main Menu and zero skip options during zone-end bonus', async () => {
    const { App } = await import('./App');

    for (let lv = 1; lv <= 4; lv++) {
      useRunStore.getState().setLevelIndex(lv);
      useRunStore.getState().recordLevelWin(200, 50, 50, 50);
    }

    render(<App />);

    const lv5Btn = await screen.findByTitle('Surface Shallows 5');
    expect(screen.queryByTestId('menu-bonus-stage')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /bonus/i })).not.toBeInTheDocument();

    await userEvent.click(lv5Btn);
    await userEvent.click(
      await screen.findByRole('button', { name: /trigger level win/i }),
    );

    // WinScreen on Level 5 displays the Zone Cleared bonus hint and has no skip-bonus choice
    expect(await screen.findByTestId('win-bonus-milestone-hint')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /skip/i })).not.toBeInTheDocument();

    // Advancing after Level 5 automatically enters Zone 1 Bonus Stage
    await userEvent.click(screen.getByRole('button', { name: /next level/i }));
    const activeBonus = await screen.findByTestId('bonus-game-active');
    expect(activeBonus).toHaveAttribute('data-zone', '1');
    expect(screen.queryByRole('button', { name: /skip/i })).not.toBeInTheDocument();

    // Finish Bonus Stage (+750 pearl-only bonus pts added to 800 + 600 = 2150 run total; 0 shell pts)
    await userEvent.click(
      screen.getByRole('button', { name: /complete bonus with pearls/i }),
    );
    const modal = await screen.findByTestId('bonus-summary-modal');
    expect(modal).toBeInTheDocument();
    expect(screen.getByTestId('bonus-summary-clams')).toHaveTextContent('24 / 24');
    expect(screen.getByTestId('bonus-summary-clams')).toHaveTextContent('Empty clams: 0 pts');
    expect(screen.getByTestId('bonus-summary-pearls')).toHaveTextContent('5 / 6');
    expect(screen.getByTestId('bonus-summary-points')).toHaveTextContent('+750');
    expect(screen.getByTestId('bonus-summary-run-total')).toHaveTextContent('2150');
    expect(modal.textContent).not.toMatch(/\bwpm\b/i);
    expect(screen.queryByTestId('bonus-replay-btn')).not.toBeInTheDocument();

    const continueBtn = screen.getByTestId('bonus-continue-btn');
    expect(continueBtn).toHaveTextContent('Continue to Level 6');
    await userEvent.click(continueBtn);

    await waitFor(() =>
      expect(screen.getByTestId('dive-transition')).toBeInTheDocument(),
    );
    await userEvent.keyboard('{Enter}');

    const lv6Canvas = await screen.findByTestId('phaser-active');
    expect(lv6Canvas).toHaveAttribute('data-level', 'level-6');
  });

  it('awards strictly 0 points when only empty clams are opened (run total unchanged)', async () => {
    const { App } = await import('./App');

    for (let lv = 1; lv <= 4; lv++) {
      useRunStore.getState().setLevelIndex(lv);
      useRunStore.getState().recordLevelWin(100, 40, 50, 50);
    }

    render(<App />);
    await userEvent.click(await screen.findByTitle('Surface Shallows 5'));
    await userEvent.click(
      await screen.findByRole('button', { name: /trigger level win/i }),
    );
    // Run score after L1..L4 (400) + L5 (600) = 1000
    expect(useRunStore.getState().score).toBe(1000);

    await userEvent.click(screen.getByRole('button', { name: /next level/i }));
    await screen.findByTestId('bonus-game-active');

    await userEvent.click(
      screen.getByRole('button', { name: /complete bonus empty clams only/i }),
    );

    expect(await screen.findByTestId('bonus-summary-modal')).toBeInTheDocument();
    expect(screen.getByTestId('bonus-summary-clams')).toHaveTextContent('18 / 24');
    expect(screen.getByTestId('bonus-summary-pearls')).toHaveTextContent('0 / 6');
    expect(screen.getByTestId('bonus-summary-points')).toHaveTextContent('+0');
    expect(screen.getByTestId('bonus-summary-run-total')).toHaveTextContent('1000');
    expect(useRunStore.getState().score).toBe(1000);
  });

  it('triggers Zone 6 Bonus Stage after Level 30 and continues cleanly into Megalodon Final Boss -> Champion', async () => {
    const { App } = await import('./App');

    for (let lv = 1; lv < 30; lv++) {
      useRunStore.getState().setLevelIndex(lv);
      useRunStore.getState().recordLevelWin(100, 35, 50, 50);
    }

    render(<App />);
    await userEvent.click(await screen.findByTitle('Twilight Trench 10'));
    await userEvent.click(
      await screen.findByRole('button', { name: /trigger level win/i }),
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/you pass level 30/i);
    // Direct Boss bypass button must NOT appear before Zone 6 Bonus Stage
    expect(
      screen.queryByRole('button', { name: /descend to ocean floor/i }),
    ).not.toBeInTheDocument();

    const zone6BonusBtn = screen.getByTestId('win-zone6-bonus-btn');
    expect(zone6BonusBtn).toHaveTextContent(/continue to zone 6 bonus stage/i);
    await userEvent.click(zone6BonusBtn);

    const activeBonus = await screen.findByTestId('bonus-game-active');
    expect(activeBonus).toHaveAttribute('data-zone', '6');

    await userEvent.click(
      screen.getByRole('button', { name: /complete bonus with pearls/i }),
    );

    // 29 * 100 + 600 (L30) + 750 (Zone 6 pearls) = 4250
    expect(await screen.findByTestId('bonus-summary-modal')).toBeInTheDocument();
    expect(screen.getByTestId('bonus-summary-run-total')).toHaveTextContent('4250');

    const descendBtn = screen.getByTestId('bonus-continue-btn');
    expect(descendBtn).toHaveTextContent(/descend to ocean floor \(final boss\)/i);
    await userEvent.click(descendBtn);

    await waitFor(() =>
      expect(screen.getByText(/descending to the ocean floor/i)).toBeInTheDocument(),
    );
    await userEvent.keyboard(' ');

    expect(await screen.findByTestId('boss-game-active')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /trigger boss win/i }));

    expect(await screen.findByRole('heading', { name: /champion/i })).toBeInTheDocument();
    const topRuns = await leaderboardService.getTopRuns(5);
    expect(topRuns[0].score).toBe(4250 + 1200);
    expect(topRuns[0].defeatedBoss).toBe(true);
  });
});
