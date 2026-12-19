import { PAUSE_SHORTCUT_KEY, PauseButton } from './PauseButton';
import { useMatchStore } from '../state/matchStore';
import { useSettingsStore } from '../state/settingsStore';

/**
 * Underwater translucent pause modal overlay.
 * Reads `paused` from the Zustand store; renders only when true.
 */
export function PauseOverlay() {
  const paused = useMatchStore((s) => s.paused);
  const keyboardAssist = useSettingsStore((s) => s.keyboardAssist);
  const toggleKeyboardAssist = useSettingsStore((s) => s.toggleKeyboardAssist);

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
        <div className="pause-overlay__actions">
          <PauseButton variant="overlay" />
          <button
            type="button"
            className={`assist-toggle-btn pause-assist-btn${keyboardAssist ? ' is-active' : ''}`}
            data-testid="pause-keyboard-assist-toggle"
            aria-label={
              keyboardAssist
                ? 'Disable Keyboard Assist Mode'
                : 'Enable Keyboard Assist Mode'
            }
            aria-pressed={keyboardAssist}
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.currentTarget.blur();
              toggleKeyboardAssist();
            }}
          >
            ⌨ Keyboard Assist: {keyboardAssist ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>
    </div>
  );
}
