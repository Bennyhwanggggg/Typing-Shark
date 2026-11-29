import { describe, it, expect } from 'vitest';
import { TypingSystem } from './TypingSystem';
import type { Targetable } from './TypingSystem';

function makeEnemy(id: number, word: string, x: number): Targetable {
  return { id, word, x };
}

describe('TypingSystem — multi-word prefix matching', () => {
  it('simultaneously matches all active enemies sharing the typed prefix, sorted by proximity', () => {
    const sys = new TypingSystem();
    const enemies = [
      makeEnemy(1, 'shark', 300),
      makeEnemy(2, 'shell', 180),
      makeEnemy(3, 'fish', 120),
      makeEnemy(4, 'shore', 240),
    ];

    const r1 = sys.pressLetter('s', enemies);
    expect(r1).toEqual({
      kind: 'match',
      typedPrefix: 's',
      matchingIds: [2, 4, 1],
    });
    expect(sys.state).toEqual({ typedPrefix: 's', typedLength: 1, matchedIds: [2, 4, 1] });
  });

  it('narrows the candidate set naturally as subsequent letters disambiguate words', () => {
    const sys = new TypingSystem();
    const enemies = [
      makeEnemy(1, 'swim', 150),
      makeEnemy(2, 'shark', 250),
      makeEnemy(3, 'shell', 200),
    ];

    expect(sys.pressLetter('s', enemies)).toEqual({
      kind: 'match',
      typedPrefix: 's',
      matchingIds: [1, 3, 2],
    });

    // 'h' eliminates 'swim', leaving 'shell' and 'shark'
    expect(sys.pressLetter('h', enemies)).toEqual({
      kind: 'match',
      typedPrefix: 'sh',
      matchingIds: [3, 2],
    });

    // 'a' narrows down to 'shark' alone
    expect(sys.pressLetter('a', enemies)).toEqual({
      kind: 'match',
      typedPrefix: 'sha',
      matchingIds: [2],
    });
  });

  it('completes the word and resets typedPrefix to "" on exact match', () => {
    const sys = new TypingSystem();
    const enemies = [
      makeEnemy(1, 'shark', 250),
      makeEnemy(2, 'shell', 200),
    ];

    sys.pressLetter('s', enemies);
    sys.pressLetter('h', enemies);
    sys.pressLetter('e', enemies);
    sys.pressLetter('l', enemies);
    const done = sys.pressLetter('l', enemies);

    expect(done).toEqual({ kind: 'complete', enemyId: 2, word: 'shell' });
    expect(sys.state).toEqual({ typedPrefix: '', typedLength: 0, matchedIds: [] });
    expect(sys.getMatchingIds(enemies)).toEqual([]);
  });

  it('tie-breaks duplicate full-word matches by smallest x (closest to diver), then smallest id', () => {
    const sys = new TypingSystem();
    const enemies = [
      makeEnemy(10, 'reef', 320),
      makeEnemy(4, 'reef', 160),
      makeEnemy(2, 'reef', 160),
      makeEnemy(7, 'reed', 140),
    ];

    sys.pressLetter('r', enemies);
    sys.pressLetter('e', enemies);
    sys.pressLetter('e', enemies);
    const done = sys.pressLetter('f', enemies);

    expect(done).toEqual({ kind: 'complete', enemyId: 2, word: 'reef' });
    expect(sys.typedPrefix).toBe('');
  });

  it('evaluates proximity dynamically at completion time if a faster enemy overtakes another', () => {
    const sys = new TypingSystem();
    const slow = makeEnemy(1, 'wave', 200);
    const fast = makeEnemy(2, 'wave', 300);
    const enemies = [slow, fast];

    sys.pressLetter('w', enemies);
    sys.pressLetter('a', enemies);
    sys.pressLetter('v', enemies);

    // Fast shark overtakes slow shark before final letter
    fast.x = 140;
    const done = sys.pressLetter('e', enemies);
    expect(done).toEqual({ kind: 'complete', enemyId: 2, word: 'wave' });
  });

  it('deterministically completes exact shorter word when prefix-substring ("cat" vs "catch") is on screen', () => {
    const sys = new TypingSystem();
    const enemies = [
      makeEnemy(1, 'catch', 150),
      makeEnemy(2, 'cat', 260),
    ];

    expect(sys.pressLetter('c', enemies)).toEqual({
      kind: 'match',
      typedPrefix: 'c',
      matchingIds: [1, 2],
    });
    expect(sys.pressLetter('a', enemies)).toEqual({
      kind: 'match',
      typedPrefix: 'ca',
      matchingIds: [1, 2],
    });

    // 'cat' is an exact full-word match, so it completes deterministically and resets prefix
    expect(sys.pressLetter('t', enemies)).toEqual({
      kind: 'complete',
      enemyId: 2,
      word: 'cat',
    });
    expect(sys.typedPrefix).toBe('');
  });

  it('single-letter piranha completes immediately on first keystroke and resets typedPrefix', () => {
    const sys = new TypingSystem();
    const enemies = [
      makeEnemy(1, 'shark', 150),
      makeEnemy(5, 'e', 220),
    ];

    const r = sys.pressLetter('e', enemies);
    expect(r).toEqual({ kind: 'complete', enemyId: 5, word: 'e' });
    expect(sys.typedPrefix).toBe('');
  });

  it('single-letter piranha completes deterministically even if a shark shares that leading letter', () => {
    const sys = new TypingSystem();
    const enemies = [
      makeEnemy(1, 'shark', 150),
      makeEnemy(2, 's', 280),
    ];

    const r = sys.pressLetter('s', enemies);
    expect(r).toEqual({ kind: 'complete', enemyId: 2, word: 's' });
    expect(sys.typedPrefix).toBe('');
  });

  it('returns miss when typedPrefix is empty and no enemy starts with the pressed letter', () => {
    const sys = new TypingSystem();
    const enemies = [makeEnemy(1, 'fish', 200)];

    const r = sys.pressLetter('z', enemies);
    expect(r).toEqual({ kind: 'miss', typedPrefix: '', matchingIds: [] });
    expect(sys.typedPrefix).toBe('');
  });

  it('preserves existing typedPrefix and candidate set on wrong keystroke mid-word', () => {
    const sys = new TypingSystem();
    const enemies = [
      makeEnemy(1, 'shark', 250),
      makeEnemy(2, 'shell', 180),
    ];

    sys.pressLetter('s', enemies);
    sys.pressLetter('h', enemies);

    const miss = sys.pressLetter('z', enemies);
    expect(miss).toEqual({
      kind: 'miss',
      typedPrefix: 'sh',
      matchingIds: [2, 1],
    });
    expect(sys.state).toEqual({ typedPrefix: 'sh', typedLength: 2, matchedIds: [2, 1] });

    // Next valid letter continues from 'sh' seamlessly
    const next = sys.pressLetter('a', enemies);
    expect(next).toEqual({
      kind: 'match',
      typedPrefix: 'sha',
      matchingIds: [1],
    });
  });

  it('Backspace progressively removes one character and widens the candidate set', () => {
    const sys = new TypingSystem();
    const enemies = [
      makeEnemy(1, 'swim', 140),
      makeEnemy(2, 'shell', 200),
      makeEnemy(3, 'shark', 260),
      makeEnemy(4, 'coral', 300),
    ];

    sys.pressLetter('s', enemies);
    sys.pressLetter('h', enemies);
    sys.pressLetter('a', enemies);
    expect(sys.getMatchingIds(enemies)).toEqual([3]);

    // Backspace: 'sha' -> 'sh' (widens back to 'shell' + 'shark')
    expect(sys.backspace(enemies)).toEqual({
      kind: 'backspaced',
      typedPrefix: 'sh',
      matchingIds: [2, 3],
    });

    // Backspace: 'sh' -> 's' (widens back to 'swim' + 'shell' + 'shark')
    expect(sys.backspace(enemies)).toEqual({
      kind: 'backspaced',
      typedPrefix: 's',
      matchingIds: [1, 2, 3],
    });

    // Backspace: 's' -> '' (clears all candidates)
    expect(sys.backspace(enemies)).toEqual({
      kind: 'backspaced',
      typedPrefix: '',
      matchingIds: [],
    });

    // Extra Backspace when already empty is a no-op
    expect(sys.backspace(enemies)).toEqual({
      kind: 'noop',
      typedPrefix: '',
      matchingIds: [],
    });
  });

  it('clearPrefix clears multi-character typedPrefix immediately (Zapper / Tab)', () => {
    const sys = new TypingSystem();
    const enemies = [makeEnemy(1, 'harpoon', 200)];

    sys.pressLetter('h', enemies);
    sys.pressLetter('a', enemies);
    sys.pressLetter('r', enemies);
    expect(sys.typedPrefix).toBe('har');

    expect(sys.clearPrefix()).toEqual({ kind: 'noop' });
    expect(sys.state).toEqual({ typedPrefix: '', typedLength: 0, matchedIds: [] });
  });

  it('onEnemyRemoved keeps typedPrefix active when another remaining enemy still matches', () => {
    const sys = new TypingSystem();
    const enemies = [
      makeEnemy(1, 'shark', 150),
      makeEnemy(2, 'shell', 280),
      makeEnemy(3, 'fish', 320),
    ];

    sys.pressLetter('s', enemies);
    sys.pressLetter('h', enemies);
    expect(sys.typedPrefix).toBe('sh');

    // Enemy 1 ('shark') hits the diver; enemy 2 ('shell') still starts with 'sh'
    const remaining = enemies.filter((e) => e.id !== 1);
    sys.onEnemyRemoved(1, remaining);

    expect(sys.typedPrefix).toBe('sh');
    expect(sys.getMatchingIds(remaining)).toEqual([2]);
  });

  it('onEnemyRemoved clears typedPrefix automatically when zero remaining enemies match (with remainingEnemies)', () => {
    const sys = new TypingSystem();
    const enemies = [
      makeEnemy(1, 'shark', 150),
      makeEnemy(2, 'fish', 280),
    ];

    sys.pressLetter('s', enemies);
    sys.pressLetter('h', enemies);
    expect(sys.typedPrefix).toBe('sh');

    const remaining = enemies.filter((e) => e.id !== 1);
    sys.onEnemyRemoved(1, remaining);

    expect(sys.state).toEqual({ typedPrefix: '', typedLength: 0, matchedIds: [] });
    expect(sys.getMatchingIds(remaining)).toEqual([]);
  });

  it('onEnemyRemoved clears typedPrefix even when remainingEnemies is omitted and last candidate dies', () => {
    const sys = new TypingSystem();
    const enemies = [
      makeEnemy(1, 'shark', 150),
      makeEnemy(2, 'shell', 260),
      makeEnemy(3, 'fish', 300),
    ];

    sys.pressLetter('s', enemies);
    sys.pressLetter('h', enemies);
    expect(sys.state).toEqual({ typedPrefix: 'sh', typedLength: 2, matchedIds: [1, 2] });

    // First matching enemy dies without passing remainingEnemies -> 'shell' (#2) still matched
    sys.onEnemyRemoved(1);
    expect(sys.state).toEqual({ typedPrefix: 'sh', typedLength: 2, matchedIds: [2] });

    // Last matching enemy dies without passing remainingEnemies -> resets state cleanly!
    sys.onEnemyRemoved(2);
    expect(sys.state).toEqual({ typedPrefix: '', typedLength: 0, matchedIds: [] });

    // Subsequent typing on remaining 'fish' starts fresh without a false miss
    expect(sys.pressLetter('f', [enemies[2]])).toEqual({
      kind: 'match',
      typedPrefix: 'f',
      matchingIds: [3],
    });
  });

  it('onEnemyRemoved ignores removal of an unrelated non-matching enemy', () => {
    const sys = new TypingSystem();
    const enemies = [
      makeEnemy(1, 'shark', 200),
      makeEnemy(2, 'fish', 120),
    ];

    sys.pressLetter('s', enemies);
    const remaining = enemies.filter((e) => e.id !== 2);
    sys.onEnemyRemoved(2, remaining);

    expect(sys.typedPrefix).toBe('s');
    expect(sys.getMatchingIds(remaining)).toEqual([1]);
  });

  it('normalizes uppercase input letters and ignores non-alphabetic keys', () => {
    const sys = new TypingSystem();
    const enemies = [makeEnemy(1, 'Kelp', 200)];

    expect(sys.pressLetter('1', enemies)).toEqual({ kind: 'noop' });
    expect(sys.pressLetter('', enemies)).toEqual({ kind: 'noop' });
    expect(sys.pressLetter('K', enemies)).toEqual({
      kind: 'match',
      typedPrefix: 'k',
      matchingIds: [1],
    });
  });
});
