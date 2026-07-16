import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import type { Level } from '../types/dto';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { GameScene } from './scenes/GameScene';
import { eventBus } from './eventBus';
import { useMatchStore } from '../state/matchStore';

interface PhaserGameProps {
  level: Level;
  onEnd: (result: { won: boolean; score: number; wpm: number; accuracy: number }) => void;
}

export function PhaserGame({ level, onEnd }: PhaserGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);

  const setStats = useMatchStore((s) => s.setStats);
  const setLives = useMatchStore((s) => s.setLives);
  const setZapper = useMatchStore((s) => s.setZapper);
  const setPaused = useMatchStore((s) => s.setPaused);
  const end = useMatchStore((s) => s.end);

  useEffect(() => {
    if (!containerRef.current || gameRef.current) return;

    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      // Fill the browser window. Scale.RESIZE makes the canvas track viewport
      // changes; the GameScene listens for the resize event to relayout content.
      width: window.innerWidth,
      height: window.innerHeight,
      backgroundColor: '#082040',
      parent: containerRef.current,
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [BootScene, PreloadScene, GameScene],
    };

    const game = new Phaser.Game(config);
    gameRef.current = game;
    // DEV testability: expose the game at construction so automated tests can
    // drive game.loop.step() even in headless/background tabs where rAF is
    // throttled and create() (which also sets this) hasn't run yet.
    if (import.meta.env.DEV) {
      (window as unknown as { __phaserGame: Phaser.Game }).__phaserGame = game;
    }

    // Phaser auto-starts the first scene listed (BootScene) at engine boot,
    // but with no data. Once READY, restart the chain from BootScene WITH
    // the level payload so GameScene.init receives it.
    game.events.once(Phaser.Core.Events.READY, () => {
      // Stop GameScene/PreloadScene if they were auto-started without data.
      if (game.scene.isActive('GameScene')) game.scene.stop('GameScene');
      if (game.scene.isActive('PreloadScene')) game.scene.stop('PreloadScene');
      if (game.scene.isActive('BootScene')) game.scene.stop('BootScene');
      game.scene.start('BootScene', { level });
    });

    const onScoreChanged = (payload: {
      score: number;
      wpm: number;
      accuracy: number;
      combo: number;
      multiplier: number;
    }) => {
      setStats(payload);
    };

    const onLivesChanged = (payload: { lives: number }) => {
      setLives(payload.lives);
    };

    const onZapperChanged = (payload: { chargePct: number }) => {
      setZapper(payload.chargePct);
    };

    const onPaused = (payload: { paused: boolean }) => {
      setPaused(payload.paused);
    };

    const onEnded = (payload: { won: boolean; score: number; wpm: number; accuracy: number }) => {
      end(payload.won);
      onEnd(payload);
    };

    eventBus.on('match:scoreChanged', onScoreChanged);
    eventBus.on('match:livesChanged', onLivesChanged);
    eventBus.on('match:zapperChanged', onZapperChanged);
    eventBus.on('match:paused', onPaused);
    eventBus.on('match:ended', onEnded);

    return () => {
      eventBus.off('match:scoreChanged', onScoreChanged);
      eventBus.off('match:livesChanged', onLivesChanged);
      eventBus.off('match:zapperChanged', onZapperChanged);
      eventBus.off('match:paused', onPaused);
      eventBus.off('match:ended', onEnded);
      gameRef.current?.destroy(true);
      gameRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
