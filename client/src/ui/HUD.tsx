import { useMatchStore } from '../state/matchStore';
import { useRunStore } from '../state/runStore';
import { useAudioStore } from '../state/audioStore';

interface HUDProps {
  onQuit: () => void;
  fishProcessed?: number;
  fishQuota?: number;
}

export function HUD({ onQuit, fishProcessed = 0, fishQuota = 0 }: HUDProps) {
  const score = useMatchStore((s) => s.score);
  const wpm = useMatchStore((s) => s.wpm);
  const accuracy = useMatchStore((s) => s.accuracy);
  const lives = useMatchStore((s) => s.lives);
  const combo = useMatchStore((s) => s.combo);
  const multiplier = useMatchStore((s) => s.multiplier);
  const zapperPct = useMatchStore((s) => s.zapperPct);
  const waveIndex = useMatchStore((s) => s.waveIndex);
  const totalWaves = useMatchStore((s) => s.totalWaves);
  const depthMeters = useMatchStore((s) => s.depthMeters);
  const threatsCleared = useMatchStore((s) => s.threatsCleared);
  const totalThreats = useMatchStore((s) => s.totalThreats);
  const descending = useMatchStore((s) => s.descending);
  const resetMatch = useMatchStore((s) => s.reset);

  const runScore = useRunStore((s) => s.score);
  const levelIndex = useRunStore((s) => s.levelIndex);
  const muted = useAudioStore((s) => s.muted);
  const toggleMute = useAudioStore((s) => s.toggleMute);

  const handleQuit = () => {
    resetMatch();
    onQuit();
  };

  const hearts = '❤'.repeat(Math.max(0, lives));
  const runTotal = runScore + score;
  const effectiveTotal = totalThreats > 0 ? totalThreats : fishQuota;
  const effectiveCleared = totalThreats > 0 ? threatsCleared : fishProcessed;

  return (
    <div className="hud">
      <span>Run Score: {runTotal}</span>
      <span>Level: {levelIndex}/30</span>
      {effectiveTotal > 0 && (
        <>
          <span
            data-testid="hud-wave"
            style={{ color: descending ? '#7ef9ff' : '#a5f3fc', fontWeight: 600 }}
          >
            Wave {waveIndex}/{totalWaves}
            {descending ? ' ⏬' : ''}
          </span>
          <span data-testid="hud-depth" style={{ color: '#93c5fd' }}>
            Depth: {depthMeters}m
          </span>
          <span data-testid="hud-cleared" style={{ color: '#fde68a', fontWeight: 600 }}>
            Cleared: {effectiveCleared}/{effectiveTotal}
          </span>
        </>
      )}
      <span>WPM: {wpm.toFixed(1)}</span>
      <span>Acc: {(accuracy * 100).toFixed(1)}%</span>
      <span className="hud-lives">{hearts || '💀'}</span>

      {/* Zapper bar */}
      <span className="hud-zapper">
        ⚡
        <span
          className="hud-zapper-bar"
          style={{
            width: `${zapperPct}px`,
            display: 'inline-block',
            height: '8px',
            background: zapperPct >= 100 ? '#ffe060' : '#4090e0',
            verticalAlign: 'middle',
            borderRadius: '4px',
            marginLeft: '4px',
          }}
        />
        <span style={{ marginLeft: '4px' }}>{Math.round(zapperPct)}%</span>
      </span>

      {/* Combo badge — only shown when multiplier > 1 */}
      {multiplier > 1 && (
        <span className="hud-combo">x{multiplier} ({combo} kills)</span>
      )}

      <button
        type="button"
        className={`audio-toggle-btn hud-audio-btn${muted ? ' is-muted' : ''}`}
        data-testid="hud-mute-toggle"
        aria-label={muted ? 'Unmute game audio' : 'Mute game audio'}
        aria-pressed={muted}
        tabIndex={-1}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.currentTarget.blur();
          toggleMute();
        }}
      >
        {muted ? '🔇 Muted' : '🔊 Sound On'}
      </button>

      <button
        type="button"
        tabIndex={-1}
        onMouseDown={(e) => e.preventDefault()}
        onClick={handleQuit}
      >
        Quit to menu
      </button>
    </div>
  );
}
