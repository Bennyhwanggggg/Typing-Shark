import { describe, it, expect, beforeEach } from 'vitest';
import { useMatchStore } from './matchStore';

beforeEach(() => {
  useMatchStore.getState().reset();
});

describe('matchStore', () => {
  it('has correct initial state with clearTimeSec and no wpm', () => {
    const s = useMatchStore.getState();
    expect(s.score).toBe(0);
    expect(s.clearTimeSec).toBe(0);
    expect('wpm' in s).toBe(false);
    expect(s.accuracy).toBe(1);
    expect(s.lives).toBe(3);
    expect(s.status).toBe('idle');
    expect(s.winner).toBe(false);
    expect(s.combo).toBe(0);
    expect(s.multiplier).toBe(1);
    expect(s.zapperPct).toBe(0);
    expect(s.paused).toBe(false);
    expect(s.fishProcessed).toBe(0);
  });

  it('setStats updates score, clearTimeSec, accuracy, combo, multiplier', () => {
    useMatchStore.getState().setStats({
      score: 100,
      clearTimeSec: 19.4,
      accuracy: 0.9,
      combo: 3,
      multiplier: 2,
    });
    const s = useMatchStore.getState();
    expect(s.score).toBe(100);
    expect(s.clearTimeSec).toBe(19.4);
    expect(s.accuracy).toBe(0.9);
    expect(s.combo).toBe(3);
    expect(s.multiplier).toBe(2);
  });

  it('setLives(0) sets lives to 0', () => {
    useMatchStore.getState().setLives(0);
    expect(useMatchStore.getState().lives).toBe(0);
  });

  it('setZapper(75) sets zapperPct to 75', () => {
    useMatchStore.getState().setZapper(75);
    expect(useMatchStore.getState().zapperPct).toBe(75);
  });

  it('setPaused(true) sets paused to true', () => {
    useMatchStore.getState().setPaused(true);
    expect(useMatchStore.getState().paused).toBe(true);
  });

  it('setPaused(false) sets paused to false', () => {
    useMatchStore.getState().setPaused(true);
    useMatchStore.getState().setPaused(false);
    expect(useMatchStore.getState().paused).toBe(false);
  });

  it('end(true) sets status to ended and winner to true', () => {
    useMatchStore.getState().end(true);
    const s = useMatchStore.getState();
    expect(s.status).toBe('ended');
    expect(s.winner).toBe(true);
  });

  it('end(false) sets winner to false', () => {
    useMatchStore.getState().end(false);
    expect(useMatchStore.getState().winner).toBe(false);
  });

  it('setFishProcessed(n) sets fishProcessed', () => {
    useMatchStore.getState().setFishProcessed(7);
    expect(useMatchStore.getState().fishProcessed).toBe(7);
  });

  it('reset() restores all fields to initial state', () => {
    useMatchStore.getState().setStats({
      score: 999,
      clearTimeSec: 48.2,
      accuracy: 0.5,
      combo: 15,
      multiplier: 4,
    });
    useMatchStore.getState().setZapper(100);
    useMatchStore.getState().setPaused(true);
    useMatchStore.getState().end(true);
    useMatchStore.getState().setFishProcessed(12);
    useMatchStore.getState().reset();
    const s = useMatchStore.getState();
    expect(s.score).toBe(0);
    expect(s.clearTimeSec).toBe(0);
    expect(s.accuracy).toBe(1);
    expect(s.lives).toBe(3);
    expect(s.combo).toBe(0);
    expect(s.multiplier).toBe(1);
    expect(s.zapperPct).toBe(0);
    expect(s.paused).toBe(false);
    expect(s.status).toBe('idle');
    expect(s.winner).toBe(false);
    expect(s.fishProcessed).toBe(0);
  });
});
