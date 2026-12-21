/**
 * Pure QWERTY keyboard layout, touch-typing finger zone mapping, event
 * normalization, and live highlight-state derivation for Keyboard Assist Mode.
 *
 * Zero Phaser or React dependencies so every invariant can be unit-tested
 * deterministically.
 */

export type HandSide = 'left' | 'right';

export type FingerId =
  | 'left-pinky'
  | 'left-ring'
  | 'left-middle'
  | 'left-index'
  | 'left-thumb'
  | 'right-thumb'
  | 'right-index'
  | 'right-middle'
  | 'right-ring'
  | 'right-pinky';

export type KeyVisualState =
  | 'idle'
  | 'expected'
  | 'pressed-correct'
  | 'pressed-wrong'
  | 'pressed-neutral';

export type FingerVisualState = KeyVisualState;

export type KeyId =
  // Row 0 — Number row
  | 'backquote'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '0'
  | 'minus'
  | 'equal'
  | 'backspace'
  // Row 1 — Top alpha row
  | 'tab'
  | 'q'
  | 'w'
  | 'e'
  | 'r'
  | 't'
  | 'y'
  | 'u'
  | 'i'
  | 'o'
  | 'p'
  | 'bracket-left'
  | 'bracket-right'
  | 'backslash'
  // Row 2 — Home row
  | 'caps'
  | 'a'
  | 's'
  | 'd'
  | 'f'
  | 'g'
  | 'h'
  | 'j'
  | 'k'
  | 'l'
  | 'semicolon'
  | 'quote'
  | 'enter'
  // Row 3 — Bottom alpha row
  | 'shift-left'
  | 'z'
  | 'x'
  | 'c'
  | 'v'
  | 'b'
  | 'n'
  | 'm'
  | 'comma'
  | 'period'
  | 'slash'
  | 'shift-right'
  // Row 4 — Space row
  | 'space';

export interface FingerMeta {
  readonly id: FingerId;
  readonly hand: HandSide;
  readonly label: string;
  readonly shortLabel: string;
  readonly color: string;
  readonly glow: string;
}

export interface KeySpec {
  readonly id: KeyId;
  readonly label: string;
  readonly shiftLabel?: string;
  readonly widthUnits: number;
  readonly finger: FingerId;
  readonly secondaryFinger?: FingerId;
  readonly hand: HandSide | 'both';
  readonly homeRow?: boolean;
  readonly homeMarker?: boolean;
  readonly row: 0 | 1 | 2 | 3 | 4;
}

export const ALL_FINGER_IDS: readonly FingerId[] = Object.freeze([
  'left-pinky',
  'left-ring',
  'left-middle',
  'left-index',
  'left-thumb',
  'right-thumb',
  'right-index',
  'right-middle',
  'right-ring',
  'right-pinky',
]);

export const FINGER_META: Readonly<Record<FingerId, FingerMeta>> = Object.freeze({
  'left-pinky': {
    id: 'left-pinky',
    hand: 'left',
    label: 'Left Pinky',
    shortLabel: 'L Pinky',
    color: '#f472b6',
    glow: 'rgba(244, 114, 182, 0.55)',
  },
  'left-ring': {
    id: 'left-ring',
    hand: 'left',
    label: 'Left Ring',
    shortLabel: 'L Ring',
    color: '#fbbf24',
    glow: 'rgba(251, 191, 36, 0.55)',
  },
  'left-middle': {
    id: 'left-middle',
    hand: 'left',
    label: 'Left Middle',
    shortLabel: 'L Middle',
    color: '#34d399',
    glow: 'rgba(52, 211, 153, 0.55)',
  },
  'left-index': {
    id: 'left-index',
    hand: 'left',
    label: 'Left Index',
    shortLabel: 'L Index',
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.58)',
  },
  'left-thumb': {
    id: 'left-thumb',
    hand: 'left',
    label: 'Left Thumb',
    shortLabel: 'L Thumb',
    color: '#2dd4bf',
    glow: 'rgba(45, 212, 191, 0.55)',
  },
  'right-thumb': {
    id: 'right-thumb',
    hand: 'right',
    label: 'Right Thumb',
    shortLabel: 'R Thumb',
    color: '#2dd4bf',
    glow: 'rgba(45, 212, 191, 0.55)',
  },
  'right-index': {
    id: 'right-index',
    hand: 'right',
    label: 'Right Index',
    shortLabel: 'R Index',
    color: '#818cf8',
    glow: 'rgba(129, 140, 248, 0.58)',
  },
  'right-middle': {
    id: 'right-middle',
    hand: 'right',
    label: 'Right Middle',
    shortLabel: 'R Middle',
    color: '#c084fc',
    glow: 'rgba(192, 132, 252, 0.55)',
  },
  'right-ring': {
    id: 'right-ring',
    hand: 'right',
    label: 'Right Ring',
    shortLabel: 'R Ring',
    color: '#fb923c',
    glow: 'rgba(251, 146, 60, 0.55)',
  },
  'right-pinky': {
    id: 'right-pinky',
    hand: 'right',
    label: 'Right Pinky',
    shortLabel: 'R Pinky',
    color: '#fb7185',
    glow: 'rgba(251, 113, 133, 0.55)',
  },
});

