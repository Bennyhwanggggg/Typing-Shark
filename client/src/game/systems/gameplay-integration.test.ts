import { describe, it, expect } from 'vitest';
import { TypingSystem } from './TypingSystem';
import { ScoringSystem } from './ScoringSystem';
import { ZapperSystem } from './ZapperSystem';
import type { Targetable } from './TypingSystem';

function makeEnemy(id: number, word: string, x: number): Targetable {
  return { id, word, x };
}

describe('TypingSystem + ScoringSystem + ZapperSystem integration', () => {
  it('enemy reaching diver clears typedPrefix when no remaining enemy matches and resets combo', () => {
    const typing = new TypingSystem();
    const scoring = new ScoringSystem();
    scoring.start(0);

    // Build combo up to multiplier 2
    for (let i = 0; i < 6; i++) scoring.onZap('fish', 'shark');
    expect(scoring.multiplier).toBe(2);

    const enemies = [makeEnemy(1, 'wave', 200), makeEnemy(2, 'reef', 300)];
    typing.pressLetter('w', enemies);
    expect(typing.typedPrefix).toBe('w');

    // Enemy 1 reaches diver; only 'reef' remains
    scoring.onEnemyReachedDiver();
    const remaining = enemies.filter((e) => e.id !== 1);
    typing.onEnemyRemoved(1, remaining);

    expect(typing.typedPrefix).toBe('');
    expect(typing.typedLength).toBe(0);
    expect(scoring.combo).toBe(0);
    expect(scoring.multiplier).toBe(1);
  });

  it('enemy reaching diver preserves typedPrefix when another active enemy still matches', () => {
    const typing = new TypingSystem();
    const scoring = new ScoringSystem();
    scoring.start(0);

    const enemies = [
      makeEnemy(1, 'shark', 120),
      makeEnemy(2, 'shell', 280),
    ];
    typing.pressLetter('s', enemies);
    scoring.onCorrectChar();
    typing.pressLetter('h', enemies);
    scoring.onCorrectChar();

    // Closer shark hits diver, but 'shell' still matches 'sh'
    scoring.onEnemyReachedDiver();
    const remaining = enemies.filter((e) => e.id !== 1);
    typing.onEnemyRemoved(1, remaining);

    expect(typing.typedPrefix).toBe('sh');
    expect(typing.getMatchingIds(remaining)).toEqual([2]);

    // Player finishes 'shell' seamlessly from 'sh'
    typing.pressLetter('e', remaining);
    scoring.onCorrectChar();
    typing.pressLetter('l', remaining);
    scoring.onCorrectChar();
    const done = typing.pressLetter('l', remaining);
    scoring.onCorrectChar();
    expect(done).toEqual({ kind: 'complete', enemyId: 2, word: 'shell' });
  });

  it('Backspace widens prefix to switch target cleanly without counting typed/missed chars', () => {
    const typing = new TypingSystem();
    const scoring = new ScoringSystem();
    scoring.start(0);

    const enemies = [
      makeEnemy(1, 'shark', 240),
      makeEnemy(2, 'shell', 180),
    ];

    // Type 'sha' (narrows to 'shark'), then Backspace to 'sh' and finish 'shell'
    typing.pressLetter('s', enemies);
    scoring.onCorrectChar();
    typing.pressLetter('h', enemies);
    scoring.onCorrectChar();
    typing.pressLetter('a', enemies);
    scoring.onCorrectChar();

    const typedBeforeBackspace = scoring.charsTyped;
    const back = typing.backspace(enemies);
    expect(back).toEqual({
      kind: 'backspaced',
      typedPrefix: 'sh',
      matchingIds: [2, 1],
    });
    expect(scoring.charsTyped).toBe(typedBeforeBackspace);

    typing.pressLetter('e', enemies);
    scoring.onCorrectChar();
    typing.pressLetter('l', enemies);
    scoring.onCorrectChar();
    const done = typing.pressLetter('l', enemies);
    scoring.onCorrectChar();
    expect(done).toEqual({ kind: 'complete', enemyId: 2, word: 'shell' });
    scoring.onZap('shell', 'shark');

    expect(scoring.snapshot(1000).accuracy).toBe(1);
    expect(scoring.score).toBe(50);
  });

  it('SPACE is ignored when zapper is not full, preserving typedPrefix', () => {
    const typing = new TypingSystem();
    const scoring = new ScoringSystem();
    const zapper = new ZapperSystem();
    scoring.start(0);

    const enemies = [makeEnemy(1, 'reef', 200)];
    typing.pressLetter('r', enemies);
    scoring.onCorrectChar();
    zapper.gainOnZap('r'); // +2

    expect(zapper.isFull()).toBe(false);
    expect(typing.typedPrefix).toBe('r');
  });

  it('zapper full discharge clears typedPrefix, awards base kills, and drops charge to 0', () => {
    const typing = new TypingSystem();
    const scoring = new ScoringSystem();
    const zapper = new ZapperSystem();
    scoring.start(0);

    const enemies = [
      makeEnemy(1, 'wave', 200),
      makeEnemy(2, 'wall', 260),
      makeEnemy(3, 'fish', 400),
    ];

    typing.pressLetter('w', enemies);
    scoring.onCorrectChar();
    typing.pressLetter('a', enemies);
    scoring.onCorrectChar();
    expect(typing.typedPrefix).toBe('wa');
    expect(typing.getMatchingIds(enemies)).toEqual([1, 2]);

    zapper.charge = 100;
    expect(zapper.isFull()).toBe(true);

    const charsBefore = scoring.charsTyped;
    const correctBefore = scoring.charsCorrect;

    for (const e of [...enemies].reverse()) {
      scoring.awardZapperKill(e.word, 'shark');
    }
    enemies.length = 0;
    typing.clearPrefix();
    zapper.discharge();

    expect(typing.typedPrefix).toBe('');
    expect(typing.typedLength).toBe(0);
    expect(zapper.charge).toBe(0);
    expect(zapper.isFull()).toBe(false);
    expect(scoring.score).toBe(120);
    expect(scoring.combo).toBe(3);
    expect(scoring.charsTyped).toBe(charsBefore);
    expect(scoring.charsCorrect).toBe(correctBefore);
  });

  it('wrong letter mid-prefix records miss in ScoringSystem while keeping typedPrefix active', () => {
    const typing = new TypingSystem();
    const scoring = new ScoringSystem();
    scoring.start(0);

    const enemies = [makeEnemy(1, 'cod', 200)];

    typing.pressLetter('c', enemies);
    scoring.onCorrectChar();

    const miss = typing.pressLetter('z', enemies);
    expect(miss.kind).toBe('miss');
    scoring.onMiss();
    expect(typing.typedPrefix).toBe('c');

    typing.pressLetter('o', enemies);
    scoring.onCorrectChar();
    const done = typing.pressLetter('d', enemies);
    scoring.onCorrectChar();

    expect(done).toEqual({ kind: 'complete', enemyId: 1, word: 'cod' });
    expect(scoring.charsTyped).toBe(4);
    expect(scoring.charsCorrect).toBe(3);
  });
});
