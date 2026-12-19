/**
 * TypingSystem — pure TypeScript, no Phaser dependency.
 * Implements dynamic multi-word prefix matching across all active targets,
 * proximity-based completion tie-breaking, miss preservation, progressive
 * Backspace widening, Tab prefix clear, and mid-prefix target removal.
 */

export interface Targetable {
  id: number;
  word: string;
  /** x position — used for leftmost-first ordering (closest to diver at x = 80). */
  x: number;
}

export type TypeResult =
  | { kind: 'noop' }
  | { kind: 'match'; typedPrefix: string; matchingIds: number[] }
  | { kind: 'complete'; enemyId: number; word: string }
  | { kind: 'miss'; typedPrefix: string; matchingIds: number[] };

export type BackspaceResult =
  | { kind: 'noop'; typedPrefix: ''; matchingIds: [] }
  | { kind: 'backspaced'; typedPrefix: string; matchingIds: number[] };

export interface TypingCueSnapshot {
  targetWord: string | null;
  typedPrefix: string;
  nextKey: string | null;
  mode: 'locked' | 'suggested' | 'idle';
}

function sortByProximity<T extends Targetable>(targets: readonly T[]): T[] {
  return [...targets].sort((a, b) => (a.x !== b.x ? a.x - b.x : a.id - b.id));
}

/**
 * Derives the live next-key typing cue for Keyboard Assist Mode from the
 * active target pool and current `typedPrefix`.
 */
export function computeTypingCue(
  targets: readonly Targetable[],
  typedPrefix: string,
): TypingCueSnapshot {
  if (typedPrefix.length > 0) {
    const matches = sortByProximity(
      targets.filter((t) => t.word.toLowerCase().startsWith(typedPrefix)),
    );
    const primary = matches[0];
    if (primary) {
      const nextChar = primary.word.charAt(typedPrefix.length).toLowerCase() || null;
      return {
        targetWord: primary.word,
        typedPrefix,
        nextKey: nextChar,
        mode: 'locked',
      };
    }
  }

  if (targets.length > 0) {
    const closest = sortByProximity(targets)[0];
    return {
      targetWord: closest.word,
      typedPrefix: '',
      nextKey: closest.word.charAt(0).toLowerCase() || null,
      mode: 'suggested',
    };
  }

  return {
    targetWord: null,
    typedPrefix: '',
    nextKey: null,
    mode: 'idle',
  };
}

export function typingCuesEqual(
  a: TypingCueSnapshot | null,
  b: TypingCueSnapshot,
): boolean {
  if (!a) return false;
  return (
    a.targetWord === b.targetWord &&
    a.typedPrefix === b.typedPrefix &&
    a.nextKey === b.nextKey &&
    a.mode === b.mode
  );
}

export class TypingSystem {
  typedPrefix = '';
  matchedIds: number[] = [];

  get typedLength(): number {
    return this.typedPrefix.length;
  }

  /** Expose read-only state snapshot for tests and inspection. */
  get state(): { typedPrefix: string; typedLength: number; matchedIds: number[] } {
    return {
      typedPrefix: this.typedPrefix,
      typedLength: this.typedPrefix.length,
      matchedIds: [...this.matchedIds],
    };
  }

  private resetState(): void {
    this.typedPrefix = '';
    this.matchedIds = [];
  }

  /**
   * Return all active target IDs matching the current non-empty typedPrefix,
   * ordered closest-to-diver first (ascending x, tie-broken by ascending id).
   */
  getMatchingIds(enemies: readonly Targetable[]): number[] {
    if (this.typedPrefix.length === 0) return [];
    return sortByProximity(
      enemies.filter((e) => e.word.toLowerCase().startsWith(this.typedPrefix)),
    ).map((e) => e.id);
  }

  /**
   * Synchronizes `matchedIds` (and clears stale `typedPrefix` if zero active
   * targets still match) after target movement, overtake, or external changes.
   */
  syncTargets(enemies: readonly Targetable[]): number[] {
    if (this.typedPrefix.length === 0) {
      if (this.matchedIds.length > 0) this.matchedIds = [];
      return [];
    }
    const liveMatches = this.getMatchingIds(enemies);
    if (liveMatches.length === 0) {
      this.resetState();
      return [];
    }
    this.matchedIds = liveMatches;
    return [...liveMatches];
  }

