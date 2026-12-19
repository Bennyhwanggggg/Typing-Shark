import { useEffect, useRef, useState } from 'react';
import { Menu } from './ui/Menu';
import { HUD } from './ui/HUD';
import { GameOver } from './ui/GameOver';
import { WinScreen, formatStarGlyphs } from './ui/WinScreen';
import { DiveTransition } from './ui/DiveTransition';
import { PauseOverlay } from './ui/PauseOverlay';
import { BonusSummaryModal } from './ui/BonusSummaryModal';
import { UnsupportedDevice } from './ui/UnsupportedDevice';
import { KeyboardAssistDock } from './ui/keyboardAssist/KeyboardAssistDock';
import { PhaserGame } from './game/PhaserGame';
import { BossGame } from './game/BossGame';
import { BonusGame } from './game/BonusGame';
import { parseLevelNumber } from './game/creatures/archetypes';
import {
  getBonusContinuationForLevel,
  getBonusZoneForLevel,
  shouldTriggerBonusAfterLevel,
} from './game/systems/ClamBonus';
import { calculateStageMastery } from './game/systems/ScoringSystem';
import {
  describeStarVerdict,
  formatAccuracyPct,
  formatClearTime,
  formatParTime,
} from './catalog/starTargets';
import { useMatchStore } from './state/matchStore';
import { deriveBonusSeed, useRunStore } from './state/runStore';
import { useSettingsStore } from './state/settingsStore';
import { getLevel } from './net/api';
import { leaderboardService } from './leaderboard';
import { soundEngine } from './audio';
import { FALLBACK_LEVEL } from './game/levels';
import type {
  BonusContinuation,
  BonusStageSummary,
  Level,
  StageMasteryBreakdown,
} from './types/dto';

type AppState =
  | 'menu'
  | 'playing'
  | 'win'
  | 'bonus'
  | 'bonus_summary'
  | 'diving'
  | 'gameover'
  | 'boss'
  | 'champion';

/** Levels 1–30 are normal; clearing level 30 unlocks Zone 6 Bonus -> Final Boss. */
const FINAL_LEVEL = 30;

interface MatchResult {
  won: boolean;
  score: number;
  clearTimeSec: number;
  accuracy: number;
  charsCorrect?: number;
  charsTyped?: number;
  livesRemaining?: number;
  mastery?: StageMasteryBreakdown;
}

