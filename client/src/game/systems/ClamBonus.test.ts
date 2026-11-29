import { describe, expect, it } from 'vitest';
import {
  BONUS_CLAM_COUNT,
  BONUS_DEFAULT_ACTIVE_WORDS,
  BONUS_DEFAULT_DURATION_SEC,
  BONUS_MAX_PEARLS,
  BONUS_MILESTONE_LEVELS,
  BONUS_MIN_PEARLS,
  CLAM_PEARL_EXTRA_POINTS,
  CLAM_SHELL_POINTS,
  ClamBonusSession,
  computeClamSeabedLayout,
  createBonusRng,
  getBonusZoneForLevel,
  isBonusMilestoneLevel,
  pickBonusWordsForZone,
  rectsOverlap,
  rollClamPearls,
} from './ClamBonus';

function typeWholeWord(session: ClamBonusSession, word: string) {
  let lastResult = session.pressLetter('');
  for (const ch of word) {
    lastResult = session.pressLetter(ch);
  }
  return lastResult;
}

describe('ClamBonus — 30-clam initialization & 5..7 pearl distribution', () => {
  it('spawns exact 30 clams with 30 unique lowercase words and 12 initial active WordPills', () => {
    const session = new ClamBonusSession({ zoneNumber: 2, seed: 42 });

    expect(session.clams).toHaveLength(BONUS_CLAM_COUNT);
    expect(session.getActiveClams()).toHaveLength(BONUS_DEFAULT_ACTIVE_WORDS);
    expect(session.getQueuedClams()).toHaveLength(
      BONUS_CLAM_COUNT - BONUS_DEFAULT_ACTIVE_WORDS,
    );
    expect(session.getOpenedClams()).toHaveLength(0);

    const uniqueIds = new Set(session.clams.map((c) => c.id));
    const uniqueWords = new Set(session.clams.map((c) => c.word));
    expect(uniqueIds.size).toBe(30);
    expect(uniqueWords.size).toBe(30);

    for (const clam of session.clams) {
      expect(clam.word).toMatch(/^[a-z]{3,13}$/);
      expect(clam.pointsAwarded).toBe(0);
    }
  });

  it('guarantees 5 <= pearlCount <= 7 and fair spatial distribution across 250 seeds', () => {
    const countsSeen = new Set<number>();
    const slotPearlHits = new Array<number>(BONUS_CLAM_COUNT).fill(0);

    for (let seed = 1; seed <= 250; seed++) {
      const rng = createBonusRng(seed * 7919);
      const { pearlCount, pearlFlags } = rollClamPearls(rng);

      expect(pearlCount).toBeGreaterThanOrEqual(BONUS_MIN_PEARLS);
      expect(pearlCount).toBeLessThanOrEqual(BONUS_MAX_PEARLS);
      expect(pearlFlags).toHaveLength(BONUS_CLAM_COUNT);

      const trueCount = pearlFlags.filter(Boolean).length;
      expect(trueCount).toBe(pearlCount);
      countsSeen.add(pearlCount);

      pearlFlags.forEach((hasPearl, idx) => {
        if (hasPearl) slotPearlHits[idx] += 1;
      });
    }

    // All three pearl counts (5, 6, 7) occur across seeds
    expect([...countsSeen].sort()).toEqual([5, 6, 7]);
    // Every single one of the 30 clam positions receives pearls across seeds (never biased to first indices)
    for (let idx = 0; idx < BONUS_CLAM_COUNT; idx++) {
      expect(slotPearlHits[idx]).toBeGreaterThan(15);
    }
  });

  it('scales word lengths smoothly by depth zone (Zone 1..6) with zero prefix-substring traps', () => {
    const z1Words = pickBonusWordsForZone(1, createBonusRng(101));
    const z5Words = pickBonusWordsForZone(5, createBonusRng(101));

    expect(z1Words).toHaveLength(30);
    expect(z5Words).toHaveLength(30);

    const avgLen = (arr: string[]) =>
      arr.reduce((sum, w) => sum + w.length, 0) / arr.length;
    expect(avgLen(z5Words)).toBeGreaterThan(avgLen(z1Words) + 2);

    for (let i = 0; i < z5Words.length; i++) {
      for (let j = i + 1; j < z5Words.length; j++) {
        expect(z5Words[i].startsWith(z5Words[j])).toBe(false);
        expect(z5Words[j].startsWith(z5Words[i])).toBe(false);
      }
    }
  });

  it('marks campaign milestone levels 5, 10, 15, 20, 25 and maps zones 1..6 accurately', () => {
    expect(BONUS_MILESTONE_LEVELS).toEqual([5, 10, 15, 20, 25]);
    for (let lv = 1; lv <= 30; lv++) {
      const expected = lv % 5 === 0 && lv < 30;
      expect(isBonusMilestoneLevel(lv)).toBe(expected);
    }
    expect(getBonusZoneForLevel(5)).toBe(1);
    expect(getBonusZoneForLevel(10)).toBe(2);
    expect(getBonusZoneForLevel(15)).toBe(3);
    expect(getBonusZoneForLevel(20)).toBe(4);
    expect(getBonusZoneForLevel(25)).toBe(5);
    expect(getBonusZoneForLevel(30)).toBe(6);
  });
});