export const QWERTY_ROWS: readonly (readonly KeySpec[])[] = Object.freeze([
  // Row 0: Number row (total 15u)
  Object.freeze<readonly KeySpec[]>([
    { id: 'backquote', label: '`', shiftLabel: '~', widthUnits: 1, finger: 'left-pinky', hand: 'left', row: 0 },
    { id: '1', label: '1', shiftLabel: '!', widthUnits: 1, finger: 'left-pinky', hand: 'left', row: 0 },
    { id: '2', label: '2', shiftLabel: '@', widthUnits: 1, finger: 'left-ring', hand: 'left', row: 0 },
    { id: '3', label: '3', shiftLabel: '#', widthUnits: 1, finger: 'left-middle', hand: 'left', row: 0 },
    { id: '4', label: '4', shiftLabel: '$', widthUnits: 1, finger: 'left-index', hand: 'left', row: 0 },
    { id: '5', label: '5', shiftLabel: '%', widthUnits: 1, finger: 'left-index', hand: 'left', row: 0 },
    { id: '6', label: '6', shiftLabel: '^', widthUnits: 1, finger: 'right-index', hand: 'right', row: 0 },
    { id: '7', label: '7', shiftLabel: '&', widthUnits: 1, finger: 'right-index', hand: 'right', row: 0 },
    { id: '8', label: '8', shiftLabel: '*', widthUnits: 1, finger: 'right-middle', hand: 'right', row: 0 },
    { id: '9', label: '9', shiftLabel: '(', widthUnits: 1, finger: 'right-ring', hand: 'right', row: 0 },
    { id: '0', label: '0', shiftLabel: ')', widthUnits: 1, finger: 'right-pinky', hand: 'right', row: 0 },
    { id: 'minus', label: '-', shiftLabel: '_', widthUnits: 1, finger: 'right-pinky', hand: 'right', row: 0 },
    { id: 'equal', label: '=', shiftLabel: '+', widthUnits: 1, finger: 'right-pinky', hand: 'right', row: 0 },
    { id: 'backspace', label: '⌫', widthUnits: 2, finger: 'right-pinky', hand: 'right', row: 0 },
  ]),
  // Row 1: Top alpha row (total 15u)
  Object.freeze<readonly KeySpec[]>([
    { id: 'tab', label: 'Tab', widthUnits: 1.5, finger: 'left-pinky', hand: 'left', row: 1 },
    { id: 'q', label: 'Q', widthUnits: 1, finger: 'left-pinky', hand: 'left', row: 1 },
    { id: 'w', label: 'W', widthUnits: 1, finger: 'left-ring', hand: 'left', row: 1 },
    { id: 'e', label: 'E', widthUnits: 1, finger: 'left-middle', hand: 'left', row: 1 },
    { id: 'r', label: 'R', widthUnits: 1, finger: 'left-index', hand: 'left', row: 1 },
    { id: 't', label: 'T', widthUnits: 1, finger: 'left-index', hand: 'left', row: 1 },
    { id: 'y', label: 'Y', widthUnits: 1, finger: 'right-index', hand: 'right', row: 1 },
    { id: 'u', label: 'U', widthUnits: 1, finger: 'right-index', hand: 'right', row: 1 },
    { id: 'i', label: 'I', widthUnits: 1, finger: 'right-middle', hand: 'right', row: 1 },
    { id: 'o', label: 'O', widthUnits: 1, finger: 'right-ring', hand: 'right', row: 1 },
    { id: 'p', label: 'P', widthUnits: 1, finger: 'right-pinky', hand: 'right', row: 1 },
    { id: 'bracket-left', label: '[', shiftLabel: '{', widthUnits: 1, finger: 'right-pinky', hand: 'right', row: 1 },
    { id: 'bracket-right', label: ']', shiftLabel: '}', widthUnits: 1, finger: 'right-pinky', hand: 'right', row: 1 },
    { id: 'backslash', label: '\\', shiftLabel: '|', widthUnits: 1.5, finger: 'right-pinky', hand: 'right', row: 1 },
  ]),
  // Row 2: Home row (total 15u)
  Object.freeze<readonly KeySpec[]>([
    { id: 'caps', label: 'Caps', widthUnits: 1.75, finger: 'left-pinky', hand: 'left', row: 2 },
    { id: 'a', label: 'A', widthUnits: 1, finger: 'left-pinky', hand: 'left', homeRow: true, row: 2 },
    { id: 's', label: 'S', widthUnits: 1, finger: 'left-ring', hand: 'left', homeRow: true, row: 2 },
    { id: 'd', label: 'D', widthUnits: 1, finger: 'left-middle', hand: 'left', homeRow: true, row: 2 },
    { id: 'f', label: 'F', widthUnits: 1, finger: 'left-index', hand: 'left', homeRow: true, homeMarker: true, row: 2 },
    { id: 'g', label: 'G', widthUnits: 1, finger: 'left-index', hand: 'left', row: 2 },
    { id: 'h', label: 'H', widthUnits: 1, finger: 'right-index', hand: 'right', row: 2 },
    { id: 'j', label: 'J', widthUnits: 1, finger: 'right-index', hand: 'right', homeRow: true, homeMarker: true, row: 2 },
    { id: 'k', label: 'K', widthUnits: 1, finger: 'right-middle', hand: 'right', homeRow: true, row: 2 },
    { id: 'l', label: 'L', widthUnits: 1, finger: 'right-ring', hand: 'right', homeRow: true, row: 2 },
    { id: 'semicolon', label: ';', shiftLabel: ':', widthUnits: 1, finger: 'right-pinky', hand: 'right', homeRow: true, row: 2 },
    { id: 'quote', label: "'", shiftLabel: '"', widthUnits: 1, finger: 'right-pinky', hand: 'right', row: 2 },
    { id: 'enter', label: 'Enter', widthUnits: 2.25, finger: 'right-pinky', hand: 'right', row: 2 },
  ]),
  // Row 3: Bottom alpha row (total 15u)
  Object.freeze<readonly KeySpec[]>([
    { id: 'shift-left', label: 'Shift', widthUnits: 2.25, finger: 'left-pinky', hand: 'left', row: 3 },
    { id: 'z', label: 'Z', widthUnits: 1, finger: 'left-pinky', hand: 'left', row: 3 },
    { id: 'x', label: 'X', widthUnits: 1, finger: 'left-ring', hand: 'left', row: 3 },
    { id: 'c', label: 'C', widthUnits: 1, finger: 'left-middle', hand: 'left', row: 3 },
    { id: 'v', label: 'V', widthUnits: 1, finger: 'left-index', hand: 'left', row: 3 },
    { id: 'b', label: 'B', widthUnits: 1, finger: 'left-index', hand: 'left', row: 3 },
    { id: 'n', label: 'N', widthUnits: 1, finger: 'right-index', hand: 'right', row: 3 },
    { id: 'm', label: 'M', widthUnits: 1, finger: 'right-index', hand: 'right', row: 3 },
    { id: 'comma', label: ',', shiftLabel: '<', widthUnits: 1, finger: 'right-middle', hand: 'right', row: 3 },
    { id: 'period', label: '.', shiftLabel: '>', widthUnits: 1, finger: 'right-ring', hand: 'right', row: 3 },
    { id: 'slash', label: '/', shiftLabel: '?', widthUnits: 1, finger: 'right-pinky', hand: 'right', row: 3 },
    { id: 'shift-right', label: 'Shift', widthUnits: 2.75, finger: 'right-pinky', hand: 'right', row: 3 },
  ]),
  // Row 4: Spacebar row
  Object.freeze<readonly KeySpec[]>([
    {
      id: 'space',
      label: 'Space',
      widthUnits: 7,
      finger: 'right-thumb',
      secondaryFinger: 'left-thumb',
      hand: 'both',
      row: 4,
    },
  ]),
]);