export interface WinResult {
  levelName: string;
  levelNumber: number;
  earnedThisLevel: number;
  clearTimeSec: number;
  accuracy: number;
  runTotalScore: number;
  totalClearTimeSec: number;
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

interface ActiveBonusConfig {
  zoneNumber: number;
  runNonce: number;
  seed?: number;
  continuation: BonusContinuation;
}

interface CompletedBonusState {
  summary: BonusStageSummary;
  runTotalScore: number;
  continuation: BonusContinuation;
}

function resolveInitialDevBonusConfig(): ActiveBonusConfig | null {
  if (!import.meta.env.DEV || typeof window === 'undefined') {
    return null;
  }
  const rawZone = new URLSearchParams(window.location.search).get('bonusZone');
  if (!rawZone) return null;
  const parsed = Number.parseInt(rawZone, 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 6) return null;
  const completedLevel = parsed * 5;
  return {
    zoneNumber: parsed,
    runNonce: Date.now(),
    continuation: getBonusContinuationForLevel(completedLevel),
  };
}

function resolveKeystrokes(r: MatchResult): { correct: number; typed: number } {
  if (typeof r.charsTyped === 'number' && r.charsTyped >= 0) {
    const typed = Math.round(r.charsTyped);
    const correct =
      typeof r.charsCorrect === 'number'
        ? Math.min(typed, Math.max(0, Math.round(r.charsCorrect)))
        : Math.round(typed * r.accuracy);
    return { correct, typed };
  }
  const fallbackTyped = r.score > 0 ? Math.max(1, Math.round(r.score / 25)) : 0;
  return {
    correct: Math.round(fallbackTyped * r.accuracy),
    typed: fallbackTyped,
  };
}

export function App() {
  const [initialDevBonus] = useState<ActiveBonusConfig | null>(
    resolveInitialDevBonusConfig,
  );
  const [appState, setAppState] = useState<AppState>(() =>
    initialDevBonus ? 'bonus' : 'menu',
  );
  const [level, setLevel] = useState<Level | null>(null);
  const [matchKey, setMatchKey] = useState(0);
  const [initialLives, setInitialLives] = useState(3);
  const [winResult, setWinResult] = useState<WinResult | null>(null);
  const [pendingDive, setPendingDive] = useState<PendingDive | null>(null);
  const [bonusConfig, setBonusConfig] = useState<ActiveBonusConfig | null>(
    initialDevBonus,
  );
  const [bonusSummary, setBonusSummary] = useState<CompletedBonusState | null>(null);
  const [gameOverResult, setGameOverResult] = useState<MatchResult | null>(null);
  const [lostToBoss, setLostToBoss] = useState(false);

  const appStateRef = useRef<AppState>(appState);
  appStateRef.current = appState;

  const pendingDiveRef = useRef<PendingDive | null>(pendingDive);
  pendingDiveRef.current = pendingDive;

  const bonusConfigRef = useRef<ActiveBonusConfig | null>(bonusConfig);
  bonusConfigRef.current = bonusConfig;

  const resumingRef = useRef(false);

  const resetMatch = useMatchStore((s) => s.reset);
  const setMatchLives = useMatchStore((s) => s.setLives);

  const runLevelIndex = useRunStore((s) => s.levelIndex);
  const beginStage = useRunStore((s) => s.beginStage);
  const recordLevelWin = useRunStore((s) => s.recordLevelWin);
  const recordBonusScore = useRunStore((s) => s.recordBonusScore);
  const recordRunLoss = useRunStore((s) => s.recordRunLoss);
  const completeCampaignRun = useRunStore((s) => s.completeCampaignRun);
  const setLevelIndex = useRunStore((s) => s.setLevelIndex);
  const startRun = useRunStore((s) => s.startRun);
  const keyboardAssist = useSettingsStore((s) => s.keyboardAssist);

  const isCoarsePointer =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? Boolean(window.matchMedia('(pointer: coarse)')?.matches)
      : false;

  useEffect(() => {
    if (isCoarsePointer) return undefined;
    if (appState === 'playing' || appState === 'bonus') {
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
    if (appState === 'win' || appState === 'bonus_summary') {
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
    const levelNum = parseLevelNumber(l.id);
    const currentRun = useRunStore.getState();
    const isResumingSameActiveLevel =
      currentRun.canResume &&
      currentRun.resumeTarget.kind === 'level' &&
      currentRun.resumeTarget.levelNumber === levelNum;

    if (!isResumingSameActiveLevel) {
      startRun();
    }
    const nextLives = isResumingSameActiveLevel
      ? Math.min(3, Math.max(1, Math.round(currentRun.lives || 3)))
      : 3;

    beginStage(
      { kind: 'level', levelNumber: levelNum },
      { preserveLives: isResumingSameActiveLevel },
    );
    setInitialLives(nextLives);
    setPendingDive(null);
    resetMatch();
    setMatchLives(nextLives);
    setLevel(l);
    setMatchKey((k) => k + 1);
    setAppState('playing');
  };

  const handleResume = async () => {
    if (resumingRef.current) return;
    const { canResume, resumeTarget, lives, runId } = useRunStore.getState();
    if (!canResume) return;

    const safeLives = Math.min(3, Math.max(1, Math.round(lives || 3)));

    if (resumeTarget.kind === 'boss') {
      beginStage({ kind: 'boss' }, { preserveLives: true });
      setPendingDive(null);
      setBonusConfig(null);
      setBonusSummary(null);
      setLevel(null);
      setInitialLives(safeLives);
      resetMatch();
      setMatchLives(safeLives);
      setAppState('boss');
      return;
    }

    if (resumeTarget.kind === 'bonus') {
      const bonusSeed =
        resumeTarget.seed ?? deriveBonusSeed(runId, resumeTarget.zoneNumber);
      beginStage(
        { ...resumeTarget, seed: bonusSeed },
        { preserveLives: false },
      );
      setPendingDive(null);
      resetMatch();
      setLevel(null);
      setBonusSummary(null);
      setInitialLives(3);
      setBonusConfig({
        zoneNumber: resumeTarget.zoneNumber,
        runNonce: Date.now(),
        seed: bonusSeed,
        continuation: resumeTarget.continuation,
      });
      setAppState('bonus');
      return;
    }

    resumingRef.current = true;
    try {
      const targetNum = resumeTarget.levelNumber;
      let targetLevel: Level;
      try {
        targetLevel = await getLevel(`level-${targetNum}`);
      } catch {
        targetLevel = { ...FALLBACK_LEVEL, id: `level-${targetNum}` };
      }
      if (appStateRef.current !== 'menu') return;

      beginStage(
        { kind: 'level', levelNumber: targetNum },
        { preserveLives: true },
      );
      setPendingDive(null);
      setBonusConfig(null);
      setBonusSummary(null);
      setInitialLives(safeLives);
      resetMatch();
      setMatchLives(safeLives);
      setLevel(targetLevel);
      setMatchKey((k) => k + 1);
      setAppState('playing');
    } finally {
      resumingRef.current = false;
    }
  };

  const handleEnd = (r: MatchResult) => {
    // Guard against ghost callbacks if the player already quit to Menu or left 'playing'.
    if (appStateRef.current !== 'playing') return;

    const { correct, typed } = resolveKeystrokes(r);

    if (r.won) {
      const resolvedMastery =
        r.mastery ??
        calculateStageMastery({
          combatScore: r.score,
          clearTimeSec: r.clearTimeSec,
          accuracy: r.accuracy,
          charsTyped: r.charsTyped,
          livesRemaining: r.livesRemaining ?? 3,
          levelNumber: runLevelIndex,
        });
      const earnedStars = resolvedMastery.stars;

      // GameScene folds mastery bonuses into r.score once, avoiding double-counting.
      recordLevelWin(r.score, r.clearTimeSec, correct, typed, earnedStars);
      setInitialLives(3);
      const updatedRun = useRunStore.getState();
      const cumAcc = updatedRun.cumulativeAccuracy();

      const wr: WinResult = {
        levelName: level?.name ?? '',
        levelNumber: runLevelIndex,
        earnedThisLevel: r.score,
        clearTimeSec: r.clearTimeSec,
        accuracy: r.accuracy,
        runTotalScore: updatedRun.score,
        totalClearTimeSec: updatedRun.totalClearTimeSec,
        cumulativeAccuracy: cumAcc,
        stars: earnedStars,
        mastery: resolvedMastery,
      };
      void leaderboardService.recordRun({
        runId: updatedRun.runId,
        score: wr.runTotalScore,
        clearTimeSec: wr.totalClearTimeSec,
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
      const totalKeys = stateSnapshot.totalKeystrokes + typed;
      const blendedAccuracy =
        totalKeys > 0
          ? (stateSnapshot.totalCorrectChars + correct) / totalKeys
          : r.accuracy;

      void leaderboardService.recordRun({
        runId: stateSnapshot.runId,
        score: stateSnapshot.score + unbankedDelta,
        clearTimeSec: stateSnapshot.totalClearTimeSec + Math.max(0, r.clearTimeSec),
        accuracy: blendedAccuracy,
        maxLevel: Math.max(runLevelIndex, stateSnapshot.highestUnlocked),
      });

      recordRunLoss();
      setInitialLives(3);
      setGameOverResult(r);
      setLostToBoss(false);
      setAppState('gameover');
    }
  };

  const handleBossEnd = (r: MatchResult) => {
    if (appStateRef.current !== 'boss') return;

    const { correct, typed } = resolveKeystrokes(r);
    const stateSnapshot = useRunStore.getState();
    const totalKeys = stateSnapshot.totalKeystrokes + typed;
    const blendedAccuracy =
      totalKeys > 0
        ? (stateSnapshot.totalCorrectChars + correct) / totalKeys
        : r.accuracy;

    const bossMastery = r.won
      ? (r.mastery ??
        calculateStageMastery({
          combatScore: r.score,
          clearTimeSec: r.clearTimeSec,
          accuracy: r.accuracy,
          charsTyped: r.charsTyped,
          livesRemaining: r.livesRemaining ?? 3,
          levelNumber: FINAL_LEVEL,
          isBoss: true,
        }))
      : undefined;

    void leaderboardService.recordRun({
      runId: stateSnapshot.runId,
      score: stateSnapshot.score + r.score,
      clearTimeSec: stateSnapshot.totalClearTimeSec + Math.max(0, r.clearTimeSec),
      accuracy: blendedAccuracy,
      maxLevel: FINAL_LEVEL,
      defeatedBoss: r.won,
    });

    setInitialLives(3);
    resetMatch();
    if (r.won) {
      completeCampaignRun();
      setGameOverResult({ ...r, mastery: bossMastery });
      setAppState('champion');
    } else {
      recordRunLoss();
      setGameOverResult(r);
      setLostToBoss(true);
      setAppState('gameover');
    }
  };

  const handleReplayBoss = () => {
    beginStage({ kind: 'boss' }, { preserveLives: false });
    setInitialLives(3);
    resetMatch();
    setAppState('boss');
  };

  const handleNextLevel = async () => {
    const fromLevel = runLevelIndex;

    if (shouldTriggerBonusAfterLevel(fromLevel)) {
      const zoneNumber = getBonusZoneForLevel(fromLevel);
      const continuation = getBonusContinuationForLevel(fromLevel);
      const currentSnap = useRunStore.getState();
      const bonusSeed =
        currentSnap.resumeTarget.kind === 'bonus' &&
        currentSnap.resumeTarget.zoneNumber === zoneNumber &&
        typeof currentSnap.resumeTarget.seed === 'number'
          ? currentSnap.resumeTarget.seed
          : deriveBonusSeed(currentSnap.runId, zoneNumber);
      beginStage(
        { kind: 'bonus', zoneNumber, continuation, seed: bonusSeed },
        { preserveLives: false },
      );
      setInitialLives(3);
      setPendingDive(null);
      resetMatch();
      setLevel(null);
      setBonusSummary(null);
      setBonusConfig({
        zoneNumber,
        runNonce: Date.now(),
        seed: bonusSeed,
        continuation,
      });
      setAppState('bonus');
      return;
    }

    const clampedIndex = Math.min(fromLevel + 1, FINAL_LEVEL);
    setLevelIndex(clampedIndex);
    beginStage(
      { kind: 'level', levelNumber: clampedIndex },
      { preserveLives: false },
    );
    setInitialLives(3);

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

  const handleBonusEnd = (summary: BonusStageSummary) => {
    if (appStateRef.current !== 'bonus') return;

    recordBonusScore(summary.zoneNumber, summary.totalBonusPoints);
    const updatedRun = useRunStore.getState();

    if (updatedRun.score > 0) {
      void leaderboardService.recordRun({
        runId: updatedRun.runId,
        score: updatedRun.score,
        clearTimeSec: updatedRun.totalClearTimeSec,
        accuracy: updatedRun.cumulativeAccuracy(),
        maxLevel: Math.max(updatedRun.levelIndex, updatedRun.highestUnlocked),
      });
    }

    const continuation: BonusContinuation =
      bonusConfigRef.current?.continuation ??
      getBonusContinuationForLevel(summary.zoneNumber * 5);

    resetMatch();
    setBonusSummary({
      summary,
      runTotalScore: updatedRun.score,
      continuation,
    });
    setAppState('bonus_summary');
  };

  const handleContinueAfterBonus = async () => {
    const continuation = bonusSummary?.continuation;
    if (!continuation) {
      handleMenu();
      return;
    }

    if (continuation.kind === 'final_boss') {
      beginStage({ kind: 'boss' }, { preserveLives: false });
      setInitialLives(3);
      setBonusSummary(null);
      setBonusConfig(null);
      setLevel(null);
      setPendingDive({
        fromLevel: FINAL_LEVEL,
        toLevel: FINAL_LEVEL + 1,
        nextLevel: null,
        isBossDescent: true,
      });
      setAppState('diving');
      return;
    }

    const nextIdx = continuation.levelNumber;
    const fromLevel = Math.max(1, nextIdx - 1);
    setLevelIndex(nextIdx);
    beginStage({ kind: 'level', levelNumber: nextIdx }, { preserveLives: false });
    setInitialLives(3);

    let nextLevel: Level;
    try {
      nextLevel = await getLevel(`level-${nextIdx}`);
    } catch {
      nextLevel = { ...FALLBACK_LEVEL, id: `level-${nextIdx}` };
    }
    if (appStateRef.current !== 'bonus_summary') return;

    setBonusSummary(null);
    setBonusConfig(null);
    setPendingDive({
      fromLevel,
      toLevel: nextIdx,
      nextLevel,
      isBossDescent: false,
    });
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
    setBonusConfig(null);
    setBonusSummary(null);
    resetMatch();
    setLevel(null);
    setAppState('menu');
  };

  const handleReplay = () => {
    if (level) {
      const levelNum = parseLevelNumber(level.id);
      beginStage({ kind: 'level', levelNumber: levelNum }, { preserveLives: false });
      setInitialLives(3);
      setPendingDive(null);
      resetMatch();
      setMatchKey((k) => k + 1);
      setAppState('playing');
    }
  };

  const handleMenu = () => {
    setPendingDive(null);
    setBonusConfig(null);
    setBonusSummary(null);
    resetMatch();
    setLevel(null);
    setInitialLives(3);
    setAppState('menu');
  };

  const handleBossDev = () => {
    setPendingDive(null);
    setBonusConfig(null);
    setBonusSummary(null);
    resetMatch();
    setLevel(null);
    startRun();
    beginStage({ kind: 'boss' }, { preserveLives: false });
    setInitialLives(3);
    setAppState('boss');
  };

  if (appState === 'menu') {
    return (
      <Menu
        onPlay={handlePlay}
        onResume={handleResume}
        onBoss={handleBossDev}
      />
    );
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
    const showKeyboardAssist = isPlaying && keyboardAssist;
    return (
      <div className="gameplay-shell" data-testid="gameplay-shell">
        <div
          className="gameplay-viewport"
          data-testid="gameplay-viewport"
          aria-hidden={!isPlaying}
          style={{ pointerEvents: isPlaying ? 'auto' : 'none' }}
        >
          {isPlaying && <HUD onQuit={handleQuit} />}
          <PhaserGame
            level={level}
            matchKey={matchKey}
            initialLives={initialLives}
            active={isPlaying}
            onEnd={handleEnd}
          />
          {isPlaying && <PauseOverlay />}
        </div>
        {showKeyboardAssist && <KeyboardAssistDock />}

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
            {shouldTriggerBonusAfterLevel(runLevelIndex) && (
              <p
                data-testid="win-bonus-milestone-hint"
                style={{
                  marginTop: '-1rem',
                  fontSize: '0.86rem',
                  color: '#67e8f9',
                  fontWeight: 600,
                }}
              >
                {runLevelIndex >= FINAL_LEVEL
                  ? '🦪 Zone 6 Cleared! Complete the Clam & Pearl Bonus Stage before facing the Final Boss!'
                  : '🦪 Zone Cleared! Click Next Level for the Clam & Pearl Bonus Stage!'}
              </p>
            )}
            {runLevelIndex >= FINAL_LEVEL && (
              <button
                type="button"
                data-testid="win-zone6-bonus-btn"
                onClick={handleNextLevel}
                style={{
                  fontWeight: 'bold',
                  marginTop: '-0.75rem',
                  background: '#0e7490',
                  borderColor: '#67e8f9',
                }}
              >
                Continue to Zone 6 Bonus Stage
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

  if (appState === 'bonus' && bonusConfig) {
    return (
      <div className="gameplay-shell" data-testid="gameplay-shell">
        <div className="gameplay-viewport" data-testid="gameplay-viewport">
          <BonusGame
            zoneNumber={bonusConfig.zoneNumber}
            runNonce={bonusConfig.runNonce}
            seed={bonusConfig.seed}
            onQuit={handleQuit}
            onEnd={handleBonusEnd}
          />
          <PauseOverlay />
        </div>
        {keyboardAssist && <KeyboardAssistDock />}
      </div>
    );
  }

  if (appState === 'bonus_summary' && bonusSummary) {
    return (
      <BonusSummaryModal
        summary={bonusSummary.summary}
        runTotalScore={bonusSummary.runTotalScore}
        continuation={bonusSummary.continuation}
        onContinueCampaign={handleContinueAfterBonus}
        onMenu={handleMenu}
      />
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
      <div className="gameplay-shell" data-testid="gameplay-shell">
        <div className="gameplay-viewport" data-testid="gameplay-viewport">
          <HUD onQuit={handleQuit} isBoss />
          <BossGame initialLives={initialLives} onEnd={handleBossEnd} />
          <PauseOverlay />
        </div>
        {keyboardAssist && <KeyboardAssistDock />}
      </div>
    );
  }

  if (appState === 'champion' && gameOverResult) {
    const bossMastery =
      gameOverResult.mastery ??
      calculateStageMastery({
        combatScore: gameOverResult.score,
        clearTimeSec: gameOverResult.clearTimeSec,
        accuracy: gameOverResult.accuracy,
        charsTyped: gameOverResult.charsTyped,
        livesRemaining: gameOverResult.livesRemaining ?? 3,
        levelNumber: FINAL_LEVEL,
        isBoss: true,
      });

    return (
      <div className="menu" style={{ gap: '0.7rem' }}>
        <h1>🏆👑 CHAMPION!</h1>
        <p style={{ opacity: 0.85, margin: 0 }}>
          You defeated the Megalodon and conquered all 30 levels of the deep.
        </p>

        <div
          data-testid="boss-stars"
          aria-label={`${bossMastery.stars} of 3 stars`}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.28rem',
            padding: '0.55rem 1.25rem',
            borderRadius: '10px',
            background: 'rgba(12, 36, 72, 0.82)',
            border: '1px solid rgba(255, 209, 102, 0.45)',
            minWidth: 'min(92vw, 430px)',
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
            {formatStarGlyphs(bossMastery.stars)}
          </span>
          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#bae6fd' }}>
            {bossMastery.stars} / 3 Boss Mastery Stars · Clear Time{' '}
            {formatClearTime(gameOverResult.clearTimeSec)} · Precision{' '}
            {formatAccuracyPct(gameOverResult.accuracy)}
          </span>
          <span
            data-testid="boss-star-verdict"
            style={{
              fontSize: '0.75rem',
              color:
                bossMastery.stars >= 3
                  ? '#fde68a'
                  : bossMastery.stars >= 2
                    ? '#93c5fd'
                    : '#fca5a5',
              textAlign: 'center',
            }}
          >
            {describeStarVerdict(bossMastery, { isBoss: true })}
          </span>
          <div
            data-testid="boss-star-criteria"
            style={{
              width: '100%',
              paddingTop: '0.3rem',
              borderTop: '1px solid rgba(148, 163, 184, 0.22)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.16rem',
              fontSize: '0.75rem',
              textAlign: 'left',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#86efac' }}>
              <span>★ Defeat Megalodon</span>
              <strong>✓ Earned</strong>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                color: bossMastery.stars >= 2 ? '#86efac' : '#cbd5e1',
              }}
            >
              <span>
                ★★ Time ≤ {formatParTime(bossMastery.twoStarMaxClearSec)} &amp; Precision ≥{' '}
                {Math.round(bossMastery.twoStarMinAccuracy * 100)}%
              </span>
              <strong>
                Time {bossMastery.metTwoStarTime ? '✓' : '✗'} · Acc{' '}
                {bossMastery.metTwoStarAccuracy ? '✓' : '✗'}
              </strong>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                color: bossMastery.stars >= 3 ? '#fde68a' : '#cbd5e1',
              }}
            >
              <span>
                ★★★ Time ≤ {formatParTime(bossMastery.threeStarMaxClearSec)} &amp; Precision ≥{' '}
                {Math.round(bossMastery.threeStarMinAccuracy * 100)}%
              </span>
              <strong>
                Time {bossMastery.metThreeStarTime ? '✓' : '✗'} · Acc{' '}
                {bossMastery.metThreeStarAccuracy ? '✓' : '✗'}
              </strong>
            </div>
          </div>
        </div>

        <table style={{ margin: '0.35rem auto', textAlign: 'right' }}>
          <tbody>
            <tr>
              <td style={{ padding: '0.25rem 1rem', textAlign: 'left', opacity: 0.8 }}>Boss Score</td>
              <td style={{ padding: '0.25rem 1rem', fontWeight: 'bold' }}>{gameOverResult.score}</td>
            </tr>
            <tr>
              <td style={{ padding: '0.25rem 1rem', textAlign: 'left', opacity: 0.8 }}>Boss Clear Time</td>
              <td style={{ padding: '0.25rem 1rem' }}>
                {formatClearTime(gameOverResult.clearTimeSec)}
              </td>
            </tr>
            <tr>
              <td style={{ padding: '0.25rem 1rem', textAlign: 'left', opacity: 0.8 }}>Boss Accuracy</td>
              <td style={{ padding: '0.25rem 1rem' }}>{formatAccuracyPct(gameOverResult.accuracy)}</td>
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

  return (
    <Menu
      onPlay={handlePlay}
      onResume={handleResume}
      onBoss={handleBossDev}
    />
  );
}
