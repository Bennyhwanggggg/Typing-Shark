import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import type { Level, StageMasteryBreakdown } from '../types/dto';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { GameScene } from './scenes/GameScene';
import { eventBus } from './eventBus';
import {
  destroyPhaserGameCleanly,
  exposePhaserGameForDiagnostics,
} from './phaserLifecycle';
import {
  observePhaserContainerSize,
  subscribeKeyboardAssistBridge,
} from './phaserResizeObserver';
import { useMatchStore } from '../state/matchStore';
import { useRunStore } from '../state/runStore';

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
  /** Initial lives when starting/resuming this match (1..3, defaults to 3). */
  initialLives?: number;
  /** True only when `appState === 'playing'`; pauses GameScene and suppresses stray events under overlays. */
  active?: boolean;
  onEnd: (result: MatchEndPayload) => void;
}

export function PhaserGame({
  level,
  matchKey = 0,
  initialLives = 3,
  active = true,
  onEnd,
}: PhaserGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const readyRef = useRef(false);
  const latestLevelRef = useRef<Level>(level);
  const latestInitialLivesRef = useRef<number>(initialLives);
  const activeRef = useRef(active);
  const onEndRef = useRef(onEnd);
  const lastStartedKeyRef = useRef<string>('');

  latestLevelRef.current = level;
  latestInitialLivesRef.current = initialLives;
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

    const initialW = containerRef.current.clientWidth || window.innerWidth;
    const initialH = containerRef.current.clientHeight || window.innerHeight;

    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      width: initialW,
      height: initialH,
      backgroundColor: '#062c4d',
      parent: containerRef.current,
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [BootScene, PreloadScene, GameScene],
    };

    let disposed = false;
    const game = new Phaser.Game(config);
    gameRef.current = game;
    exposePhaserGameForDiagnostics(game);

    const stopResizeObserver = observePhaserContainerSize(
      containerRef.current,
      () => (disposed ? null : gameRef.current),
    );
    const stopAssistBridge = subscribeKeyboardAssistBridge(
      () => !disposed && activeRef.current,
    );

    // R2: wait for READY, stop any auto-started scenes, then start BootScene once with payload.
    // Guard against React StrictMode's discarded first mount (`disposed || gameRef.current !== game`).
    const onReady = () => {
      if (disposed || gameRef.current !== game) return;
      exposePhaserGameForDiagnostics(game);
      readyRef.current = true;
      const initialLevel = latestLevelRef.current;
      lastStartedKeyRef.current = `${initialLevel.id}:${matchKey}`;
      if (game.scene.isActive('GameScene')) game.scene.stop('GameScene');
      if (game.scene.isActive('PreloadScene')) game.scene.stop('PreloadScene');
      if (game.scene.isActive('BootScene')) game.scene.stop('BootScene');
      if (activeRef.current) {
        game.scene.start('BootScene', {
          level: initialLevel,
          initialLives: latestInitialLivesRef.current,
        });
      }
    };
    game.events.once(Phaser.Core.Events.READY, onReady);

    const onScoreChanged = (payload: {
      score: number;
      clearTimeSec: number;
      accuracy: number;
      combo: number;
      multiplier: number;
    }) => {
      if (disposed || !activeRef.current) return;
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
      if (disposed || !activeRef.current) return;
      setWaveInfo(payload);
    };

    const onLivesChanged = (payload: { lives: number }) => {
      if (disposed || !activeRef.current) return;
      setLives(payload.lives);
      if (payload.lives >= 1) {
        useRunStore.getState().setActiveRunLives(payload.lives);
      }
    };

    const onZapperChanged = (payload: { chargePct: number }) => {
      if (disposed || !activeRef.current) return;
      setZapper(payload.chargePct);
    };

    const onPaused = (payload: { paused: boolean }) => {
      if (disposed || !activeRef.current) return;
      setPaused(payload.paused);
    };

    const onEnded = (payload: MatchEndPayload) => {
      if (disposed || !activeRef.current) return;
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
      disposed = true;
      stopResizeObserver();
      stopAssistBridge();
      game.events?.off?.(Phaser.Core.Events.READY, onReady);
      eventBus.off('match:scoreChanged', onScoreChanged);
      eventBus.off('match:waveChanged', onWaveChanged);
      eventBus.off('match:livesChanged', onLivesChanged);
      eventBus.off('match:zapperChanged', onZapperChanged);
      eventBus.off('match:paused', onPaused);
      eventBus.off('match:ended', onEnded);
      readyRef.current = false;
      const dyingGame = gameRef.current;
      gameRef.current = null;
      destroyPhaserGameCleanly(dyingGame);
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
      game.scene.start('GameScene', {
        level,
        initialLives: latestInitialLivesRef.current,
      });
    } else if (game.scene.isPaused('GameScene')) {
      game.scene.resume('GameScene');
    }
  }, [active, level, matchKey]);

  return (
    <div
      ref={containerRef}
      data-testid="phaser-canvas-container"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
      }}
    />
  );
}
