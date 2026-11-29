import { useEffect } from 'react';
import type { BonusStageSummary } from '../types/dto';

export interface BonusSummaryModalProps {
  summary: BonusStageSummary;
  runTotalScore: number;
  nextLevelNumber: number | null;
  onContinueCampaign?: () => void;
  onReplayBonus?: () => void;
  onMenu: () => void;
}

export function BonusSummaryModal({
  summary,
  runTotalScore,
  nextLevelNumber,
  onContinueCampaign,
  onReplayBonus,
  onMenu,
}: BonusSummaryModalProps) {
  const isPerfectSweep = summary.clamsOpened >= summary.totalClams;
  const heading = isPerfectSweep
    ? '🦪✨ Perfect 30/30 Clam Sweep!'
    : '🦪 Clam & Pearl Bonus Complete!';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (nextLevelNumber !== null && onContinueCampaign) {
          onContinueCampaign();
        } else if (onReplayBonus) {
          onReplayBonus();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onMenu();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nextLevelNumber, onContinueCampaign, onReplayBonus, onMenu]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 40,
        background:
          'radial-gradient(circle at 50% 35%, rgba(14, 68, 108, 0.92), rgba(4, 15, 32, 0.96))',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bonus-summary-heading"
        data-testid="bonus-summary-modal"
        style={{
          maxWidth: '520px',
          width: '100%',
          padding: '1.6rem 1.8rem',
          borderRadius: '14px',
          background: 'rgba(7, 24, 48, 0.94)',
          border: '1.5px solid rgba(103, 232, 249, 0.42)',
          boxShadow: '0 18px 48px rgba(0, 0, 0, 0.55)',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '0.78rem',
              fontWeight: 700,
              letterSpacing: '0.14em',
              color: '#67e8f9',
              marginBottom: '0.3rem',
            }}
          >
            ZONE {summary.zoneNumber} · {summary.zoneName.toUpperCase()}
          </div>
          <h1
            id="bonus-summary-heading"
            style={{
              margin: 0,
              fontSize: '1.65rem',
              color: '#fef08a',
              textShadow: '0 2px 12px rgba(250, 204, 21, 0.35)',
            }}
          >
            {heading}
          </h1>
          <p
            style={{
              margin: '0.35rem 0 0',
              fontSize: '0.9rem',
              color: '#bae6fd',
              opacity: 0.9,
            }}
          >
            {isPerfectSweep
              ? `Opened every shell with ${summary.remainingSec.toFixed(1)}s to spare!`
              : 'Every pearl discovered adds extra treasure points to your run.'}
          </p>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '0.65rem',
          }}
        >
          <div
            data-testid="bonus-summary-clams"
            style={{
              padding: '0.7rem 0.5rem',
              borderRadius: '10px',
              background: 'rgba(12, 38, 72, 0.82)',
              border: '1px solid rgba(125, 211, 252, 0.3)',
            }}
          >
            <div style={{ fontSize: '0.74rem', color: '#93c5fd', fontWeight: 600 }}>
              Clams Opened
            </div>
            <div
              style={{
                fontSize: '1.35rem',
                fontWeight: 800,
                color: '#f8fafc',
                margin: '0.2rem 0',
              }}
            >
              {summary.clamsOpened} / {summary.totalClams}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#7dd3fc' }}>
              +{summary.shellPoints} shell pts
            </div>
          </div>

          <div
            data-testid="bonus-summary-pearls"
            style={{
              padding: '0.7rem 0.5rem',
              borderRadius: '10px',
              background: 'rgba(46, 20, 62, 0.68)',
              border: '1px solid rgba(244, 114, 182, 0.45)',
            }}
          >
            <div style={{ fontSize: '0.74rem', color: '#fbcfe8', fontWeight: 600 }}>
              Pearls Found
            </div>
            <div
              style={{
                fontSize: '1.35rem',
                fontWeight: 800,
                color: '#fdf4ff',
                margin: '0.2rem 0',
              }}
            >
              {summary.pearlsFound} / {summary.totalPearls}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#f9a8d4' }}>
              +{summary.pearlBonusPoints} pearl bonus
            </div>
          </div>

          <div
            data-testid="bonus-summary-points"
            style={{
              padding: '0.7rem 0.5rem',
              borderRadius: '10px',
              background: 'rgba(14, 48, 56, 0.82)',
              border: '1px solid rgba(95, 251, 241, 0.48)',
            }}
          >
            <div style={{ fontSize: '0.74rem', color: '#99f6e4', fontWeight: 600 }}>
              Total Bonus Earned
            </div>
            <div
              style={{
                fontSize: '1.35rem',
                fontWeight: 800,
                color: '#5ffbf1',
                margin: '0.2rem 0',
              }}
            >
              +{summary.totalBonusPoints}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#a7f3d0' }}>
              Added to score
            </div>
          </div>
        </div>

        <div
          data-testid="bonus-summary-run-total"
          style={{
            padding: '0.55rem 1rem',
            borderRadius: '8px',
            background: 'rgba(15, 34, 64, 0.78)',
            border: '1px solid rgba(250, 204, 21, 0.35)',
            fontSize: '0.95rem',
            color: '#e2e8f0',
          }}
        >
          Run Total Score:{' '}
          <strong style={{ color: '#fde047', fontSize: '1.08rem' }}>
            {runTotalScore}
          </strong>
        </div>

        <div
          style={{
            display: 'flex',
            gap: '0.85rem',
            justifyContent: 'center',
            flexWrap: 'wrap',
            marginTop: '0.2rem',
          }}
        >
          {nextLevelNumber !== null && onContinueCampaign ? (
            <button
              type="button"
              data-testid="bonus-continue-btn"
              onClick={onContinueCampaign}
              style={{
                fontWeight: 'bold',
                background: '#0e7490',
                borderColor: '#67e8f9',
              }}
            >
              Continue to Level {nextLevelNumber}
            </button>
          ) : (
            onReplayBonus && (
              <button
                type="button"
                data-testid="bonus-replay-btn"
                onClick={onReplayBonus}
                style={{
                  fontWeight: 'bold',
                  background: '#0e7490',
                  borderColor: '#67e8f9',
                }}
              >
                Play Bonus Again
              </button>
            )
          )}

          <button
            type="button"
            data-testid="bonus-menu-btn"
            onClick={onMenu}
            style={{ opacity: 0.86 }}
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
