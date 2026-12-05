import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HUD } from './HUD';
import { AUDIO_STORAGE_KEY, DEFAULT_MASTER_VOLUME, useAudioStore } from '../state/audioStore';
import { useMatchStore } from '../state/matchStore';

describe('<HUD /> sound toggle, focus safety & live wave/depth/cleared telemetry', () => {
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

  it('subscribes directly to matchStore for Wave X/4, Depth (m), Cleared/Total, and Diver Descent indicator', () => {
    useMatchStore.getState().setWaveInfo({
      waveIndex: 3,
      totalWaves: 4,
      waveLabel: 'Diver Descent',
      depthMeters: 64,
      zoneName: 'Kelp Forest',
      threatsCleared: 18,
      totalThreats: 31,
      descending: true,
    });

    render(<HUD onQuit={vi.fn()} />);

    expect(screen.getByTestId('hud-wave')).toHaveTextContent('Wave 3/4 ⏬');
    expect(screen.getByTestId('hud-depth')).toHaveTextContent('Depth: 64m');
    expect(screen.getByTestId('hud-cleared')).toHaveTextContent('Cleared: 18/31');

    // HUD exposes the Pause button + Enter shortcut badge and elevates z-index class when paused
    const pauseBtn = screen.getByTestId('hud-pause-btn');
    expect(pauseBtn).toHaveAttribute('aria-label', 'Pause game');
    expect(pauseBtn).toHaveAttribute('title', 'Pause game (Enter)');
    expect(screen.getByTestId('hud-pause-shortcut-kbd')).toHaveTextContent('Enter');

    const hudRegion = screen.getByRole('region', { name: /gameplay hud/i });
    expect(hudRegion).not.toHaveClass('hud--paused');
    act(() => {
      useMatchStore.getState().setPaused(true);
    });
    expect(hudRegion).toHaveClass('hud--paused');
    expect(screen.getByTestId('hud-pause-btn')).toHaveTextContent('Resume Enter');

    // Boss mode hides the unused Shark Zapper meter so Boss HUD stays single-row at 1024px
    cleanup();
    render(<HUD onQuit={vi.fn()} isBoss />);
    expect(
      screen.queryByRole('progressbar', { name: /shark zapper charge/i }),
    ).not.toBeInTheDocument();
  });
});
