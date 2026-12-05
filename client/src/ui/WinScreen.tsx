import type { StageMasteryBreakdown } from '../types/dto';
import {
  describeStarVerdict,
  formatAccuracyPct,
  formatClearTime,
  formatParTime,
} from '../catalog/starTargets';
import { calculateStageMastery } from '../game/systems/ScoringSystem';

interface WinResult {
  levelName: string;
  levelNumber: number;
  earnedThisLevel: number;
  clearTimeSec: number;
  accuracy: number;
  runTotalScore: number;
  totalClearTimeSec: number;
  cumulativeAccuracy: number;
  stars?: 1 | 2 | 3;
  mastery?: StageMasteryBreakdown;
}

interface Props {
  result: WinResult;
  isFinalLevel: boolean;
  onNextLevel(): void;
  onReplay(): void;
  onMenu(): void;
}

export function formatStarGlyphs(stars: number): string {
  const clamped = Math.min(3, Math.max(0, Math.round(stars)));
  return '★'.repeat(clamped) + '☆'.repeat(3 - clamped);
}

export function WinScreen({ result, isFinalLevel, onNextLevel, onReplay, onMenu }: Props) {
  const fmtPct = formatAccuracyPct;

  const resolvedMastery =
    result.mastery ??
    (() => {
      const calc = calculateStageMastery({
        combatScore: result.earnedThisLevel,
        clearTimeSec: result.clearTimeSec,
        accuracy: result.accuracy,
        livesRemaining: 3,
        levelNumber: result.levelNumber,
      });
      const combat = Math.max(
        0,
        result.earnedThisLevel - calc.accuracyBonus - calc.timeBonus,
      );
      return {
        ...calc,
        combatScore: combat,
        totalScore: result.earnedThisLevel,
      };
    })();

  const stars = result.stars ?? resolvedMastery.stars;
  const starGlyphs = formatStarGlyphs(stars);
  const threeStarAccPct = Math.round(resolvedMastery.threeStarMinAccuracy * 100);
  const accTierLabel =
    resolvedMastery.accuracyTier === 'flawless'
      ? '100% Flawless!'
      : resolvedMastery.accuracyTier === 'precision'
        ? `>=${threeStarAccPct}% Precision`
        : `<${threeStarAccPct}%`;

  const earnedTwoStar = stars >= 2;
  const earnedThreeStar = stars >= 3;

  return (
    <div className="menu" style={{ gap: '0.65rem' }}>
      <h1 style={{ margin: '0 0 0.1rem' }}>🏆 You Pass Level {result.levelNumber}!</h1>
      <p style={{ opacity: 0.78, margin: 0 }}>
        {result.levelName}
      </p>

      {/* 1–3 Star Mastery Rating & Criteria Breakdown */}
      <div
        data-testid="win-stars"
        aria-label={`${stars} of 3 stars`}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0.32rem',
          padding: '0.55rem 1.25rem',
          borderRadius: '10px',
          background: 'rgba(12, 36, 72, 0.82)',
          border: '1px solid rgba(255, 209, 102, 0.45)',
          minWidth: 'min(92vw, 440px)',
        }}
      >
        <span
          style={{
            fontSize: '1.9rem',
            letterSpacing: '0.2em',
            color: '#ffd166',
            textShadow: '0 0 12px rgba(255, 209, 102, 0.45)',
            lineHeight: 1.1,
          }}
        >
          {starGlyphs}
        </span>
        <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#bae6fd' }}>
          {stars} / 3 Stars · Clear Time {formatClearTime(result.clearTimeSec)} · Precision{' '}
          {fmtPct(result.accuracy)}
        </span>
        <span
          data-testid="win-star-verdict"
          style={{
            fontSize: '0.76rem',
            color: earnedThreeStar ? '#fde68a' : earnedTwoStar ? '#93c5fd' : '#fca5a5',
            textAlign: 'center',
          }}
        >
          {describeStarVerdict(resolvedMastery)}
        </span>

        <div
          data-testid="win-star-criteria"
          style={{
            width: '100%',
            marginTop: '0.15rem',
            paddingTop: '0.35rem',
            borderTop: '1px solid rgba(148, 163, 184, 0.22)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.18rem',
            fontSize: '0.76rem',
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', color: '#86efac' }}>
            <span>★ Clear Level</span>
            <strong>✓ Earned</strong>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '0.75rem',
              color: earnedTwoStar ? '#86efac' : '#cbd5e1',
            }}
          >
            <span>
              ★★ Time ≤ {formatParTime(resolvedMastery.twoStarMaxClearSec)} &amp; Precision ≥{' '}
              {Math.round(resolvedMastery.twoStarMinAccuracy * 100)}%
            </span>
            <strong>
              Time {resolvedMastery.metTwoStarTime ? '✓' : '✗'} · Acc{' '}
              {resolvedMastery.metTwoStarAccuracy ? '✓' : '✗'}
            </strong>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '0.75rem',
              color: earnedThreeStar ? '#fde68a' : '#cbd5e1',
            }}
          >
            <span>
              ★★★ Time ≤ {formatParTime(resolvedMastery.threeStarMaxClearSec)} &amp; Precision ≥{' '}
              {Math.round(resolvedMastery.threeStarMinAccuracy * 100)}%
            </span>
            <strong>
              Time {resolvedMastery.metThreeStarTime ? '✓' : '✗'} · Acc{' '}
              {resolvedMastery.metThreeStarAccuracy ? '✓' : '✗'}
            </strong>
          </div>
        </div>
      </div>

      {/* Mastery Bonus Breakdown */}
      <div
        data-testid="win-bonus-breakdown"
        style={{
          display: 'flex',
          gap: '1rem',
          justifyContent: 'center',
          flexWrap: 'wrap',
          fontSize: '0.82rem',
          padding: '0.4rem 0.9rem',
          borderRadius: '6px',
          background: 'rgba(8, 28, 54, 0.65)',
          border: '1px solid rgba(56, 189, 248, 0.25)',
        }}
      >
        <span>
          Combat Pts: <strong>{resolvedMastery.combatScore}</strong>
        </span>
        <span style={{ color: resolvedMastery.accuracyBonus > 0 ? '#6ee7b7' : '#cbd5e1' }}>
          Precision Bonus ({accTierLabel}): <strong>+{resolvedMastery.accuracyBonus}</strong>
        </span>
        <span style={{ color: resolvedMastery.timeBonus > 0 ? '#7dd3fc' : '#cbd5e1' }}>
          Time Bonus: <strong>+{resolvedMastery.timeBonus}</strong>
        </span>
      </div>

      {/* Stat grid: this level vs run total */}
      <table style={{ borderCollapse: 'collapse', margin: '0.2rem auto', textAlign: 'right' }}>
        <thead>
          <tr>
            <th style={{ padding: '0.22rem 1rem', textAlign: 'left' }} />
            <th style={{ padding: '0.22rem 1rem', color: '#4dd' }}>This Level</th>
            <th style={{ padding: '0.22rem 1rem', color: '#ffd' }}>Run Total</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={{ padding: '0.22rem 1rem', textAlign: 'left', opacity: 0.8 }}>Score</td>
            <td style={{ padding: '0.22rem 1rem', fontWeight: 'bold' }}>{result.earnedThisLevel}</td>
            <td style={{ padding: '0.22rem 1rem', fontWeight: 'bold' }}>{result.runTotalScore}</td>
          </tr>
          <tr>
            <td style={{ padding: '0.22rem 1rem', textAlign: 'left', opacity: 0.8 }}>Clear Time</td>
            <td style={{ padding: '0.22rem 1rem' }}>{formatClearTime(result.clearTimeSec)}</td>
            <td style={{ padding: '0.22rem 1rem' }}>{formatClearTime(result.totalClearTimeSec)}</td>
          </tr>
          <tr>
            <td style={{ padding: '0.22rem 1rem', textAlign: 'left', opacity: 0.8 }}>Accuracy</td>
            <td style={{ padding: '0.22rem 1rem' }}>{fmtPct(result.accuracy)}</td>
            <td style={{ padding: '0.22rem 1rem' }}>{fmtPct(result.cumulativeAccuracy)}</td>
          </tr>
        </tbody>
      </table>

      <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
        {!isFinalLevel && (
          <button onClick={onNextLevel} style={{ fontWeight: 'bold' }}>
            Next Level
          </button>
        )}
        <button onClick={onReplay} style={{ opacity: 0.85 }}>
          Play Again
        </button>
        <button onClick={onMenu} style={{ opacity: 0.7 }}>
          Main Menu
        </button>
      </div>

      {isFinalLevel && (
        <p style={{ marginTop: '0.35rem', marginBottom: 0, opacity: 0.75 }}>
          🎉 You completed all 30 levels! Amazing run!
        </p>
      )}
    </div>
  );
}
