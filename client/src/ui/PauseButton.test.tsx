import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PAUSE_SHORTCUT_KEY, PauseButton } from './PauseButton';
import { PauseOverlay } from './PauseOverlay';
import { eventBus } from '../game/eventBus';
import { useMatchStore } from '../state/matchStore';

describe('<PauseButton /> & <PauseOverlay /> shortcut badge, toggle wiring & focus safety', () => {
  beforeEach(() => {
    useMatchStore.getState().reset();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders HUD Pause button with semantic <kbd>Enter</kbd> badge, tooltip, aria attributes, and tabIndex=-1', () => {
    render(<PauseButton />);

    const btn = screen.getByTestId('hud-pause-btn');
    const kbd = screen.getByTestId('hud-pause-shortcut-kbd');

    expect(btn).toHaveAttribute('aria-label', 'Pause game');
    expect(btn).toHaveAttribute('aria-keyshortcuts', PAUSE_SHORTCUT_KEY);
    expect(btn).toHaveAttribute('title', `Pause game (${PAUSE_SHORTCUT_KEY})`);
    expect(btn).toHaveAttribute('tabindex', '-1');
    expect(btn).toHaveTextContent(`Pause ${PAUSE_SHORTCUT_KEY}`);
    expect(kbd.tagName).toBe('KBD');
    expect(kbd).toHaveTextContent('Enter');
  });

  it('prevents mousedown focus, emits match:pauseRequested on click, toggles to Resume + Enter, and never traps Space/Enter', async () => {
    const pauseRequests: number[] = [];
    const onPauseRequested = () => {
      pauseRequests.push(pauseRequests.length + 1);
      const next = !useMatchStore.getState().paused;
      useMatchStore.getState().setPaused(next);
    };
    eventBus.on('match:pauseRequested', onPauseRequested);

    try {
      render(
        <>
          <PauseButton />
          <PauseOverlay />
        </>,
      );

      const hudBtn = screen.getByTestId('hud-pause-btn');
      expect(screen.queryByTestId('pause-overlay')).not.toBeInTheDocument();

      // mousedown must call preventDefault so focus never leaves gameplay
      const mouseDownEvent = new MouseEvent('mousedown', {
        bubbles: true,
        cancelable: true,
      });
      expect(hudBtn.dispatchEvent(mouseDownEvent)).toBe(false);

      // Click HUD Pause -> pauses game & opens PauseOverlay
      await userEvent.click(hudBtn);
      expect(pauseRequests).toHaveLength(1);
      expect(useMatchStore.getState().paused).toBe(true);
      expect(document.activeElement).not.toBe(hudBtn);

      // HUD button updates to Resume + Enter
      expect(hudBtn).toHaveAttribute('aria-label', 'Resume game');
      expect(hudBtn).toHaveAttribute('title', 'Resume game (Enter)');
      expect(hudBtn).toHaveTextContent('Resume Enter');

      // PauseOverlay displays Paused prompt + <kbd>Enter</kbd> + Resume button
      const overlay = screen.getByTestId('pause-overlay');
      expect(overlay).toBeInTheDocument();
      expect(overlay).toHaveTextContent(/Paused — press Enter to resume/);
      expect(screen.getByTestId('pause-overlay-hint-kbd').tagName).toBe('KBD');
      expect(screen.getByTestId('pause-overlay-shortcut-kbd')).toHaveTextContent('Enter');

      // Click HUD button while paused -> resumes cleanly
      await userEvent.click(hudBtn);
      expect(pauseRequests).toHaveLength(2);
      expect(useMatchStore.getState().paused).toBe(false);
      expect(screen.queryByTestId('pause-overlay')).not.toBeInTheDocument();
      expect(document.activeElement).not.toBe(hudBtn);

      // Pause again, then click PauseOverlay Resume button -> resumes cleanly
      await userEvent.click(hudBtn);
      expect(useMatchStore.getState().paused).toBe(true);
      const overlayResumeBtn = screen.getByTestId('pause-overlay-resume-btn');
      await userEvent.click(overlayResumeBtn);
      expect(pauseRequests).toHaveLength(4);
      expect(useMatchStore.getState().paused).toBe(false);
      expect(document.activeElement).toBe(document.body);

      // Subsequent Space / Enter / letter keys must NOT trigger synthetic button clicks
      await userEvent.keyboard(' shark');
      expect(pauseRequests).toHaveLength(4);

      // Even if focus is explicitly forced onto hudBtn, Space/Enter keydown blurs without double-clicking
      hudBtn.focus();
      fireEvent.keyDown(hudBtn, { key: ' ', code: 'Space' });
      fireEvent.keyUp(hudBtn, { key: ' ', code: 'Space' });
      expect(document.activeElement).not.toBe(hudBtn);
      expect(pauseRequests).toHaveLength(4);
    } finally {
      eventBus.off('match:pauseRequested', onPauseRequested);
    }
  });
});
