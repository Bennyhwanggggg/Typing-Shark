import { PauseButton } from './PauseButton';
import { useMatchStore } from '../state/matchStore';

/**
 * Translucent pause overlay.
 * Reads `paused` from the Zustand store; renders only when true.
 */
export function PauseOverlay() {
  const paused = useMatchStore((s) => s.paused);

  if (!paused) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: '1.5rem',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0, 0, 0, 0.55)',
        zIndex: 50,
        pointerEvents: 'none',
      }}
    >
      <p
        style={{
          color: '#ffffff',
          fontSize: '2rem',
          fontFamily: 'monospace',
          textShadow: '0 2px 8px rgba(0,0,0,0.8)',
          margin: 0,
        }}
      >
        Paused — press Enter to resume
      </p>
      <PauseButton />
    </div>
  );
}