export const ALL_KEYS: readonly KeySpec[] = Object.freeze(QWERTY_ROWS.flat());

export const KEY_SPEC_BY_ID: Readonly<Record<KeyId, KeySpec>> = Object.freeze(
  ALL_KEYS.reduce(
    (acc, spec) => {
      acc[spec.id] = spec;
      return acc;
    },
    {} as Record<KeyId, KeySpec>,
  ),
);

/**
 * Shared canonical coordinate space for both the DOM QWERTY key layout and the
 * translucent SVG hand overlay. Using a single source of truth guarantees exact
 * fingertip-to-key alignment across every desktop viewport width.
 */
export const KEYBOARD_LAYOUT_METRICS = Object.freeze({
  width: 1000,
  keysHeight: 240,
  /** Includes a subtle 28-unit ergonomic palm/wrist apron beneath Spacebar. */
  overlayHeight: 268,
  keyGapX: 5,
  rowGapY: 6,
  rowHeight: 44,
  spaceRowHeight: 40,
  spaceStartX: 240,
  spaceWidth: 520,
});

export interface KeyLayoutRect {
  readonly id: KeyId;
  readonly row: 0 | 1 | 2 | 3 | 4;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly cx: number;
  readonly cy: number;
}

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

function buildKeyLayoutMap(): Readonly<Record<KeyId, KeyLayoutRect>> {
  const {
    width: totalW,
    keyGapX,
    rowGapY,
    rowHeight,
    spaceRowHeight,
    spaceStartX,
    spaceWidth,
  } = KEYBOARD_LAYOUT_METRICS;

  const rects = {} as Record<KeyId, KeyLayoutRect>;

  for (let rowIdx = 0; rowIdx < QWERTY_ROWS.length; rowIdx++) {
    const row = QWERTY_ROWS[rowIdx];
    const y = rowIdx * (rowHeight + rowGapY);
    const height = rowIdx === 4 ? spaceRowHeight : rowHeight;

    if (rowIdx === 4) {
      const spaceSpec = row[0];
      rects[spaceSpec.id] = Object.freeze({
        id: spaceSpec.id,
        row: 4,
        x: spaceStartX,
        y,
        width: spaceWidth,
        height,
        cx: spaceStartX + spaceWidth / 2,
        cy: y + height / 2,
      });
      continue;
    }

    const totalUnits = row.reduce((sum, spec) => sum + spec.widthUnits, 0);
    const totalGapX = (row.length - 1) * keyGapX;
    const usableW = totalW - totalGapX;
    let cursorX = 0;

    for (const spec of row) {
      const keyW = (spec.widthUnits / totalUnits) * usableW;
      rects[spec.id] = Object.freeze({
        id: spec.id,
        row: spec.row,
        x: cursorX,
        y,
        width: keyW,
        height,
        cx: cursorX + keyW / 2,
        cy: y + height / 2,
      });
      cursorX += keyW + keyGapX;
    }
  }

  return Object.freeze(rects);
}

