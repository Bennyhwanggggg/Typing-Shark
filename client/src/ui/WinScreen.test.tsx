import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WinScreen } from './WinScreen';
import { GameOver } from './GameOver';

afterEach(() => cleanup());

const baseResult = {
  levelName: 'Surface Shallows 1',
  levelNumber: 1,
  earnedThisLevel: 420,
  clearTimeSec: 18.4,
  accuracy: 0.943,
  runTotalScore: 420,
  totalClearTimeSec: 18.4,
  cumulativeAccuracy: 0.943,
};

describe('<WinScreen /> & <GameOver /> Clear Time + Precision Mastery', () => {
  it('renders Score, Clear Time, Accuracy, Star Criteria, and Time Bonus with ZERO WPM text', () => {
    const { container } = render(
      <WinScreen
        result={baseResult}
        isFinalLevel={false}
        onNextLevel={vi.fn()}
        onReplay={vi.fn()}
        onMenu={vi.fn()}
      />,
    );
    expect(screen.getByText('Score')).toBeInTheDocument();
    expect(screen.getByText('Clear Time')).toBeInTheDocument();
    expect(screen.getByText('Accuracy')).toBeInTheDocument();
    expect(screen.getAllByText('0:18.4').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId('win-star-criteria')).toHaveTextContent(/Time ≤ 0:23 & Precision ≥ 95%/);
    expect(screen.getByTestId('win-bonus-breakdown')).toHaveTextContent(/Time Bonus:/);
    expect(container.textContent).not.toMatch(/\bwpm\b/i);
  });

  it('shows ★★☆ and explicit 3★ Acc ✗ feedback when clear time beats 3★ par but precision is 94.3% (<95%)', () => {
    render(
      <WinScreen
        result={baseResult}
        isFinalLevel={false}
        onNextLevel={vi.fn()}
        onReplay={vi.fn()}
        onMenu={vi.fn()}
      />,
    );
    expect(screen.getByTestId('win-stars')).toHaveTextContent('★★☆');
    expect(screen.getByTestId('win-star-criteria')).toHaveTextContent('Time ✓ · Acc ✗');
  });

  it('renders all 3 buttons when not final level and hides "Next Level" on final level', () => {
    const { rerender } = render(
      <WinScreen
        result={baseResult}
        isFinalLevel={false}
        onNextLevel={vi.fn()}
        onReplay={vi.fn()}
        onMenu={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: /next level/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /play again/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /main menu/i })).toBeInTheDocument();

    rerender(
      <WinScreen
        result={baseResult}
        isFinalLevel={true}
        onNextLevel={vi.fn()}
        onReplay={vi.fn()}
        onMenu={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: /next level/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /play again/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /main menu/i })).toBeInTheDocument();
  });

  it('fires onNextLevel, onReplay, and onMenu callbacks cleanly', async () => {
    const onNextLevel = vi.fn();
    const onReplay = vi.fn();
    const onMenu = vi.fn();
    render(
      <WinScreen
        result={baseResult}
        isFinalLevel={false}
        onNextLevel={onNextLevel}
        onReplay={onReplay}
        onMenu={onMenu}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: /next level/i }));
    await userEvent.click(screen.getByRole('button', { name: /play again/i }));
    await userEvent.click(screen.getByRole('button', { name: /main menu/i }));
    expect(onNextLevel).toHaveBeenCalledOnce();
    expect(onReplay).toHaveBeenCalledOnce();
    expect(onMenu).toHaveBeenCalledOnce();
  });

  it('renders accuracy percentage, level heading, and WPM-free <GameOver /> summary', () => {
    const { unmount } = render(
      <WinScreen
        result={{ ...baseResult, levelNumber: 7, accuracy: 0.943 }}
        isFinalLevel={false}
        onNextLevel={vi.fn()}
        onReplay={vi.fn()}
        onMenu={vi.fn()}
      />,
    );
    expect(screen.getAllByText('94.3%').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/level 7/i);
    unmount();

    const { container } = render(
      <GameOver
        result={{ won: false, score: 260, clearTimeSec: 34.7, accuracy: 0.885 }}
        onReplay={vi.fn()}
        onMenu={vi.fn()}
      />,
    );
    expect(screen.getByText(/Survival Time: 0:34\.7/)).toBeInTheDocument();
    expect(screen.getByText(/Accuracy: 88\.5%/)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\bwpm\b/i);
  });
});
