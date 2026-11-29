/**
 * ClamBonus — pure TypeScript domain model for the Clam & Pearl Bonus Stage.
 *
 * Responsibilities (zero Phaser / DOM dependencies):
 * 1. Spawns exact 30 clam shells arranged on a non-overlapping 5x6 reef terrace grid.
 * 2. Fairly shuffles 5..7 hidden glowing pearls (`5 <= pearlCount <= 7`) across all 30 shells.
 * 3. Assigns 30 distinct depth-zone-matched words (one word per clam) with zero prefix-substring traps.
 * 4. Maintains staggered active `WordPill` slots (`maxActiveWords`, default 12) and synchronously
 *    reveals the next queued closed clam the instant an active clam opens so fast typists can
 *    sweep all 30/30 seamlessly with zero overlap and minimal visual clutter.
 * 5. Delegates keystroke matching, candidate narrowing, Backspace widening, and Tab clear to `TypingSystem`.
 * 6. Tracks countdown timer, shell + extra pearl bonus scoring, and early completion at 30/30.
 */

import { MasterWordList } from '../../catalog/masterWordList';
import { getZoneProfileForLevel } from '../../catalog/waveScripts';
import type { BonusEndReason, BonusStageSummary } from '../../types/dto';
import {
  TypingSystem,
  type BackspaceResult,
  type Targetable,
} from './TypingSystem';

export type { BonusEndReason, BonusStageSummary };

export const BONUS_CLAM_COUNT = 30;
export const BONUS_GRID_ROWS = 5;
export const BONUS_GRID_COLS = 6;
export const BONUS_MIN_PEARLS = 5;
export const BONUS_MAX_PEARLS = 7;
export const BONUS_DEFAULT_DURATION_SEC = 30;
export const BONUS_DEFAULT_ACTIVE_WORDS = 12;

export const CLAM_SHELL_POINTS = 25;
export const CLAM_PEARL_EXTRA_POINTS = 150;

export const CLAM_LOGICAL_WIDTH_PX = 72;
export const CLAM_LOGICAL_HEIGHT_PX = 46;
export const CLAM_PILL_FONT_PX = 19;
export const CLAM_PILL_HEIGHT_PX = 31;
export const CLAM_PILL_OFFSET_Y_PX = -36;

/** Campaign levels whose completion triggers a zone-transition Clam & Pearl Bonus Stage. */
export const BONUS_MILESTONE_LEVELS = Object.freeze([5, 10, 15, 20, 25] as const);

export function isBonusMilestoneLevel(levelNumber: number): boolean {
  return (BONUS_MILESTONE_LEVELS as readonly number[]).includes(levelNumber);
}

export function getBonusZoneForLevel(levelNumber: number): 1 | 2 | 3 | 4 | 5 | 6 {
  const safeLv = Math.max(1, Math.min(30, Math.round(levelNumber || 1)));
  return getZoneProfileForLevel(safeLv).zoneNumber;
}

export interface RectBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface ClamLayoutSlot {
  index: number;
  row: number;
  col: number;
  x: number;
  y: number;
  shellBounds: RectBounds;
  pillBounds: RectBounds;
}

export type ClamStatus = 'queued' | 'active' | 'opened';

export interface ClamShellState extends Targetable {
  readonly id: number;
  readonly index: number;
  readonly row: number;
  readonly col: number;
  x: number;
  y: number;
  readonly word: string;
  readonly hasPearl: boolean;
  status: ClamStatus;
  pointsAwarded: number;
}

export type ClamPressResult =
  | { kind: 'noop' }
  | { kind: 'match'; typedPrefix: string; matchingIds: number[] }
  | { kind: 'miss'; typedPrefix: string; matchingIds: number[] }
  | {
      kind: 'opened';
      clam: ClamShellState;
      hasPearl: boolean;
      pointsEarned: number;
      shellPoints: number;
      pearlBonusPoints: number;
      newlyActivatedClamId: number | null;
      allOpened: boolean;
    };

export interface ClamBonusOptions {
  zoneNumber?: number;
  seed?: number;
  viewportW?: number;
  viewportH?: number;
  durationSec?: number;
  maxActiveWords?: number;
  words?: readonly string[];
}

