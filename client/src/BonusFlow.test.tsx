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
            zoneName: 'Surface Shallows',
            totalClams: 30,
            clamsOpened: 24,
            totalPearls: 6,
            pearlsFound: 5,
            shellPoints: 600,
            pearlBonusPoints: 750,
            totalBonusPoints: 1350,
            durationSec: 30,
            remainingSec: 0,
            endReason: 'timeout',
          })
        }
      >
        Complete Bonus Stage
      </button>
      <button type="button" onClick={onQuit}>
        Quit Bonus
      </button>
    </div>
  ),
}));

describe('Clam & Pearl Bonus Stage — Menu entry, Campaign Zone milestone & Summary Modal', () => {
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

  afterEach(async () => {
    cleanup();
    await leaderboardService.clear();
    useRunStore.getState().startRun();
  });

  it('launches Bonus Stage directly from Menu, shows summary modal without WPM UI, and supports Replay + Main Menu', async () => {
    const { App } = await import('./App');
    render(<App />);

    const bonusBtn = await screen.findByTestId('menu-bonus-stage');
    expect(bonusBtn).toHaveTextContent(/bonus stage/i);
    await userEvent.click(bonusBtn);

    const activeBonus = await screen.findByTestId('bonus-game-active');
    expect(activeBonus).toHaveAttribute('data-zone', '1');

    await userEvent.click(screen.getByRole('button', { name: /complete bonus stage/i }));

    const modal = await screen.findByTestId('bonus-summary-modal');
    expect(modal).toBeInTheDocument();
    expect(screen.getByTestId('bonus-summary-clams')).toHaveTextContent('24 / 30');
    expect(screen.getByTestId('bonus-summary-pearls')).toHaveTextContent('5 / 6');
    expect(screen.getByTestId('bonus-summary-points')).toHaveTextContent('+1350');
    expect(screen.getByTestId('bonus-summary-run-total')).toHaveTextContent('1350');
    // Strictly zero WPM UI in BonusSummaryModal
    expect(modal.textContent).not.toMatch(/\bwpm\b/i);

    expect(useRunStore.getState().score).toBe(1350);

    // Play Bonus Again restarts BonusGame cleanly
    await userEvent.click(screen.getByTestId('bonus-replay-btn'));
    expect(await screen.findByTestId('bonus-game-active')).toBeInTheDocument();
  });

  it('triggers Clam & Pearl Bonus Stage automatically after clearing Level 5 and continues via DiveTransition into Level 6', async () => {
    const { App } = await import('./App');

    // Unlock up to Level 5 in current run
    for (let lv = 1; lv <= 4; lv++) {
      useRunStore.getState().setLevelIndex(lv);
      useRunStore.getState().recordLevelWin(200, 50, 50, 50);
    }

    render(<App />);
    const lv5Btn = await screen.findByTitle('Surface Shallows 5');
    await userEvent.click(lv5Btn);

    await userEvent.click(
      await screen.findByRole('button', { name: /trigger level win/i }),
    );

    // WinScreen on Level 5 displays the Zone Cleared bonus hint
    expect(await screen.findByTestId('win-bonus-milestone-hint')).toBeInTheDocument();

    // Clicking Next Level after Level 5 enters Zone 1 Bonus Stage!
    await userEvent.click(screen.getByRole('button', { name: /next level/i }));
    const activeBonus = await screen.findByTestId('bonus-game-active');
    expect(activeBonus).toHaveAttribute('data-zone', '1');

    // Finish Bonus Stage (+1350 bonus pts added to 800 + 600 = 2750 run total)
    await userEvent.click(screen.getByRole('button', { name: /complete bonus stage/i }));
    expect(await screen.findByTestId('bonus-summary-modal')).toBeInTheDocument();
    expect(screen.getByTestId('bonus-summary-run-total')).toHaveTextContent('2750');

    const continueBtn = screen.getByTestId('bonus-continue-btn');
    expect(continueBtn).toHaveTextContent('Continue to Level 6');
    await userEvent.click(continueBtn);

    // Transitions cleanly into DiveTransition (Level 5 -> Level 6) and then Level 6
    await waitFor(() =>
      expect(screen.getByTestId('dive-transition')).toBeInTheDocument(),
    );
    await userEvent.keyboard('{Enter}');

    const lv6Canvas = await screen.findByTestId('phaser-active');
    expect(lv6Canvas).toHaveAttribute('data-level', 'level-6');
  });
});
