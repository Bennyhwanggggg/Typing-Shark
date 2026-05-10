import { useMatchStore } from '../state/matchStore';
import { useRunStore } from '../state/runStore';

interface HUDProps {
  onQuit: () => void;
  fishProcessed?: number;
  fishQuota?: number;
}

export function HUD({ onQuit, fishProcessed = 0, fishQuota = 0 }: HUDProps) {
  const score = useMatchStore((s) => s.score);
  const wpm = useMatchStore((s) => s.wpm);
  const accuracy = useMatchStore((s) => s.accuracy);
  const lives = useMatchStore((s) => s.lives);
  const combo = useMatchStore((s) => s.combo);
  const multiplier = useMatchStore((s) => s.multiplier);
  const zapperPct = useMatchStore((s) => s.zapperPct);
  const resetMatch = useMatchStore((s) => s.reset);

  const runScore = useRunStore((s) => s.score);
  const levelIndex = useRunStore((s) => s.levelIndex);

  const handleQuit = () => {
    resetMatch();
    onQuit();
  };

  const hearts = '❤'.repeat(Math.max(0, lives));
  const runTotal = runScore + score;

  return (
    <div className="hud">
      <span>Run Score: {runTotal}</span>
      <span>Level: {levelIndex}/30</span>
      {fishQuota > 0 && (
        <span>🐟 {fishProcessed}/{fishQuota}</span>
      )}
      <span>WPM: {wpm.toFixed(1)}</span>
      <span>Acc: {(accuracy * 100).toFixed(1)}%</span>
      <span className="hud-lives">{hearts || '💀'}</span>

      {/* Zapper bar */}
      <span className="hud-zapper">
        ⚡
        <span
          className="hud-zapper-bar"
          style={{ width: `${zapperPct}px`, display: 'inline-block', height: '8px',
            background: zapperPct >= 100 ? '#ffe060' : '#4090e0',
            verticalAlign: 'middle', borderRadius: '4px', marginLeft: '4px' }}
        />
        <span style={{ marginLeft: '4px' }}>{Math.round(zapperPct)}%</span>
      </span>

      {/* Combo badge — only shown when multiplier > 1 */}
      {multiplier > 1 && (
        <span className="hud-combo">x{multiplier} ({combo} kills)</span>
      )}

      <button onClick={handleQuit}>Quit to menu</button>
    </div>
  );
}
