import { eventBus } from '../game/eventBus';
import { useMatchStore } from '../state/matchStore';

export function PauseButton() {
  const paused = useMatchStore((s) => s.paused);
  return (
    <button
      type="button"
      className="hud-quit"
      aria-label={paused ? 'Resume game' : 'Pause game'}
      aria-keyshortcuts="Enter"
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        e.currentTarget.blur();
        eventBus.emit('match:pauseRequested', undefined);
      }}
    >
      {paused ? '▶ Resume' : 'Ⅱ Pause'}
    </button>
  );
}