  /**
   * Process a single letter keypress against all active targets simultaneously.
   *
   * NOTE: charsTyped / charsCorrect bookkeeping lives in ScoringSystem.
   * Scenes call ScoringSystem after inspecting the TypeResult.
   */
  pressLetter(letter: string, enemies: readonly Targetable[]): TypeResult {
    this.syncTargets(enemies);

    const ch = letter.toLowerCase();
    if (ch.length !== 1 || ch < 'a' || ch > 'z') {
      return { kind: 'noop' };
    }

    const nextPrefix = this.typedPrefix + ch;
    const candidates = sortByProximity(
      enemies.filter((e) => e.word.toLowerCase().startsWith(nextPrefix)),
    );

    if (candidates.length === 0) {
      // Wrong letter: keep existing typedPrefix and its candidate set intact.
      const currentMatches = this.getMatchingIds(enemies);
      this.matchedIds = currentMatches;
      return {
        kind: 'miss',
        typedPrefix: this.typedPrefix,
        matchingIds: currentMatches,
      };
    }

    // Exact full-word match completes the closest matching target immediately
    // (including 1-letter piranhas and prefix-substring cases like "cat"/"catch")
    // and resets typedPrefix to "".
    const exactMatches = candidates.filter((e) => e.word.toLowerCase() === nextPrefix);
    if (exactMatches.length > 0) {
      const best = exactMatches[0];
      this.resetState();
      return { kind: 'complete', enemyId: best.id, word: best.word };
    }

    this.typedPrefix = nextPrefix;
    this.matchedIds = candidates.map((e) => e.id);
    return {
      kind: 'match',
      typedPrefix: nextPrefix,
      matchingIds: [...this.matchedIds],
    };
  }

  /**
   * Backspace — remove the last character from typedPrefix, widening the
   * candidate set back to all active enemies matching the shorter prefix
   * (or clearing to "" when length reaches 0). Not counted as a typed/missed char.
   */
  backspace(enemies: readonly Targetable[]): BackspaceResult {
    if (this.typedPrefix.length === 0) {
      return { kind: 'noop', typedPrefix: '', matchingIds: [] };
    }

    this.typedPrefix = this.typedPrefix.slice(0, -1);
    if (this.typedPrefix.length === 0) {
      this.matchedIds = [];
      return { kind: 'backspaced', typedPrefix: '', matchingIds: [] };
    }

    const matchingIds = this.getMatchingIds(enemies);
    if (matchingIds.length === 0) {
      this.resetState();
      return { kind: 'backspaced', typedPrefix: '', matchingIds: [] };
    }

    this.matchedIds = matchingIds;
    return {
      kind: 'backspaced',
      typedPrefix: this.typedPrefix,
      matchingIds: [...matchingIds],
    };
  }

  /**
   * Clear the entire typedPrefix immediately (used by Shark Zapper discharge
   * and Tab clear-prefix shortcut). Not counted as a typed/missed char.
   */
  clearPrefix(): TypeResult {
    this.resetState();
    return { kind: 'noop' };
  }

  /**
   * Called when an enemy dies or hits the diver while typedPrefix may be active.
   * Keeps typedPrefix active as long as >= 1 remaining active enemy still starts
   * with typedPrefix; clears typedPrefix automatically if zero still match
   * (works both when `remainingEnemies` is passed and when omitted).
   */
  onEnemyRemoved(removedId: number, remainingEnemies?: readonly Targetable[]): void {
    if (this.typedPrefix.length === 0) return;

    this.matchedIds = this.matchedIds.filter((id) => id !== removedId);
    if (remainingEnemies) {
      this.matchedIds = sortByProximity(
        remainingEnemies.filter(
          (e) => e.id !== removedId && e.word.toLowerCase().startsWith(this.typedPrefix),
        ),
      ).map((e) => e.id);
    }

    if (this.matchedIds.length === 0) {
      this.resetState();
    }
  }
}
