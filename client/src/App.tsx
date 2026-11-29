import { useEffect, useRef, useState } from 'react';
import { Menu } from './ui/Menu';
import { HUD } from './ui/HUD';
import { GameOver } from './ui/GameOver';
import { WinScreen } from './ui/WinScreen';
import { DiveTransition } from './ui/DiveTransition';
import { PauseOverlay } from './ui/PauseOverlay';
import { UnsupportedDevice } from './ui/UnsupportedDevice';
import { PhaserGame } from './game/PhaserGame';
import { BossGame } from './game/BossGame';
import { calculateStageMastery } from './game/systems/ScoringSystem';
import { useMatchStore } from './state/matchStore';
import { useRunStore } from './state/runStore';
import { getLevel } from './net/api';
import { leaderboardService } from './leaderboard';
import { soundEngine } from './audio';
import { FALLBACK_LEVEL } from './game/levels';
import type { Level, StageMasteryBreakdown } from './types/dto';

type AppState =
  | 'menu'
  | 'playing'
  | 'win'
  | 'diving'
  | 'gameover'
  | 'boss'
  | 'champion';

/** Levels 1–30 are normal; clearing level 30 unlocks the final boss. */
const FINAL_LEVEL = 30;

interface MatchResult {
  won: boolean;
  score: number;
  wpm: number;
  accuracy: number;
  livesRemaining?: number;
  mastery?: StageMasteryBreakdown;
}

export interface WinResult {
  levelName: string;
  levelNumber: number;
  earnedThisLevel: number;
  wpm: number;
  accuracy: number;
  runTotalScore: number;
  bestWpm: number;
  cumulativeAccuracy: number;
  stars: 1 | 2 | 3;
  mastery?: StageMasteryBreakdown;
}

interface PendingDive {
  fromLevel: number;
  toLevel: number;
  nextLevel: Level | null;
  isBossDescent: boolean;
}