export const KEY_LAYOUT_BY_ID: Readonly<Record<KeyId, KeyLayoutRect>> =
  buildKeyLayoutMap();

/** Canonical touch-typing resting key for each of the 10 fingers. */
export const RESTING_FINGER_KEY: Readonly<Record<FingerId, KeyId>> =
  Object.freeze({
    'left-pinky': 'a',
    'left-ring': 's',
    'left-middle': 'd',
    'left-index': 'f',
    'left-thumb': 'space',
    'right-thumb': 'space',
    'right-index': 'j',
    'right-middle': 'k',
    'right-ring': 'l',
    'right-pinky': 'semicolon',
  });

/** Returns the exact key center in `KEYBOARD_LAYOUT_METRICS` space. */
export function getKeyCenter(keyId: KeyId): Point2D {
  const rect = KEY_LAYOUT_BY_ID[keyId];
  return { x: rect.cx, y: rect.cy };
}

/**
 * Returns the left-half or right-half resting/press target on the Spacebar so
 * both thumbs sit naturally inward from their palms without overlapping.
 */
export function getThumbTargetOnSpace(hand: HandSide): Point2D {
  const space = KEY_LAYOUT_BY_ID.space;
  return {
    x: hand === 'left' ? space.cx - space.width * 0.175 : space.cx + space.width * 0.065,
    y: space.cy,
  };
}

