import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { HUD } from './HUD';
import { useMatchStore } from '../state/matchStore';
import { useRunStore } from '../state/runStore';

describe('<HUD /> enlarged legibility, wave telemetry, Clear Time & Shark Zapper progress meter', () => {
  beforeEach(() => {
    useRunStore.getState().startRun();
    useMatchStore.getState().reset();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders crisp pill badges for Wave/Depth/Cleared, Time, Acc, Shark Zapper READY!, and zero WPM', () => {
    useMatchStore.setState({
      score: 420,
      clearTimeSec: 18.4,
      accuracy: 0.975,
      lives: 3,
      combo: 12,
      multiplier: 3,
      zapperPct: 100,
      fishProcessed: 7,
      waveIndex: 2,
      totalWaves: 4,
      depthMeters: 35,
      threatsCleared: 7,
      totalThreats: 18,
      descending: false,
    });

    render(<HUD onQuit={vi.fn()} fishQuota={15} />);

    const region = screen.getByRole('region', { name: /gameplay hud/i });
    expect(region).toHaveTextContent(/Run Score:\s*420/);
    expect(region).toHaveTextContent(/Level:\s*1\/30/);
    expect(screen.getByTestId('hud-wave')).toHaveTextContent('Wave 2/4');
    expect(screen.getByTestId('hud-depth')).toHaveTextContent('Depth: 35m');
    expect(screen.getByTestId('hud-cleared')).toHaveTextContent('Cleared: 7/18');
    expect(screen.getByTestId('hud-time')).toHaveTextContent('Time: 0:18.4');
    expect(region).toHaveTextContent(/Acc:\s*97\.5%/);
    expect(region).toHaveTextContent(/READY!/);
    expect(region).toHaveTextContent(/x3 \(12 kills\)/);
    expect(region.textContent).not.toMatch(/\bwpm\b/i);

    const progress = screen.getByRole('progressbar', { name: /shark zapper charge/i });
    expect(progress).toHaveAttribute('aria-valuenow', '100');
  });
});
