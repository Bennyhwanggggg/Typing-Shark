import { useState } from 'react';
import { Menu } from './ui/Menu';
import { HUD } from './ui/HUD';
import { GameOver } from './ui/GameOver';
import { WinScreen } from './ui/WinScreen';
import { PauseOverlay } from './ui/PauseOverlay';
import { UnsupportedDevice } from './ui/UnsupportedDevice';
import { PhaserGame } from './game/PhaserGame';
import { BossGame } from './game/BossGame';
import { useMatchStore } from './state/matchStore';
import { useRunStore } from './state/runStore';
import { getLevel } from './net/api';
import { FALLBACK_LEVEL } from './game/levels';
import type { Level } from './types/dto';

type AppState = 'menu' | 'playing' | 'win' | 'gameover' | 'boss' | 'champion';

/** Levels 1–30 are normal; clearing level 30 unlocks the final boss. */
const FINAL_LEVEL = 30;

interface MatchResult {
  won: boolean;
  score: number;
  wpm: number;
  accuracy: number;
}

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

export function App() {
  const [appState, setAppState] = useState<AppState>('menu');
  const [level, setLevel] = useState<Level | null>(null);
  const [winResult, setWinResult] = useState<WinResult | null>(null);
  const [gameOverResult, setGameOverResult] = useState<MatchResult | null>(null);
  const [lostToBoss, setLostToBoss] = useState(false);

  const resetMatch = useMatchStore((s) => s.reset);

  const runScore = useRunStore((s) => s.score);
  const runLevelIndex = useRunStore((s) => s.levelIndex);
  const runBestWpm = useRunStore((s) => s.bestWpm);
  const recordLevelWin = useRunStore((s) => s.recordLevelWin);
  const setLevelIndex = useRunStore((s) => s.setLevelIndex);
  const startRun = useRunStore((s) => s.startRun);
  const cumulativeAccuracy = useRunStore((s) => s.cumulativeAccuracy);

  const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
  if (isCoarsePointer) {
    return <UnsupportedDevice />;
  }

  const handlePlay = (l: Level) => {
    resetMatch();
    setLevel(l);
    setAppState('playing');
  };

  const handleEnd = (r: MatchResult) => {
    if (r.won) {
      // Estimate correctChars and keystrokes from accuracy/wpm for runStore
      const approxKeystrokes = r.wpm > 0 ? Math.round(r.wpm * 5) : 0;
      const approxCorrect = Math.round(approxKeystrokes * r.accuracy);

      recordLevelWin(r.score, r.wpm, approxCorrect, approxKeystrokes);

      const cumAcc = cumulativeAccuracy();

      const wr: WinResult = {
        levelName: level?.name ?? '',
        levelNumber: runLevelIndex,
        earnedThisLevel: r.score,
        wpm: r.wpm,
        accuracy: r.accuracy,
        runTotalScore: runScore + r.score,
        bestWpm: Math.max(runBestWpm, r.wpm),
        cumulativeAccuracy: cumAcc,
      };
      setWinResult(wr);
      resetMatch();
      // Clearing the final level launches the boss encounter instead of the
      // normal level-complete screen.
      setAppState(runLevelIndex >= FINAL_LEVEL ? 'boss' : 'win');
    } else {
      setGameOverResult(r);
      setLostToBoss(false);
      setAppState('gameover');
    }
  };

  const handleBossEnd = (r: MatchResult) => {
    resetMatch();
    if (r.won) {
      setGameOverResult(r); // reuse the result shape for the champion screen
      setAppState('champion');
    } else {
      setGameOverResult(r);
      setLostToBoss(true);
      setAppState('gameover');
    }
  };

  const handleReplayBoss = () => {
    resetMatch();
    setAppState('boss');
  };

  const handleNextLevel = async () => {
    const nextIndex = runLevelIndex + 1;
    const clampedIndex = Math.min(nextIndex, 30);
    setLevelIndex(clampedIndex);

    let nextLevel: Level;
    try {
      nextLevel = await getLevel(`level-${clampedIndex}`);
    } catch {
      nextLevel = { ...FALLBACK_LEVEL, id: `level-${clampedIndex}` };
    }
    resetMatch();
    setLevel(nextLevel);
    setAppState('playing');
  };

  const handleQuit = () => {
    resetMatch();
    setAppState('menu');
  };

  const handleReplay = () => {
    if (level) {
      resetMatch();
      setAppState('playing');
    }
  };

  const handleMenu = () => {
    resetMatch();
    startRun();
    setAppState('menu');
  };

  const handleBossDev = () => {
    resetMatch();
    startRun();
    setAppState('boss');
  };

  if (appState === 'menu') {
    return <Menu onPlay={handlePlay} onBoss={handleBossDev} />;
  }

  if (appState === 'playing' && level) {
    return (
      <div style={{ position: 'relative' }}>
        <HUD onQuit={handleQuit} />
        <PhaserGame level={level} onEnd={handleEnd} />
        <PauseOverlay />
      </div>
    );
  }

  if (appState === 'win' && winResult) {
    const isFinalLevel = runLevelIndex >= 30;
    return (
      <WinScreen
        result={winResult}
        isFinalLevel={isFinalLevel}
        onNextLevel={handleNextLevel}
        onReplay={handleReplay}
        onMenu={handleMenu}
      />
    );
  }

  if (appState === 'boss') {
    return (
      <div style={{ position: 'relative' }}>
        <HUD onQuit={handleQuit} />
        <BossGame onEnd={handleBossEnd} />
      </div>
    );
  }

  if (appState === 'champion' && gameOverResult) {
    return (
      <div className="menu">
        <h1>🏆👑 CHAMPION!</h1>
        <p style={{ opacity: 0.85 }}>
          You defeated the Megalodon and conquered all 30 levels of the deep.
        </p>
        <table style={{ margin: '1rem auto', textAlign: 'right' }}>
          <tbody>
            <tr>
              <td style={{ padding: '0.25rem 1rem', textAlign: 'left', opacity: 0.8 }}>Boss WPM</td>
              <td style={{ padding: '0.25rem 1rem' }}>{gameOverResult.wpm.toFixed(1)}</td>
            </tr>
            <tr>
              <td style={{ padding: '0.25rem 1rem', textAlign: 'left', opacity: 0.8 }}>Boss Accuracy</td>
              <td style={{ padding: '0.25rem 1rem' }}>{(gameOverResult.accuracy * 100).toFixed(1)}%</td>
            </tr>
          </tbody>
        </table>
        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
          <button onClick={handleReplayBoss} style={{ fontWeight: 'bold' }}>Fight Again</button>
          <button onClick={handleMenu} style={{ opacity: 0.7 }}>Main Menu</button>
        </div>
      </div>
    );
  }

  if (appState === 'gameover' && gameOverResult) {
    return (
      <GameOver
        result={gameOverResult}
        onReplay={lostToBoss ? handleReplayBoss : handleReplay}
        onMenu={handleMenu}
      />
    );
  }

  return <Menu onPlay={handlePlay} onBoss={handleBossDev} />;
}
