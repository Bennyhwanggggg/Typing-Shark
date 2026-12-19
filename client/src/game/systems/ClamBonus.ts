/**
 * ClamBonus — pure TypeScript domain model for the Clam & Pearl Bonus Stage.
 *
 * Responsibilities (zero Phaser / DOM dependencies):
 * 1. Spawns exact 24 clam shells (`<= 26`) arranged on a non-overlapping 4x6 reef terrace grid.
 * 2. Fairly shuffles 5..7 hidden glowing pearls (`5 <= pearlCount <= 7`) across all 24 shells.
 * 3. Assigns 24 distinct single lowercase characters (`a`–`z`, one unique letter per clam) so
 *    active/closed clams never share duplicate characters and pressing a character key
 *    unambiguously opens that exact clam in one keystroke.
 * 4. Enforces mandatory automatic campaign triggers at the end of all 6 zones (`Levels 5, 10,
 *    15, 20, 25, 30`), continuing to the next zone's first level for Zones 1–5 and descending
 *    to the Megalodon Final Boss after Zone 6 (`Level 30`).
 * 5. Awards `0` points for empty clams (zero shell points, zero sweep bonus) and `+150` points
 *    strictly for clams containing a pearl.
 */

import { getZoneProfileForLevel } from '../../catalog/waveScripts';
import type {
  BonusContinuation,
  BonusEndReason,
  BonusStageSummary,
} from '../../types/dto';
import {
  TypingSystem,
  type BackspaceResult,
  type Targetable,
} from './TypingSystem';

export type { BonusContinuation, BonusEndReason, BonusStageSummary };

export const BONUS_GRID_ROWS = 4;
export const BONUS_GRID_COLS = 6;
export const BONUS_CLAM_COUNT = BONUS_GRID_ROWS * BONUS_GRID_COLS; // 24 (<= 26 distinct letters)
export const BONUS_MIN_PEARLS = 5;
export const BONUS_MAX_PEARLS = 7;
export const BONUS_DEFAULT_DURATION_SEC = 30;
export const BONUS_DEFAULT_ACTIVE_WORDS = BONUS_CLAM_COUNT;

export const CLAM_SHELL_POINTS = 0;
export const CLAM_PEARL_POINTS = 150;
export const CLAM_PEARL_EXTRA_POINTS = CLAM_PEARL_POINTS;

export const CLAM_LOGICAL_WIDTH_PX = 72;
export const CLAM_LOGICAL_HEIGHT_PX = 46;
export const CLAM_PILL_FONT_PX = 21;
export const CLAM_PILL_HEIGHT_PX = 33;
export const CLAM_PILL_OFFSET_Y_PX = -42;

const ALPHABET: readonly string[] = Object.freeze(
  'abcdefghijklmnopqrstuvwxyz'.split(''),
);

/** All 6 campaign zone-end levels whose completion automatically triggers a Bonus Stage. */
export const BONUS_MILESTONE_LEVELS = Object.freeze([
  5, 10, 15, 20, 25, 30,
] as const);

export function shouldTriggerBonusAfterLevel(levelNumber: number): boolean {
  return (BONUS_MILESTONE_LEVELS as readonly number[]).includes(levelNumber);
}

export function isBonusMilestoneLevel(levelNumber: number): boolean {
  return shouldTriggerBonusAfterLevel(levelNumber);
}

export function getBonusZoneForLevel(levelNumber: number): 1 | 2 | 3 | 4 | 5 | 6 {
  const safeLv = Math.max(1, Math.min(30, Math.round(levelNumber || 1)));
  return getZoneProfileForLevel(safeLv).zoneNumber;
}

