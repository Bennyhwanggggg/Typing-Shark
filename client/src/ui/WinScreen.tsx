import type { StageMasteryBreakdown } from '../types/dto';
import { calculateStageMastery } from '../game/systems/ScoringSystem';

interface WinResult {
  levelName: string;
  levelNumber: number;
  earnedThisLevel: number;
  wpm: number;
  accuracy: number;
  runTotalScore: number;
  bestWpm: number;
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
  const fmtPct = (v: number) => `${(v * 100).toFixed(1)}%`;

  const resolvedMastery =
    result.mastery ??
    (() => {
      const calc = calculateStageMastery({
        combatScore: result.earnedThisLevel,
        wpm: result.wpm,
        accuracy: result.accuracy,
        livesRemaining: 3,
        levelNumber: result.levelNumber,
      });
      const combat = Math.max(
        0,
        result.earnedThisLevel - calc.accuracyBonus - calc.wpmBonus,
      );
      return {
        ...calc,
        combatScore: combat,
        totalScore: result.earnedThisLevel,
      };
    })();

  const stars = result.stars ?? resolvedMastery.stars;
  const starGlyphs = formatStarGlyphs(stars);
  const accTierLabel =
    resolvedMastery.accuracyTier === 'flawless'
      ? '100% Flawless!'
      : resolvedMastery.accuracyTier === 'precision'
        ? '>=95% Precision'
        : '<95%';

  return (
    <div className="menu">
      <h1>🏆 You Pass Level {result.levelNumber}!</h1>
      <p style={{ opacity: 0.75, marginTop: '-0.5rem', marginBottom: '0.25rem' }}>
        {result.levelName}
      </p>

      {/* 1–3 Star Mastery Rating */}
      <div
        data-testid="win-stars"
        aria-label={`${stars} of 3 stars`}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0.2rem',
          padding: '0.45rem 1.25rem',
          borderRadius: '8px',
          background: 'rgba(12, 36, 72, 0.75)',
          border: '1px solid rgba(255, 209, 102, 0.45)',
        }}
      >
        <span
          style={{
            fontSize: '1.85rem',
            letterSpacing: '0.2em',
            color: '#ffd166',
            textShadow: '0 0 12px rgba(255, 209, 102, 0.45)',
          }}
        >
          {starGlyphs}
        </span>
        <span style={{ fontSize: '0.78rem', opacity: 0.85, color: '#bae6fd' }}>
          {stars} / 3 Stars · Goal Pace: {resolvedMastery.targetWpm}/min
        </span>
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
        <span style={{ color: '#7dd3fc' }}>
          Speed Bonus: <strong>+{resolvedMastery.wpmBonus}</strong>
        </span>
      </div>

      {/* Stat grid: this level vs run total */}
      <table style={{ borderCollapse: 'collapse', margin: '0.5rem auto', textAlign: 'right' }}>
        <thead>
          <tr>
            <th style={{ padding: '0.25rem 1rem', textAlign: 'left' }} />
            <th style={{ padding: '0.25rem 1rem', color: '#4dd' }}>This Level</th>
            <th style={{ padding: '0.25rem 1rem', color: '#ffd' }}>Run Total</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={{ padding: '0.25rem 1rem', textAlign: 'left', opacity: 0.8 }}>Score</td>
            <td style={{ padding: '0.25rem 1rem', fontWeight: 'bold' }}>{result.earnedThisLevel}</td>
            <td style={{ padding: '0.25rem 1rem', fontWeight: 'bold' }}>{result.runTotalScore}</td>
          </tr>
          <tr>
            <td style={{ padding: '0.25rem 1rem', textAlign: 'left', opacity: 0.8 }}>WPM</td>
            <td style={{ padding: '0.25rem 1rem' }}>{result.wpm.toFixed(1)}</td>
            <td style={{ padding: '0.25rem 1rem' }}>{result.bestWpm.toFixed(1)}</td>
          </tr>
          <tr>
            <td style={{ padding: '0.25rem 1rem', textAlign: 'left', opacity: 0.8 }}>Accuracy</td>
            <td style={{ padding: '0.25rem 1rem' }}>{fmtPct(result.accuracy)}</td>
            <td style={{ padding: '0.25rem 1rem' }}>{fmtPct(result.cumulativeAccuracy)}</td>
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
        <p style={{ marginTop: '0.75rem', opacity: 0.6 }}>
          🎉 You completed all 30 levels! Amazing run!
        </p>
      )}
    </div>
  );
}