/** Returns the canonical resting fingertip coordinate for any finger. */
export function getFingerRestingPosition(fingerId: FingerId): Point2D {
  if (fingerId === 'left-thumb') return getThumbTargetOnSpace('left');
  if (fingerId === 'right-thumb') return getThumbTargetOnSpace('right');
  return getKeyCenter(RESTING_FINGER_KEY[fingerId]);
}

/** Returns the fingertip target coordinate when a specific finger targets `keyId`. */
export function getFingerTargetPosition(
  fingerId: FingerId,
  keyId: KeyId,
): Point2D {
  if (keyId === 'space') {
    if (fingerId === 'left-thumb') return getThumbTargetOnSpace('left');
    if (fingerId === 'right-thumb') return getThumbTargetOnSpace('right');
  }
  return getKeyCenter(keyId);
}

const CODE_TO_KEY_ID: Readonly<Record<string, KeyId>> = Object.freeze({
  Backquote: 'backquote',
  Digit1: '1',
  Digit2: '2',
  Digit3: '3',
  Digit4: '4',
  Digit5: '5',
  Digit6: '6',
  Digit7: '7',
  Digit8: '8',
  Digit9: '9',
  Digit0: '0',
  Minus: 'minus',
  Equal: 'equal',
  Backspace: 'backspace',
  Tab: 'tab',
  KeyQ: 'q',
  KeyW: 'w',
  KeyE: 'e',
  KeyR: 'r',
  KeyT: 't',
  KeyY: 'y',
  KeyU: 'u',
  KeyI: 'i',
  KeyO: 'o',
  KeyP: 'p',
  BracketLeft: 'bracket-left',
  BracketRight: 'bracket-right',
  Backslash: 'backslash',
  CapsLock: 'caps',
  KeyA: 'a',
  KeyS: 's',
  KeyD: 'd',
  KeyF: 'f',
  KeyG: 'g',
  KeyH: 'h',
  KeyJ: 'j',
  KeyK: 'k',
  KeyL: 'l',
  Semicolon: 'semicolon',
  Quote: 'quote',
  Enter: 'enter',
  ShiftLeft: 'shift-left',
  KeyZ: 'z',
  KeyX: 'x',
  KeyC: 'c',
  KeyV: 'v',
  KeyB: 'b',
  KeyN: 'n',
  KeyM: 'm',
  Comma: 'comma',
  Period: 'period',
  Slash: 'slash',
  ShiftRight: 'shift-right',
  Space: 'space',
});

const CHAR_TO_KEY_INFO: Readonly<Record<string, { keyId: KeyId; requiresShift: boolean }>> =
  Object.freeze({
    '`': { keyId: 'backquote', requiresShift: false },
    '~': { keyId: 'backquote', requiresShift: true },
    '1': { keyId: '1', requiresShift: false },
    '!': { keyId: '1', requiresShift: true },
    '2': { keyId: '2', requiresShift: false },
    '@': { keyId: '2', requiresShift: true },
    '3': { keyId: '3', requiresShift: false },
    '#': { keyId: '3', requiresShift: true },
    '4': { keyId: '4', requiresShift: false },
    '$': { keyId: '4', requiresShift: true },
    '5': { keyId: '5', requiresShift: false },
    '%': { keyId: '5', requiresShift: true },
    '6': { keyId: '6', requiresShift: false },
    '^': { keyId: '6', requiresShift: true },
    '7': { keyId: '7', requiresShift: false },
    '&': { keyId: '7', requiresShift: true },
    '8': { keyId: '8', requiresShift: false },
    '*': { keyId: '8', requiresShift: true },
    '9': { keyId: '9', requiresShift: false },
    '(': { keyId: '9', requiresShift: true },
    '0': { keyId: '0', requiresShift: false },
    ')': { keyId: '0', requiresShift: true },
    '-': { keyId: 'minus', requiresShift: false },
    '_': { keyId: 'minus', requiresShift: true },
    '=': { keyId: 'equal', requiresShift: false },
    '+': { keyId: 'equal', requiresShift: true },
    '[': { keyId: 'bracket-left', requiresShift: false },
    '{': { keyId: 'bracket-left', requiresShift: true },
    ']': { keyId: 'bracket-right', requiresShift: false },
    '}': { keyId: 'bracket-right', requiresShift: true },
    '\\': { keyId: 'backslash', requiresShift: false },
    '|': { keyId: 'backslash', requiresShift: true },
    ';': { keyId: 'semicolon', requiresShift: false },
    ':': { keyId: 'semicolon', requiresShift: true },
    "'": { keyId: 'quote', requiresShift: false },
    '"': { keyId: 'quote', requiresShift: true },
    ',': { keyId: 'comma', requiresShift: false },
    '<': { keyId: 'comma', requiresShift: true },
    '.': { keyId: 'period', requiresShift: false },
    '>': { keyId: 'period', requiresShift: true },
    '/': { keyId: 'slash', requiresShift: false },
    '?': { keyId: 'slash', requiresShift: true },
    ' ': { keyId: 'space', requiresShift: false },
  });

