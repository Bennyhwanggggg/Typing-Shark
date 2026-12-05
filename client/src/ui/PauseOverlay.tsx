import { PAUSE_SHORTCUT_KEY, PauseButton } from './PauseButton';
import { useMatchStore } from '../state/matchStore';

/**
 * Underwater translucent pause modal overlay.
 * Reads `paused` from the Zustand store; renders only when true.
 */
export function PauseOverlay() {
  const paused = useMatchStore((s) => s.paused);

  if (!paused) return null;

  return (
    <div
      className="pause-overlay"
      data-testid="pause-overlay"
      role="region"
      aria-label="Game pause menu"
    >
      <div className="pause-overlay__card">
        <p className="pause-overlay__title">
          Paused — press{' '}
          <kbd
            className="pause-kbd pause-kbd--inline"
            data-testid="pause-overlay-hint-kbd"
          >
            {PAUSE_SHORTCUT_KEY}
          </kbd>{' '}
          to resume
        </p>
        <p className="pause-overlay__hint">
          All sea creatures, timers, and laser charge are safely frozen.
        </p>
        <PauseButton variant="overlay" />
      </div>
    </div>
  );
}
