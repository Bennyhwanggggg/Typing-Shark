import { describe, it, expect, beforeEach } from 'vitest';
import { useRunStore } from './runStore';

beforeEach(() => {
  useRunStore.getState().startRun();
});

describe('runStore — startRun', () => {
  it('resets all fields to initial values', () => {
    // Dirty the store first.
    useRunStore.getState().recordLevelWin(500, 80, 200, 220);
    useRunStore.getState().setLevelIndex(5);

    useRunStore.getState().startRun();
    const s = useRunStore.getState();

    expect(s.score).toBe(0);
    expect(s.levelIndex).toBe(1);
    expect(s.highestUnlocked).toBe(1);
    expect(s.bestWpm).toBe(0);
    expect(s.totalCorrectChars).toBe(0);
    expect(s.totalKeystrokes).toBe(0);
  });
});

describe('runStore — recordLevelWin', () => {
  it('increments score by earned amount', () => {
    useRunStore.getState().recordLevelWin(300, 60, 100, 110);
    expect(useRunStore.getState().score).toBe(300);

    useRunStore.getState().recordLevelWin(200, 55, 80, 90);
    expect(useRunStore.getState().score).toBe(500);
  });

  it('bumps highestUnlocked to levelIndex + 1', () => {
    useRunStore.getState().setLevelIndex(3);
    useRunStore.getState().recordLevelWin(100, 50, 50, 60);
    expect(useRunStore.getState().highestUnlocked).toBe(4);
  });

  it('does not exceed highestUnlocked cap of 30', () => {
    useRunStore.getState().setLevelIndex(30);
    useRunStore.getState().recordLevelWin(100, 50, 50, 60);
    expect(useRunStore.getState().highestUnlocked).toBe(30);
  });

  it('keeps best wpm across multiple wins', () => {
    useRunStore.getState().recordLevelWin(100, 60, 100, 110);
    useRunStore.getState().recordLevelWin(100, 45, 80, 90);
    expect(useRunStore.getState().bestWpm).toBe(60);
  });

  it('accumulates totalCorrectChars and totalKeystrokes', () => {
    useRunStore.getState().recordLevelWin(100, 60, 100, 120);
    useRunStore.getState().recordLevelWin(100, 60, 80, 90);
    const s = useRunStore.getState();
    expect(s.totalCorrectChars).toBe(180);
    expect(s.totalKeystrokes).toBe(210);
  });

  it('highestUnlocked only grows, never shrinks', () => {
    useRunStore.getState().setLevelIndex(5);
    useRunStore.getState().recordLevelWin(100, 60, 50, 60);
    expect(useRunStore.getState().highestUnlocked).toBe(6);

    // Play a lower level — highestUnlocked should not decrease.
    useRunStore.getState().setLevelIndex(2);
    useRunStore.getState().recordLevelWin(100, 60, 50, 60);
    expect(useRunStore.getState().highestUnlocked).toBe(6);
  });
});

describe('runStore — cumulativeAccuracy', () => {
  it('returns 1 when no keystrokes have been recorded', () => {
    expect(useRunStore.getState().cumulativeAccuracy()).toBe(1);
  });

  it('returns correctChars / keystrokes', () => {
    useRunStore.getState().recordLevelWin(100, 60, 90, 100);
    expect(useRunStore.getState().cumulativeAccuracy()).toBeCloseTo(0.9);
  });

  it('accumulates correctly across multiple wins', () => {
    useRunStore.getState().recordLevelWin(100, 60, 80, 100);
    useRunStore.getState().recordLevelWin(100, 60, 90, 100);
    // 170 correct / 200 keystrokes = 0.85
    expect(useRunStore.getState().cumulativeAccuracy()).toBeCloseTo(0.85);
  });
});

describe('runStore — setLevelIndex', () => {
  it('sets the current level index', () => {
    useRunStore.getState().setLevelIndex(7);
    expect(useRunStore.getState().levelIndex).toBe(7);
  });
});
