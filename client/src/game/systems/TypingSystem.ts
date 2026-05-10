/**
 * TypingSystem — pure TypeScript, no Phaser dependency.
 * Implements all lock-acquisition, progression, mismatch, Backspace, and Tab
 * rules from mechanics-rules.md §2–§5.
 */

export interface Targetable {
  id: number;
  word: string;
  /** x position — used only for leftmost-first ordering (closest to diver). */
  x: number;
}

export type TypeResult =
  | { kind: 'noop' }
  | { kind: 'lock'; enemyId: number }
  | { kind: 'progress'; enemyId: number; typedLength: number }
  | { kind: 'complete'; enemyId: number; word: string }
  | { kind: 'miss' };

export class TypingSystem {
  activeId: number | null = null;
  typedLength = 0;
  lockLetter: string | null = null;

  /** Expose read-only state for tests. */
  get state(): { activeId: number | null; typedLength: number } {
    return { activeId: this.activeId, typedLength: this.typedLength };
  }

  /**
   * Process a single lowercase letter keypress.
   * Follows mechanics-rules.md §2 (no lock) and §3 (locked).
   *
   * NOTE: charsTyped / charsCorrect bookkeeping lives in ScoringSystem.
   * GameScene calls ScoringSystem after inspecting the TypeResult.
   */
  pressLetter(letter: string, enemies: Targetable[]): TypeResult {
    const L = letter.toLowerCase();

    // ── §3 Lock progression ──────────────────────────────────────────────────
    if (this.activeId !== null) {
      const target = enemies.find((e) => e.id === this.activeId);
      if (!target) {
        // Target disappeared — cancel and re-apply §2.
        this.activeId = null;
        this.typedLength = 0;
        this.lockLetter = null;
        return this.pressLetter(letter, enemies);
      }

      if (target.word[this.typedLength] === L) {
        this.typedLength++;
        if (this.typedLength === target.word.length) {
          // Complete!
          const result: TypeResult = {
            kind: 'complete',
            enemyId: target.id,
            word: target.word,
          };
          this.activeId = null;
          this.typedLength = 0;
          this.lockLetter = null;
          return result;
        }
        return { kind: 'progress', enemyId: target.id, typedLength: this.typedLength };
      } else {
        // Wrong letter — keep lock, do NOT change typedLength.
        return { kind: 'miss' };
      }
    }

    // ── §2 Lock acquisition ──────────────────────────────────────────────────
    const candidates = enemies.filter((e) => e.word[0].toLowerCase() === L);
    if (candidates.length === 0) {
      return { kind: 'miss' };
    }

    // Pick smallest x (closest to diver), tie-break by smallest id.
    const best = candidates.reduce((a, b) => {
      if (a.x !== b.x) return a.x < b.x ? a : b;
      return a.id < b.id ? a : b;
    });

    this.activeId = best.id;
    this.typedLength = 1;
    this.lockLetter = L;

    // Single-letter piranha: complete immediately.
    if (best.word.length === 1) {
      this.activeId = null;
      this.typedLength = 0;
      this.lockLetter = null;
      return { kind: 'complete', enemyId: best.id, word: best.word };
    }

    return { kind: 'lock', enemyId: best.id };
  }

  /**
   * Backspace — cancel the current lock.
   * mechanics-rules.md §4: not counted as a typed char.
   */
  cancelLock(): TypeResult {
    this.activeId = null;
    this.typedLength = 0;
    this.lockLetter = null;
    return { kind: 'noop' };
  }

  /**
   * Tab — rotate among enemies sharing the locked first letter.
   * mechanics-rules.md §5.
   */
  switchLockSameLetter(enemies: Targetable[]): TypeResult {
    if (this.activeId === null || this.lockLetter === null) {
      return { kind: 'noop' };
    }

    const candidates = enemies
      .filter((e) => e.word[0].toLowerCase() === this.lockLetter)
      .sort((a, b) => (a.x !== b.x ? a.x - b.x : a.id - b.id));

    if (candidates.length === 0) return { kind: 'noop' };

    const currentIndex = candidates.findIndex((e) => e.id === this.activeId);
    const nextIndex = (currentIndex + 1) % candidates.length;
    const next = candidates[nextIndex];

    this.activeId = next.id;
    this.typedLength = 1;
    // lockLetter unchanged.

    return { kind: 'lock', enemyId: next.id };
  }

  /**
   * Called by GameScene when an enemy is removed (zapped or reached diver).
   * mechanics-rules.md §6.
   */
  onEnemyRemoved(id: number): void {
    if (this.activeId === id) {
      this.activeId = null;
      this.typedLength = 0;
      this.lockLetter = null;
    }
  }
}
