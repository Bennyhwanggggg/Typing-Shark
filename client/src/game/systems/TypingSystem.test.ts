import { describe, it, expect } from 'vitest';
import { TypingSystem } from './TypingSystem';
import type { Targetable } from './TypingSystem';

function makeEnemy(id: number, word: string, x: number): Targetable {
  return { id, word, x };
}

describe('TypingSystem', () => {
  it('locks on the leftmost enemy matching the first letter', () => {
    const sys = new TypingSystem();
    const enemies = [
      makeEnemy(1, 'shark', 200),
      makeEnemy(2, 'swim', 100),
      makeEnemy(3, 'fish', 300),
    ];
    const result = sys.pressLetter('s', enemies);
    expect(result).toEqual({ kind: 'lock', enemyId: 2 });
    expect(sys.state.activeId).toBe(2);
    expect(sys.state.typedLength).toBe(1);
  });

  it('tie-breaks by smallest id when x is equal', () => {
    const sys = new TypingSystem();
    const enemies = [
      makeEnemy(3, 'swim', 100),
      makeEnemy(1, 'shark', 100),
      makeEnemy(2, 'sea', 100),
    ];
    const result = sys.pressLetter('s', enemies);
    expect(result.kind).toBe('lock');
    if (result.kind === 'lock') expect(result.enemyId).toBe(1);
  });

  it('returns miss when no enemy starts with the pressed letter', () => {
    const sys = new TypingSystem();
    const enemies = [makeEnemy(1, 'fish', 200)];
    const result = sys.pressLetter('z', enemies);
    expect(result).toEqual({ kind: 'miss' });
    expect(sys.state.activeId).toBeNull();
  });

  it('progresses through locked enemy on correct letters', () => {
    const sys = new TypingSystem();
    const enemies = [makeEnemy(1, 'shark', 200)];
    sys.pressLetter('s', enemies);
    const r2 = sys.pressLetter('h', enemies);
    expect(r2).toEqual({ kind: 'progress', enemyId: 1, typedLength: 2 });
    expect(sys.state.typedLength).toBe(2);
  });

  it('returns miss on wrong letter while locked but KEEPS the lock', () => {
    const sys = new TypingSystem();
    const enemies = [makeEnemy(1, 'shark', 200)];
    sys.pressLetter('s', enemies);
    const r = sys.pressLetter('x', enemies);
    expect(r).toEqual({ kind: 'miss' });
    // Lock still active, typedLength unchanged at 1.
    expect(sys.state.activeId).toBe(1);
    expect(sys.state.typedLength).toBe(1);
  });

  it('returns complete and clears lock when full word is typed', () => {
    const sys = new TypingSystem();
    const enemies = [makeEnemy(1, 'hi', 200)];
    sys.pressLetter('h', enemies);
    const r = sys.pressLetter('i', enemies);
    expect(r).toEqual({ kind: 'complete', enemyId: 1, word: 'hi' });
    expect(sys.state.activeId).toBeNull();
    expect(sys.state.typedLength).toBe(0);
  });

  it('single-letter piranha completes immediately on first keystroke', () => {
    const sys = new TypingSystem();
    const enemies = [makeEnemy(5, 'e', 200)];
    const result = sys.pressLetter('e', enemies);
    expect(result).toEqual({ kind: 'complete', enemyId: 5, word: 'e' });
    expect(sys.state.activeId).toBeNull();
  });

  it('Backspace clears the lock', () => {
    const sys = new TypingSystem();
    const enemies = [makeEnemy(1, 'fish', 200)];
    sys.pressLetter('f', enemies);
    expect(sys.state.activeId).toBe(1);
    const r = sys.cancelLock();
    expect(r).toEqual({ kind: 'noop' });
    expect(sys.state.activeId).toBeNull();
    expect(sys.state.typedLength).toBe(0);
  });

  it('Tab with no lock returns noop', () => {
    const sys = new TypingSystem();
    const enemies = [makeEnemy(1, 'fish', 200)];
    expect(sys.switchLockSameLetter(enemies)).toEqual({ kind: 'noop' });
  });

  it('Tab rotates among enemies sharing the first letter', () => {
    const sys = new TypingSystem();
    const enemies = [
      makeEnemy(1, 'swim', 100),
      makeEnemy(2, 'shark', 200),
    ];
    // Lock on enemy 1 (leftmost s-word)
    sys.pressLetter('s', enemies);
    expect(sys.state.activeId).toBe(1);

    // Tab → switch to next by x ascending: enemy 2
    const r1 = sys.switchLockSameLetter(enemies);
    expect(r1.kind).toBe('lock');
    if (r1.kind === 'lock') expect(r1.enemyId).toBe(2);
    expect(sys.state.typedLength).toBe(1);

    // Tab again → wraps back to enemy 1
    const r2 = sys.switchLockSameLetter(enemies);
    expect(r2.kind).toBe('lock');
    if (r2.kind === 'lock') expect(r2.enemyId).toBe(1);
  });

  it('onEnemyRemoved clears lock when the active enemy is removed', () => {
    const sys = new TypingSystem();
    const enemies = [makeEnemy(1, 'fish', 200)];
    sys.pressLetter('f', enemies);
    expect(sys.state.activeId).toBe(1);
    sys.onEnemyRemoved(1);
    expect(sys.state.activeId).toBeNull();
  });

  it('onEnemyRemoved does nothing when a different enemy is removed', () => {
    const sys = new TypingSystem();
    const enemies = [makeEnemy(1, 'fish', 200)];
    sys.pressLetter('f', enemies);
    sys.onEnemyRemoved(99);
    expect(sys.state.activeId).toBe(1);
  });
});
