import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';

// Mock Phaser at the package level so jsdom doesn't choke on its top-level
// device detection (canvas/WebGL APIs not implemented under jsdom).
vi.mock('phaser', () => ({
  default: {
    AUTO: 0,
    Game: class {
      destroy() {}
      scene = { start: () => {} };
    },
    Scene: class {},
    GameObjects: { Container: class {} },
  },
}));

// Mock the PhaserGame component so the playing screen doesn't try to
// instantiate a real Phaser.Game inside jsdom.
vi.mock('./game/PhaserGame', () => ({
  PhaserGame: () => null,
}));

afterEach(() => {
  cleanup();
});

describe('<App /> smoke render', () => {
  beforeEach(() => {
    // Default to the supported-device branch.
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

  it('renders the menu with the "Play Adventure Level 1" button', async () => {
    const { App } = await import('./App');
    render(<App />);
    expect(
      screen.getByRole('button', { name: /play adventure level 1/i })
    ).toBeInTheDocument();
  });

  it('renders the "Ping server" button on the menu', async () => {
    const { App } = await import('./App');
    render(<App />);
    expect(
      screen.getByRole('button', { name: /ping server/i })
    ).toBeInTheDocument();
  });

  it('shows the unsupported-device overlay on coarse-pointer devices', async () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: true,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });
    const { App } = await import('./App');
    render(<App />);
    expect(
      screen.getByText(/requires a pc or laptop/i)
    ).toBeInTheDocument();
  });
});
