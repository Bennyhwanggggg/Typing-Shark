import { describe, expect, it } from 'vitest';
import {
  ALL_FINGER_IDS,
  ALL_KEYS,
  FINGER_META,
  KEYBOARD_LAYOUT_METRICS,
  KEY_LAYOUT_BY_ID,
  KEY_SPEC_BY_ID,
  QWERTY_ROWS,
  RESTING_FINGER_KEY,
  deriveKeyboardAssistState,
  getFingerForKey,
  getFingerRestingPosition,
  getFingersForKey,
  getKeyCenter,
  getThumbTargetOnSpace,
  normalizeKeyboardEventToKeyId,
  resolveTargetChar,
  type FingerId,
  type KeyId,
} from './keyboardModel';
import { computeTypingCue, typingCuesEqual } from '../game/systems/TypingSystem';

describe('keyboardModel — complete QWERTY layout & touch-typing finger mapping', () => {
  it('defines all 5 standard QWERTY rows with unique key IDs and tactile F/J home-row markers', () => {
    expect(QWERTY_ROWS).toHaveLength(5);
    const ids = ALL_KEYS.map((k) => k.id);
    expect(new Set(ids).size).toBe(ALL_KEYS.length);

    const homeMarkerKeys = ALL_KEYS.filter((k) => k.homeMarker).map((k) => k.id);
    expect(homeMarkerKeys).toEqual(['f', 'j']);

    const homeRowKeys = ALL_KEYS.filter((k) => k.homeRow).map((k) => k.id);
    expect(homeRowKeys).toEqual(['a', 's', 'd', 'f', 'j', 'k', 'l', 'semicolon']);

    for (const fingerId of ALL_FINGER_IDS) {
      expect(FINGER_META[fingerId].id).toBe(fingerId);
      expect(FINGER_META[fingerId].color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('maps every letter a-z, digit 0-9, punctuation, and control key to the canonical touch-typing finger', () => {
    const expectedMapping: Record<KeyId, FingerId> = {
      backquote: 'left-pinky',
      '1': 'left-pinky',
      '2': 'left-ring',
      '3': 'left-middle',
      '4': 'left-index',
      '5': 'left-index',
      '6': 'right-index',
      '7': 'right-index',
      '8': 'right-middle',
      '9': 'right-ring',
      '0': 'right-pinky',
      minus: 'right-pinky',
      equal: 'right-pinky',
      backspace: 'right-pinky',
      tab: 'left-pinky',
      q: 'left-pinky',
      w: 'left-ring',
      e: 'left-middle',
      r: 'left-index',
      t: 'left-index',
      y: 'right-index',
      u: 'right-index',
      i: 'right-middle',
      o: 'right-ring',
      p: 'right-pinky',
      'bracket-left': 'right-pinky',
      'bracket-right': 'right-pinky',
      backslash: 'right-pinky',
      caps: 'left-pinky',
      a: 'left-pinky',
      s: 'left-ring',
      d: 'left-middle',
      f: 'left-index',
      g: 'left-index',
      h: 'right-index',
      j: 'right-index',
      k: 'right-middle',
      l: 'right-ring',
      semicolon: 'right-pinky',
      quote: 'right-pinky',
      enter: 'right-pinky',
      'shift-left': 'left-pinky',
      z: 'left-pinky',
      x: 'left-ring',
      c: 'left-middle',
      v: 'left-index',
      b: 'left-index',
      n: 'right-index',
      m: 'right-index',
      comma: 'right-middle',
      period: 'right-ring',
      slash: 'right-pinky',
      'shift-right': 'right-pinky',
      space: 'right-thumb',
    };

    expect(Object.keys(expectedMapping).sort()).toEqual(
      Object.keys(KEY_SPEC_BY_ID).sort(),
    );

    for (const [keyId, expectedFinger] of Object.entries(expectedMapping)) {
      expect(getFingerForKey(keyId as KeyId)).toBe(expectedFinger);
    }

    expect(getFingersForKey('space')).toEqual(['left-thumb', 'right-thumb']);
    expect(getFingersForKey('f')).toEqual(['left-index']);
  });

  it('resolves lowercase, uppercase (opposite-hand Shift), symbols, and Space targets accurately', () => {
    expect(resolveTargetChar('f')).toEqual({
      keyId: 'f',
      finger: 'left-index',
      shiftKeyId: null,
      shiftFinger: null,
    });

    // Left-hand uppercase letter -> Right Pinky Shift
    expect(resolveTargetChar('A')).toEqual({
      keyId: 'a',
      finger: 'left-pinky',
      shiftKeyId: 'shift-right',
      shiftFinger: 'right-pinky',
    });

    // Right-hand uppercase letter -> Left Pinky Shift
    expect(resolveTargetChar('K')).toEqual({
      keyId: 'k',
      finger: 'right-middle',
      shiftKeyId: 'shift-left',
      shiftFinger: 'left-pinky',
    });

    // Shifted punctuation
    expect(resolveTargetChar('!')).toEqual({
      keyId: '1',
      finger: 'left-pinky',
      shiftKeyId: 'shift-right',
      shiftFinger: 'right-pinky',
    });
    expect(resolveTargetChar('?')).toEqual({
      keyId: 'slash',
      finger: 'right-pinky',
      shiftKeyId: 'shift-left',
      shiftFinger: 'left-pinky',
    });

    // Spacebar
    expect(resolveTargetChar(' ')).toEqual({
      keyId: 'space',
      finger: 'right-thumb',
      shiftKeyId: null,
      shiftFinger: null,
    });

    expect(resolveTargetChar(null)).toBeNull();
    expect(resolveTargetChar('')).toBeNull();
  });

  it('normalizes KeyboardEvent key and code values into canonical KeyIds', () => {
    expect(normalizeKeyboardEventToKeyId('a', 'KeyA')).toBe('a');
    expect(normalizeKeyboardEventToKeyId('A', 'KeyA')).toBe('a');
    expect(normalizeKeyboardEventToKeyId('Shift', 'ShiftLeft')).toBe('shift-left');
    expect(normalizeKeyboardEventToKeyId('Shift', 'ShiftRight')).toBe('shift-right');
    expect(normalizeKeyboardEventToKeyId(' ', 'Space')).toBe('space');
    expect(normalizeKeyboardEventToKeyId(' ')).toBe('space');
    expect(normalizeKeyboardEventToKeyId('Backspace')).toBe('backspace');
    expect(normalizeKeyboardEventToKeyId('Enter')).toBe('enter');
    expect(normalizeKeyboardEventToKeyId('Tab')).toBe('tab');
    expect(normalizeKeyboardEventToKeyId('!')).toBe('1');
    expect(normalizeKeyboardEventToKeyId('Escape')).toBeNull();
  });
});

describe('deriveKeyboardAssistState — live expected, correct, wrong & modifier states', () => {
  it('highlights the next expected key and its assigned finger when locked onto a target word', () => {
    const state = deriveKeyboardAssistState({
      cue: {
        targetWord: 'harpoon',
        typedPrefix: 'ha',
        nextKey: 'r',
        mode: 'locked',
      },
      pressedKeys: new Set(),
      feedback: null,
    });

    expect(state.expectedKeyId).toBe('r');
    expect(state.expectedFinger).toBe('left-index');
    expect(state.keyStates.r).toBe('expected');
    expect(state.fingerStates['left-index']).toBe('expected');
    expect(state.keyStates.h).toBe('idle');
    expect(state.fingerStates['right-index']).toBe('idle');
    expect(state.activePromptText).toContain('Next: R');
    expect(state.activePromptText).toContain('Left Index');
  });

  it('distinguishes correct key press vs wrong key press while keeping next expected key visible', () => {
    // Correct press of 'a' followed by next cue 'r'
    const correctState = deriveKeyboardAssistState({
      cue: {
        targetWord: 'harpoon',
        typedPrefix: 'ha',
        nextKey: 'r',
        mode: 'locked',
      },
      pressedKeys: new Set<KeyId>(['a']),
      feedback: { keyId: 'a', outcome: 'correct' },
    });

    expect(correctState.keyStates.a).toBe('pressed-correct');
    expect(correctState.fingerStates['left-pinky']).toBe('pressed-correct');
    expect(correctState.keyStates.r).toBe('expected');
    expect(correctState.fingerStates['left-index']).toBe('expected');
    expect(correctState.feedbackTone).toBe('correct');

    // Wrong press of 'x' while 'r' is expected
    const wrongState = deriveKeyboardAssistState({
      cue: {
        targetWord: 'harpoon',
        typedPrefix: 'ha',
        nextKey: 'r',
        mode: 'locked',
      },
      pressedKeys: new Set<KeyId>(['x']),
      feedback: { keyId: 'x', outcome: 'wrong' },
    });

    expect(wrongState.keyStates.x).toBe('pressed-wrong');
    expect(wrongState.fingerStates['left-ring']).toBe('pressed-wrong');
    expect(wrongState.keyStates.r).toBe('expected');
    expect(wrongState.fingerStates['left-index']).toBe('expected');
    expect(wrongState.feedbackTone).toBe('wrong');
  });

  it('highlights both thumbs for Spacebar and opposite-hand Shift for uppercase cues', () => {
    const spaceState = deriveKeyboardAssistState({
      cue: {
        targetWord: 'SKIP INTRO',
        typedPrefix: '',
        nextKey: ' ',
        mode: 'suggested',
      },
      pressedKeys: new Set(),
      feedback: null,
    });
    expect(spaceState.expectedKeyId).toBe('space');
    expect(spaceState.keyStates.space).toBe('expected');
    expect(spaceState.fingerStates['left-thumb']).toBe('expected');
    expect(spaceState.fingerStates['right-thumb']).toBe('expected');
    expect(spaceState.activePromptText).toContain('SPACE');

    const upperState = deriveKeyboardAssistState({
      cue: {
        targetWord: 'Shark',
        typedPrefix: '',
        nextKey: 'S',
        mode: 'suggested',
      },
      pressedKeys: new Set<KeyId>(['shift-right']),
      feedback: null,
    });
    expect(upperState.expectedKeyId).toBe('s');
    expect(upperState.expectedShiftKeyId).toBe('shift-right');
    expect(upperState.keyStates.s).toBe('expected');
    expect(upperState.keyStates['shift-right']).toBe('pressed-correct');
    expect(upperState.fingerStates['right-pinky']).toBe('pressed-correct');
    expect(upperState.fingerStates['left-ring']).toBe('expected');
  });

  it('handles zapper-ready idle prompt and paused prompt cleanly', () => {
    const zapperIdle = deriveKeyboardAssistState({
      cue: { targetWord: null, typedPrefix: '', nextKey: null, mode: 'idle' },
      pressedKeys: new Set(),
      feedback: null,
      zapperReady: true,
    });
    expect(zapperIdle.activePromptText).toContain('Laser Ready');

    const pausedState = deriveKeyboardAssistState({
      cue: { targetWord: 'reef', typedPrefix: 'r', nextKey: 'e', mode: 'locked' },
      pressedKeys: new Set(),
      feedback: null,
      paused: true,
    });
    expect(pausedState.activePromptText).toContain('Paused');
  });
});

describe('keyboardModel — key center geometry & dynamic finger reach poses', () => {
  it('computes non-overlapping key rectangles within the canonical SVG coordinate space for all 5 rows', () => {
    expect(Object.keys(KEY_LAYOUT_BY_ID)).toHaveLength(ALL_KEYS.length);

    for (let rowIdx = 0; rowIdx < QWERTY_ROWS.length; rowIdx++) {
      const row = QWERTY_ROWS[rowIdx];
      let prevRight = -1;
      for (const spec of row) {
        const rect = KEY_LAYOUT_BY_ID[spec.id];
        expect(rect.row).toBe(rowIdx);
        expect(rect.width).toBeGreaterThan(0);
        expect(rect.height).toBeGreaterThan(0);
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.width).toBeLessThanOrEqual(
          KEYBOARD_LAYOUT_METRICS.width + 0.01,
        );
        expect(rect.y).toBeGreaterThanOrEqual(0);
        expect(rect.y + rect.height).toBeLessThanOrEqual(
          KEYBOARD_LAYOUT_METRICS.keysHeight + 0.01,
        );
        expect(rect.cx).toBeCloseTo(rect.x + rect.width / 2, 5);
        expect(rect.cy).toBeCloseTo(rect.y + rect.height / 2, 5);
        if (prevRight >= 0) {
          expect(rect.x).toBeGreaterThan(prevRight);
        }
        prevRight = rect.x + rect.width;
      }
    }
  });

  it('anchors resting fingers to A S D F, J K L ;, and left/right halves of Spacebar', () => {
    expect(RESTING_FINGER_KEY['left-pinky']).toBe('a');
    expect(RESTING_FINGER_KEY['left-ring']).toBe('s');
    expect(RESTING_FINGER_KEY['left-middle']).toBe('d');
    expect(RESTING_FINGER_KEY['left-index']).toBe('f');
    expect(RESTING_FINGER_KEY['right-index']).toBe('j');
    expect(RESTING_FINGER_KEY['right-middle']).toBe('k');
    expect(RESTING_FINGER_KEY['right-ring']).toBe('l');
    expect(RESTING_FINGER_KEY['right-pinky']).toBe('semicolon');

    for (const fId of [
      'left-pinky',
      'left-ring',
      'left-middle',
      'left-index',
      'right-index',
      'right-middle',
      'right-ring',
      'right-pinky',
    ] as const) {
      expect(getFingerRestingPosition(fId)).toEqual(
        getKeyCenter(RESTING_FINGER_KEY[fId]),
      );
    }

    const space = KEY_LAYOUT_BY_ID.space;
    const leftThumb = getThumbTargetOnSpace('left');
    const rightThumb = getThumbTargetOnSpace('right');
    expect(leftThumb.x).toBeGreaterThan(space.x);
    expect(leftThumb.x).toBeLessThan(space.cx);
    expect(rightThumb.x).toBeGreaterThan(space.cx);
    expect(rightThumb.x).toBeLessThan(space.x + space.width);
    expect(leftThumb.y).toBe(space.cy);
    expect(rightThumb.y).toBe(space.cy);
  });

  it('reaches the assigned finger to target, wrong-press, Shift, and Space key centers while keeping idle fingers on home row', () => {
    // Next key 'r' (left-index) + wrong press 'z' (left-pinky)
    const active = deriveKeyboardAssistState({
      cue: {
        targetWord: 'harpoon',
        typedPrefix: 'ha',
        nextKey: 'r',
        mode: 'locked',
      },
      pressedKeys: new Set<KeyId>(['z']),
      feedback: { keyId: 'z', outcome: 'wrong' },
    });

    const leftIndex = active.fingerPoses['left-index'];
    expect(leftIndex.state).toBe('expected');
    expect(leftIndex.targetKeyId).toBe('r');
    expect(leftIndex.isReaching).toBe(true);
    expect(leftIndex.tipX).toBeCloseTo(KEY_LAYOUT_BY_ID.r.cx, 5);
    expect(leftIndex.tipY).toBeCloseTo(KEY_LAYOUT_BY_ID.r.cy, 5);

    const leftPinky = active.fingerPoses['left-pinky'];
    expect(leftPinky.state).toBe('pressed-wrong');
    expect(leftPinky.targetKeyId).toBe('z');
    expect(leftPinky.isReaching).toBe(true);
    expect(leftPinky.tipX).toBeCloseTo(KEY_LAYOUT_BY_ID.z.cx, 5);
    expect(leftPinky.tipY).toBeCloseTo(KEY_LAYOUT_BY_ID.z.cy, 5);

    // Idle fingers remain anchored on home row
    const rightIndex = active.fingerPoses['right-index'];
    expect(rightIndex.state).toBe('idle');
    expect(rightIndex.targetKeyId).toBe('j');
    expect(rightIndex.isReaching).toBe(false);
    expect(rightIndex.tipX).toBeCloseTo(KEY_LAYOUT_BY_ID.j.cx, 5);
    expect(rightIndex.tipY).toBeCloseTo(KEY_LAYOUT_BY_ID.j.cy, 5);

    // Uppercase 'R' -> left-index reaches 'r' AND opposite right-pinky reaches 'shift-right'
    const upper = deriveKeyboardAssistState({
      cue: {
        targetWord: 'Reef',
        typedPrefix: '',
        nextKey: 'R',
        mode: 'suggested',
      },
      pressedKeys: new Set(),
      feedback: null,
    });
    expect(upper.fingerPoses['left-index'].targetKeyId).toBe('r');
    expect(upper.fingerPoses['right-pinky'].targetKeyId).toBe('shift-right');
    expect(upper.fingerPoses['right-pinky'].isReaching).toBe(true);
    expect(upper.fingerPoses['right-pinky'].tipX).toBeCloseTo(
      KEY_LAYOUT_BY_ID['shift-right'].cx,
      5,
    );
    expect(upper.fingerPoses['right-pinky'].tipY).toBeCloseTo(
      KEY_LAYOUT_BY_ID['shift-right'].cy,
      5,
    );

    // Spacebar -> both thumbs stay cleanly on left/right halves of Space
    const space = deriveKeyboardAssistState({
      cue: {
        targetWord: 'SKIP',
        typedPrefix: '',
        nextKey: ' ',
        mode: 'suggested',
      },
      pressedKeys: new Set(),
      feedback: null,
    });
    expect(space.fingerPoses['left-thumb'].state).toBe('expected');
    expect(space.fingerPoses['right-thumb'].state).toBe('expected');
    expect(space.fingerPoses['left-thumb'].tipX).toBeLessThan(
      space.fingerPoses['right-thumb'].tipX,
    );
  });
});

describe('computeTypingCue — live scene cue derivation', () => {
  it('picks locked primary target next char, falls back to closest target when unlocked, and goes idle when empty', () => {
    const targets = [
      { id: 2, word: 'coral', x: 640 },
      { id: 1, word: 'reef', x: 420 },
      { id: 3, word: 'cobalt', x: 520 },
    ];

    // Unlocked -> closest target ('reef', x = 420)
    const suggested = computeTypingCue(targets, '');
    expect(suggested).toEqual({
      targetWord: 'reef',
      typedPrefix: '',
      nextKey: 'r',
      mode: 'suggested',
    });

    // Locked onto 'co' -> closest matching target ('cobalt', x = 520) -> next key 'b'
    const locked = computeTypingCue(targets, 'co');
    expect(locked).toEqual({
      targetWord: 'cobalt',
      typedPrefix: 'co',
      nextKey: 'b',
      mode: 'locked',
    });

    // Empty pool -> idle
    const idle = computeTypingCue([], '');
    expect(idle).toEqual({
      targetWord: null,
      typedPrefix: '',
      nextKey: null,
      mode: 'idle',
    });

    expect(typingCuesEqual(locked, { ...locked })).toBe(true);
    expect(typingCuesEqual(locked, suggested)).toBe(false);
    expect(typingCuesEqual(null, idle)).toBe(false);
  });
});