/** Returns the primary touch-typing finger for a given `KeyId`. */
export function getFingerForKey(keyId: KeyId): FingerId {
  return KEY_SPEC_BY_ID[keyId].finger;
}

/** Returns all fingers assigned to a `KeyId` (thumbs for Spacebar, single finger otherwise). */
export function getFingersForKey(keyId: KeyId): readonly FingerId[] {
  const spec = KEY_SPEC_BY_ID[keyId];
  return spec.secondaryFinger ? [spec.secondaryFinger, spec.finger] : [spec.finger];
}

/**
 * Resolves any character (`'a'..'z'`, `'A'..'Z'`, digits, punctuation, `' '`)
 * into its target `KeyId`, recommended `FingerId`, and opposite-hand Shift key
 * when Shift is required.
 */
export function resolveTargetChar(ch: string | null | undefined): {
  keyId: KeyId;
  finger: FingerId;
  shiftKeyId: KeyId | null;
  shiftFinger: FingerId | null;
} | null {
  if (!ch || ch.length === 0) return null;

  if (ch.length === 1) {
    if (ch >= 'a' && ch <= 'z') {
      const keyId = ch as KeyId;
      return {
        keyId,
        finger: KEY_SPEC_BY_ID[keyId].finger,
        shiftKeyId: null,
        shiftFinger: null,
      };
    }
    if (ch >= 'A' && ch <= 'Z') {
      const keyId = ch.toLowerCase() as KeyId;
      const spec = KEY_SPEC_BY_ID[keyId];
      const shiftKeyId: KeyId = spec.hand === 'left' ? 'shift-right' : 'shift-left';
      return {
        keyId,
        finger: spec.finger,
        shiftKeyId,
        shiftFinger: KEY_SPEC_BY_ID[shiftKeyId].finger,
      };
    }
    const mapped = CHAR_TO_KEY_INFO[ch];
    if (mapped) {
      const spec = KEY_SPEC_BY_ID[mapped.keyId];
      const shiftKeyId: KeyId | null = mapped.requiresShift
        ? spec.hand === 'left'
          ? 'shift-right'
          : 'shift-left'
        : null;
      return {
        keyId: mapped.keyId,
        finger: spec.finger,
        shiftKeyId,
        shiftFinger: shiftKeyId ? KEY_SPEC_BY_ID[shiftKeyId].finger : null,
      };
    }
  }

  const lower = ch.toLowerCase();
  if (lower === 'space') {
    return {
      keyId: 'space',
      finger: 'right-thumb',
      shiftKeyId: null,
      shiftFinger: null,
    };
  }
  if (lower in KEY_SPEC_BY_ID) {
    const keyId = lower as KeyId;
    return {
      keyId,
      finger: KEY_SPEC_BY_ID[keyId].finger,
      shiftKeyId: null,
      shiftFinger: null,
    };
  }
  return null;
}

/**
 * Normalizes a DOM `KeyboardEvent` (`key` and optional physical `code`) to a
 * canonical `KeyId` on the QWERTY keyboard.
 */
