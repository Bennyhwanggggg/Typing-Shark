import { describe, expect, it } from 'vitest';
import {
  BONUS_CLAM_COUNT,
  BONUS_DEFAULT_ACTIVE_WORDS,
  BONUS_DEFAULT_DURATION_SEC,
  BONUS_MAX_PEARLS,
  BONUS_MILESTONE_LEVELS,
  BONUS_MIN_PEARLS,
  CLAM_PEARL_POINTS,
  CLAM_SHELL_POINTS,
  ClamBonusSession,
  computeClamSeabedLayout,
  createBonusRng,
  getBonusContinuationForLevel,
  getBonusZoneForLevel,
  isBonusMilestoneLevel,
  pickBonusLetters,
  pickBonusWordsForZone,
  rectsOverlap,
  rollClamPearls,
  shouldTriggerBonusAfterLevel,
} from './ClamBonus';

describe('ClamBonus — 24 single-character clams & 5..7 pearl distribution', () => {
  it('spawns exact 24 clams (<= 26) with 24 distinct single lowercase [a-z] characters', () => {
    expect(BONUS_CLAM_COUNT).toBe(24);
    expect(BONUS_CLAM_COUNT).toBeLessThanOrEqual(26);
    expect(CLAM_SHELL_POINTS).toBe(0);

    const session = new ClamBonusSession({ zoneNumber: 2, seed: 42 });

    expect(session.clams).toHaveLength(BONUS_CLAM_COUNT);
    expect(session.getActiveClams()).toHaveLength(BONUS_DEFAULT_ACTIVE_WORDS);
    expect(session.getQueuedClams()).toHaveLength(0);
    expect(session.getOpenedClams()).toHaveLength(0);

    const uniqueIds = new Set(session.clams.map((c) => c.id));
    const uniqueLetters = new Set(session.clams.map((c) => c.word));
    expect(uniqueIds.size).toBe(BONUS_CLAM_COUNT);
    expect(uniqueLetters.size).toBe(BONUS_CLAM_COUNT);

    for (const clam of session.clams) {
      expect(clam.word).toHaveLength(1);
      expect(clam.word).toMatch(/^[a-z]$/);
      expect(clam.pointsAwarded).toBe(0);
    }
  });

  it('rejects multi-character words and duplicates in pickBonusLetters / pickBonusWordsForZone', () => {
    const letters = pickBonusLetters(createBonusRng(101), BONUS_CLAM_COUNT, [
      'shark',
      'a',
      'A',
      'pearl',
      '1',
      'z',
    ]);
    expect(letters).toHaveLength(BONUS_CLAM_COUNT);
    expect(letters[0]).toBe('a');
    expect(letters[1]).toBe('z');
    expect(new Set(letters).size).toBe(BONUS_CLAM_COUNT);
    for (const ch of letters) {
      expect(ch).toMatch(/^[a-z]$/);
    }

    for (const zone of [1, 2, 3, 4, 5, 6] as const) {
      const zoneLetters = pickBonusWordsForZone(zone, createBonusRng(zone * 37));
      expect(zoneLetters).toHaveLength(BONUS_CLAM_COUNT);
      expect(new Set(zoneLetters).size).toBe(BONUS_CLAM_COUNT);
      for (const ch of zoneLetters) {
        expect(ch).toMatch(/^[a-z]$/);
      }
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

    expect([...countsSeen].sort()).toEqual([5, 6, 7]);
    for (let idx = 0; idx < BONUS_CLAM_COUNT; idx++) {
      expect(slotPearlHits[idx]).toBeGreaterThan(20);
    }
  });

  it('marks all 6 campaign zone ends (5, 10, 15, 20, 25, 30) and maps continuation cleanly', () => {
    expect(BONUS_MILESTONE_LEVELS).toEqual([5, 10, 15, 20, 25, 30]);
    for (let lv = 1; lv <= 30; lv++) {
      const expected = lv % 5 === 0;
      expect(shouldTriggerBonusAfterLevel(lv)).toBe(expected);
      expect(isBonusMilestoneLevel(lv)).toBe(expected);
    }
    expect(getBonusZoneForLevel(5)).toBe(1);
    expect(getBonusZoneForLevel(10)).toBe(2);
    expect(getBonusZoneForLevel(15)).toBe(3);
    expect(getBonusZoneForLevel(20)).toBe(4);
    expect(getBonusZoneForLevel(25)).toBe(5);
    expect(getBonusZoneForLevel(30)).toBe(6);

    expect(getBonusContinuationForLevel(5)).toEqual({
      kind: 'next_level',
      levelNumber: 6,
    });
    expect(getBonusContinuationForLevel(25)).toEqual({
      kind: 'next_level',
      levelNumber: 26,
    });
    expect(getBonusContinuationForLevel(30)).toEqual({
      kind: 'final_boss',
    });
  });
});

describe('ClamBonus — non-overlapping seabed & single-character WordPill coordinates', () => {
  it.each([
    [1024, 720],
    [1280, 504],
    [1280, 720],
    [1280, 800],
    [1440, 660],
    [1440, 900],
    [1920, 1080],
  ])(
    'places all 24 shells and single-letter pills cleanly inside %dx%d with zero pairwise overlap',
    (viewportW, viewportH) => {
      const letters = pickBonusWordsForZone(6, createBonusRng(99));
      const slots = computeClamSeabedLayout(viewportW, viewportH, letters);

      expect(slots).toHaveLength(BONUS_CLAM_COUNT);

      for (let i = 0; i < slots.length; i++) {
        const a = slots[i];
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

describe('ClamBonus — one-keystroke opening, zero empty-clam points & pearl-only scoring', () => {
  it('opens an active clam unambiguously in one keystroke and reports miss for absent or already-opened letters', () => {
    const session = new ClamBonusSession({
      zoneNumber: 1,
      seed: 12,
    });

    const activeLetters = new Set(session.getActiveClams().map((c) => c.word));
    expect(activeLetters.size).toBe(24);

    // Find one of the 2 alphabet letters not present on the 24-clam seabed
    const absentLetter = 'abcdefghijklmnopqrstuvwxyz'
      .split('')
      .find((ch) => !activeLetters.has(ch));
    expect(absentLetter).toBeDefined();

    const missUnused = session.pressLetter(absentLetter!);
    expect(missUnused).toEqual({
      kind: 'miss',
      typedPrefix: '',
      matchingIds: [],
    });
    expect(session.getOpenedClams()).toHaveLength(0);

    // Pressing an active clam's single character opens that exact clam in one keystroke
    const target = session.getActiveClams()[0];
    const openRes = session.pressLetter(target.word);
    expect(openRes.kind).toBe('opened');
    if (openRes.kind === 'opened') {
      expect(openRes.clam.id).toBe(target.id);
      expect(openRes.clam.status).toBe('opened');
    }

    // Pressing the already-opened clam's character again is now a miss (no duplicate letter on screen)
    const missReused = session.pressLetter(target.word);
    expect(missReused).toEqual({
      kind: 'miss',
      typedPrefix: '',
      matchingIds: [],
    });
    expect(session.getOpenedClams()).toHaveLength(1);
  });

  it('awards 0 points on empty clams and +150 points strictly on pearl clams', () => {
    const session = new ClamBonusSession({
      zoneNumber: 1,
      seed: 2026,
      maxActiveWords: 10,
    });

    expect(session.getActiveClams()).toHaveLength(10);
    expect(session.getQueuedClams()).toHaveLength(14);

    let openedEmptyCount = 0;
    let openedPearlCount = 0;

    while ((openedEmptyCount < 2 || openedPearlCount < 2) && !session.isCompleted()) {
      const active = session.getActiveClams();
      // Verify active clams never share duplicate characters simultaneously
      expect(new Set(active.map((c) => c.word)).size).toBe(active.length);

      const target =
        (openedEmptyCount < 2 && active.find((c) => !c.hasPearl)) ||
        (openedPearlCount < 2 && active.find((c) => c.hasPearl)) ||
        active[0];

      const scoreBefore = session.getSummary().totalBonusPoints;
      const queuedBefore = session.getQueuedClams().length;
      const res = session.pressLetter(target.word);

      expect(res.kind).toBe('opened');
      if (res.kind === 'opened') {
        expect(res.clam.id).toBe(target.id);
        expect(res.shellPoints).toBe(0);
        if (res.hasPearl) {
          openedPearlCount += 1;
          expect(res.pearlBonusPoints).toBe(CLAM_PEARL_POINTS);
          expect(res.pointsEarned).toBe(CLAM_PEARL_POINTS);
          expect(res.clam.pointsAwarded).toBe(CLAM_PEARL_POINTS);
          expect(session.getSummary().totalBonusPoints).toBe(
            scoreBefore + CLAM_PEARL_POINTS,
          );
        } else {
          openedEmptyCount += 1;
          expect(res.pearlBonusPoints).toBe(0);
          expect(res.pointsEarned).toBe(0);
          expect(res.clam.pointsAwarded).toBe(0);
          expect(session.getSummary().totalBonusPoints).toBe(scoreBefore);
        }

        if (queuedBefore > 0) {
          expect(res.newlyActivatedClamId).not.toBeNull();
          expect(session.getActiveClams()).toHaveLength(10);
          expect(session.getQueuedClams()).toHaveLength(queuedBefore - 1);
        }
      }
    }

    expect(openedEmptyCount).toBeGreaterThanOrEqual(2);
    expect(openedPearlCount).toBeGreaterThanOrEqual(2);
    expect(session.getSummary().shellPoints).toBe(0);
    expect(session.getSummary().totalBonusPoints).toBe(
      openedPearlCount * CLAM_PEARL_POINTS,
    );
  });

  it('completes early with all_opened when all 24/24 clams are opened, with 0 sweep/shell bonus', () => {
    const session = new ClamBonusSession({
      zoneNumber: 3,
      seed: 777,
      durationSec: BONUS_DEFAULT_DURATION_SEC,
    });

    session.tick(4.5);
    for (let step = 0; step < BONUS_CLAM_COUNT; step++) {
      const active = session.getActiveClams();
      expect(active.length).toBeGreaterThan(0);
      const res = session.pressLetter(active[0].word);
      expect(res.kind).toBe('opened');
    }

    expect(session.isCompleted()).toBe(true);
    expect(session.getEndReason()).toBe('all_opened');

    const summary = session.getSummary();
    expect(summary.clamsOpened).toBe(BONUS_CLAM_COUNT);
    expect(summary.pearlsFound).toBe(summary.totalPearls);
    expect(summary.shellPoints).toBe(0);
    expect(summary.pearlBonusPoints).toBe(summary.totalPearls * CLAM_PEARL_POINTS);
    expect(summary.totalBonusPoints).toBe(summary.totalPearls * CLAM_PEARL_POINTS);
    expect(summary.remainingSec).toBeCloseTo(25.5, 5);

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

    session.pressLetter(session.getActiveClams()[0].word);
    session.pressLetter(session.getActiveClams()[0].word);

    session.setPaused(true);
    session.tick(15);
    expect(session.getRemainingSec()).toBe(25);
    expect(session.pressLetter(session.getActiveClams()[0].word)).toEqual({
      kind: 'noop',
    });

    session.setPaused(false);
    session.tick(10);
    expect(session.getRemainingSec()).toBe(15);
    expect(session.isCompleted()).toBe(false);

    session.tick(16);
    expect(session.getRemainingSec()).toBe(0);
    expect(session.isCompleted()).toBe(true);
    expect(session.getEndReason()).toBe('timeout');
    expect(session.getSummary().clamsOpened).toBe(2);
  });
});
