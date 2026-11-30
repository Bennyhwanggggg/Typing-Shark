import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assertFiniteNumber, createMockEventBus, createSeededRng } from './prng';

vi.mock('phaser', () => {
  class FakeScene {
    constructor() {}
  }
  return {
    default: {
      Scene: FakeScene,
      WEBGL: 2,
      CANVAS: 1,
      BlendModes: { ADD: 1 },
      Math: {
        Between: (min: number, max: number) => Math.floor((min + max) / 2),
      },
      Scale: { Events: { RESIZE: 'resize' } },
      Scenes: { Events: { SHUTDOWN: 'shutdown' } },
    },
    Scene: FakeScene,
  };
});

const { TypingSystem } = await import('../game/systems/TypingSystem');
const { ScoringSystem, calculateStageMastery } = await import(
  '../game/systems/ScoringSystem'
);
const { ZapperSystem } = await import('../game/systems/ZapperSystem');
const {
  BONUS_CLAM_COUNT,
  ClamBonusSession,
  CLAM_PEARL_EXTRA_POINTS,
  CLAM_SHELL_POINTS,
} = await import('../game/systems/ClamBonus');
const { GameScene } = await import('../game/scenes/GameScene');
const { BossScene } = await import('../game/scenes/BossScene');
const { BonusScene } = await import('../game/scenes/BonusScene');
const { CREATURES_ATLAS_KEY } = await import('../game/rendering/AtlasBuilder');
const { levelCatalog } = await import('../catalog/levelRepository');

const CHAOS_KEY_CORPUS: readonly string[] = [
  // Lowercase & uppercase ASCII
  ...'abcdefghijklmnopqrstuvwxyz'.split(''),
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''),
  // Whitespace & punctuation
  ' ',
  '\t',
  '\n',
  '\r',
  '!',
  '@',
  '#',
  '$',
  '%',
  '^',
  '&',
  '*',
  '(',
  ')',
  '-',
  '_',
  '=',
  '+',
  '[',
  ']',
  '{',
  '}',
  '\\',
  '|',
  ';',
  ':',
  "'",
  '"',
  ',',
  '.',
  '<',
  '>',
  '/',
  '?',
  '`',
  '~',
  '0',
  '5',
  '9',
  // Control & navigation keys
  'Backspace',
  'Escape',
  'Enter',
  'Tab',
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'CapsLock',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Delete',
  'Home',
  'End',
  'F1',
  'F5',
  'F12',
  'Dead',
  'Process',
  'Unidentified',
  '',
  // Emoji, surrogate pairs, lone surrogates, and non-Latin / IME strings
  '🦈',
  '🦪',
  '⚡',
  '👨‍👩‍👧‍👦',
  '\uD83D',
  '\uDE00',
  '鮫',
  'さめ',
  '상어',
  'акула',
  'قرش',
  'é',
  'Ñ',
  'ß',
  'ﬁ',
  '\u0000',
  '\u200B',
];