export function normalizeKeyboardEventToKeyId(
  key: string,
  code?: string,
): KeyId | null {
  if (code && code in CODE_TO_KEY_ID) {
    return CODE_TO_KEY_ID[code];
  }

  if (!key) return null;

  switch (key) {
    case ' ':
    case 'Spacebar':
    case 'Space':
      return 'space';
    case 'Backspace':
      return 'backspace';
    case 'Tab':
      return 'tab';
    case 'CapsLock':
      return 'caps';
    case 'Enter':
      return 'enter';
    case 'Shift':
      return 'shift-left';
    default:
      break;
  }

  if (key.length === 1) {
    const lower = key.toLowerCase();
    if (lower >= 'a' && lower <= 'z') {
      return lower as KeyId;
    }
    const mapped = CHAR_TO_KEY_INFO[key];
    if (mapped) {
      return mapped.keyId;
    }
  }

  return null;
}

export interface TypingCue {
  readonly targetWord: string | null;
  readonly typedPrefix: string;
  readonly nextKey: string | null;
  readonly mode: 'locked' | 'suggested' | 'idle';
}

export interface KeyPressFeedback {
  readonly keyId: KeyId;
  readonly outcome: 'correct' | 'wrong' | 'action';
}

export interface DeriveAssistStateInput {
  readonly cue: TypingCue;
  readonly pressedKeys: ReadonlySet<KeyId>;
  readonly feedback: KeyPressFeedback | null;
  readonly zapperReady?: boolean;
  readonly paused?: boolean;
}

export interface FingerPose {
  readonly fingerId: FingerId;
  readonly state: FingerVisualState;
  readonly targetKeyId: KeyId;
  readonly isReaching: boolean;
  readonly restX: number;
  readonly restY: number;
  readonly tipX: number;
  readonly tipY: number;
}

export interface DerivedKeyboardAssistState {
  readonly expectedKeyId: KeyId | null;
  readonly expectedShiftKeyId: KeyId | null;
  readonly expectedFinger: FingerId | null;
  readonly expectedShiftFinger: FingerId | null;
  readonly keyStates: Readonly<Record<KeyId, KeyVisualState>>;
  readonly fingerStates: Readonly<Record<FingerId, FingerVisualState>>;
  readonly fingerPoses: Readonly<Record<FingerId, FingerPose>>;
  readonly activePromptText: string;
  readonly feedbackTone: 'idle' | 'correct' | 'wrong' | 'action';
}

const STATE_PRIORITY: Readonly<Record<KeyVisualState, number>> = Object.freeze({
  idle: 0,
  expected: 1,
  'pressed-neutral': 2,
  'pressed-correct': 3,
  'pressed-wrong': 4,
});

function upgradeState(
  current: KeyVisualState,
  candidate: KeyVisualState,
): KeyVisualState {
  return STATE_PRIORITY[candidate] > STATE_PRIORITY[current]
    ? candidate
    : current;
}

/**
 * Pure state machine deriving every keycap's visual state, every finger's
 * visual state, and every finger's exact overlaid reach pose from the live
 * scene cue, currently held physical keys, and the most recent keystroke outcome.
 */
