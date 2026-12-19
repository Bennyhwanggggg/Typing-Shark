import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { BOSS_MAX_HP, BossScene, getBossHpTier } from './scenes/BossScene';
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

import type { StageMasteryBreakdown } from '../types/dto';

interface BossEndPayload {
  won: boolean;
  score: number;
  clearTimeSec: number;
  accuracy: number;
  charsCorrect?: number;
  charsTyped?: number;
  livesRemaining?: number;
  mastery?: StageMasteryBreakdown;
}

interface BossGameProps {
  initialLives?: number;
  onEnd: (result: BossEndPayload) => void;
}

export function BossGame({ initialLives = 3, onEnd }: BossGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const initialLivesRef = useRef(initialLives);
  const onEndRef = useRef(onEnd);
  initialLivesRef.current = initialLives;
  onEndRef.current = onEnd;

  const [hpPct, setHpPct] = useState(100);
  const [bossHudTopPx, setBossHudTopPx] = useState(46);
  const multiplier = useMatchStore((s) => s.multiplier);
  const paused = useMatchStore((s) => s.paused);

  useLayoutEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const hudEl = document.querySelector('.hud');
    if (!hudEl) return undefined;

    const syncTop = () => {
      const bottom = hudEl.getBoundingClientRect().bottom;
      if (Number.isFinite(bottom) && bottom > 0) {
        // Keep Boss HP HUD strictly below `.hud` and strictly above BOSS_HUD_SAFE_TOP_Y (132px).
        setBossHudTopPx(Math.min(72, Math.max(44, Math.ceil(bottom) + 6)));
      }
    };
    syncTop();

    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncTop) : null;
    ro?.observe(hudEl, { box: 'border-box' });
    window.addEventListener('resize', syncTop);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncTop);
    };
  }, [multiplier, paused]);

  const setStats = useMatchStore((s) => s.setStats);
  const setLives = useMatchStore((s) => s.setLives);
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
      backgroundColor: '#04122a',
      parent: containerRef.current,
      scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [BossScene],
    };
    let disposed = false;
    const game = new Phaser.Game(config);
    gameRef.current = game;
    exposePhaserGameForDiagnostics(game);

    const stopResizeObserver = observePhaserContainerSize(
      containerRef.current,
      () => (disposed ? null : gameRef.current),
    );
    const stopAssistBridge = subscribeKeyboardAssistBridge(() => !disposed);

    const onReady = () => {
      if (disposed || gameRef.current !== game) return;
      const requestedLives = initialLivesRef.current;
      if (!game.scene.isActive('BossScene')) {
        game.scene.start('BossScene', { initialLives: requestedLives });
      } else if (requestedLives >= 1 && requestedLives < 3) {
        game.scene.stop('BossScene');
        game.scene.start('BossScene', { initialLives: requestedLives });
      }
    };
    game.events?.once?.(Phaser.Core.Events.READY, onReady);

    const onScore = (p: {
      score: number;
      clearTimeSec: number;
      accuracy: number;
      combo: number;
      multiplier: number;
    }) => {
      if (!disposed) setStats(p);
    };
    const onLives = (p: { lives: number }) => {
      if (!disposed) {
        setLives(p.lives);
        if (p.lives >= 1) {
          useRunStore.getState().setActiveRunLives(p.lives);
        }
      }
    };
    const onHp = (p: { hpPct: number }) => {
      if (!disposed) setHpPct(p.hpPct);
    };
    const onPaused = (p: { paused: boolean }) => {
      if (!disposed) setPaused(p.paused);
    };
    const onEnded = (p: BossEndPayload) => {
      if (disposed) return;
      end(p.won);
      onEndRef.current(p);
    };

    eventBus.on('match:scoreChanged', onScore);
    eventBus.on('match:livesChanged', onLives);
    eventBus.on('boss:hpChanged', onHp);
    eventBus.on('match:paused', onPaused);
    eventBus.on('match:ended', onEnded);

    return () => {
      disposed = true;
      stopResizeObserver();
      stopAssistBridge();
      game.events?.off?.(Phaser.Core.Events.READY, onReady);
      eventBus.off('match:scoreChanged', onScore);
      eventBus.off('match:livesChanged', onLives);
      eventBus.off('boss:hpChanged', onHp);
      eventBus.off('match:paused', onPaused);
      eventBus.off('match:ended', onEnded);
      const toDestroy = gameRef.current;
      gameRef.current = null;
      destroyPhaserGameCleanly(toDestroy);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const currentHp = Math.max(0, Math.min(BOSS_MAX_HP, Math.round((hpPct / 100) * BOSS_MAX_HP)));
  const tier = getBossHpTier(currentHp || 1);
  const isFinalStand = currentHp > 0 && tier === 3;
  const isEnraged = tier === 2;

  const phaseLabel =
    tier === 1
      ? 'PHASE I • APEX OF THE TRENCH'
      : tier === 2
        ? '⚡ PHASE II • ENRAGED'
        : '🔥 PHASE III • FINAL STAND';

  return (
    <>
      <style>
        {`
          @keyframes bossDangerPulse {
            0%, 100% {
              box-shadow: 0 0 12px rgba(239, 68, 68, 0.55), inset 0 0 8px rgba(239, 68, 68, 0.35);
              border-color: #ef4444;
            }
            50% {
              box-shadow: 0 0 26px rgba(255, 59, 48, 0.95), inset 0 0 14px rgba(255, 90, 60, 0.65);
              border-color: #fecaca;
            }
          }
        `}
      </style>
      <div
        ref={containerRef}
        data-testid="phaser-canvas-container"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      />
      {/* Segmented Boss HP Bar */}
      <div
        data-testid="boss-hp-hud"
        data-boss-tier={tier}
        style={{
          position: 'absolute',
          top: bossHudTopPx,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 'min(64vw, 680px)',
          zIndex: 20,
          textAlign: 'center',
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            marginBottom: 5,
            padding: '0 4px',
          }}
        >
          <span
            style={{
              color: isFinalStand ? '#ff4d4d' : '#ff7b54',
              fontWeight: 800,
              fontSize: '0.95rem',
              letterSpacing: '2px',
              textShadow: '0 2px 8px rgba(0, 0, 0, 0.9)',
            }}
          >
            🦈 THE MEGALODON
          </span>
          <span
            style={{
              color: isFinalStand ? '#fecaca' : isEnraged ? '#fde047' : '#93c5fd',
              fontWeight: 700,
              fontSize: '0.75rem',
              letterSpacing: '1.2px',
              textShadow: '0 1px 6px rgba(0, 0, 0, 0.9)',
            }}
          >
            {phaseLabel} ({currentHp}/{BOSS_MAX_HP})
          </span>
        </div>

        <div
          role="progressbar"
          aria-label="Megalodon HP"
          aria-valuemin={0}
          aria-valuemax={BOSS_MAX_HP}
          aria-valuenow={currentHp}
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${BOSS_MAX_HP}, 1fr)`,
            gap: 3,
            height: 18,
            padding: 3,
            background: 'rgba(18, 7, 12, 0.9)',
            borderRadius: 9,
            border: `1.5px solid ${isFinalStand ? '#ef4444' : isEnraged ? '#fb923c' : '#ff6a4a'}`,
            boxShadow: isFinalStand
              ? undefined
              : '0 4px 14px rgba(0, 0, 0, 0.65)',
            animation: isFinalStand ? 'bossDangerPulse 0.75s ease-in-out infinite' : 'none',
          }}
        >
          {Array.from({ length: BOSS_MAX_HP }, (_, idx) => {
            const filled = idx < currentHp;
            const segColor = isFinalStand
              ? 'linear-gradient(180deg, #ff6b6b 0%, #dc2626 55%, #991b1b 100%)'
              : isEnraged
                ? 'linear-gradient(180deg, #fde047 0%, #f97316 55%, #c2410c 100%)'
                : 'linear-gradient(180deg, #ff9a5a 0%, #ff4d2e 60%, #b91c1c 100%)';
            return (
              <div
                key={idx}
                data-hp-segment={filled ? 'filled' : 'empty'}
                style={{
                  borderRadius: 4,
                  background: filled ? segColor : 'rgba(255, 255, 255, 0.07)',
                  boxShadow: filled ? '0 0 6px rgba(255, 90, 60, 0.45)' : 'none',
                  transition: 'background 0.18s ease-out, opacity 0.18s ease-out',
                }}
              />
            );
          })}
        </div>

        <div
          style={{
            fontSize: '0.74rem',
            color: '#cbd5e1',
            opacity: 0.88,
            marginTop: 4,
            textShadow: '0 1px 4px rgba(0, 0, 0, 0.9)',
          }}
        >
          Deflect torpedoes into Megalodon • Zap Electric Jellyfish to overload (-1 Boss HP)!
        </div>
      </div>
    </>
  );
}