/**
 * Deterministic Mulberry32 PRNG returning floats in `[0, 1)`.
 */
export function createBonusRng(seed: number): () => number {
  let state = (Math.imul(Math.trunc(seed) || 1, 0x9e3779b9) ^ 0x85ebca6b) >>> 0;
  if (state === 0) state = 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateRandomBonusSeed(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] || 1;
  }
  return Math.floor(Math.random() * 0x7fffffff) + 1;
}

function shuffleInPlace<T>(items: T[], rng: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}

export function rectsOverlap(a: RectBounds, b: RectBounds, gapPx = 0): boolean {
  return (
    a.left - gapPx < b.right &&
    a.right + gapPx > b.left &&
    a.top - gapPx < b.bottom &&
    a.bottom + gapPx > b.top
  );
}

/**
 * Computes 30 clean, non-overlapping seabed reef terrace coordinates (`5 rows x 6 cols`)
 * safe below the top HUD/banner and inside left/right/bottom viewport margins.
 */
export function computeClamSeabedLayout(
  viewportW = 1280,
  viewportH = 720,
  words?: readonly string[],
): ClamLayoutSlot[] {
  const safeW = Math.max(960, Math.round(viewportW || 1280));
  const safeH = Math.max(600, Math.round(viewportH || 720));

  const marginX = Math.max(96, Math.round(safeW * 0.088));
  const rowShiftPx = Math.min(12, Math.round(safeW * 0.009));
  const usableW = Math.max(480, safeW - marginX * 2 - rowShiftPx * 2);
  const colStep = usableW / (BONUS_GRID_COLS - 1);

  const topRowY = Math.max(176, Math.round(safeH * 0.255));
  const bottomRowY = Math.min(safeH - 42, Math.round(safeH * 0.912));
  const rowStep = (bottomRowY - topRowY) / (BONUS_GRID_ROWS - 1);

  const charAdvance = CLAM_PILL_FONT_PX * 0.6;
  const slots: ClamLayoutSlot[] = [];

  for (let row = 0; row < BONUS_GRID_ROWS; row++) {
    const staggerX = row % 2 === 0 ? -rowShiftPx : rowShiftPx;
    const baseLeft = marginX + rowShiftPx + staggerX;
    const y = Math.round(topRowY + row * rowStep);

    for (let col = 0; col < BONUS_GRID_COLS; col++) {
      const index = row * BONUS_GRID_COLS + col;
      const x = Math.round(baseLeft + col * colStep);
      const wordLen = Math.max(4, Math.min(10, words?.[index]?.length ?? 9));
      const pillWidth = Math.max(44, Math.ceil(wordLen * charAdvance) + 24);

      const shellHalfW = CLAM_LOGICAL_WIDTH_PX / 2;
      const shellHalfH = CLAM_LOGICAL_HEIGHT_PX / 2;
      const pillCenterY = y + CLAM_PILL_OFFSET_Y_PX;
      const pillHalfW = pillWidth / 2;
      const pillHalfH = CLAM_PILL_HEIGHT_PX / 2;

      slots.push({
        index,
        row,
        col,
        x,
        y,
        shellBounds: {
          left: x - shellHalfW,
          right: x + shellHalfW,
          top: y - shellHalfH,
          bottom: y + shellHalfH,
        },
        pillBounds: {
          left: x - pillHalfW,
          right: x + pillHalfW,
          top: pillCenterY - pillHalfH,
          bottom: pillCenterY + pillHalfH,
        },
      });
    }
  }

  return slots;
}

/**
 * Selects 5..7 pearl flags (`5 <= pearlCount <= 7`) and shuffles them uniformly
 * across all 30 clam indices.
 */
export function rollClamPearls(rng: () => number): {
  pearlCount: number;
  pearlFlags: boolean[];
} {
  const pearlCount = Math.min(
    BONUS_MAX_PEARLS,
    Math.max(BONUS_MIN_PEARLS, BONUS_MIN_PEARLS + Math.floor(rng() * 3)),
  );
  const pearlFlags: boolean[] = Array.from(
    { length: BONUS_CLAM_COUNT },
    (_, idx) => idx < pearlCount,
  );
  shuffleInPlace(pearlFlags, rng);
  return { pearlCount, pearlFlags };
}

