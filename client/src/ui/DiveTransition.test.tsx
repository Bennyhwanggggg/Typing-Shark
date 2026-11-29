import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import {
  DiveTransition,
  DEFAULT_DIVE_TRANSITION_MS,
  levelToDepthMeters,
  sampleDiveStopsForLevel,
} from './DiveTransition';
import { eventBus } from '../game/eventBus';

describe('<DiveTransition />', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('computes monotonically increasing depth meters across Levels 1..31 (15m -> 35m on L1->L2)', () => {
    expect(levelToDepthMeters(1)).toBe(15);
    expect(levelToDepthMeters(2)).toBe(35);
    for (let lv = 2; lv <= 31; lv++) {
      expect(levelToDepthMeters(lv)).toBeGreaterThan(levelToDepthMeters(lv - 1));
    }
  });

  it('renders DIVING DEEPER..., live depth readout (15m -> 35m), emits audio:sfx dive_deeper, and auto-completes', () => {
    const onComplete = vi.fn();
    const sfxSpy = vi.fn();
    eventBus.on('audio:sfx', sfxSpy);

    render(
      <DiveTransition
        fromLevel={1}
        toLevel={2}
        nextLevelName="Surface Shallows 2"
        onComplete={onComplete}
      />,
    );

    expect(sfxSpy).toHaveBeenCalledWith({ sfx: 'dive_deeper' });
    eventBus.off('audio:sfx', sfxSpy);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/diving deeper/i);
    expect(screen.getByTestId('dive-depth-range')).toHaveTextContent('DEPTH: 15m -> 35m');
    expect(screen.getByTestId('dive-live-depth')).toHaveTextContent('15m');

    // Halfway through the dive, depth readout ticks downward between 15m and 35m
    act(() => {
      vi.advanceTimersByTime(900);
    });
    const midMeters = Number.parseInt(
      screen.getByTestId('dive-live-depth').textContent ?? '0',
      10,
    );
    expect(midMeters).toBeGreaterThan(15);
    expect(midMeters).toBeLessThanOrEqual(35);
    expect(onComplete).not.toHaveBeenCalled();

    // Auto-completes at DEFAULT_DIVE_TRANSITION_MS
    act(() => {
      vi.advanceTimersByTime(DEFAULT_DIVE_TRANSITION_MS);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('renders DESCENDING TO THE OCEAN FLOOR... when advancing from Level 30 to Final Boss', () => {
    const onComplete = vi.fn();
    render(
      <DiveTransition
        fromLevel={30}
        toLevel={31}
        isBossDescent
        onComplete={onComplete}
      />,
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /descending to the ocean floor/i,
    );
    expect(screen.getByTestId('dive-depth-range')).toHaveTextContent(
      'DEPTH: 4150m -> 4800m',
    );
  });

  it('skips immediately and idempotently on click, Space, or Enter', () => {
    // 1. Overlay click skip
    const onClickSkip = vi.fn();
    const { unmount: unmount1 } = render(
      <DiveTransition fromLevel={3} toLevel={4} onComplete={onClickSkip} />,
    );
    fireEvent.click(screen.getByTestId('dive-transition'));
    expect(onClickSkip).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(DEFAULT_DIVE_TRANSITION_MS + 200);
    });
    expect(onClickSkip).toHaveBeenCalledTimes(1);
    unmount1();

    // 2. Space key skip
    const onSpaceSkip = vi.fn();
    const { unmount: unmount2 } = render(
      <DiveTransition fromLevel={5} toLevel={6} onComplete={onSpaceSkip} />,
    );
    fireEvent.keyDown(window, { key: ' ' });
    expect(onSpaceSkip).toHaveBeenCalledTimes(1);
    unmount2();

    // 3. Enter key skip
    const onEnterSkip = vi.fn();
    render(<DiveTransition fromLevel={10} toLevel={11} onComplete={onEnterSkip} />);
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onEnterSkip).toHaveBeenCalledTimes(1);
  });

  it('darkens sampled gradient stops across deeper levels', () => {
    const s1 = sampleDiveStopsForLevel(1);
    const s15 = sampleDiveStopsForLevel(15);
    const s30 = sampleDiveStopsForLevel(30);
    const channelSum = (hex: number) =>
      ((hex >> 16) & 0xff) + ((hex >> 8) & 0xff) + (hex & 0xff);

    expect(channelSum(s1[0])).toBeGreaterThan(channelSum(s15[0]));
    expect(channelSum(s15[0])).toBeGreaterThan(channelSum(s30[0]));
  });
});
