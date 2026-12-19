import { eventBus } from '../game/eventBus';
import { PauseButton } from './PauseButton';
import { formatClearTime } from '../catalog/starTargets';
import { useMatchStore } from '../state/matchStore';
import { useRunStore } from '../state/runStore';
import { useAudioStore } from '../state/audioStore';
import { useSettingsStore } from '../state/settingsStore';

interface HUDProps {
  onQuit: () => void;
  fishProcessed?: number;
  fishQuota?: number;
  isBoss?: boolean;
}

export function HUD({
  onQuit,
  fishProcessed,
  fishQuota = 0,
  isBoss = false,
}: HUDProps) {
  const score = useMatchStore((s) => s.score);
  const clearTimeSec = useMatchStore((s) => s.clearTimeSec);
  const accuracy = useMatchStore((s) => s.accuracy);
  const lives = useMatchStore((s) => s.lives);
  const combo = useMatchStore((s) => s.combo);
  const multiplier = useMatchStore((s) => s.multiplier);
  const paused = useMatchStore((s) => s.paused);
  const zapperPct = useMatchStore((s) => s.zapperPct);
  const storeFishProcessed = useMatchStore((s) => s.fishProcessed);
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
  const keyboardAssist = useSettingsStore((s) => s.keyboardAssist);
  const toggleKeyboardAssist = useSettingsStore((s) => s.toggleKeyboardAssist);

  const handleQuit = () => {
    resetMatch();
    onQuit();
  };

  const hearts = '❤'.repeat(Math.max(0, lives));
  const runTotal = runScore + score;
  const clampedZapper = Math.max(0, Math.min(100, zapperPct));
  const zapperReady = clampedZapper >= 100;
  const fallbackProcessed = fishProcessed ?? storeFishProcessed;
  const effectiveTotal = totalThreats > 0 ? totalThreats : fishQuota;
  const effectiveCleared = totalThreats > 0 ? threatsCleared : fallbackProcessed;

  return (
    <div
      className={`hud${paused ? ' hud--paused' : ''}${isBoss ? ' hud--boss' : ''}`}
      role="region"
      aria-label="Gameplay HUD"
    >
      <span className="hud-pill">
        <span className="hud-label">Run Score:</span>{' '}
        <strong className="hud-value">{runTotal}</strong>
      </span>

      <span className="hud-pill">
        <span className="hud-label">Level:</span>{' '}
        <strong className="hud-value">{levelIndex}/30</strong>
      </span>

      {effectiveTotal > 0 && (
        <>
          <span
            className={`hud-pill hud-wave${descending ? ' is-descending' : ''}`}
            data-testid="hud-wave"
          >
            <span className="hud-label">Wave</span>{' '}
            <strong className="hud-value">
              {waveIndex}/{totalWaves}
            </strong>
            {descending ? ' ⏬' : ''}
          </span>

          <span className="hud-pill hud-depth" data-testid="hud-depth">
            <span className="hud-label">Depth:</span>{' '}
            <strong className="hud-value">{depthMeters}m</strong>
          </span>

          <span className="hud-pill hud-cleared" data-testid="hud-cleared">
            <span className="hud-label">Cleared:</span>{' '}
            <strong className="hud-value">
              {effectiveCleared}/{effectiveTotal}
            </strong>
          </span>
        </>
      )}

      <span className="hud-pill hud-time" data-testid="hud-time">
        <span className="hud-label">Time:</span>{' '}
        <strong className="hud-value">{formatClearTime(clearTimeSec)}</strong>
      </span>

      <span className="hud-pill" data-testid="hud-accuracy">
        <span className="hud-label">Acc:</span>{' '}
        <strong className="hud-value">{(accuracy * 100).toFixed(1)}%</strong>
      </span>

      <span className="hud-pill hud-lives" aria-label={`Lives: ${Math.max(0, lives)}`}>
        {hearts || '💀'}
      </span>

      {!isBoss && (
        <span
          className={`hud-pill hud-zapper${zapperReady ? ' hud-zapper-ready' : ''}`}
          title={zapperReady ? 'Fire laser: Space or click' : 'Type creature words to charge the laser'}
          onClick={() => {
            if (zapperReady && !paused) eventBus.emit('match:zapperRequested', undefined);
          }}
        >
          <button
            type="button"
            className="hud-zapper-fire"
            aria-label={zapperReady ? 'Fire laser (Space)' : `Laser charging: ${Math.round(clampedZapper)}%`}
            aria-disabled={!zapperReady || paused}
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => e.currentTarget.blur()}
          >
            <span className="hud-zapper-icon" aria-hidden="true">⚡</span>
          </button>
          <span
            className="hud-zapper-track"
            role="progressbar"
            aria-label="Shark Zapper charge"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(clampedZapper)}
          >
            <span
              className="hud-zapper-bar"
              style={{ width: `${clampedZapper}%` }}
            />
          </span>
          <strong className="hud-zapper-pct">
            {zapperReady ? 'READY!' : `${Math.round(clampedZapper)}%`}
          </strong>
        </span>
      )}

      {multiplier > 1 && (
        <span className="hud-pill hud-combo">
          x{multiplier} ({combo} kills)
        </span>
      )}

      <div className="hud-actions">
        <button
          type="button"
          className={`assist-toggle-btn hud-assist-btn${keyboardAssist ? ' is-active' : ''}`}
          data-testid="hud-keyboard-assist-toggle"
          aria-label={
            keyboardAssist
              ? 'Disable Keyboard Assist Mode'
              : 'Enable Keyboard Assist Mode'
          }
          aria-pressed={keyboardAssist}
          title={
            keyboardAssist
              ? 'Keyboard Assist Mode: ON (click to hide)'
              : 'Keyboard Assist Mode: OFF (click to show)'
          }
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.currentTarget.blur();
            toggleKeyboardAssist();
          }}
        >
          ⌨ {keyboardAssist ? 'Keys On' : 'Keys'}
        </button>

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

        <PauseButton />

        <button
          type="button"
          className="hud-quit"
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleQuit}
        >
          Quit to menu
        </button>
      </div>
    </div>
  );
}