describe('ClamBonus — non-overlapping seabed & WordPill coordinates', () => {
  it.each([
    [1024, 720],
    [1280, 720],
    [1280, 800],
    [1440, 900],
    [1920, 1080],
  ])(
    'places all 30 shells and WordPills cleanly inside %dx%d with zero pairwise overlap',
    (viewportW, viewportH) => {
      const words = pickBonusWordsForZone(6, createBonusRng(99)); // Longest 8-10 char words
      const slots = computeClamSeabedLayout(viewportW, viewportH, words);

      expect(slots).toHaveLength(30);

      for (let i = 0; i < slots.length; i++) {
        const a = slots[i];
        // Safe clearance below top HUD bar (y >= 115) and inside screen edges
        expect(a.pillBounds.top).toBeGreaterThanOrEqual(115);
        expect(a.pillBounds.left).toBeGreaterThanOrEqual(12);
        expect(a.pillBounds.right).toBeLessThanOrEqual(viewportW - 12);
        expect(a.shellBounds.bottom).toBeLessThanOrEqual(viewportH - 12);

        for (let j = i + 1; j < slots.length; j++) {
          const b = slots[j];
          expect(rectsOverlap(a.shellBounds, b.shellBounds, 8)).toBe(false);
          expect(rectsOverlap(a.pillBounds, b.pillBounds, 6)).toBe(false);
          expect(rectsOverlap(a.pillBounds, b.shellBounds, 2)).toBe(false);
          expect(rectsOverlap(b.pillBounds, a.shellBounds, 2)).toBe(false);
        }
      }
    },
  );
});