function getZoneWordPool(zoneNumber: 1 | 2 | 3 | 4 | 5 | 6): string[] {
  switch (zoneNumber) {
    case 1:
      return [
        ...MasterWordList.SHORT,
        ...MasterWordList.MEDIUM.filter((w) => w.length === 5),
      ];
    case 2:
      return [
        ...MasterWordList.SHORT.filter((w) => w.length === 4),
        ...MasterWordList.MEDIUM,
      ];
    case 3:
      return [
        ...MasterWordList.MEDIUM,
        ...MasterWordList.LONG.filter((w) => w.length === 7),
      ];
    case 4:
      return [
        ...MasterWordList.MEDIUM.filter((w) => w.length === 6),
        ...MasterWordList.LONG.filter((w) => w.length <= 8),
      ];
    case 5:
      return [...MasterWordList.LONG];
    case 6:
      return [
        ...MasterWordList.LONG.filter((w) => w.length >= 8),
        ...MasterWordList.XLONG.filter((w) => w.length === 10),
      ];
  }
}

function hasSubstringPrefixTrap(word: string, chosen: readonly string[]): boolean {
  for (const existing of chosen) {
    if (word.startsWith(existing) || existing.startsWith(word)) {
      return true;
    }
  }
  return false;
}

/**
 * Picks 30 distinct lowercase `[a-z]+` words matched to the zone's depth tier,
 * guaranteeing zero duplicate words and zero full-word prefix traps (`"cat"` vs `"catch"`).
 */
export function pickBonusWordsForZone(
  zoneNumber: 1 | 2 | 3 | 4 | 5 | 6,
  rng: () => number,
  customWords?: readonly string[],
): string[] {
  const selected: string[] = [];
  const used = new Set<string>();

  const tryAdd = (raw: string): boolean => {
    const clean = raw.trim().toLowerCase();
    if (!/^[a-z]{3,13}$/.test(clean)) return false;
    if (used.has(clean)) return false;
    if (hasSubstringPrefixTrap(clean, selected)) return false;
    used.add(clean);
    selected.push(clean);
    return true;
  };

  if (customWords && customWords.length > 0) {
    for (const w of customWords) {
      if (selected.length >= BONUS_CLAM_COUNT) break;
      tryAdd(w);
    }
  }

  if (selected.length < BONUS_CLAM_COUNT) {
    const pool = shuffleInPlace([...getZoneWordPool(zoneNumber)], rng);
    // Pass 1: diversify starting letters across the first 26 picks before allowing shared initials
    const seenInitials = new Set(selected.map((w) => w[0]));
    const deferred: string[] = [];

    for (const candidate of pool) {
      if (selected.length >= BONUS_CLAM_COUNT) break;
      if (used.has(candidate)) continue;
      if (!seenInitials.has(candidate[0])) {
        if (tryAdd(candidate)) {
          seenInitials.add(candidate[0]);
        }
      } else {
        deferred.push(candidate);
      }
    }

    for (const candidate of deferred) {
      if (selected.length >= BONUS_CLAM_COUNT) break;
      tryAdd(candidate);
    }
  }

  // Fallback across full MasterWordList if custom words exhausted a narrow pool
  if (selected.length < BONUS_CLAM_COUNT) {
    const fallbackPool = shuffleInPlace(
      [...MasterWordList.SHORT, ...MasterWordList.MEDIUM, ...MasterWordList.LONG],
      rng,
    );
    for (const candidate of fallbackPool) {
      if (selected.length >= BONUS_CLAM_COUNT) break;
      tryAdd(candidate);
    }
  }

  return selected.slice(0, BONUS_CLAM_COUNT);
}

/**
 * Builds a spatially balanced initial reveal priority across the 5x6 grid
 * (checkerboard slots first so active pills spread evenly across all 5 terraces).
 */
