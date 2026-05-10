interface WinResult {
  levelName: string;
  levelNumber: number;
  earnedThisLevel: number;
  wpm: number;
  accuracy: number;
  runTotalScore: number;
  bestWpm: number;
  cumulativeAccuracy: number;
}

interface Props {
  result: WinResult;
  isFinalLevel: boolean;
  onNextLevel(): void;
  onReplay(): void;
  onMenu(): void;
}

export function WinScreen({ result, isFinalLevel, onNextLevel, onReplay, onMenu }: Props) {
  const fmtPct = (v: number) => `${(v * 100).toFixed(1)}%`;

  return (
    <div className="menu">
      <h1>🏆 You Pass Level {result.levelNumber}!</h1>
      <p style={{ opacity: 0.7, marginTop: '-0.5rem' }}>{result.levelName}</p>

      {/* Stat grid: this level vs run total */}
      <table style={{ borderCollapse: 'collapse', margin: '1rem auto', textAlign: 'right' }}>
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
            <td style={{ padding: '0.25rem 1rem' }}>{result.earnedThisLevel}</td>
            <td style={{ padding: '0.25rem 1rem' }}>{result.runTotalScore}</td>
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
        <p style={{ marginTop: '1rem', opacity: 0.6 }}>
          🎉 You completed all 30 levels! Amazing run!
        </p>
      )}
    </div>
  );
}