export function App() {
  const [appState, setAppState] = useState<AppState>('menu');
  const [level, setLevel] = useState<Level | null>(null);
  const [matchKey, setMatchKey] = useState(0);
  const [winResult, setWinResult] = useState<WinResult | null>(null);
  const [pendingDive, setPendingDive] = useState<PendingDive | null>(null);
  const [gameOverResult, setGameOverResult] = useState<MatchResult | null>(null);
  const [lostToBoss, setLostToBoss] = useState(false);

  const appStateRef = useRef<AppState>(appState);
  appStateRef.current = appState;

  const pendingDiveRef = useRef<PendingDive | null>(pendingDive);
  pendingDiveRef.current = pendingDive;

  const resetMatch = useMatchStore((s) => s.reset);

  const runLevelIndex = useRunStore((s) => s.levelIndex);
  const recordLevelWin = useRunStore((s) => s.recordLevelWin);
  const setLevelIndex = useRunStore((s) => s.setLevelIndex);
  const startRun = useRunStore((s) => s.startRun);

  const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;

  useEffect(() => {
    if (isCoarsePointer) return undefined;
    if (appState === 'playing') {
      soundEngine.startAmbience();
      return () => {
        soundEngine.stopAmbience();
      };
    }
    if (appState === 'boss') {
      soundEngine.startBossMusic(12);
      return () => {
        soundEngine.stopBossMusic();
      };
    }
    soundEngine.stopAllLoops();
    if (appState === 'win') {
      soundEngine.playLevelWin();
    } else if (appState === 'champion') {
      soundEngine.playLevelWin({ champion: true });
    } else if (appState === 'gameover') {
      soundEngine.playGameOver();
    }
    return undefined;
  }, [appState, isCoarsePointer]);

  if (isCoarsePointer) {
    return <UnsupportedDevice />;
  }

  const handlePlay = (l: Level) => {
    setPendingDive(null);
    resetMatch();
    setLevel(l);
    setMatchKey((k) => k + 1);
    setAppState('playing');
  };

  const handleEnd = (r: MatchResult) => {
    // Guard against ghost callbacks if the player already quit to Menu or left 'playing'.
    if (appStateRef.current !== 'playing') return;

    const approxKeystrokes = r.wpm > 0 ? Math.round(r.wpm * 5) : 0;
    const approxCorrect = Math.round(approxKeystrokes * r.accuracy);

    if (r.won) {
      const fallbackStars = calculateStageMastery({
        combatScore: r.score,
        wpm: r.wpm,
        accuracy: r.accuracy,
        livesRemaining: r.livesRemaining ?? 3,
        levelNumber: runLevelIndex,
      }).stars;
      const earnedStars = r.mastery?.stars ?? fallbackStars;

      // GameScene folds mastery bonuses into r.score once, avoiding double-counting.
      recordLevelWin(r.score, r.wpm, approxCorrect, approxKeystrokes, earnedStars);
      const updatedRun = useRunStore.getState();
      const cumAcc = updatedRun.cumulativeAccuracy();

      const wr: WinResult = {
        levelName: level?.name ?? '',
        levelNumber: runLevelIndex,
        earnedThisLevel: r.score,
        wpm: r.wpm,
        accuracy: r.accuracy,
        runTotalScore: updatedRun.score,
        bestWpm: updatedRun.bestWpm,
        cumulativeAccuracy: cumAcc,
        stars: earnedStars,
        mastery: r.mastery,
      };
      void leaderboardService.recordRun({
        runId: updatedRun.runId,
        score: wr.runTotalScore,
        wpm: wr.bestWpm,
        accuracy: wr.cumulativeAccuracy,
        maxLevel: Math.max(wr.levelNumber, Object.keys(updatedRun.levelBestScores).length),
      });

      setWinResult(wr);
      resetMatch();
      setAppState('win');
    } else {
      const stateSnapshot = useRunStore.getState();
      const prevLevelBest = stateSnapshot.levelBestScores[runLevelIndex] ?? 0;
      const unbankedDelta = Math.max(0, r.score - prevLevelBest);
      const totalKeys = stateSnapshot.totalKeystrokes + approxKeystrokes;
      const blendedAccuracy =
        totalKeys > 0
          ? (stateSnapshot.totalCorrectChars + approxCorrect) / totalKeys
          : r.accuracy;

      void leaderboardService.recordRun({
        runId: stateSnapshot.runId,
        score: stateSnapshot.score + unbankedDelta,
        wpm: Math.max(stateSnapshot.bestWpm, r.wpm),
        accuracy: blendedAccuracy,
        maxLevel: Math.max(runLevelIndex, stateSnapshot.highestUnlocked),
      });

      setGameOverResult(r);
      setLostToBoss(false);
      setAppState('gameover');
    }
  };

  const handleBossEnd = (r: MatchResult) => {
    if (appStateRef.current !== 'boss') return;

    const approxKeystrokes = r.wpm > 0 ? Math.round(r.wpm * 5) : 0;
    const approxCorrect = Math.round(approxKeystrokes * r.accuracy);
    const stateSnapshot = useRunStore.getState();
    const totalKeys = stateSnapshot.totalKeystrokes + approxKeystrokes;
    const blendedAccuracy =
      totalKeys > 0
        ? (stateSnapshot.totalCorrectChars + approxCorrect) / totalKeys
        : r.accuracy;

    void leaderboardService.recordRun({
      runId: stateSnapshot.runId,
      score: stateSnapshot.score + r.score,
      wpm: Math.max(stateSnapshot.bestWpm, r.wpm),
      accuracy: blendedAccuracy,
      maxLevel: FINAL_LEVEL,
      defeatedBoss: r.won,
    });

    resetMatch();
    if (r.won) {
      setGameOverResult(r);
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
    const fromLevel = runLevelIndex;
    const nextIndex = runLevelIndex + 1;
    const clampedIndex = Math.min(nextIndex, FINAL_LEVEL);
    setLevelIndex(clampedIndex);

    let nextLevel: Level;
    try {
      nextLevel = await getLevel(`level-${clampedIndex}`);
    } catch {
      nextLevel = { ...FALLBACK_LEVEL, id: `level-${clampedIndex}` };
    }
    if (appStateRef.current !== 'win') return;

    setPendingDive({
      fromLevel,
      toLevel: clampedIndex,
      nextLevel,
      isBossDescent: false,
    });
    setAppState('diving');
  };

  const handleDescendToBoss = () => {
    setPendingDive({
      fromLevel: FINAL_LEVEL,
      toLevel: FINAL_LEVEL + 1,
      nextLevel: null,
      isBossDescent: true,
    });
    setLevel(null);
    setAppState('diving');
  };

  const handleDiveComplete = () => {
    const dive = pendingDiveRef.current;
    if (appStateRef.current !== 'diving' || !dive) return;

    setPendingDive(null);
    resetMatch();
    if (dive.isBossDescent) {
      setAppState('boss');
      return;
    }
    if (dive.nextLevel) {
      setLevel(dive.nextLevel);
      setMatchKey((k) => k + 1);
      setAppState('playing');
    }
  };

  const handleQuit = () => {
    setPendingDive(null);
    resetMatch();
    setLevel(null);
    setAppState('menu');
  };

  const handleReplay = () => {
    if (level) {
      setPendingDive(null);
      resetMatch();
      setMatchKey((k) => k + 1);
      setAppState('playing');
    }
  };

  const handleMenu = () => {
    setPendingDive(null);
    resetMatch();
    setLevel(null);
    startRun();
    setAppState('menu');
  };

  const handleBossDev = () => {
    setPendingDive(null);
    resetMatch();
    setLevel(null);
    startRun();
    setAppState('boss');
  };

  if (appState === 'menu') {
    return <Menu onPlay={handlePlay} onBoss={handleBossDev} />;
  }

  // Keep PhaserGame mounted across playing / win / level-dive / non-boss gameover
  // (NEVER on menu!) so Next Level and Play Again reuse the warm WebGL context & atlas.
  const keepOceanCanvas =
    Boolean(level) &&
    (appState === 'playing' ||
      appState === 'win' ||
      (appState === 'diving' && !pendingDive?.isBossDescent) ||
      (appState === 'gameover' && !lostToBoss));

  if (keepOceanCanvas && level) {
    const isPlaying = appState === 'playing';
    return (
      <div style={{ position: 'relative' }}>
        <div
          aria-hidden={!isPlaying}
          style={{ pointerEvents: isPlaying ? 'auto' : 'none' }}
        >
          {isPlaying && <HUD onQuit={handleQuit} />}
          <PhaserGame
            level={level}
            matchKey={matchKey}
            active={isPlaying}
            onEnd={handleEnd}
          />
          {isPlaying && <PauseOverlay />}
        </div>

        {appState === 'win' && winResult && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 30,
              background: 'rgba(5, 16, 34, 0.78)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <WinScreen
              result={winResult}
              isFinalLevel={runLevelIndex >= FINAL_LEVEL}
              onNextLevel={handleNextLevel}
              onReplay={handleReplay}
              onMenu={handleMenu}
            />
            {runLevelIndex >= FINAL_LEVEL && (
              <button
                onClick={handleDescendToBoss}
                style={{
                  fontWeight: 'bold',
                  marginTop: '-1.25rem',
                  background: '#9a3412',
                  borderColor: '#fb923c',
                }}
              >
                Descend to Ocean Floor (Final Boss)
              </button>
            )}
          </div>
        )}

        {appState === 'diving' && pendingDive && (
          <DiveTransition
            fromLevel={pendingDive.fromLevel}
            toLevel={pendingDive.toLevel}
            nextLevelName={pendingDive.nextLevel?.name}
            isBossDescent={pendingDive.isBossDescent}
            onComplete={handleDiveComplete}
          />
        )}

        {appState === 'gameover' && gameOverResult && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 30,
              background: 'rgba(5, 16, 34, 0.82)',
              backdropFilter: 'blur(4px)',
            }}
          >
            <GameOver
              result={gameOverResult}
              onReplay={handleReplay}
              onMenu={handleMenu}
            />
          </div>
        )}
      </div>
    );
  }

  if (appState === 'diving' && pendingDive) {
    return (
      <DiveTransition
        fromLevel={pendingDive.fromLevel}
        toLevel={pendingDive.toLevel}
        nextLevelName={pendingDive.nextLevel?.name}
        isBossDescent={pendingDive.isBossDescent}
        onComplete={handleDiveComplete}
      />
    );
  }

  if (appState === 'boss') {
    return (
      <div style={{ position: 'relative' }}>
        <HUD onQuit={handleQuit} />
        <BossGame onEnd={handleBossEnd} />
        <PauseOverlay />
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