function buildBalancedSlotOrder(rng: () => number): number[] {
  const parityZero: number[] = [];
  const parityOne: number[] = [];
  for (let row = 0; row < BONUS_GRID_ROWS; row++) {
    for (let col = 0; col < BONUS_GRID_COLS; col++) {
      const idx = row * BONUS_GRID_COLS + col;
      if ((row + col) % 2 === 0) parityZero.push(idx);
      else parityOne.push(idx);
    }
  }
  shuffleInPlace(parityZero, rng);
  shuffleInPlace(parityOne, rng);
  return [...parityZero, ...parityOne];
}

export class ClamBonusSession {
  readonly zoneNumber: 1 | 2 | 3 | 4 | 5 | 6;
  readonly zoneName: string;
  readonly durationSec: number;
  readonly maxActiveWords: number;
  readonly totalPearls: number;
  readonly clams: ClamShellState[];
  readonly typing: TypingSystem;

  private readonly revealQueue: number[] = [];
  private remainingSec: number;
  private clamsOpenedCount = 0;
  private pearlsFoundCount = 0;
  private shellPointsTotal = 0;
  private pearlBonusPointsTotal = 0;
  private paused = false;
  private endReason: BonusEndReason = 'in_progress';

  constructor(options: ClamBonusOptions = {}) {
    const clampedZone = Math.min(
      6,
      Math.max(1, Math.round(options.zoneNumber ?? 1)),
    ) as 1 | 2 | 3 | 4 | 5 | 6;
    this.zoneNumber = clampedZone;
    this.zoneName = getZoneProfileForLevel((clampedZone - 1) * 5 + 1).zoneName;

    this.durationSec = Math.max(5, options.durationSec ?? BONUS_DEFAULT_DURATION_SEC);
    this.remainingSec = this.durationSec;
    this.maxActiveWords = Math.min(
      BONUS_CLAM_COUNT,
      Math.max(1, Math.round(options.maxActiveWords ?? BONUS_DEFAULT_ACTIVE_WORDS)),
    );

    const seed = options.seed ?? generateRandomBonusSeed();
    const rng = createBonusRng(seed);

    const { pearlCount, pearlFlags } = rollClamPearls(rng);
    this.totalPearls = pearlCount;

    const words = pickBonusWordsForZone(clampedZone, rng, options.words);
    const layout = computeClamSeabedLayout(options.viewportW, options.viewportH, words);

    this.clams = layout.map((slot, idx) => ({
      id: idx + 1,
      index: idx,
      row: slot.row,
      col: slot.col,
      x: slot.x,
      y: slot.y,
      word: words[idx],
      hasPearl: pearlFlags[idx],
      status: 'queued' as ClamStatus,
      pointsAwarded: 0,
    }));

    const slotOrder = buildBalancedSlotOrder(rng);
    for (let i = 0; i < slotOrder.length; i++) {
      const clamIdx = slotOrder[i];
      if (i < this.maxActiveWords) {
        this.clams[clamIdx].status = 'active';
      } else {
        this.revealQueue.push(clamIdx);
      }
    }

    this.typing = new TypingSystem();
  }

  getRemainingSec(): number {
    return this.remainingSec;
  }

  isPaused(): boolean {
    return this.paused;
  }

  setPaused(nextPaused: boolean): void {
    this.paused = Boolean(nextPaused);
  }

  isCompleted(): boolean {
    return this.endReason !== 'in_progress';
  }

  getEndReason(): BonusEndReason {
    return this.endReason;
  }

  getActiveClams(): ClamShellState[] {
    return this.clams.filter((c) => c.status === 'active');
  }

  getQueuedClams(): ClamShellState[] {
    return this.clams.filter((c) => c.status === 'queued');
  }

  getOpenedClams(): ClamShellState[] {
    return this.clams.filter((c) => c.status === 'opened');
  }

  updateViewport(viewportW: number, viewportH: number): ClamLayoutSlot[] {
    const words = this.clams.map((c) => c.word);
    const layout = computeClamSeabedLayout(viewportW, viewportH, words);
    for (let i = 0; i < this.clams.length; i++) {
      this.clams[i].x = layout[i].x;
      this.clams[i].y = layout[i].y;
    }
    return layout;
  }

