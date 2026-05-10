import { describe, it, expect } from 'vitest';
import { TypingSystem } from './TypingSystem';
import { ScoringSystem } from './ScoringSystem';
import { ZapperSystem } from './ZapperSystem';
import type { Targetable } from './TypingSystem';

function makeEnemy(id: number, word: string, x: number): Targetable {
  return { id, word, x };
}

describe('TypingSystem + ScoringSystem integration', () => {
  it('enemy reaching diver clears lock and resets combo', () => {
    const typing = new TypingSystem();
    const scoring = new ScoringSystem();
    scoring.start(0);

    // Build combo up to multiplier 2
    for (let i = 0; i < 6; i++) scoring.onZap('fish', 'shark');
    expect(scoring.multiplier).toBe(2);

    // Lock a target
    const enemies = [makeEnemy(1, 'wave', 200)];
    typing.pressLetter('w', enemies);
    expect(typing.state.activeId).toBe(1);

    // Simulate enemy reaching diver: caller pattern from mechanics-rules.md §6
    scoring.onEnemyReachedDiver();
    typing.onEnemyRemoved(1);

    // Lock should be cleared
    expect(typing.state.activeId).toBeNull();
    expect(typing.state.typedLength).toBe(0);

    // Combo reset
    expect(scoring.combo).toBe(0);
    expect(scoring.multiplier).toBe(1);
  });

  it('zapper mid-word clears lock without affecting char counts', () => {
    const typing = new TypingSystem();
    const scoring = new ScoringSystem();
    scoring.start(0);

    const enemies = [
      makeEnemy(1, 'wave', 200),
      makeEnemy(2, 'reef', 300),
    ];

    // Lock on enemy 1 with 2 chars typed
    typing.pressLetter('w', enemies);
    typing.pressLetter('a', enemies);
    expect(typing.state.typedLength).toBe(2);

    const charsBefore = scoring.charsTyped;

    // Caller: onEnemyRemoved for all (zapper sweep)
    typing.onEnemyRemoved(1);
    typing.onEnemyRemoved(2);

    // Lock cleared
    expect(typing.state.activeId).toBeNull();
    // Scoring chars unchanged (zapper doesn't count chars)
    expect(scoring.charsTyped).toBe(charsBefore);
  });

  it('SPACE is ignored when zapper is not full (rule §7)', () => {
    // Mirrors GameScene.handleSpace gating: do nothing unless isFull().
    const typing = new TypingSystem();
    const scoring = new ScoringSystem();
    const zapper = new ZapperSystem();
    scoring.start(0);

    // Lock and type a few correct chars to build charge — but not to full.
    const enemies = [makeEnemy(1, 'reef', 200)];
    typing.pressLetter('r', enemies);
    scoring.onCorrectChar();
    zapper.gainOnZap('r'); // +2

    expect(zapper.isFull()).toBe(false);

    // Caller-side gate: when not full, SPACE is a no-op. Verify nothing changes.
    const chargeBefore = zapper.charge;
    const scoreBefore = scoring.score;
    const enemiesBefore = enemies.length;
    if (zapper.isFull()) {
      // (this branch must not run)
      throw new Error('zapper should not be full');
    }
    expect(zapper.charge).toBe(chargeBefore);
    expect(scoring.score).toBe(scoreBefore);
    expect(enemies.length).toBe(enemiesBefore);
    // Lock survives a no-op SPACE.
    expect(typing.state.activeId).toBe(1);
  });

  it('zapper-mid-word: full discharge clears lock, awards no-mult kills, drops charge to 0', () => {
    // Mirrors GameScene.handleSpace when isFull(): for each enemy
    // awardZapperKill + onEnemyRemoved + zapper.discharge().
    const typing = new TypingSystem();
    const scoring = new ScoringSystem();
    const zapper = new ZapperSystem();
    scoring.start(0);

    const enemies = [
      makeEnemy(1, 'wave', 200),
      makeEnemy(2, 'reef', 300),
      makeEnemy(3, 'fish', 400),
    ];

    // Lock onto enemy 1 with 2 chars typed.
    typing.pressLetter('w', enemies);
    scoring.onCorrectChar();
    typing.pressLetter('a', enemies);
    scoring.onCorrectChar();
    expect(typing.state.activeId).toBe(1);
    expect(typing.state.typedLength).toBe(2);

    // Force the zapper to be full (in real play this happens organically).
    zapper.charge = 100;
    expect(zapper.isFull()).toBe(true);

    const charsBefore = scoring.charsTyped;
    const correctBefore = scoring.charsCorrect;

    // Discharge sequence (matches GameScene.handleSpace exactly).
    for (const e of [...enemies].reverse()) {
      scoring.awardZapperKill(e.word, 'shark');
      typing.onEnemyRemoved(e.id);
    }
    enemies.length = 0;
    zapper.discharge();

    // Lock cleared.
    expect(typing.state.activeId).toBeNull();
    expect(typing.state.typedLength).toBe(0);
    // Charge reset.
    expect(zapper.charge).toBe(0);
    expect(zapper.isFull()).toBe(false);
    // Three zapper kills awarded base score (10 * word.length each, no mult).
    // wave=40, reef=40, fish=40 => +120 score.
    expect(scoring.score).toBe(120);
    // Combo advanced by 3 zapper kills (always clean per §7).
    expect(scoring.combo).toBe(3);
    // Char counters unchanged: SPACE doesn't count as a typed char.
    expect(scoring.charsTyped).toBe(charsBefore);
    expect(scoring.charsCorrect).toBe(correctBefore);
  });

  it('full word typed: correct chars tracked in scoring', () => {
    const typing = new TypingSystem();
    const scoring = new ScoringSystem();
    scoring.start(0);

    const enemies = [makeEnemy(1, 'cod', 200)];

    // Type each letter, recording correct chars
    typing.pressLetter('c', enemies);
    scoring.onCorrectChar();
    typing.pressLetter('o', enemies);
    scoring.onCorrectChar();
    const result = typing.pressLetter('d', enemies);
    scoring.onCorrectChar();

    expect(result).toEqual({ kind: 'complete', enemyId: 1, word: 'cod' });
    scoring.onZap('cod', 'shark');

    expect(scoring.charsCorrect).toBe(3);
    expect(scoring.score).toBe(30); // 10*3 * mult1
  });
});
