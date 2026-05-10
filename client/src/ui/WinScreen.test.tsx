import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WinScreen } from './WinScreen';

afterEach(() => cleanup());

const baseResult = {
  levelName: 'Surface Shallows 1',
  levelNumber: 1,
  earnedThisLevel: 420,
  wpm: 55.5,
  accuracy: 0.943,
  runTotalScore: 420,
  bestWpm: 55.5,
  cumulativeAccuracy: 0.943,
};

describe('<WinScreen />', () => {
  it('renders all 3 stat rows (Score, WPM, Accuracy)', () => {
    render(
      <WinScreen
        result={baseResult}
        isFinalLevel={false}
        onNextLevel={vi.fn()}
        onReplay={vi.fn()}
        onMenu={vi.fn()}
      />,
    );
    expect(screen.getByText(/score/i)).toBeInTheDocument();
    expect(screen.getByText(/wpm/i)).toBeInTheDocument();
    expect(screen.getByText(/accuracy/i)).toBeInTheDocument();
  });

  it('renders all 3 buttons when not final level', () => {
    render(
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
  });

  it('hides "Next Level" button when isFinalLevel is true', () => {
    render(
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

  it('fires onNextLevel when "Next Level" is clicked', async () => {
    const onNextLevel = vi.fn();
    render(
      <WinScreen
        result={baseResult}
        isFinalLevel={false}
        onNextLevel={onNextLevel}
        onReplay={vi.fn()}
        onMenu={vi.fn()}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: /next level/i }));
    expect(onNextLevel).toHaveBeenCalledOnce();
  });

  it('fires onReplay when "Play Again" is clicked', async () => {
    const onReplay = vi.fn();
    render(
      <WinScreen
        result={baseResult}
        isFinalLevel={false}
        onNextLevel={vi.fn()}
        onReplay={onReplay}
        onMenu={vi.fn()}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: /play again/i }));
    expect(onReplay).toHaveBeenCalledOnce();
  });

  it('fires onMenu when "Main Menu" is clicked', async () => {
    const onMenu = vi.fn();
    render(
      <WinScreen
        result={baseResult}
        isFinalLevel={false}
        onNextLevel={vi.fn()}
        onReplay={vi.fn()}
        onMenu={onMenu}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: /main menu/i }));
    expect(onMenu).toHaveBeenCalledOnce();
  });

  it('renders accuracy as a percentage (0.943 → "94.3%")', () => {
    render(
      <WinScreen
        result={{ ...baseResult, accuracy: 0.943 }}
        isFinalLevel={false}
        onNextLevel={vi.fn()}
        onReplay={vi.fn()}
        onMenu={vi.fn()}
      />,
    );
    // There should be a cell showing "94.3%"
    expect(screen.getAllByText('94.3%').length).toBeGreaterThan(0);
  });

  it('shows level number in heading', () => {
    render(
      <WinScreen
        result={{ ...baseResult, levelNumber: 7 }}
        isFinalLevel={false}
        onNextLevel={vi.fn()}
        onReplay={vi.fn()}
        onMenu={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/level 7/i);
  });
});