export function getBonusContinuationForLevel(
  completedLevelNumber: number,
): BonusContinuation {
  const safeLv = Math.max(1, Math.min(30, Math.round(completedLevelNumber || 1)));
  if (safeLv >= 30) {
    return { kind: 'final_boss' };
  }
  return { kind: 'next_level', levelNumber: safeLv + 1 };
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
 * Computes 24 clean, non-overlapping seabed reef terrace coordinates (`4 rows x 6 cols`)
 * safe below the top HUD/banner and inside left/right/bottom viewport margins.
 */
export function computeClamSeabedLayout(
  viewportW = 1280,
  viewportH = 720,
  words?: readonly string[],
): ClamLayoutSlot[] {
  const finiteW =
    Number.isFinite(viewportW) && viewportW > 0 ? Math.min(15360, viewportW) : 1280;
  const finiteH =
    Number.isFinite(viewportH) && viewportH > 0 ? Math.min(8640, viewportH) : 720;
  const safeW = Math.max(960, Math.round(finiteW));
  const safeH = Math.max(420, Math.round(finiteH));

  const marginX = Math.max(96, Math.round(safeW * 0.088));
  const rowShiftPx = Math.min(14, Math.round(safeW * 0.01));
  const usableW = Math.max(480, safeW - marginX * 2 - rowShiftPx * 2);
  const colStep = usableW / (BONUS_GRID_COLS - 1);

  const topRowY =
    safeH >= 600
      ? Math.max(182, Math.round(safeH * 0.275))
      : Math.max(174, Math.round(safeH * 0.34));
  const bottomRowY =
    safeH >= 600
      ? Math.min(safeH - 44, Math.round(safeH * 0.89))
      : Math.min(safeH - 34, Math.round(safeH * 0.91));
  const rowStep = (bottomRowY - topRowY) / Math.max(1, BONUS_GRID_ROWS - 1);

  const charAdvance = CLAM_PILL_FONT_PX * 0.6;
  const slots: ClamLayoutSlot[] = [];

  for (let row = 0; row < BONUS_GRID_ROWS; row++) {
    const staggerX = row % 2 === 0 ? -rowShiftPx : rowShiftPx;
    const baseLeft = marginX + rowShiftPx + staggerX;
    const y = Math.round(topRowY + row * rowStep);

    for (let col = 0; col < BONUS_GRID_COLS; col++) {
      const index = row * BONUS_GRID_COLS + col;
      const x = Math.round(baseLeft + col * colStep);
      const promptLen = Math.max(1, Math.min(2, words?.[index]?.length ?? 1));
      const pillWidth = Math.max(40, Math.ceil(promptLen * charAdvance) + 24);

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
 * across all `BONUS_CLAM_COUNT` (24) clam indices.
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

/**
 * Picks `count` (`<= 26`, default 24) distinct single lowercase characters (`a`–`z`),
 * guaranteeing zero duplicate characters across all clams on the seabed.
 */
export function pickBonusLetters(
  rng: () => number,
  count: number = BONUS_CLAM_COUNT,
  customLetters?: readonly string[],
): string[] {
  const safeCount = Math.max(1, Math.min(ALPHABET.length, Math.round(count)));
  const selected: string[] = [];
  const used = new Set<string>();

  const tryAdd = (raw: string): boolean => {
    const clean = raw.trim().toLowerCase();
    if (!/^[a-z]$/.test(clean)) return false;
    if (used.has(clean)) return false;
    used.add(clean);
    selected.push(clean);
    return true;
  };

  if (customLetters && customLetters.length > 0) {
    for (const item of customLetters) {
      if (selected.length >= safeCount) break;
      tryAdd(item);
    }
  }

  if (selected.length < safeCount) {
    const shuffled = shuffleInPlace([...ALPHABET], rng);
    for (const letter of shuffled) {
      if (selected.length >= safeCount) break;
      tryAdd(letter);
    }
  }

  return selected.slice(0, safeCount);
}

/**
 * Picks `BONUS_CLAM_COUNT` (24) distinct single lowercase characters (`a`–`z`)
 * for the zone's Clam & Pearl Bonus Stage.
 */
export function pickBonusWordsForZone(
  _zoneNumber: 1 | 2 | 3 | 4 | 5 | 6,
  rng: () => number,
  customWords?: readonly string[],
): string[] {
  return pickBonusLetters(rng, BONUS_CLAM_COUNT, customWords);
}

/**
 * Builds a spatially balanced initial reveal priority across the 4x6 grid
 * (checkerboard slots first if `maxActiveWords < BONUS_CLAM_COUNT`).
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
  private pearlBonusPointsTotal = 0;
  private paused = false;
  private endReason: BonusEndReason = 'in_progress';

  constructor(options: ClamBonusOptions = {}) {
    const rawZone =
      options.zoneNumber !== undefined && Number.isFinite(options.zoneNumber)
        ? Math.round(options.zoneNumber)
        : 1;
    const clampedZone = Math.min(6, Math.max(1, rawZone)) as 1 | 2 | 3 | 4 | 5 | 6;
    this.zoneNumber = clampedZone;
    this.zoneName = getZoneProfileForLevel((clampedZone - 1) * 5 + 1).zoneName;

    const rawDuration =
      options.durationSec !== undefined && Number.isFinite(options.durationSec)
        ? options.durationSec
        : BONUS_DEFAULT_DURATION_SEC;
    this.durationSec = Math.min(3600, Math.max(5, rawDuration));
    this.remainingSec = this.durationSec;
    const rawMaxActive =
      options.maxActiveWords !== undefined && Number.isFinite(options.maxActiveWords)
        ? Math.round(options.maxActiveWords)
        : BONUS_DEFAULT_ACTIVE_WORDS;
    this.maxActiveWords = Math.min(
      BONUS_CLAM_COUNT,
      Math.max(1, rawMaxActive),
    );

    const seed = options.seed ?? generateRandomBonusSeed();
    const rng = createBonusRng(seed);

    const { pearlCount, pearlFlags } = rollClamPearls(rng);
    this.totalPearls = pearlCount;

    const letters = pickBonusWordsForZone(clampedZone, rng, options.words);
    const layout = computeClamSeabedLayout(options.viewportW, options.viewportH, letters);

    this.clams = layout.map((slot, idx) => ({
      id: idx + 1,
      index: idx,
      row: slot.row,
      col: slot.col,
      x: slot.x,
      y: slot.y,
      word: letters[idx],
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
    const letters = this.clams.map((c) => c.word);
    const layout = computeClamSeabedLayout(viewportW, viewportH, letters);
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
    const pearlPts = target.hasPearl ? CLAM_PEARL_POINTS : 0;
    target.pointsAwarded = pearlPts;

    this.clamsOpenedCount += 1;
    if (target.hasPearl) {
      this.pearlsFoundCount += 1;
      this.pearlBonusPointsTotal += pearlPts;
    }

    const newlyActivatedClamId = this.revealNextQueuedClam();
    const allOpened = this.clamsOpenedCount >= this.clams.length;
    if (allOpened) {
      this.endReason = 'all_opened';
    }

    return {
      kind: 'opened',
      clam: target,
      hasPearl: target.hasPearl,
      pointsEarned: pearlPts,
      shellPoints: 0,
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
      totalClams: this.clams.length,
      clamsOpened: this.clamsOpenedCount,
      totalPearls: this.totalPearls,
      pearlsFound: this.pearlsFoundCount,
      shellPoints: 0,
      pearlBonusPoints: this.pearlBonusPointsTotal,
      totalBonusPoints: this.pearlBonusPointsTotal,
      durationSec: this.durationSec,
      remainingSec: this.remainingSec,
      endReason: this.endReason,
    };
  }

  private revealNextQueuedClam(): number | null {
    if (this.revealQueue.length === 0) return null;

    const activeLetters = new Set(
      this.clams
        .filter((c) => c.status === 'active')
        .map((c) => c.word),
    );

    let pickQueuePos = this.revealQueue.findIndex(
      (clamIdx) =>
        this.clams[clamIdx].status === 'queued' &&
        !activeLetters.has(this.clams[clamIdx].word),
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
