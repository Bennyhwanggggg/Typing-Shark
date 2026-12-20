import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { KeyboardAssistDock } from './KeyboardAssistDock';
import { HUD } from '../HUD';
import { PauseOverlay } from '../PauseOverlay';
import { useKeyboardAssistStore } from '../../state/keyboardAssistStore';
import { useMatchStore } from '../../state/matchStore';
import {
  SETTINGS_STORAGE_KEY,
  useSettingsStore,
} from '../../state/settingsStore';

describe('<KeyboardAssistDock /> — QWERTY keys, SVG hand guides, live highlights & toggles', () => {
  beforeEach(() => {
    window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
    useSettingsStore.setState({ keyboardAssist: true });
    useKeyboardAssistStore.getState().reset();
    useMatchStore.getState().reset();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
  });

  it('renders 5 QWERTY rows, F/J homing markers, and a single translucent hand overlay SVG with 10 addressable fingers', () => {
    render(<KeyboardAssistDock />);

    expect(screen.getByTestId('keyboard-assist-dock')).toBeInTheDocument();
    expect(screen.getByTestId('ka-keyboard-stage')).toBeInTheDocument();
    expect(screen.getByTestId('ka-keyboard')).toBeInTheDocument();
    expect(screen.getByTestId('ka-hand-overlay')).toBeInTheDocument();
    expect(screen.getByTestId('ka-row-0')).toBeInTheDocument();
    expect(screen.getByTestId('ka-row-1')).toBeInTheDocument();
    expect(screen.getByTestId('ka-row-2')).toBeInTheDocument();
    expect(screen.getByTestId('ka-row-3')).toBeInTheDocument();
    expect(screen.getByTestId('ka-row-4')).toBeInTheDocument();

    expect(screen.getByTestId('ka-home-marker-f')).toBeInTheDocument();
    expect(screen.getByTestId('ka-home-marker-j')).toBeInTheDocument();

    expect(screen.getByTestId('hand-left')).toBeInTheDocument();
    expect(screen.getByTestId('hand-right')).toBeInTheDocument();
    expect(screen.getByTestId('finger-left-pinky')).toHaveAttribute('data-target-key', 'a');
    expect(screen.getByTestId('finger-left-index')).toHaveAttribute('data-target-key', 'f');
    expect(screen.getByTestId('finger-left-thumb')).toHaveAttribute('data-target-key', 'space');
    expect(screen.getByTestId('finger-right-thumb')).toHaveAttribute('data-target-key', 'space');
    expect(screen.getByTestId('finger-right-index')).toHaveAttribute('data-target-key', 'j');
    expect(screen.getByTestId('finger-right-pinky')).toHaveAttribute('data-target-key', 'semicolon');
    expect(screen.getByTestId('fingertip-left-index')).toBeInTheDocument();
    expect(screen.getByTestId('fingertip-right-index')).toBeInTheDocument();
  });

  it('highlights the next expected key and reaches its assigned finger, plus live correct vs wrong presses', () => {
    useKeyboardAssistStore.getState().setCue({
      targetWord: 'shark',
      typedPrefix: 'sh',
      nextKey: 'a',
      mode: 'locked',
    });

    render(<KeyboardAssistDock />);

    expect(screen.getByTestId('ka-target-word')).toHaveTextContent('Target: shark');
    expect(screen.getByTestId('ka-key-a')).toHaveAttribute('data-key-state', 'expected');
    expect(screen.getByTestId('finger-left-pinky')).toHaveAttribute(
      'data-finger-state',
      'expected',
    );
    expect(screen.getByTestId('finger-left-pinky')).toHaveAttribute('data-target-key', 'a');
    expect(screen.getByTestId('ka-finger-prompt')).toHaveTextContent('Next: A · Left Pinky');

    // Wrong physical key press ('k' -> right-middle)
    act(() => {
      fireEvent.keyDown(window, { key: 'k', code: 'KeyK' });
      useKeyboardAssistStore.getState().setFeedback({
        keyId: 'k',
        outcome: 'wrong',
        timestamp: Date.now(),
      });
    });

    expect(screen.getByTestId('ka-key-k')).toHaveAttribute('data-key-state', 'pressed-wrong');
    expect(screen.getByTestId('finger-right-middle')).toHaveAttribute(
      'data-finger-state',
      'pressed-wrong',
    );
    expect(screen.getByTestId('finger-right-middle')).toHaveAttribute('data-target-key', 'k');
    // Expected key 'a' remains clearly highlighted
    expect(screen.getByTestId('ka-key-a')).toHaveAttribute('data-key-state', 'expected');

    act(() => {
      fireEvent.keyUp(window, { key: 'k', code: 'KeyK' });
    });

    // Correct physical key press ('a' -> left-pinky) advances cue to 'r' (left-index reaches off home row)
    act(() => {
      fireEvent.keyDown(window, { key: 'a', code: 'KeyA' });
      useKeyboardAssistStore.getState().setFeedback({
        keyId: 'a',
        outcome: 'correct',
        timestamp: Date.now() + 1,
      });
      useKeyboardAssistStore.getState().setCue({
        targetWord: 'shark',
        typedPrefix: 'sha',
        nextKey: 'r',
        mode: 'locked',
      });
    });

    expect(screen.getByTestId('ka-key-a')).toHaveAttribute(
      'data-key-state',
      'pressed-correct',
    );
    expect(screen.getByTestId('finger-left-pinky')).toHaveAttribute(
      'data-finger-state',
      'pressed-correct',
    );
    expect(screen.getByTestId('ka-key-r')).toHaveAttribute('data-key-state', 'expected');
    expect(screen.getByTestId('finger-left-index')).toHaveAttribute(
      'data-finger-state',
      'expected',
    );
    expect(screen.getByTestId('finger-left-index')).toHaveAttribute('data-target-key', 'r');
    expect(screen.getByTestId('finger-left-index')).toHaveAttribute('data-reaching', 'true');
  });

  it('toggles cleanly from Dock Hide, HUD button, and PauseOverlay without retaining keyboard focus', async () => {
    render(
      <>
        <HUD onQuit={vi.fn()} />
        <PauseOverlay />
        <KeyboardAssistDock />
      </>,
    );

    const hideBtn = screen.getByTestId('ka-dock-hide-btn');
    await userEvent.click(hideBtn);
    expect(useSettingsStore.getState().keyboardAssist).toBe(false);
    expect(document.activeElement).not.toBe(hideBtn);

    const hudBtn = screen.getByTestId('hud-keyboard-assist-toggle');
    expect(hudBtn).toHaveAttribute('tabindex', '-1');
    expect(hudBtn).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(hudBtn);
    expect(useSettingsStore.getState().keyboardAssist).toBe(true);
    expect(hudBtn).toHaveAttribute('aria-pressed', 'true');
    expect(document.activeElement).not.toBe(hudBtn);

    act(() => {
      useMatchStore.getState().setPaused(true);
    });
    const pauseToggle = screen.getByTestId('pause-keyboard-assist-toggle');
    expect(pauseToggle).toHaveTextContent('Keyboard Assist: ON');
    await userEvent.click(pauseToggle);
    expect(useSettingsStore.getState().keyboardAssist).toBe(false);
    expect(pauseToggle).toHaveTextContent('Keyboard Assist: OFF');
    expect(document.activeElement).not.toBe(pauseToggle);
  });
});
