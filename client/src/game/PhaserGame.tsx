import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import type { Level, StageMasteryBreakdown } from '../types/dto';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { GameScene } from './scenes/GameScene';
import { eventBus } from './eventBus';
import { useMatchStore } from '../state/matchStore';

export interface MatchEndPayload {
  won: boolean;
  score: number;
  clearTimeSec: number;
  accuracy: number;
  charsCorrect?: number;
  charsTyped?: number;
  livesRemaining?: number;
  mastery?: StageMasteryBreakdown;
}

interface PhaserGameProps {
  level: Level;
  /** Monotonic match counter so replays/next-levels restart GameScene cleanly without tearing down WebGL. */
  matchKey?: number;
  /** True only when `appState === 'playing'`; pauses GameScene and suppresses stray events under overlays. */
  active?: boolean;
  onEnd: (result: MatchEndPayload) => void;
}

export function PhaserGame({
  level,
  matchKey = 0,
  active = true,
  onEnd,
}: PhaserGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const readyRef = useRef(false);
  const latestLevelRef = useRef<Level>(level);
  const activeRef = useRef(active);
  const onEndRef = useRef(onEnd);
  const lastStartedKeyRef = useRef<string>('');

  latestLevelRef.current = level;
  activeRef.current = active;
  onEndRef.current = onEnd;

  const setStats = useMatchStore((s) => s.setStats);
  const setWaveInfo = useMatchStore((s) => s.setWaveInfo);
  const setLives = useMatchStore((s) => s.setLives);
  const setZapper = useMatchStore((s) => s.setZapper);
  const setPaused = useMatchStore((s) => s.setPaused);
  const end = useMatchStore((s) => s.end);

  useEffect(() => {
    if (!containerRef.current || gameRef.current) return;

    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      width: window.innerWidth,
      height: window.innerHeight,
      backgroundColor: '#062c4d',
      parent: containerRef.current,
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [BootScene, PreloadScene, GameScene],
    };

    const game = new Phaser.Game(config);
    gameRef.current = game;
    if (import.meta.env.DEV) {
      (window as unknown as { __phaserGame: Phaser.Game }).__phaserGame = game;
    }

    // R2: wait for READY, stop any auto-started scenes, then start BootScene once with payload.
    // Guard against React StrictMode's discarded first mount (`gameRef.current !== game`).
    game.events.once(Phaser.Core.Events.READY, () => {
      if (gameRef.current !== game) return;
      if (import.meta.env.DEV) {
        (window as unknown as { __phaserGame: Phaser.Game }).__phaserGame = game;
      }
      readyRef.current = true;
      const initialLevel = latestLevelRef.current;
      lastStartedKeyRef.current = `${initialLevel.id}:${matchKey}`;
      if (game.scene.isActive('GameScene')) game.scene.stop('GameScene');
      if (game.scene.isActive('PreloadScene')) game.scene.stop('PreloadScene');
      if (game.scene.isActive('BootScene')) game.scene.stop('BootScene');
      if (activeRef.current) {
        game.scene.start('BootScene', { level: initialLevel });
      }
    });

    const onScoreChanged = (payload: {
      score: number;
      clearTimeSec: number;
      accuracy: number;
      combo: number;
      multiplier: number;
    }) => {
      if (!activeRef.current) return;
      setStats(payload);
    };

    const onWaveChanged = (payload: {
      waveIndex: number;
      totalWaves: number;
      waveLabel: string;
      depthMeters: number;
      zoneName: string;
      threatsCleared: number;
      totalThreats: number;
      descending: boolean;
    }) => {
      if (!activeRef.current) return;
      setWaveInfo(payload);
    };

    const onLivesChanged = (payload: { lives: number }) => {
      if (!activeRef.current) return;
      setLives(payload.lives);
    };

    const onZapperChanged = (payload: { chargePct: number }) => {
      if (!activeRef.current) return;
      setZapper(payload.chargePct);
    };

    const onPaused = (payload: { paused: boolean }) => {
      if (!activeRef.current) return;
      setPaused(payload.paused);
    };

    const onEnded = (payload: MatchEndPayload) => {
      if (!activeRef.current) return;
      end(payload.won);
      onEndRef.current(payload);
    };

    eventBus.on('match:scoreChanged', onScoreChanged);
    eventBus.on('match:waveChanged', onWaveChanged);
    eventBus.on('match:livesChanged', onLivesChanged);
    eventBus.on('match:zapperChanged', onZapperChanged);
    eventBus.on('match:paused', onPaused);
    eventBus.on('match:ended', onEnded);

    return () => {
      eventBus.off('match:scoreChanged', onScoreChanged);
      eventBus.off('match:waveChanged', onWaveChanged);
      eventBus.off('match:livesChanged', onLivesChanged);
      eventBus.off('match:zapperChanged', onZapperChanged);
      eventBus.off('match:paused', onPaused);
      eventBus.off('match:ended', onEnded);
      readyRef.current = false;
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
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Pause GameScene when WinScreen / GameOver overlays are active so zero
  // background spawning, life loss, or stray keyboard handling occurs; restart
  // GameScene cleanly in-place when advancing to the next level or replaying.
  useEffect(() => {
    const game = gameRef.current;
    if (!game || !readyRef.current) return;

    if (!active) {
      if (game.scene.isActive('GameScene')) {
        game.scene.pause('GameScene');
      }
      return;
    }

    const runToken = `${level.id}:${matchKey}`;
    if (lastStartedKeyRef.current !== runToken) {
      lastStartedKeyRef.current = runToken;
      if (game.scene.isActive('GameScene') || game.scene.isPaused('GameScene')) {
        game.scene.stop('GameScene');
      }
      game.scene.start('GameScene', { level });
    } else if (game.scene.isPaused('GameScene')) {
      game.scene.resume('GameScene');
    }
  }, [active, level, matchKey]);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
      }}
    />
  );
}
