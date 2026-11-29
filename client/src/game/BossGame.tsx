import { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { BossScene } from './scenes/BossScene';
import { eventBus } from './eventBus';
import { useMatchStore } from '../state/matchStore';

interface BossGameProps {
  onEnd: (result: { won: boolean; score: number; wpm: number; accuracy: number }) => void;
}

export function BossGame({ onEnd }: BossGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const [hpPct, setHpPct] = useState(100);

  const setStats = useMatchStore((s) => s.setStats);
  const setLives = useMatchStore((s) => s.setLives);
  const setPaused = useMatchStore((s) => s.setPaused);
  const end = useMatchStore((s) => s.end);

  useEffect(() => {
    if (!containerRef.current || gameRef.current) return;

    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      width: window.innerWidth,
      height: window.innerHeight,
      backgroundColor: '#04122a',
      parent: containerRef.current,
      scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [BossScene],
    };
    gameRef.current = new Phaser.Game(config);
    if (import.meta.env.DEV) {
      (window as unknown as { __phaserGame: Phaser.Game }).__phaserGame = gameRef.current;
    }

    const onScore = (p: { score: number; wpm: number; accuracy: number; combo: number; multiplier: number }) =>
      setStats(p);
    const onLives = (p: { lives: number }) => setLives(p.lives);
    const onHp = (p: { hpPct: number }) => setHpPct(p.hpPct);
    const onPaused = (p: { paused: boolean }) => setPaused(p.paused);
    const onEnded = (p: { won: boolean; score: number; wpm: number; accuracy: number }) => {
      end(p.won);
      onEnd(p);
    };

    eventBus.on('match:scoreChanged', onScore);
    eventBus.on('match:livesChanged', onLives);
    eventBus.on('boss:hpChanged', onHp);
    eventBus.on('match:paused', onPaused);
    eventBus.on('match:ended', onEnded);

    return () => {
      eventBus.off('match:scoreChanged', onScore);
      eventBus.off('match:livesChanged', onLives);
      eventBus.off('boss:hpChanged', onHp);
      eventBus.off('match:paused', onPaused);
      eventBus.off('match:ended', onEnded);
      gameRef.current?.destroy(true);
      gameRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div ref={containerRef} style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh' }} />
      {/* Boss HP bar */}
      <div
        style={{
          position: 'fixed',
          top: 48,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 'min(60vw, 640px)',
          zIndex: 20,
          textAlign: 'center',
          pointerEvents: 'none',
        }}
      >
        <div style={{ color: '#ff6a4a', fontWeight: 'bold', letterSpacing: '2px', marginBottom: 4 }}>
          🦈 THE MEGALODON
        </div>
        <div style={{ height: 16, background: '#2a0d0d', borderRadius: 8, border: '1px solid #ff6a4a', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${hpPct}%`,
              background: 'linear-gradient(90deg,#ff3a2a,#ff9a4a)',
              transition: 'width 0.2s ease-out',
            }}
          />
        </div>
        <div style={{ fontSize: '0.75rem', opacity: 0.75, marginTop: 4 }}>
          Type the words on its torpedoes to fire them back!
        </div>
      </div>
    </>
  );
}