function makeMockSceneHarness(viewportW = 1280, viewportH = 720) {
  let fakeNow = 1000;
  const scaleBus = createMockEventBus();
  const eventsBus = createMockEventBus();
  const keyboardBus = createMockEventBus();

  const scaleState = {
    width: viewportW,
    height: viewportH,
    on: vi.fn((ev: string, cb: (...args: never[]) => void, ctx?: unknown) => {
      scaleBus.on(ev, cb, ctx);
    }),
    once: vi.fn((ev: string, cb: (...args: never[]) => void, ctx?: unknown) => {
      scaleBus.once(ev, cb, ctx);
    }),
    off: vi.fn((ev: string, cb?: (...args: never[]) => void, ctx?: unknown) => {
      scaleBus.off(ev, cb, ctx);
    }),
  };

  const sceneProps = {
    game: { renderer: { type: 1 } },
    time: {
      get now() {
        return fakeNow;
      },
      paused: false,
      delayedCall: vi.fn((_ms: number, cb: () => void) => {
        // Deterministically invoke non-end visual callbacks only when explicitly flushed
        return { callback: cb };
      }),
    },
    scale: scaleState,
    tweens: {
      add: vi.fn((cfg?: { onComplete?: () => void }) => {
        cfg?.onComplete?.();
      }),
      pauseAll: vi.fn(),
      resumeAll: vi.fn(),
      killTweensOf: vi.fn(),
    },
    anims: { pauseAll: vi.fn(), resumeAll: vi.fn() },
    cameras: { main: { shake: vi.fn() } },
    input: {
      keyboard: {
        on: vi.fn((ev: string, cb: (...args: never[]) => void, ctx?: unknown) => {
          keyboardBus.on(ev, cb, ctx);
        }),
        once: vi.fn((ev: string, cb: (...args: never[]) => void, ctx?: unknown) => {
          keyboardBus.once(ev, cb, ctx);
        }),
        off: vi.fn((ev: string, cb?: (...args: never[]) => void, ctx?: unknown) => {
          keyboardBus.off(ev, cb, ctx);
        }),
      },
    },
    events: {
      on: vi.fn((ev: string, cb: (...args: never[]) => void, ctx?: unknown) => {
        eventsBus.on(ev, cb, ctx);
      }),
      once: vi.fn((ev: string, cb: (...args: never[]) => void, ctx?: unknown) => {
        eventsBus.once(ev, cb, ctx);
      }),
      off: vi.fn((ev: string, cb?: (...args: never[]) => void, ctx?: unknown) => {
        eventsBus.off(ev, cb, ctx);
      }),
    },
    textures: {
      exists: (k: string) => k === CREATURES_ATLAS_KEY || k.startsWith('clam_'),
      addCanvas: vi.fn(),
      get: () => ({ getCanvas: () => document.createElement('canvas'), refresh: vi.fn() }),
    },
    children: { list: [] as unknown[] },
    add: {
      rectangle: (_x: number, _y: number, w: number, h: number) => {
        const rect = {
          width: w,
          height: h,
          alpha: 1,
          setOrigin: vi.fn(() => rect),
          setDepth: vi.fn(() => rect),
          setRounded: vi.fn(() => rect),
          setSize: vi.fn((nw: number, nh: number) => {
            rect.width = nw;
            rect.height = nh;
            return rect;
          }),
          setPosition: vi.fn(() => rect),
          setAlpha: vi.fn((a: number) => {
            rect.alpha = a;
            return rect;
          }),
          setFillStyle: vi.fn(() => rect),
          setStrokeStyle: vi.fn(() => rect),
          destroy: vi.fn(),
        };
        return rect;
      },
      ellipse: (_x: number, _y: number, w: number, h: number) => {
        const el = {
          width: w,
          height: h,
          setStrokeStyle: vi.fn(() => el),
          setDepth: vi.fn(() => el),
          destroy: vi.fn(),
        };
        return el;
      },
      graphics: () => {
        const g = {
          setDepth: vi.fn(() => g),
          setBlendMode: vi.fn(() => g),
          clear: vi.fn(),
          fillStyle: vi.fn(),
          lineStyle: vi.fn(),
          beginPath: vi.fn(),
          moveTo: vi.fn(),
          lineTo: vi.fn(),
          closePath: vi.fn(),
          fillPath: vi.fn(),
          strokePath: vi.fn(),
          fillRect: vi.fn(),
          fillCircle: vi.fn(),
          fillEllipse: vi.fn(),
          fillTriangle: vi.fn(),
          strokeCircle: vi.fn(),
          destroy: vi.fn(),
        };
        return g;
      },
      image: (_x: number, _y: number, tex: string, frame?: string) => {
        const img = {
          x: _x,
          y: _y,
          rotation: 0,
          alpha: 1,
          visible: true,
          scaleX: 1,
          scaleY: 1,
          texture: { key: tex },
          frame,
          setOrigin: vi.fn(() => img),
          setDisplaySize: vi.fn(() => img),
          setDepth: vi.fn(() => img),
          setScale: vi.fn((sx: number, sy?: number) => {
            img.scaleX = sx;
            img.scaleY = sy ?? sx;
            return img;
          }),
          setRotation: vi.fn((r: number) => {
            img.rotation = r;
            return img;
          }),
          setFlipX: vi.fn(() => img),
          setTint: vi.fn(() => img),
          setTintFill: vi.fn(() => img),
          clearTint: vi.fn(() => img),
          setBlendMode: vi.fn(() => img),
          setAlpha: vi.fn((a: number) => {
            img.alpha = a;
            return img;
          }),
          setVisible: vi.fn((v: boolean) => {
            img.visible = v;
            return img;
          }),
          setFrame: vi.fn((f: string) => {
            img.frame = f;
            return img;
          }),
          destroy: vi.fn(),
        };
        return img;
      },
      circle: (x: number, y: number, radius = 6.5) => {
        const arc = {
          x,
          y,
          radius,
          alpha: 1,
          visible: true,
          setStrokeStyle: vi.fn(() => arc),
          setDepth: vi.fn(() => arc),
          setBlendMode: vi.fn(() => arc),
          setScale: vi.fn(() => arc),
          setAlpha: vi.fn((a: number) => {
            arc.alpha = a;
            return arc;
          }),
          setVisible: vi.fn((v: boolean) => {
            arc.visible = v;
            return arc;
          }),
          destroy: vi.fn(),
        };
        return arc;
      },
      text: (_x: number, _y: number, initial: string, style?: Record<string, unknown>) => {
        const txt = {
          x: _x,
          y: _y,
          text: initial,
          style: style ?? {},
          visible: true,
          alpha: 1,
          width: initial.length > 0 ? initial.length * 12.6 + 3 : 0,
          setOrigin: vi.fn(() => txt),
          setDepth: vi.fn(() => txt),
          setPosition: vi.fn((nx: number, ny: number) => {
            txt.x = nx;
            txt.y = ny;
            return txt;
          }),
          setText: vi.fn((s: string) => {
            txt.text = s;
            txt.width = s.length > 0 ? s.length * 12.6 + 3 : 0;
            return txt;
          }),
          setVisible: vi.fn((v: boolean) => {
            txt.visible = v;
            return txt;
          }),
          setAlpha: vi.fn((a: number) => {
            txt.alpha = a;
            return txt;
          }),
          setX: vi.fn((nx: number) => {
            txt.x = nx;
            return txt;
          }),
          setColor: vi.fn(() => txt),
          destroy: vi.fn(),
        };
        return txt;
      },
      particles: () => ({
        type: 'ParticleEmitter',
        explode: vi.fn(),
        pause: vi.fn(),
        resume: vi.fn(),
        setDepth: vi.fn(),
        destroy: vi.fn(),
      }),
      container: (x: number, y: number, children: unknown[] = []) => {
        const list = [...children];
        const c = {
          x,
          y,
          rotation: 0,
          angle: 0,
          alpha: 1,
          scaleX: 1,
          scaleY: 1,
          visible: true,
          active: true,
          list,
          add: vi.fn((child: unknown) => {
            list.push(child);
            return c;
          }),
          setDepth: vi.fn(() => c),
          setScale: vi.fn((sx: number, sy?: number) => {
            c.scaleX = sx;
            c.scaleY = sy ?? sx;
            return c;
          }),
          setAlpha: vi.fn((a: number) => {
            c.alpha = a;
            return c;
          }),
          setVisible: vi.fn((v: boolean) => {
            c.visible = v;
            return c;
          }),
          setX: vi.fn((nx: number) => {
            c.x = nx;
            return c;
          }),
          setPosition: vi.fn((nx: number, ny: number) => {
            c.x = nx;
            c.y = ny;
            return c;
          }),
          destroy: vi.fn(() => {
            c.active = false;
          }),
        };
        return c;
      },
    },
  };

  return {
    sceneProps,
    advanceClock(ms: number) {
      fakeNow += ms;
      return fakeNow;
    },
    fireKey(
      key: string,
      modifiers?: { ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean; shiftKey?: boolean },
    ) {
      const ev = {
        key,
        ctrlKey: Boolean(modifiers?.ctrlKey),
        altKey: Boolean(modifiers?.altKey),
        metaKey: Boolean(modifiers?.metaKey),
        shiftKey: Boolean(modifiers?.shiftKey),
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent;
      keyboardBus.emit('keydown', ev);
      return ev;
    },
    fireSameEventInstance(ev: KeyboardEvent) {
      keyboardBus.emit('keydown', ev);
    },
    resize(w: number, h: number) {
      if (Number.isFinite(w) && w > 0) scaleState.width = w;
      if (Number.isFinite(h) && h > 0) scaleState.height = h;
      scaleBus.emit('resize', { width: w, height: h });
    },
    shutdown() {
      eventsBus.emit('shutdown');
    },
  };
}

function assertTypingSystemInvariants(
  typing: InstanceType<typeof TypingSystem>,
  activeTargets: ReadonlyArray<{ id: number; word: string; x: number }>,
): void {
  const { typedPrefix, typedLength, matchedIds } = typing.state;
  expect(typedLength).toBe(typedPrefix.length);

  if (typedPrefix.length === 0) {
    expect(matchedIds).toEqual([]);
    return;
  }

  expect(/^[a-z]+$/.test(typedPrefix)).toBe(true);
  expect(matchedIds.length).toBeGreaterThanOrEqual(1);

  const expectedMatches = [...activeTargets]
    .filter((t) => t.word.toLowerCase().startsWith(typedPrefix))
    .sort((a, b) => (a.x !== b.x ? a.x - b.x : a.id - b.id))
    .map((t) => t.id);

  expect(matchedIds).toEqual(expectedMatches);
}

describe('Deterministic Fuzz Suite 1 — Typing, Target Lock & Chaos Input Fuzzer', () => {
  beforeEach(() => {
    const mathRng = createSeededRng(0x71f0e9d2);
    vi.spyOn(Math, 'random').mockImplementation(() => mathRng.nextFloat());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });
  it('maintains strict prefix-lock, proximity-order, and numeric invariants across 8,000+ seeded chaos keystrokes on TypingSystem + ScoringSystem + ZapperSystem', () => {
    const wordPool = [
      'a',
      'z',
      'fin',
      'fish',
      'fisher',
      'shark',
      'shell',
      'shoal',
      'shadow',
      'coral',
      'current',
      'harpoon',
      'hammerhead',
      'bioluminescent',
      'hydrothermal',
    ];

    let totalKeystrokesProcessed = 0;

    for (let seed = 1; seed <= 12; seed++) {
      const rng = createSeededRng(seed * 104729);
      const typing = new TypingSystem();
      const scoring = new ScoringSystem();
      const zapper = new ZapperSystem();
      scoring.start(0);
      scoring.enableTickClock();

      let nextId = 1;
      const targets: Array<{
        id: number;
        word: string;
        queue: string[];
        plateIdx: number;
        x: number;
        type: 'shark' | 'piranha';
      }> = [];

      const spawnRandomTarget = () => {
        const multiPlate = rng.chance(0.32) ? (rng.chance(0.45) ? 3 : 2) : 1;
        const queue: string[] = [];
        for (let p = 0; p < multiPlate; p++) {
          queue.push(rng.pick(wordPool));
        }
        targets.push({
          id: nextId++,
          word: queue[0],
          queue,
          plateIdx: 0,
          x: rng.nextInt(95, 1280),
          type: queue[0].length === 1 ? 'piranha' : 'shark',
        });
      };

      for (let i = 0; i < 6; i++) spawnRandomTarget();

      // 700 steps per seed * 12 seeds = 8,400 steps!
      for (let step = 0; step < 700; step++) {
        scoring.tick(rng.nextFloat() * 33.34);

        // Randomly jiggle X positions (crossing proximity ties!) & spawn/remove targets mid-prefix
        for (const t of targets) {
          t.x = Math.max(82, t.x - rng.nextInt(0, 12));
        }
        typing.syncTargets(targets);
        if (targets.length < 9 && rng.chance(0.18)) {
          spawnRandomTarget();
        }
        if (targets.length > 0 && rng.chance(0.07)) {
          const victimIdx = rng.nextInt(0, targets.length - 1);
          const [removed] = targets.splice(victimIdx, 1);
          scoring.onEnemyReachedDiver();
          typing.onEnemyRemoved(removed.id, targets);
          assertTypingSystemInvariants(typing, targets);
        }

        // Mix targeted valid typing (55%) with pure chaos corpus (45%)
        let key: string;
        if (targets.length > 0 && rng.chance(0.55)) {
          const focus =
            typing.matchedIds.length > 0
              ? (targets.find((t) => t.id === typing.matchedIds[0]) ?? rng.pick(targets))
              : rng.pick(targets);
          const nextCharIdx = typing.typedPrefix.length;
          const rawCh = focus.word[nextCharIdx] ?? focus.word[0] ?? 'a';
          key = rng.chance(0.25) ? rawCh.toUpperCase() : rawCh;
        } else {
          key = rng.pick(CHAOS_KEY_CORPUS);
        }

        totalKeystrokesProcessed++;

        if (key === 'Backspace') {
          typing.backspace(targets);
        } else if (key === 'Tab') {
          typing.clearPrefix();
        } else if (key === ' ' && zapper.isFull()) {
          for (const t of targets) {
            scoring.awardZapperKill(t.word, t.type);
          }
          targets.length = 0;
          typing.clearPrefix();
          zapper.discharge();
        } else {
          const res = typing.pressLetter(key, targets);
          if (res.kind === 'match') {
            scoring.onCorrectChar();
          } else if (res.kind === 'miss') {
            scoring.onMiss();
          } else if (res.kind === 'complete') {
            scoring.onCorrectChar();
            const idx = targets.findIndex((t) => t.id === res.enemyId);
            expect(idx).toBeGreaterThanOrEqual(0);
            const hit = targets[idx];
            if (hit.plateIdx + 1 < hit.queue.length) {
              scoring.onZap(hit.word, hit.type, 1.0);
              zapper.gainAmount(4);
              hit.plateIdx++;
              hit.word = hit.queue[hit.plateIdx];
              hit.x = Math.min(1200, hit.x + 32);
            } else {
              scoring.onZap(hit.word, hit.type, hit.queue.length === 3 ? 1.5 : 1.0);
              zapper.gainOnZap(hit.word);
              targets.splice(idx, 1);
            }
          }
        }

        assertTypingSystemInvariants(typing, targets);

        const snap = scoring.snapshot();
        assertFiniteNumber(snap.score, 'score');
        assertFiniteNumber(snap.accuracy, 'accuracy');
        assertFiniteNumber(snap.clearTimeSec, 'clearTimeSec');
        assertFiniteNumber(snap.combo, 'combo');
        assertFiniteNumber(snap.multiplier, 'multiplier');
        assertFiniteNumber(zapper.chargePct(), 'zapperPct');

        expect(snap.score).toBeGreaterThanOrEqual(0);
        expect(snap.accuracy).toBeGreaterThanOrEqual(0);
        expect(snap.accuracy).toBeLessThanOrEqual(1);
        expect(snap.clearTimeSec).toBeGreaterThanOrEqual(0);
        expect(snap.multiplier).toBeGreaterThanOrEqual(1);
        expect(snap.multiplier).toBeLessThanOrEqual(4);
        expect(zapper.chargePct()).toBeGreaterThanOrEqual(0);
        expect(zapper.chargePct()).toBeLessThanOrEqual(100);

        const mastery = calculateStageMastery({
          combatScore: snap.score,
          clearTimeSec: snap.clearTimeSec,
          accuracy: snap.accuracy,
          charsTyped: scoring.charsTyped,
          livesRemaining: rng.nextInt(0, 3),
          levelNumber: rng.nextInt(1, 30),
          isBoss: rng.chance(0.1),
        });
        assertFiniteNumber(mastery.totalScore, 'mastery.totalScore');
        assertFiniteNumber(mastery.timeBonus, 'mastery.timeBonus');
        assertFiniteNumber(mastery.accuracyBonus, 'mastery.accuracyBonus');
        expect([1, 2, 3]).toContain(mastery.stars);
      }
    }

    expect(totalKeystrokesProcessed).toBeGreaterThanOrEqual(8400);
  });

  it('survives 750-character continuous bursts + chaos inputs on GameScene across armored sharks, jellyfish shock, and cloaked anglerfish with zero NaNs or modifier-key false misses', () => {
    const rng = createSeededRng(20261130);
    const level26 = levelCatalog.findById('level-26')!;
    const scene = new GameScene();
    scene.init({
      level: {
        ...level26,
        fishQuota: 28,
        maxActive: 7,
        archetypeWeights: {
          hammerhead: 0.25,
          tiger_shark: 0.25,
          electric_jellyfish: 0.2,
          anglerfish: 0.2,
          piranha: 0.1,
        },
      },
    });

    const harness = makeMockSceneHarness(1280, 720);
    Object.assign(scene, harness.sceneProps);
    scene.create();

    let now = harness.advanceClock(16.67);
    scene.update(now, 16.67);
    for (let i = 0; i < 85; i++) {
      now = harness.advanceClock(45);
      scene.update(now, 45);
    }

    expect(scene.getEnemiesForTest().length).toBeGreaterThanOrEqual(3);

    // Regression check: browser shortcuts (Ctrl+R, Meta+L, Alt+A) MUST NOT count as typing misses!
    const accBeforeModifiers = (
      scene as unknown as { scoringSystem: InstanceType<typeof ScoringSystem> }
    ).scoringSystem.charsTyped;
    const duplicateEv = harness.fireKey('r', { ctrlKey: true });
    harness.fireKey('l', { metaKey: true });
    harness.fireKey('a', { altKey: true });
    harness.fireSameEventInstance(duplicateEv);
    const accAfterModifiers = (
      scene as unknown as { scoringSystem: InstanceType<typeof ScoringSystem> }
    ).scoringSystem.charsTyped;
    expect(accAfterModifiers).toBe(accBeforeModifiers);

    // Verify Anglerfish uncloaks to 1.0 immediately on prefix lock!
    const angler = scene.getEnemiesForTest().find((e) => e.archetype === 'anglerfish');
    if (angler) {
      angler.visual.x = 920;
      angler.x = 920;
      angler.tick?.(0.04);
      harness.fireKey('Tab');
      harness.fireKey(angler.word[0]);
      if (scene.getTypedPrefixForTest() === angler.word[0].toLowerCase()) {
        expect(angler.getBodyAlpha?.()).toBe(1);
      }
      harness.fireKey('Tab');
    }

    // Blast a continuous 750-keystroke burst mixing valid completions, rapid target switches,
    // emoji/IME/punctuation, Escape pause toggles, Backspace, Tab, and Space zapper!
    for (let k = 0; k < 750; k++) {
      if (k % 15 === 0) {
        now = harness.advanceClock(25);
        scene.update(now, 25);
      }

      const active = scene.getEnemiesForTest();
      if (active.length > 0 && rng.chance(0.58)) {
        const chosen = rng.pick(active);
        const prefixLen = scene.getTypedPrefixForTest().length;
        const ch = chosen.word[prefixLen] ?? chosen.word[0] ?? 'a';
        harness.fireKey(rng.chance(0.3) ? ch.toUpperCase() : ch);
      } else {
        harness.fireKey(rng.pick(CHAOS_KEY_CORPUS));
      }

      // Ensure we unpause periodically so active simulation also gets fuzzed
      if (scene.isPausedForTest() && rng.chance(0.5)) {
        harness.fireKey('Escape');
      }

      const curPrefix = scene.getTypedPrefixForTest();
      const curEnemies = scene.getEnemiesForTest();
      if (curPrefix.length > 0) {
        expect(/^[a-z]+$/.test(curPrefix)).toBe(true);
        expect(
          curEnemies.some((e) => e.word.toLowerCase().startsWith(curPrefix)),
        ).toBe(true);
      } else {
        for (const e of curEnemies) {
          expect(e.highlightedLength).toBe(0);
        }
      }

      assertFiniteNumber(scene.getZapperChargeForTest(), 'zapperCharge');
      assertFiniteNumber(scene.getLivesForTest(), 'lives');
    }

    harness.shutdown();
    expect(scene.getEnemiesForTest()).toHaveLength(0);
  });

  it('fuzzes Megalodon BossScene across intro, Phases 1-3, helpers, jellyfish overload, and modifier shortcuts without errors or NaNs', () => {
    const rng = createSeededRng(884422);
    const bossScene = new BossScene();
    const harness = makeMockSceneHarness(1280, 720);
    Object.assign(bossScene, harness.sceneProps);
    bossScene.create();

    // Blast random keys during intro (before Enter skip)
    for (let i = 0; i < 60; i++) {
      const k = rng.pick(CHAOS_KEY_CORPUS.filter((c) => c !== 'Enter' && c !== 'Escape'));
      harness.fireKey(k);
    }
    expect(bossScene.getPhaseForTest()).toBe('intro');

    // Skip intro via Enter
    harness.fireKey('Enter');
    expect(bossScene.getPhaseForTest()).toBe('battle');

    let now = harness.advanceClock(16.67);
    bossScene.update(now, 16.67);

    // Modifier keys must be ignored cleanly in BossScene too
    const scoringRef = (
      bossScene as unknown as { scoringSystem: InstanceType<typeof ScoringSystem> }
    ).scoringSystem;
    const typedBeforeMod = scoringRef.charsTyped;
    harness.fireKey('c', { ctrlKey: true });
    harness.fireKey('v', { metaKey: true });
    expect(scoringRef.charsTyped).toBe(typedBeforeMod);

    // Spawn all helper types & torpedoes across Phases 1 -> 2 -> 3 and blast 650 keystrokes
    bossScene.spawnHelperWave('piranha');
    bossScene.setBossHpForTest(7);
    bossScene.spawnHelperWave('electric_jellyfish');
    bossScene.spawnHelperWave('barracuda');
    bossScene.setBossHpForTest(4);
    bossScene.spawnHelperWave('hammerhead');

    for (let step = 0; step < 650; step++) {
      if (step % 12 === 0) {
        now = harness.advanceClock(30);
        bossScene.update(now, 30);
      }
      if (bossScene.isPausedForTest() && rng.chance(0.6)) {
        harness.fireKey('Escape');
      }

      const targets = bossScene.getUnifiedTargets();
      if (targets.length > 0 && rng.chance(0.55) && bossScene.getBossHpForTest() > 1) {
        const pick = rng.pick(targets);
        const idx = bossScene.getTypedPrefixForTest().length;
        const ch = pick.word[idx] ?? pick.word[0] ?? 'a';
        harness.fireKey(rng.chance(0.25) ? ch.toUpperCase() : ch);
      } else {
        harness.fireKey(rng.pick(CHAOS_KEY_CORPUS));
      }

      const prefix = bossScene.getTypedPrefixForTest();
      if (prefix.length > 0) {
        expect(/^[a-z]+$/.test(prefix)).toBe(true);
        expect(
          bossScene
            .getUnifiedTargets()
            .some((t) => t.word.toLowerCase().startsWith(prefix)),
        ).toBe(true);
      }

      const snap = scoringRef.snapshot(now);
      assertFiniteNumber(snap.score, 'boss.score');
      assertFiniteNumber(snap.accuracy, 'boss.accuracy');
      assertFiniteNumber(snap.clearTimeSec, 'boss.clearTimeSec');
      assertFiniteNumber(bossScene.getBossHpForTest(), 'boss.hp');
    }

    harness.shutdown();
    expect(bossScene.getHelpersForTest()).toHaveLength(0);
    expect(bossScene.getProjectilesForTest()).toHaveLength(0);
  });

  it('fuzzes ClamBonusSession & BonusScene with 1,500+ chaos keystrokes across all 6 depth zones', () => {
    for (let zone = 1; zone <= 6; zone++) {
      const rng = createSeededRng(zone * 99991);
      const bonusScene = new BonusScene();
      bonusScene.init({ zoneNumber: zone, seed: zone * 1337, durationSec: 30 });
      const harness = makeMockSceneHarness(1280, 720);
      Object.assign(bonusScene, harness.sceneProps);
      bonusScene.create();

      let now = harness.advanceClock(16.67);
      bonusScene.update(now, 16.67);

      for (let step = 0; step < 260; step++) {
        const snapBefore = bonusScene.getBonusSnapshotForTest();
        if (snapBefore.paused && rng.chance(0.6)) {
          harness.fireKey('Escape');
        }

        const activeClams = snapBefore.clams.filter((c) => c.status === 'active');
        if (activeClams.length > 0 && rng.chance(0.5)) {
          const target = rng.pick(activeClams);
          const idx = snapBefore.typedPrefix.length;
          const ch = target.word[idx] ?? target.word[0] ?? 'a';
          harness.fireKey(rng.chance(0.35) ? ch.toUpperCase() : ch);
        } else {
          harness.fireKey(
            rng.pick(CHAOS_KEY_CORPUS),
            rng.chance(0.1) ? { ctrlKey: true } : undefined,
          );
        }

        if (step % 10 === 0) {
          now = harness.advanceClock(25);
          bonusScene.update(now, 25);
        }

        const snapAfter = bonusScene.getBonusSnapshotForTest();
        assertFiniteNumber(snapAfter.totalBonusPoints, 'totalBonusPoints');
        assertFiniteNumber(snapAfter.remainingSec, 'remainingSec');
        expect(snapAfter.clamsOpened).toBeGreaterThanOrEqual(0);
        expect(snapAfter.clamsOpened).toBeLessThanOrEqual(BONUS_CLAM_COUNT);
        expect(snapAfter.shellPoints).toBe(0);
        expect(snapAfter.pearlsFound).toBeLessThanOrEqual(snapAfter.totalPearls);
        expect(snapAfter.totalBonusPoints).toBe(
          snapAfter.clamsOpened * CLAM_SHELL_POINTS +
            snapAfter.pearlsFound * CLAM_PEARL_EXTRA_POINTS,
        );
      }

      harness.shutdown();
    }

    // Also verify ClamBonusSession handles extreme/NaN options gracefully
    const extremeSession = new ClamBonusSession({
      zoneNumber: Number.NaN,
      durationSec: Number.POSITIVE_INFINITY,
      maxActiveWords: Number.NaN,
      viewportW: Number.POSITIVE_INFINITY,
      viewportH: Number.NaN,
      seed: 0,
    });
    expect(extremeSession.clams).toHaveLength(BONUS_CLAM_COUNT);
    expect(extremeSession.clams.every((c) => /^[a-z]$/.test(c.word))).toBe(true);
    expect(extremeSession.getActiveClams().length).toBeGreaterThan(0);
    assertFiniteNumber(extremeSession.durationSec, 'extremeSession.durationSec');
    for (const c of extremeSession.clams) {
      assertFiniteNumber(c.x, 'clam.x');
      assertFiniteNumber(c.y, 'clam.y');
    }
  });
});
