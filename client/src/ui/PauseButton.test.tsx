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

  it('prevents mousedown/programmatic focus, toggles cleanly via click or Enter, and never swallows Space zapper', async () => {
    const pauseRequests: number[] = [];
    const zapperRequests: number[] = [];
    const onPauseRequested = () => {
      pauseRequests.push(pauseRequests.length + 1);
      const next = !useMatchStore.getState().paused;
      useMatchStore.getState().setPaused(next);
    };
    const onZapperRequested = () => {
      zapperRequests.push(zapperRequests.length + 1);
    };
    eventBus.on('match:pauseRequested', onPauseRequested);
    eventBus.on('match:zapperRequested', onZapperRequested);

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

      // Programmatic .focus() immediately blurs via onFocus so activeElement stays off button
      hudBtn.focus();
      expect(document.activeElement).not.toBe(hudBtn);

      // Direct synthetic keydown on hudBtn forwards Enter -> pauseRequested once (ignoring repeat)
      fireEvent.keyDown(hudBtn, { key: 'Enter', code: 'Enter' });
      fireEvent.keyDown(hudBtn, { key: 'Enter', code: 'Enter', repeat: true });
      expect(pauseRequests).toHaveLength(5);
      expect(useMatchStore.getState().paused).toBe(true);

      // While paused, Space keydown on hudBtn does NOT fire zapper or unpause
      fireEvent.keyDown(hudBtn, { key: ' ', code: 'Space' });
      expect(zapperRequests).toHaveLength(0);
      expect(useMatchStore.getState().paused).toBe(true);

      // Enter keydown on hudBtn resumes cleanly; Space keydown while unpaused forwards zapperRequested once
      fireEvent.keyDown(hudBtn, { key: 'Enter', code: 'Enter' });
      expect(pauseRequests).toHaveLength(6);
      expect(useMatchStore.getState().paused).toBe(false);

      fireEvent.keyDown(hudBtn, { key: ' ', code: 'Space' });
      fireEvent.keyDown(hudBtn, { key: ' ', code: 'Space', repeat: true });
      fireEvent.keyUp(hudBtn, { key: ' ', code: 'Space' });
      expect(zapperRequests).toHaveLength(1);
      expect(pauseRequests).toHaveLength(6);
    } finally {
      eventBus.off('match:pauseRequested', onPauseRequested);
      eventBus.off('match:zapperRequested', onZapperRequested);
    }
  });
});
