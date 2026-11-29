import { describe, it, expect, beforeEach } from 'vitest';
import {
  LEGACY_RUN_STORAGE_KEY,
  STARS_STORAGE_KEY,
  loadPersistedRunMeta,
  useRunStore,
} from './runStore';

beforeEach(() => {
  localStorage.removeItem(STARS_STORAGE_KEY);
  localStorage.removeItem(LEGACY_RUN_STORAGE_KEY);
  useRunStore.getState().resetStars();
  useRunStore.getState().startRun();
});

describe('runStore — startRun & runId', () => {
  it('resets all fields to initial values and mints a fresh runId', () => {
    const initialRunId = useRunStore.getState().runId;
    expect(initialRunId.length).toBeGreaterThan(0);

    useRunStore.getState().recordLevelWin(500, 18.4, 200, 220);
    useRunStore.getState().setLevelIndex(5);

    useRunStore.getState().startRun();
    const s = useRunStore.getState();

    expect(s.runId).not.toBe(initialRunId);
    expect(s.score).toBe(0);
    expect(s.levelBestScores).toEqual({});
    expect(s.levelBestClearTimes).toEqual({});
    expect(s.totalClearTimeSec).toBe(0);
    expect(s.levelIndex).toBe(1);
    expect(s.highestUnlocked).toBe(1);
    expect(s.totalCorrectChars).toBe(0);
    expect(s.totalKeystrokes).toBe(0);
    expect('bestWpm' in s).toBe(false);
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

  it('bumps highestUnlocked to levelIndex + 1 and caps at 30', () => {
    useRunStore.getState().setLevelIndex(3);
    useRunStore.getState().recordLevelWin(100, 24.0, 50, 60);
    expect(useRunStore.getState().highestUnlocked).toBe(4);

    useRunStore.getState().setLevelIndex(30);
    useRunStore.getState().recordLevelWin(100, 52.0, 50, 60);
    expect(useRunStore.getState().highestUnlocked).toBe(30);
  });

  it('accumulates totalCorrectChars and totalKeystrokes and preserves highestUnlocked', () => {
    useRunStore.getState().setLevelIndex(5);
    useRunStore.getState().recordLevelWin(100, 30.0, 100, 120);
    useRunStore.getState().setLevelIndex(2);
    useRunStore.getState().recordLevelWin(100, 20.0, 80, 90);
    const s = useRunStore.getState();
    expect(s.totalCorrectChars).toBe(180);
    expect(s.totalKeystrokes).toBe(210);
    expect(s.highestUnlocked).toBe(6);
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
