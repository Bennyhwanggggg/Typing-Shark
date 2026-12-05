import { describe, it, expect, beforeEach } from 'vitest';
import {
  LEGACY_RUN_STORAGE_KEY,
  PROGRESS_STORAGE_KEY,
  STARS_STORAGE_KEY,
  loadPersistedRunMeta,
  useRunStore,
} from './runStore';

beforeEach(() => {
  localStorage.clear();
  useRunStore.getState().resetProgress();
});

describe('runStore — startRun, resetProgress & localStorage persistence', () => {
  it('startRun resets active-run stats and mints a fresh runId while preserving unlocked levels, stars & all-time bests', () => {
    const initialRunId = useRunStore.getState().runId;
    expect(initialRunId.length).toBeGreaterThan(0);

    useRunStore.getState().setLevelIndex(1);
    useRunStore.getState().recordLevelWin(500, 18.4, 200, 220, 3);
    useRunStore.getState().beginStage({ kind: 'level', levelNumber: 2 });
    useRunStore.getState().setActiveRunLives(2);

    expect(useRunStore.getState().canResume).toBe(true);
    expect(useRunStore.getState().lives).toBe(2);
    expect(useRunStore.getState().highestUnlocked).toBe(2);

    useRunStore.getState().startRun();
    const s = useRunStore.getState();

    expect(s.runId).not.toBe(initialRunId);
    expect(s.score).toBe(0);
    expect(s.levelBestScores).toEqual({});
    expect(s.levelBestClearTimes).toEqual({});
    expect(s.totalClearTimeSec).toBe(0);
    expect(s.levelIndex).toBe(1);
    expect(s.lives).toBe(3);
    expect(s.canResume).toBe(false);
    // Permanent campaign progress is preserved across non-destructive New Run
    expect(s.highestUnlocked).toBe(2);
    expect(s.levelStars).toEqual({ 1: 3 });
    expect(s.campaignBestScores).toEqual({ 1: 500 });
    expect(s.totalCorrectChars).toBe(0);
    expect(s.totalKeystrokes).toBe(0);
    expect('bestWpm' in s).toBe(false);
  });

  it('persists active run across hydrateFromStorage (page reload) and clears everything on resetProgress', () => {
    const store = useRunStore.getState();
    store.beginStage({ kind: 'level', levelNumber: 1 });
    store.recordLevelWin(640, 17.2, 48, 50, 3);

    // After winning Level 1, saved resumeTarget automatically points to Level 2
    expect(useRunStore.getState().resumeTarget).toEqual({
      kind: 'level',
      levelNumber: 2,
    });

    // Enter Level 2 and lose one life mid-level -> saved lives = 2
    useRunStore.getState().beginStage({ kind: 'level', levelNumber: 2 });
    useRunStore.getState().setActiveRunLives(2);
    const savedRunId = useRunStore.getState().runId;

    expect(localStorage.getItem(PROGRESS_STORAGE_KEY)).toBeTruthy();

    // Simulate page reload by mutating in-memory state and re-hydrating from storage
    useRunStore.setState({
      score: 0,
      levelIndex: 1,
      lives: 3,
      canResume: false,
      highestUnlocked: 1,
      levelStars: {},
    });
    useRunStore.getState().hydrateFromStorage();

    const rehydrated = useRunStore.getState();
    expect(rehydrated.runId).toBe(savedRunId);
    expect(rehydrated.canResume).toBe(true);
    expect(rehydrated.levelIndex).toBe(2);
    expect(rehydrated.lives).toBe(2);
    expect(rehydrated.score).toBe(640);
    expect(rehydrated.highestUnlocked).toBe(2);
    expect(rehydrated.levelStars).toEqual({ 1: 3 });
    expect(rehydrated.campaignBestScores).toEqual({ 1: 640 });

    // Explicit destructive reset wipes unlocked levels, stars, best scores & storage
    useRunStore.getState().resetProgress();
    const afterReset = useRunStore.getState();
    expect(afterReset.highestUnlocked).toBe(1);
    expect(afterReset.levelStars).toEqual({});
    expect(afterReset.campaignBestScores).toEqual({});
    expect(afterReset.canResume).toBe(false);
    expect(afterReset.score).toBe(0);
    expect(localStorage.getItem(PROGRESS_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(STARS_STORAGE_KEY)).toBeNull();
  });
});

describe('runStore — recordLevelWin, clear-time tracking & replay inflation guard', () => {
  it('increments score and totalClearTimeSec across distinct levels', () => {
    useRunStore.getState().setLevelIndex(1);
    useRunStore.getState().recordLevelWin(300, 17.5, 100, 110);
    expect(useRunStore.getState().score).toBe(300);
    expect(useRunStore.getState().totalClearTimeSec).toBeCloseTo(17.5);

    useRunStore.getState().setLevelIndex(2);
    useRunStore.getState().recordLevelWin(200, 22.0, 80, 90);
    expect(useRunStore.getState().score).toBe(500);
    expect(useRunStore.getState().totalClearTimeSec).toBeCloseTo(39.5);
  });

  it('prevents replay score farming while keeping best (fastest) clear time per level', () => {
    const store = useRunStore.getState();
    store.setLevelIndex(1);
    store.recordLevelWin(300, 21.0, 100, 110);
    expect(useRunStore.getState().score).toBe(300);
    expect(useRunStore.getState().totalClearTimeSec).toBeCloseTo(21.0);

    // Replaying Level 1 slower & lower score neither inflates score nor worsens best clear time
    useRunStore.getState().recordLevelWin(250, 26.5, 95, 105);
    expect(useRunStore.getState().score).toBe(300);
    expect(useRunStore.getState().totalClearTimeSec).toBeCloseTo(21.0);

    // Replaying Level 1 faster & higher score banks +75 delta and updates best clear time to 16.4s
    useRunStore.getState().recordLevelWin(375, 16.4, 120, 125);
    expect(useRunStore.getState().score).toBe(375);
    expect(useRunStore.getState().totalClearTimeSec).toBeCloseTo(16.4);
  });

  it('bumps highestUnlocked on normal wins, gates zone-end milestones behind recordBonusScore, and persists deterministic bonus seeds', () => {
    useRunStore.getState().setLevelIndex(3);
    useRunStore.getState().recordLevelWin(100, 24.0, 50, 60);
    expect(useRunStore.getState().highestUnlocked).toBe(4);
    expect(useRunStore.getState().resumeTarget).toEqual({
      kind: 'level',
      levelNumber: 4,
    });

    // Zone-end milestone Level 5 MUST NOT unlock Level 6 until Zone 1 Bonus completes!
    useRunStore.getState().setLevelIndex(5);
    useRunStore.getState().recordLevelWin(200, 28.0, 50, 55);
    expect(useRunStore.getState().highestUnlocked).toBe(5);
    const z1Target = useRunStore.getState().resumeTarget;
    expect(z1Target).toEqual({
      kind: 'bonus',
      zoneNumber: 1,
      continuation: { kind: 'next_level', levelNumber: 6 },
      seed: expect.any(Number),
    });
    const z1SeedBeforeReload =
      z1Target.kind === 'bonus' ? z1Target.seed : undefined;
    expect(z1SeedBeforeReload).toBeGreaterThan(0);

    // Simulate mid-bonus reload -> seed stays identical
    useRunStore.getState().hydrateFromStorage();
    expect(useRunStore.getState().resumeTarget).toEqual(z1Target);

    // Completing Zone 1 Bonus now unlocks Level 6!
    useRunStore.getState().recordBonusScore(1, 450);
    expect(useRunStore.getState().highestUnlocked).toBe(6);
    expect(useRunStore.getState().resumeTarget).toEqual({
      kind: 'level',
      levelNumber: 6,
    });

    useRunStore.getState().setLevelIndex(30);
    useRunStore.getState().recordLevelWin(100, 52.0, 50, 60);
    expect(useRunStore.getState().highestUnlocked).toBe(30);
    expect(useRunStore.getState().resumeTarget).toEqual({
      kind: 'bonus',
      zoneNumber: 6,
      continuation: { kind: 'final_boss' },
      seed: expect.any(Number),
    });

    useRunStore.getState().recordBonusScore(6, 600);
    expect(useRunStore.getState().resumeTarget).toEqual({ kind: 'boss' });

    useRunStore.getState().completeCampaignRun();
    expect(useRunStore.getState().canResume).toBe(false);
    expect(useRunStore.getState().highestUnlocked).toBe(30);
  });

  it('recordRunLoss terminates the dead active run (canResume=false, fresh runId, score=0) while preserving permanent unlocks & stars', () => {
    const store = useRunStore.getState();
    const deadRunId = store.runId;
    store.beginStage({ kind: 'level', levelNumber: 1 });
    store.recordLevelWin(550, 18.0, 45, 46, 3);
    store.beginStage({ kind: 'level', levelNumber: 2 });
    store.setActiveRunLives(1);

    useRunStore.getState().recordRunLoss();
    const afterLoss = useRunStore.getState();

    expect(afterLoss.canResume).toBe(false);
    expect(afterLoss.runId).not.toBe(deadRunId);
    expect(afterLoss.score).toBe(0);
    expect(afterLoss.levelBestScores).toEqual({});
    expect(afterLoss.lives).toBe(3);
    // Permanent campaign progress survives Game Over
    expect(afterLoss.highestUnlocked).toBe(2);
    expect(afterLoss.levelStars).toEqual({ 1: 3 });
    expect(afterLoss.campaignBestScores).toEqual({ 1: 550 });

    const persisted = loadPersistedRunMeta();
    expect(persisted.activeRun).toBeNull();
    expect(persisted.highestUnlocked).toBe(2);
    expect(persisted.levelStars).toEqual({ 1: 3 });
  });

  it('accumulates totalCorrectChars and totalKeystrokes and preserves highestUnlocked', () => {
    useRunStore.getState().setLevelIndex(4);
    useRunStore.getState().recordLevelWin(100, 30.0, 100, 120);
    useRunStore.getState().setLevelIndex(2);
    useRunStore.getState().recordLevelWin(100, 20.0, 80, 90);
    const s = useRunStore.getState();
    expect(s.totalCorrectChars).toBe(180);
    expect(s.totalKeystrokes).toBe(210);
    expect(s.highestUnlocked).toBe(5);
  });

  it('loads legacy localStorage payloads containing obsolete bestWpm/wpm fields cleanly without error', () => {
    const legacyPayload = JSON.stringify({
      state: {
        levelStars: { '1': 3, '2': 2, '99': 9 },
        highestUnlocked: 8,
        bestWpm: 74.2,
        wpm: 68.1,
      },
      version: 0,
    });
    localStorage.setItem(LEGACY_RUN_STORAGE_KEY, legacyPayload);
    localStorage.setItem(STARS_STORAGE_KEY, JSON.stringify({ '2': 3, '3': 1 }));

    const meta = loadPersistedRunMeta();
    expect(meta.highestUnlocked).toBe(8);
    expect(meta.levelStars).toEqual({ 1: 3, 2: 3, 3: 1 });
  });
});

describe('runStore — cumulativeAccuracy & setLevelIndex', () => {
  it('returns 1 when no keystrokes have been recorded and accumulates across wins', () => {
    expect(useRunStore.getState().cumulativeAccuracy()).toBe(1);
    useRunStore.getState().recordLevelWin(100, 18.0, 80, 100);
    useRunStore.getState().recordLevelWin(100, 22.0, 90, 100);
    expect(useRunStore.getState().cumulativeAccuracy()).toBeCloseTo(0.85);

    useRunStore.getState().setLevelIndex(7);
    expect(useRunStore.getState().levelIndex).toBe(7);
  });
});