  pressLetter(letter: string): ClamPressResult {
    if (this.paused || this.isCompleted()) {
      return { kind: 'noop' };
    }

    const active = this.getActiveClams();
    const res = this.typing.pressLetter(letter, active);

    if (res.kind === 'noop' || res.kind === 'match' || res.kind === 'miss') {
      return res;
    }

    const target = this.clams.find((c) => c.id === res.enemyId);
    if (!target || target.status !== 'active') {
      return { kind: 'noop' };
    }

    target.status = 'opened';
    const shellPts = CLAM_SHELL_POINTS;
    const pearlPts = target.hasPearl ? CLAM_PEARL_EXTRA_POINTS : 0;
    const earned = shellPts + pearlPts;
    target.pointsAwarded = earned;

    this.clamsOpenedCount += 1;
    this.shellPointsTotal += shellPts;
    if (target.hasPearl) {
      this.pearlsFoundCount += 1;
      this.pearlBonusPointsTotal += pearlPts;
    }

    const newlyActivatedClamId = this.revealNextQueuedClam();
    const allOpened = this.clamsOpenedCount >= BONUS_CLAM_COUNT;
    if (allOpened) {
      this.endReason = 'all_opened';
    }

    return {
      kind: 'opened',
      clam: target,
      hasPearl: target.hasPearl,
      pointsEarned: earned,
      shellPoints: shellPts,
      pearlBonusPoints: pearlPts,
      newlyActivatedClamId,
      allOpened,
    };
  }

  backspace(): BackspaceResult {
    if (this.paused || this.isCompleted()) {
      return { kind: 'noop', typedPrefix: '', matchingIds: [] };
    }
    return this.typing.backspace(this.getActiveClams());
  }

  clearPrefix(): void {
    if (this.paused || this.isCompleted()) return;
    this.typing.clearPrefix();
  }

  tick(dtSec: number): BonusEndReason {
    if (this.paused || this.isCompleted()) return this.endReason;
    if (!Number.isFinite(dtSec) || dtSec <= 0) return this.endReason;

    this.remainingSec = Math.max(0, this.remainingSec - dtSec);
    if (this.remainingSec <= 0) {
      this.remainingSec = 0;
      this.typing.clearPrefix();
      this.endReason = 'timeout';
    }
    return this.endReason;
  }

  getSummary(): BonusStageSummary {
    return {
      zoneNumber: this.zoneNumber,
      zoneName: this.zoneName,
      totalClams: BONUS_CLAM_COUNT,
      clamsOpened: this.clamsOpenedCount,
      totalPearls: this.totalPearls,
      pearlsFound: this.pearlsFoundCount,
      shellPoints: this.shellPointsTotal,
      pearlBonusPoints: this.pearlBonusPointsTotal,
      totalBonusPoints: this.shellPointsTotal + this.pearlBonusPointsTotal,
      durationSec: this.durationSec,
      remainingSec: this.remainingSec,
      endReason: this.endReason,
    };
  }

  private revealNextQueuedClam(): number | null {
    if (this.revealQueue.length === 0) return null;

    const activeInitials = new Set(
      this.clams
        .filter((c) => c.status === 'active')
        .map((c) => c.word[0]),
    );

    // Prefer a queued clam whose initial letter is not currently on screen
    let pickQueuePos = this.revealQueue.findIndex(
      (clamIdx) =>
        this.clams[clamIdx].status === 'queued' &&
        !activeInitials.has(this.clams[clamIdx].word[0]),
    );

    if (pickQueuePos < 0) {
      pickQueuePos = this.revealQueue.findIndex(
        (clamIdx) => this.clams[clamIdx].status === 'queued',
      );
    }

    if (pickQueuePos < 0) {
      this.revealQueue.length = 0;
      return null;
    }

    const [nextClamIdx] = this.revealQueue.splice(pickQueuePos, 1);
    const nextClam = this.clams[nextClamIdx];
    nextClam.status = 'active';
    return nextClam.id;
  }
}