export function deriveKeyboardAssistState(
  input: DeriveAssistStateInput,
): DerivedKeyboardAssistState {
  const keyStates = {} as Record<KeyId, KeyVisualState>;
  for (const spec of ALL_KEYS) {
    keyStates[spec.id] = 'idle';
  }

  const fingerStates = {} as Record<FingerId, FingerVisualState>;
  const fingerTargetKeys = {} as Record<FingerId, KeyId>;
  for (const fId of ALL_FINGER_IDS) {
    fingerStates[fId] = 'idle';
    fingerTargetKeys[fId] = RESTING_FINGER_KEY[fId];
  }

  const applyFingerCandidate = (
    fId: FingerId,
    keyId: KeyId,
    candidate: FingerVisualState,
  ) => {
    const current = fingerStates[fId];
    if (STATE_PRIORITY[candidate] > STATE_PRIORITY[current]) {
      fingerStates[fId] = candidate;
      fingerTargetKeys[fId] = keyId;
    }
  };

  const resolvedExpected = resolveTargetChar(input.cue.nextKey);
  const expectedKeyId = resolvedExpected?.keyId ?? null;
  const expectedShiftKeyId = resolvedExpected?.shiftKeyId ?? null;
  const expectedFinger = resolvedExpected?.finger ?? null;
  const expectedShiftFinger = resolvedExpected?.shiftFinger ?? null;

  if (expectedKeyId) {
    keyStates[expectedKeyId] = 'expected';
    for (const fId of getFingersForKey(expectedKeyId)) {
      applyFingerCandidate(fId, expectedKeyId, 'expected');
    }
  }
  if (expectedShiftKeyId && expectedShiftFinger) {
    keyStates[expectedShiftKeyId] = upgradeState(
      keyStates[expectedShiftKeyId],
      'expected',
    );
    applyFingerCandidate(expectedShiftFinger, expectedShiftKeyId, 'expected');
  }

  const applyKeyOutcome = (keyId: KeyId, visual: KeyVisualState) => {
    keyStates[keyId] = upgradeState(keyStates[keyId], visual);
    for (const fId of getFingersForKey(keyId)) {
      applyFingerCandidate(fId, keyId, visual);
    }
  };

  // Apply transient feedback (correct / wrong / action flash)
  let feedbackTone: 'idle' | 'correct' | 'wrong' | 'action' = 'idle';
  if (input.feedback) {
    feedbackTone = input.feedback.outcome;
    const visual: KeyVisualState =
      input.feedback.outcome === 'correct'
        ? 'pressed-correct'
        : input.feedback.outcome === 'wrong'
          ? 'pressed-wrong'
          : 'pressed-neutral';
    applyKeyOutcome(input.feedback.keyId, visual);
  }

  // Apply currently physically held keys
  for (const pressedId of input.pressedKeys) {
    let visual: KeyVisualState = 'pressed-neutral';
    if (input.feedback && input.feedback.keyId === pressedId) {
      visual =
        input.feedback.outcome === 'correct'
          ? 'pressed-correct'
          : input.feedback.outcome === 'wrong'
            ? 'pressed-wrong'
            : 'pressed-neutral';
    } else if (!input.paused && expectedKeyId && pressedId === expectedKeyId) {
      visual = 'pressed-correct';
    } else if (
      !input.paused &&
      expectedShiftKeyId &&
      pressedId === expectedShiftKeyId
    ) {
      visual = 'pressed-correct';
    }
    applyKeyOutcome(pressedId, visual);
  }

  const fingerPoses = {} as Record<FingerId, FingerPose>;
  for (const fId of ALL_FINGER_IDS) {
    const restKey = RESTING_FINGER_KEY[fId];
    const targetKeyId = fingerTargetKeys[fId];
    const rest = getFingerRestingPosition(fId);
    const tip = getFingerTargetPosition(fId, targetKeyId);
    fingerPoses[fId] = {
      fingerId: fId,
      state: fingerStates[fId],
      targetKeyId,
      isReaching: targetKeyId !== restKey,
      restX: rest.x,
      restY: rest.y,
      tipX: tip.x,
      tipY: tip.y,
    };
  }

  let activePromptText = 'Place fingers on A S D F  ·  J K L ;';
  if (input.paused) {
    activePromptText = 'Paused — press Enter to resume';
  } else if (expectedKeyId && expectedFinger) {
    const spec = KEY_SPEC_BY_ID[expectedKeyId];
    const fingerLabel =
      expectedKeyId === 'space'
        ? 'Thumbs'
        : FINGER_META[expectedFinger].label;
    const keyDisplay =
      expectedKeyId === 'space'
        ? 'SPACE'
        : input.cue.nextKey && input.cue.nextKey.length === 1
          ? input.cue.nextKey.toUpperCase()
          : spec.label;
    const shiftSuffix = expectedShiftFinger
      ? ` + ${FINGER_META[expectedShiftFinger].shortLabel} Shift`
      : '';
    activePromptText = `Next: ${keyDisplay} · ${fingerLabel}${shiftSuffix}`;
  } else if (input.zapperReady) {
    activePromptText = '⚡ Laser Ready — press SPACE (Thumbs)';
  }

  return {
    expectedKeyId,
    expectedShiftKeyId,
    expectedFinger,
    expectedShiftFinger,
    keyStates,
    fingerStates,
    fingerPoses,
    activePromptText,
    feedbackTone,
  };
}
