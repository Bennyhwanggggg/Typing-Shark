import { eventBus } from '../game/eventBus';
import { useMatchStore } from '../state/matchStore';

/** Single source of truth for the wired gameplay pause/resume keyboard shortcut. */
export const PAUSE_SHORTCUT_KEY = 'Enter' as const;

export interface PauseButtonProps {
  variant?: 'hud' | 'overlay';
}

export function PauseButton({ variant = 'hud' }: PauseButtonProps) {
  const paused = useMatchStore((s) => s.paused);
  const actionLabel = paused ? 'Resume game' : 'Pause game';
  const tooltip = `${actionLabel} (${PAUSE_SHORTCUT_KEY})`;
  const isOverlay = variant === 'overlay';

  return (
    <button
      type="button"
      className={
        isOverlay
          ? 'pause-overlay-btn'
          : `hud-pause-btn${paused ? ' is-paused' : ''}`
      }
      data-testid={isOverlay ? 'pause-overlay-resume-btn' : 'hud-pause-btn'}
      aria-label={actionLabel}
      aria-keyshortcuts={PAUSE_SHORTCUT_KEY}
      title={tooltip}
      tabIndex={-1}
      onMouseDown={(e) => e.preventDefault()}
      onFocus={(e) => {
        e.currentTarget.blur();
      }}
      onKeyDown={(e) => {
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
          if (!e.repeat) {
            eventBus.emit('match:pauseRequested', undefined);
          }
        } else if (e.key === ' ') {
          e.preventDefault();
          e.currentTarget.blur();
          if (!e.repeat && !paused) {
            eventBus.emit('match:zapperRequested', undefined);
          }
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
        }
      }}
      onClick={(e) => {
        e.stopPropagation();
        e.currentTarget.blur();
        if (
          typeof document !== 'undefined' &&
          document.activeElement instanceof HTMLElement &&
          document.activeElement !== document.body
        ) {
          document.activeElement.blur();
        }
        eventBus.emit('match:pauseRequested', undefined);
      }}
    >
      <span className="pause-btn__icon" aria-hidden="true">
        {paused ? (
          <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
            <polygon points="2,1 9,5 2,9" />
          </svg>
        ) : (
          <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
            <rect x="1.5" y="1" width="2.5" height="8" rx="0.8" />
            <rect x="6" y="1" width="2.5" height="8" rx="0.8" />
          </svg>
        )}
      </span>
      <span className="pause-btn__label">{paused ? 'Resume' : 'Pause'}</span>{' '}
      <kbd
        className={`pause-kbd${isOverlay ? ' pause-kbd--overlay' : ''}`}
        data-testid={
          isOverlay ? 'pause-overlay-shortcut-kbd' : 'hud-pause-shortcut-kbd'
        }
      >
        {PAUSE_SHORTCUT_KEY}
      </kbd>
    </button>
  );
}
