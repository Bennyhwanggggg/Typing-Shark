import { formatClearTime } from '../catalog/starTargets';

interface GameOverResult {
  won: boolean;
  score: number;
  clearTimeSec: number;
  accuracy: number;
}

interface GameOverProps {
  result: GameOverResult;
  onReplay: () => void;
  onMenu: () => void;
}

export function GameOver({ result, onReplay, onMenu }: GameOverProps) {
  return (
    <div className="menu">
      <h1>{result.won ? '🏆 You Win!' : '💀 Game Over'}</h1>
      <p>Score: {result.score}</p>
      <p>
        {result.won ? 'Clear Time' : 'Survival Time'}: {formatClearTime(result.clearTimeSec)}
      </p>
      <p>Accuracy: {(result.accuracy * 100).toFixed(1)}%</p>
      <div style={{ display: 'flex', gap: '1rem' }}>
        <button onClick={onReplay}>Play Again</button>
        <button onClick={onMenu}>Main Menu</button>
      </div>
    </div>
  );
}
