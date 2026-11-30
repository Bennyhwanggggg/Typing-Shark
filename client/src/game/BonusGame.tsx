import { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import type { BonusStageSummary } from '../types/dto';
import { BonusScene } from './scenes/BonusScene';
import {
  BONUS_CLAM_COUNT,
  BONUS_DEFAULT_DURATION_SEC,
} from './systems/ClamBonus';
import { eventBus } from './eventBus';
import { useMatchStore } from '../state/matchStore';
import { useRunStore } from '../state/runStore';
import { useAudioStore } from '../state/audioStore';
import { getZoneProfileForLevel } from '../catalog/waveScripts';

export interface BonusGameProps {
  zoneNumber: number;
  runNonce?: number;
  seed?: number;
  onQuit: () => void;
  onEnd: (summary: BonusStageSummary) => void;
}

function buildInitialSummary(zoneNumber: number): BonusStageSummary {
  const clampedZone = Math.min(6, Math.max(1, Math.round(zoneNumber || 1))) as
    | 1
    | 2
    | 3
    | 4
    | 5
    | 6;
  const zoneName = getZoneProfileForLevel((clampedZone - 1) * 5 + 1).zoneName;
  return {
    zoneNumber: clampedZone,
    zoneName,
    totalClams: BONUS_CLAM_COUNT,
    clamsOpened: 0,
    totalPearls: 6,
    pearlsFound: 0,
    shellPoints: 0,
    pearlBonusPoints: 0,
    totalBonusPoints: 0,
    durationSec: BONUS_DEFAULT_DURATION_SEC,
    remainingSec: BONUS_DEFAULT_DURATION_SEC,
    endReason: 'in_progress',
  };
}

export function BonusGame({
  zoneNumber,
  runNonce = 0,
  seed,
  onQuit,
  onEnd,
}: BonusGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;

  const [telemetry, setTelemetry] = useState<BonusStageSummary>(() =>
    buildInitialSummary(zoneNumber),
  );

  const setPaused = useMatchStore((s) => s.setPaused);
  const resetMatch = useMatchStore((s) => s.reset);
  const runScore = useRunStore((s) => s.score);
  const prevZoneBest =
    useRunStore((s) => s.bonusBestScores?.[telemetry.zoneNumber]) ?? 0;
  const muted = useAudioStore((s) => s.muted);
  const toggleMute = useAudioStore((s) => s.toggleMute);

  useEffect(() => {
    setTelemetry(buildInitialSummary(zoneNumber));
  }, [zoneNumber, runNonce]);

  useEffect(() => {
    if (!containerRef.current || gameRef.current) return;

    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      width: window.innerWidth,
      height: window.innerHeight,
      backgroundColor: '#063354',
      parent: containerRef.current,
      scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [BonusScene],
    };

    const game = new Phaser.Game(config);
    gameRef.current = game;
    if (import.meta.env.DEV && typeof window !== 'undefined') {
      (window as unknown as { __phaserGame?: Phaser.Game }).__phaserGame = game;
    }

    // R2 guard: wait for READY, stop any auto-started BonusScene, then start cleanly with payload
    game.events.once(Phaser.Core.Events.READY, () => {
      if (gameRef.current !== game) return;
      if (import.meta.env.DEV && typeof window !== 'undefined') {
        (window as unknown as { __phaserGame?: Phaser.Game }).__phaserGame = game;
      }
      if (game.scene.isActive('BonusScene')) {
        game.scene.stop('BonusScene');
      }
      game.scene.start('BonusScene', { zoneNumber, seed });
    });

    const onStateChanged = (next: BonusStageSummary) => {
      setTelemetry(next);
    };
    const onPaused = (p: { paused: boolean }) => {
      setPaused(p.paused);
    };
    const onBonusEnded = (finalSummary: BonusStageSummary) => {
      setTelemetry(finalSummary);
      onEndRef.current(finalSummary);
    };

    eventBus.on('bonus:stateChanged', onStateChanged);
    eventBus.on('match:paused', onPaused);
    eventBus.on('bonus:ended', onBonusEnded);

    return () => {
      eventBus.off('bonus:stateChanged', onStateChanged);
      eventBus.off('match:paused', onPaused);
      eventBus.off('bonus:ended', onBonusEnded);
      const dyingGame = gameRef.current;
      gameRef.current = null;
      if (dyingGame) {
        const gl = (dyingGame.renderer as { gl?: WebGLRenderingContext | null } | undefined)?.gl;
        if (dyingGame.events?.once && Phaser.Core?.Events?.DESTROY) {
          dyingGame.events.once(Phaser.Core.Events.DESTROY, () => {
            try {
              gl?.getExtension('WEBGL_lose_context')?.loseContext();
            } catch {
              // ignore
            }
          });
        }
        dyingGame.destroy(true);
      }
    };
  }, [zoneNumber, runNonce, seed, setPaused]);

  const handleQuit = () => {
    resetMatch();
    onQuit();
  };

  const liveRunTotal =
    runScore + Math.max(0, telemetry.totalBonusPoints - prevZoneBest);
  const timerUrgent = telemetry.remainingSec <= 5;

  return (
    <div style={{ position: 'relative' }}>
      <div
        className="hud"
        role="region"
        aria-label="Bonus Stage HUD"
        data-testid="bonus-hud"
      >
        <span className="hud-pill" data-testid="hud-bonus-run-score">
          <span className="hud-label">Run Score:</span>{' '}
          <strong className="hud-value">{liveRunTotal}</strong>
        </span>

        <span
          className="hud-pill"
          style={{ borderColor: 'rgba(253, 224, 71, 0.45)' }}
        >
          <span className="hud-label">🦪 Bonus:</span>{' '}
          <strong className="hud-value" style={{ color: '#fef08a' }}>
            Zone {telemetry.zoneNumber}
          </strong>
        </span>

        <span
          className="hud-pill hud-cleared"
          data-testid="hud-bonus-opened"
        >
          <span className="hud-label">Opened:</span>{' '}
          <strong className="hud-value">
            {telemetry.clamsOpened} / {telemetry.totalClams}
          </strong>
        </span>

        <span
          className="hud-pill"
          data-testid="hud-bonus-pearls"
          style={{ borderColor: 'rgba(244, 114, 182, 0.48)' }}
        >
          <span className="hud-label">Pearls:</span>{' '}
          <strong className="hud-value" style={{ color: '#fbcfe8' }}>
            {telemetry.pearlsFound} / {telemetry.totalPearls}
          </strong>
        </span>

        <span
          className="hud-pill"
          data-testid="hud-bonus-points"
          style={{ borderColor: 'rgba(95, 251, 241, 0.42)' }}
        >
          <span className="hud-label">Bonus Pts:</span>{' '}
          <strong className="hud-value" style={{ color: '#5ffbf1' }}>
            +{telemetry.totalBonusPoints}
          </strong>
        </span>

        <span
          className="hud-pill"
          data-testid="hud-bonus-timer"
          style={{
            borderColor: timerUrgent
              ? 'rgba(251, 113, 133, 0.72)'
              : 'rgba(56, 189, 248, 0.4)',
          }}
        >
          <span className="hud-label">Time:</span>{' '}
          <strong
            className="hud-value"
            style={{ color: timerUrgent ? '#fb7185' : '#e0f2fe' }}
          >
            {telemetry.remainingSec.toFixed(1)}s
          </strong>
        </span>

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
          className="hud-quit"
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleQuit}
        >
          Quit to menu
        </button>
      </div>

      <div
        ref={containerRef}
        style={{
          position: 'fixed',
          inset: 0,
          width: '100vw',
          height: '100vh',
        }}
      />
    </div>
  );
}