describe('ClamBonus — typing, instant queue reveal, pearl scoring & completion rules', () => {
  it('supports multi-word prefix narrowing, Backspace widening, Tab clear, and miss preservation', () => {
    const customWords = [
      'shark',
      'shell',
      'coral',
      ...pickBonusWordsForZone(1, createBonusRng(7)),
    ];
    const session = new ClamBonusSession({
      zoneNumber: 1,
      seed: 12,
      maxActiveWords: 30,
      words: customWords,
    });

    const r1 = session.pressLetter('s');
    expect(r1.kind).toBe('match');
    if (r1.kind === 'match') {
      expect(r1.typedPrefix).toBe('s');
      expect(r1.matchingIds.length).toBeGreaterThanOrEqual(2);
    }

    const r2 = session.pressLetter('h');
    expect(r2.kind).toBe('match');
    if (r2.kind === 'match') {
      expect(r2.typedPrefix).toBe('sh');
      expect(r2.matchingIds.length).toBe(2);
    }

    // Wrong key keeps 'sh' prefix intact
    const miss = session.pressLetter('z');
    expect(miss).toEqual({
      kind: 'miss',
      typedPrefix: 'sh',
      matchingIds: expect.any(Array),
    });
    expect(session.typing.typedPrefix).toBe('sh');

    // Narrow to 'sha' -> only 'shark'
    const r3 = session.pressLetter('a');
    expect(r3.kind).toBe('match');
    if (r3.kind === 'match') {
      expect(r3.matchingIds).toHaveLength(1);
    }

    // Backspace widens back to 'sh' (both 'shark' and 'shell')
    const bs = session.backspace();
    expect(bs.kind).toBe('backspaced');
    expect(bs.typedPrefix).toBe('sh');
    expect(bs.matchingIds).toHaveLength(2);

    // Clear prefix resets cleanly
    session.clearPrefix();
    expect(session.typing.typedPrefix).toBe('');
  });

  it('awards shell points on empty clams, substantial extra pearl points on pearl clams, and reveals queued clams immediately', () => {
    const session = new ClamBonusSession({
      zoneNumber: 1,
      seed: 2026,
      maxActiveWords: 10,
    });

    expect(session.getActiveClams()).toHaveLength(10);
    expect(session.getQueuedClams()).toHaveLength(20);

    // Open active clams until we hit at least one empty clam AND one pearl clam
    let openedEmpty = false;
    let openedPearl = false;

    while ((!openedEmpty || !openedPearl) && !session.isCompleted()) {
      const active = session.getActiveClams();
      const target =
        (!openedPearl && active.find((c) => c.hasPearl)) ||
        (!openedEmpty && active.find((c) => !c.hasPearl)) ||
        active[0];

      const queuedBefore = session.getQueuedClams().length;
      const res = typeWholeWord(session, target.word);

      expect(res.kind).toBe('opened');
      if (res.kind === 'opened') {
        expect(res.clam.id).toBe(target.id);
        expect(res.clam.status).toBe('opened');
        if (res.hasPearl) {
          openedPearl = true;
          expect(res.shellPoints).toBe(CLAM_SHELL_POINTS);
          expect(res.pearlBonusPoints).toBe(CLAM_PEARL_EXTRA_POINTS);
          expect(res.pointsEarned).toBe(CLAM_SHELL_POINTS + CLAM_PEARL_EXTRA_POINTS);
        } else {
          openedEmpty = true;
          expect(res.shellPoints).toBe(CLAM_SHELL_POINTS);
          expect(res.pearlBonusPoints).toBe(0);
          expect(res.pointsEarned).toBe(CLAM_SHELL_POINTS);
        }

        // Immediate reveal: as long as queued clams existed, one revealed synchronously!
        if (queuedBefore > 0) {
          expect(res.newlyActivatedClamId).not.toBeNull();
          expect(session.getActiveClams()).toHaveLength(10);
          expect(session.getQueuedClams()).toHaveLength(queuedBefore - 1);
        }
      }
    }

    expect(openedEmpty).toBe(true);
    expect(openedPearl).toBe(true);
  });

  it('completes early with all_opened when all 30/30 clams are opened before the timer expires', () => {
    const session = new ClamBonusSession({
      zoneNumber: 3,
      seed: 777,
      durationSec: BONUS_DEFAULT_DURATION_SEC,
      maxActiveWords: 12,
    });

    session.tick(4.5);
    for (let step = 0; step < BONUS_CLAM_COUNT; step++) {
      const active = session.getActiveClams();
      expect(active.length).toBeGreaterThan(0);
      const res = typeWholeWord(session, active[0].word);
      expect(res.kind).toBe('opened');
    }

    expect(session.isCompleted()).toBe(true);
    expect(session.getEndReason()).toBe('all_opened');

    const summary = session.getSummary();
    expect(summary.clamsOpened).toBe(30);
    expect(summary.pearlsFound).toBe(summary.totalPearls);
    expect(summary.shellPoints).toBe(30 * CLAM_SHELL_POINTS);
    expect(summary.pearlBonusPoints).toBe(summary.totalPearls * CLAM_PEARL_EXTRA_POINTS);
    expect(summary.totalBonusPoints).toBe(
      30 * CLAM_SHELL_POINTS + summary.totalPearls * CLAM_PEARL_EXTRA_POINTS,
    );
    expect(summary.remainingSec).toBeCloseTo(25.5, 5);

    // Further keystrokes or ticks after early completion are clean no-ops
    expect(session.pressLetter('a')).toEqual({ kind: 'noop' });
    session.tick(10);
    expect(session.getSummary().endReason).toBe('all_opened');
  });

  it('expires cleanly on timeout when countdown reaches 0s and respects pause', () => {
    const session = new ClamBonusSession({
      zoneNumber: 1,
      seed: 314,
      durationSec: 25,
    });

    // Open 2 clams
    typeWholeWord(session, session.getActiveClams()[0].word);
    typeWholeWord(session, session.getActiveClams()[0].word);

    // Start mid-word prefix, pause, verify clock freezes while paused
    const nextChar = session.getActiveClams()[0].word[0];
    session.pressLetter(nextChar);
    expect(session.typing.typedPrefix).toBe(nextChar);

    session.setPaused(true);
    session.tick(15);
    expect(session.getRemainingSec()).toBe(25);
    expect(session.pressLetter('a')).toEqual({ kind: 'noop' });

    // Resume and tick to expiry
    session.setPaused(false);
    session.tick(10);
    expect(session.getRemainingSec()).toBe(15);
    expect(session.isCompleted()).toBe(false);

    session.tick(16);
    expect(session.getRemainingSec()).toBe(0);
    expect(session.isCompleted()).toBe(true);
    expect(session.getEndReason()).toBe('timeout');
    expect(session.typing.typedPrefix).toBe('');
    expect(session.getSummary().clamsOpened).toBe(2);
  });
});
