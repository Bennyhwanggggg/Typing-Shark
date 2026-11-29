import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HUD } from './HUD';
import { AUDIO_STORAGE_KEY, DEFAULT_MASTER_VOLUME, useAudioStore } from '../state/audioStore';
import { useMatchStore } from '../state/matchStore';

describe('<HUD /> sound toggle & focus safety', () => {
  beforeEach(() => {
    window.localStorage.removeItem(AUDIO_STORAGE_KEY);
    useAudioStore.setState({ muted: false, masterVolume: DEFAULT_MASTER_VOLUME });
    useMatchStore.getState().reset();
  });

  afterEach(() => {
    cleanup();
  });

  it('toggles Sound On / Muted, persists to localStorage, and never retains keyboard focus for Space', async () => {
    render(<HUD onQuit={vi.fn()} fishProcessed={3} fishQuota={12} />);

    const muteBtn = screen.getByTestId('hud-mute-toggle');
    expect(muteBtn).toHaveTextContent('🔊 Sound On');
    expect(muteBtn).toHaveAttribute('tabindex', '-1');

    // Prevent mouseDown focus & blur on click
    const mouseDownEvent = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    const prevented = !muteBtn.dispatchEvent(mouseDownEvent);
    expect(prevented).toBe(true);

    await userEvent.click(muteBtn);
    expect(muteBtn).toHaveTextContent('🔇 Muted');
    expect(useAudioStore.getState().muted).toBe(true);
    expect(JSON.parse(window.localStorage.getItem(AUDIO_STORAGE_KEY) ?? '{}').muted).toBe(true);
    expect(document.activeElement).not.toBe(muteBtn);

    // Pressing Space after clicking HUD Mute must NOT re-toggle the button
    await userEvent.keyboard(' ');
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    expect(useAudioStore.getState().muted).toBe(true);
    expect(muteBtn).toHaveTextContent('🔇 Muted');
  });
});
