import { describe, it, expect, vi, beforeEach } from 'vitest';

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

const {
  BOSS_DISPLAY_HEIGHT,
  BOSS_DISPLAY_WIDTH,
  BOSS_DIVER_HIT_X,
  BOSS_MAX_HP,
  BOSS_PILL_FONT_SIZE_PX,
  BossScene,
  DIVER_X,
  INTRO_DURATION_SEC,
  JELLYFISH_STUN_SPEED_MULT,
  conflictsWithActivePrefix,
  getBossHpTier,
} = await import('./BossScene');
const { eventBus } = await import('../eventBus');
const { CREATURES_ATLAS_KEY, getAtlasLayout, bodyFrameKey, xrayFrameKey } = await import(
  '../rendering/AtlasBuilder'
);

interface ScheduledCall {
  atMs: number;
  cb: () => void;
}

interface FakeTween {
  targets: unknown;
  onComplete?: () => void;
  duration: number;
}

function attachFakePhaserToBossScene(
  scene: InstanceType<typeof BossScene>,
  startNow = 10_000,
) {
  let fakeNow = startNow;
  const shutdownCbs: Array<() => void> = [];
  const scheduledCalls: ScheduledCall[] = [];
  const activeTweens: FakeTween[] = [];
  const destroyedContainers: number[] = [];
  let containerSeq = 0;

  Object.assign(scene, {
    game: { renderer: { type: 1 } },
    time: {
      get now() {
        return fakeNow;
      },
      paused: false,
      delayedCall: vi.fn((delayMs: number, cb: () => void) => {
        scheduledCalls.push({ atMs: fakeNow + delayMs, cb });
      }),
    },
    scale: { width: 1280, height: 720, on: vi.fn(), off: vi.fn() },
    tweens: {
      add: vi.fn((cfg: { targets: unknown; duration?: number; onComplete?: () => void }) => {
        activeTweens.push({
          targets: cfg.targets,
          duration: cfg.duration ?? 200,
          onComplete: cfg.onComplete,
        });
      }),
      pauseAll: vi.fn(),
      resumeAll: vi.fn(),
      killTweensOf: vi.fn(),
    },
    anims: { pauseAll: vi.fn(), resumeAll: vi.fn() },
    cameras: { main: { shake: vi.fn() } },
    input: { keyboard: { on: vi.fn(), off: vi.fn() } },
    events: {
      once: vi.fn((_ev: string, cb: () => void) => {
        shutdownCbs.push(cb);
      }),
    },
    textures: {
      exists: (k: string) => k === CREATURES_ATLAS_KEY,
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
          setSize: vi.fn((nw: number, nh: number) => {
            rect.width = nw;
            rect.height = nh;
            return rect;
          }),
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
          fillCircle: vi.fn(),
          fillEllipse: vi.fn(),
          fillTriangle: vi.fn(),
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
      circle: (_x: number, _y: number) => {
        const arc = {
          x: _x,
          y: _y,
          alpha: 1,
          visible: true,
          setStrokeStyle: vi.fn(() => arc),
          setDepth: vi.fn(() => arc),
          setBlendMode: vi.fn(() => arc),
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
      text: (_x: number, _y: number, initial: string, style?: { fontSize?: string }) => {
        const txt = {
          x: _x,
          y: _y,
          text: initial,
          style: style ?? {},
          visible: true,
          alpha: 1,
          width: initial.length * 12.6,
          setOrigin: vi.fn(() => txt),
          setDepth: vi.fn(() => txt),
          setText: vi.fn((s: string) => {
            txt.text = s;
            txt.width = s.length * 12.6;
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
      particles: () => {
        const em = {
          type: 'ParticleEmitter',
          explode: vi.fn(),
          pause: vi.fn(),
          resume: vi.fn(),
          setDepth: vi.fn(() => em),
          destroy: vi.fn(),
        };
        (scene.children as unknown as { list: unknown[] }).list.push(em);
        return em;
      },
      container: (x: number, y: number, children: unknown[] = []) => {
        const cid = ++containerSeq;
        const list = [...children];
        const c = {
          cid,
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
            destroyedContainers.push(cid);
          }),
        };
        return c;
      },
    },
  });

  return {
    step(ms: number) {
      let remaining = ms;
      while (remaining > 0) {
        const dt = Math.min(50, remaining);
        fakeNow += dt;
        scene.update(fakeNow, dt);
        remaining -= dt;
      }
      // Flush due delayedCall callbacks when not paused
      if (!(scene.time as unknown as { paused: boolean }).paused) {
        for (let i = scheduledCalls.length - 1; i >= 0; i--) {
          if (scheduledCalls[i].atMs <= fakeNow) {
            const [{ cb }] = scheduledCalls.splice(i, 1);
            cb();
          }
        }
      }
      return fakeNow;
    },
    flushLastTween() {
      const tw = activeTweens.pop();
      tw?.onComplete?.();
    },
    flushAllTweens() {
      while (activeTweens.length > 0) {
        const tw = activeTweens.shift();
        tw?.onComplete?.();
      }
    },
    triggerShutdown() {
      for (const cb of shutdownCbs.splice(0)) {
        cb();
      }
    },
    destroyedContainers,
  };
}

function sendKey(scene: InstanceType<typeof BossScene>, key: string): void {
  const onKey = (scene as unknown as { onKey: (ev: Partial<KeyboardEvent>) => void }).onKey;
  onKey({ key, preventDefault: vi.fn() });
}

function typeWord(scene: InstanceType<typeof BossScene>, word: string): void {
  for (const ch of word) {
    sendKey(scene, ch);
  }
}

describe('BossScene — Colossal Megalodon Intro, Helper Sea Creatures & Unified Typing', () => {
  const sfxLog: Array<{ sfx?: string; typedLength?: number }> = [];

  beforeEach(() => {
    sfxLog.length = 0;
  });

  it('enforces colossal Megalodon scale (>= 3.5x diver width), R3 atlas parity, and bold 21px WordPills', () => {
    const layout = getAtlasLayout();
    for (const key of [
      'boss_shark',
      'piranha',
      'reef_shark',
      'barracuda',
      'electric_jellyfish',
      'hammerhead',
    ]) {
      expect(layout.byName[bodyFrameKey(key)]).toBeDefined();
      expect(layout.byName[xrayFrameKey(key)]).toBeDefined();
    }

    const scene = new BossScene();
    const h = attachFakePhaserToBossScene(scene);
    scene.create();

    const dims = scene.getBossDimensionsForTest();
    expect(dims.bossWidth).toBe(BOSS_DISPLAY_WIDTH);
    expect(dims.bossHeight).toBe(BOSS_DISPLAY_HEIGHT);
    expect(dims.bossWidth).toBeGreaterThanOrEqual(380);
    expect(dims.bossWidth).toBeLessThanOrEqual(420);
    expect(dims.scaleRatio).toBeGreaterThanOrEqual(3.5);
    expect(dims.bossWidth).toBeGreaterThanOrEqual(3.5 * dims.diverWidth);

    // Skip intro, fire 1 torpedo + 1 helper, and verify crisp 21px WordPill font size
    sendKey(scene, 'Enter');
    h.step(700);
    const spawned = scene.spawnHelperWave('reef_shark');
    expect(scene.getProjectilesForTest().length).toBeGreaterThanOrEqual(1);
    expect(spawned).toHaveLength(1);

    const proj = scene.getProjectilesForTest()[0];
    expect(proj.pillFontSizePx).toBe(BOSS_PILL_FONT_SIZE_PX);
    expect(proj.pillFontSizePx).toBe(21);
    expect((proj.remain as unknown as { style: { fontSize: string } }).style.fontSize).toBe(
      '21px',
    );

    const helper = spawned[0];
    expect(helper.pillFontSizePx).toBe(21);
    expect(
      (helper.pill.remainText as unknown as { style: { fontSize: string } }).style.fontSize,
    ).toBe('21px');
  });

  it('runs the 2.9s cinematic intro sequence cleanly with zero spawns/hits, and transitions to battle', () => {
    const bus = eventBus as unknown as {
      on: (ev: string, cb: (p: { sfx?: string }) => void) => void;
      off: (ev: string, cb: (p: { sfx?: string }) => void) => void;
    };
    const onSfx = (p: { sfx?: string }) => sfxLog.push(p);
    bus.on('audio:sfx', onSfx);

    try {
      const scene = new BossScene();
      const h = attachFakePhaserToBossScene(scene);
      scene.create();

      expect(scene.getPhaseForTest()).toBe('intro');
      expect(INTRO_DURATION_SEC).toBeGreaterThanOrEqual(2.8);
      expect(INTRO_DURATION_SEC).toBeLessThanOrEqual(3.2);
      expect(scene.getDiverForTest()!.container.x).toBeLessThan(0);

      // Beat 1 (0.0s -> 0.6s): micro-rumble + boss_intro SFX + anomaly alert + zero spawns
      h.step(600);
      expect(scene.getPhaseForTest()).toBe('intro');
      expect(sfxLog.some((e) => e.sfx === 'boss_intro')).toBe(true);
      expect(scene.cameras.main.shake).toHaveBeenCalled();
      expect(scene.getLastBannerTextForTest()).toContain('ABYSSAL ANOMALY DETECTED');
      expect(scene.getProjectilesForTest()).toHaveLength(0);
      expect(scene.getHelpersForTest()).toHaveLength(0);

      // Typing letters during intro must be ignored (zero misses, zero prefix)
      sendKey(scene, 'z');
      expect(scene.getTypedPrefixForTest()).toBe('');

      // Beat 2 (1.5s): Megalodon surges into view with title banner
      h.step(900);
      expect(scene.getPhaseForTest()).toBe('intro');
      expect(scene.getLastBannerTextForTest()).toBe('MEGALODON — APEX OF THE TRENCH');
      expect(scene.getProjectilesForTest()).toHaveLength(0);

      // Beat 3 (2.4s): tactical callout displayed
      h.step(900);
      expect(scene.getPhaseForTest()).toBe('intro');
      expect(scene.getLastBannerTextForTest()).toBe(
        'TYPE TORPEDOES TO DEFLECT • CLEAR ESCORTS!',
      );

      // Cross 2.9s threshold -> enters 'battle' automatically!
      h.step(600);
      expect(scene.getPhaseForTest()).toBe('battle');
      expect(Math.abs(scene.getDiverForTest()!.container.x - DIVER_X)).toBeLessThanOrEqual(4);
      expect(scene.getBossContainerForTest()!.alpha).toBe(1);

      // Battle spawns now begin after battleStartTime
      h.step(1400);
      expect(scene.getProjectilesForTest().length).toBeGreaterThanOrEqual(1);
      expect(scene.getHelpersForTest().length).toBeGreaterThanOrEqual(1);
    } finally {
      bus.off('audio:sfx', onSfx);
    }
  });

  it('skips intro instantly on Enter, snapping diver & Megalodon into battle stance with zero delay', () => {
    const scene = new BossScene();
    const h = attachFakePhaserToBossScene(scene);
    scene.create();

    h.step(300);
    expect(scene.getPhaseForTest()).toBe('intro');
    expect(scene.getIntroElapsedSecForTest()).toBeCloseTo(0.3, 2);

    sendKey(scene, 'Enter');
    expect(scene.getPhaseForTest()).toBe('battle');
    expect(scene.getDiverForTest()!.container.x).toBe(DIVER_X);
    expect(scene.getBossContainerForTest()!.alpha).toBe(1);

    h.step(650);
    expect(scene.getProjectilesForTest().length).toBeGreaterThanOrEqual(1);
  });

  it('spawns phase-appropriate helpers across Phase 1 (HP > 8), Phase 2 (5..8), and Phase 3 (<= 4)', () => {
    expect(getBossHpTier(12)).toBe(1);
    expect(getBossHpTier(9)).toBe(1);
    expect(getBossHpTier(8)).toBe(2);
    expect(getBossHpTier(5)).toBe(2);
    expect(getBossHpTier(4)).toBe(3);
    expect(getBossHpTier(1)).toBe(3);

    const scene = new BossScene();
    attachFakePhaserToBossScene(scene);
    scene.create();
    sendKey(scene, 'Enter');

    // Phase 1 (HP = 12): Piranha pair/trio + Reef Shark escort
    const p1WaveA = scene.spawnHelperWave();
    expect(p1WaveA.length).toBeGreaterThanOrEqual(2);
    expect(p1WaveA.every((c) => c.archetype === 'piranha')).toBe(true);
    expect(new Set(p1WaveA.map((c) => c.word)).size).toBe(p1WaveA.length);

    const p1WaveB = scene.spawnHelperWave();
    expect(p1WaveB).toHaveLength(1);
    expect(p1WaveB[0].archetype).toBe('reef_shark');

    // Clear helpers and test Phase 2 (HP = 7, Enraged): Electric Jellyfish + Barracuda + Piranha pack
    for (const c of [...scene.getHelpersForTest()]) c.destroy();
    scene.getHelpersForTest().length = 0;
    scene.setBossHpForTest(7);

    const p2Jelly = scene.spawnHelperWave();
    expect(p2Jelly[0].archetype).toBe('electric_jellyfish');

    const p2Barracuda = scene.spawnHelperWave();
    expect(p2Barracuda[0].archetype).toBe('barracuda');
    p2Barracuda[0].tick?.(0.016);
    expect(p2Barracuda[0].isSprinting?.()).toBe(true);

    const p2Piranhas = scene.spawnHelperWave();
    expect(p2Piranhas.every((c) => c.archetype === 'piranha')).toBe(true);

    // Clear helpers and test Phase 3 (HP = 4, Final Stand): 2-word Hammerhead flanker + Piranhas
    for (const c of [...scene.getHelpersForTest()]) c.destroy();
    scene.getHelpersForTest().length = 0;
    scene.setBossHpForTest(4);

    const p3Hammer = scene.spawnHelperWave();
    expect(p3Hammer[0].archetype).toBe('hammerhead');
    expect(p3Hammer[0].wordsQueue).toHaveLength(2);
    expect(p3Hammer[0].pill.getArmorPipsLabel()).toBe('[● ○]');
  });

  it('prevents prefix collisions via conflictsWithActivePrefix and unifies TypingSystem across torpedoes + helpers', () => {
    expect(conflictsWithActivePrefix('cat', ['catch'], '')).toBe(true);
    expect(conflictsWithActivePrefix('s', ['shark'], '')).toBe(true);
    expect(conflictsWithActivePrefix('shell', ['shark'], '')).toBe(false);
    expect(conflictsWithActivePrefix('shell', ['coral'], 'sh')).toBe(true);

    const scene = new BossScene();
    const h = attachFakePhaserToBossScene(scene);
    scene.create();
    sendKey(scene, 'Enter');
    h.step(650); // spawns 1 torpedo

    const torpedo = scene.getProjectilesForTest()[0];
    expect(torpedo).toBeDefined();
    torpedo.word = 'shark';
    torpedo.pill.setWord('shark');
    torpedo.container.x = 620;
    torpedo.x = 620;

    const [reefHelper] = scene.spawnHelperWave('reef_shark');
    reefHelper.word = 'shell';
    reefHelper.pill.setWord('shell');
    reefHelper.visual.x = 480; // Closer to diver than torpedo -> primary!
    reefHelper.x = 480;

    // Shared prefix 'sh' highlights helper ('primary') AND torpedo ('candidate') simultaneously
    sendKey(scene, 's');
    sendKey(scene, 'h');
    expect(scene.getTypedPrefixForTest()).toBe('sh');
    expect(reefHelper.pill.getRole()).toBe('primary');
    expect(torpedo.pill.getRole()).toBe('candidate');

    // Backspace widens/retains 's' across both
    sendKey(scene, 'Backspace');
    expect(scene.getTypedPrefixForTest()).toBe('s');

    // Disambiguate to helper 'shell' and complete it -> zaps helper without deflecting torpedo!
    typeWord(scene, 'hell');
    expect(scene.getTypedPrefixForTest()).toBe('');
    expect(scene.getHelpersForTest()).toHaveLength(0);
    expect(scene.getProjectilesForTest()).toHaveLength(1);
    expect(scene.getBossHpForTest()).toBe(BOSS_MAX_HP);

    // Now complete the torpedo 'shark' -> deflects into Megalodon for -1 HP!
    typeWord(scene, 'shark');
    expect(scene.getProjectilesForTest()).toHaveLength(0);
    h.flushAllTweens();
    expect(scene.getBossHpForTest()).toBe(BOSS_MAX_HP - 1);
  });

  it('overloads Electric Jellyfish on completion: zaps Megalodon for -1 bonus HP + stuns/slows threats for 0.8s, and keeps Jellyfish bounded & reachable near top boundary', () => {
    const scene = new BossScene();
    const h = attachFakePhaserToBossScene(scene);
    scene.create();
    sendKey(scene, 'Enter');
    scene.setBossHpForTest(8);
    h.step(650);

    const torpedo = scene.getProjectilesForTest()[0];
    torpedo.word = 'coral';
    torpedo.pill.setWord('coral');
    const baseTorpedoSpeed = torpedo.baseSpeed;

    const [escort] = scene.spawnHelperWave('reef_shark');
    escort.word = 'lance';
    escort.pill.setWord('lance');

    const [jelly] = scene.spawnHelperWave('electric_jellyfish');
    jelly.word = 'arc';
    jelly.pill.setWord('arc');

    const hpBefore = scene.getBossHpForTest();
    typeWord(scene, 'arc');

    // Megalodon immediately takes -1 bonus HP from Electric Jellyfish overload!
    expect(scene.getBossHpForTest()).toBe(hpBefore - 1);
    expect(scene.getLastBannerTextForTest()).toContain('JELLYFISH OVERLOAD! -1 BOSS HP');
    expect(escort.isShockSlowed?.()).toBe(true);
    expect(torpedo.stunRemainingSec).toBeCloseTo(0.8, 2);

    // Next tick runs stunned torpedo at 0.35x speed
    h.step(50);
    expect(torpedo.speed).toBeCloseTo(baseTorpedoSpeed * JELLYFISH_STUN_SPEED_MULT, 2);

    // Spawn a second Electric Jellyfish pushed near the top HUD and verify it clamps & reverses downward cleanly!
    const [topJelly] = scene.spawnHelperWave('electric_jellyfish');
    topJelly.word = 'orb';
    topJelly.pill.setWord('orb');
    topJelly.visual.y = 40;
    sendKey(scene, 'o');
    expect(scene.getTypedPrefixForTest()).toBe('o');

    const bounds = topJelly.getPlayableYBounds!();
    const hpBeforeSecond = scene.getBossHpForTest();
    h.step(400);
    expect(scene.getHelpersForTest().some((c) => c.id === topJelly.id)).toBe(true);
    expect(topJelly.visual.y).toBeGreaterThanOrEqual(bounds.minPlayableY);
    expect(topJelly.visual.y).toBeLessThanOrEqual(bounds.maxPlayableY);
    expect(topJelly.getVerticalVelocity!()).toBeGreaterThan(0);

    // Complete 'rb' -> triggers -1 Boss HP overload cleanly!
    typeWord(scene, 'rb');
    expect(scene.getBossHpForTest()).toBe(hpBeforeSecond - 1);
    expect(scene.getTypedPrefixForTest()).toBe('');
  });

  it('cracks 2-word Hammerhead armor cleanly and applies diver hit + diver_wounded SFX + +90px mercy pushback at x <= 110', () => {
    const bus = eventBus as unknown as {
      on: (ev: string, cb: (p: { sfx?: string }) => void) => void;
      off: (ev: string, cb: (p: { sfx?: string }) => void) => void;
    };
    const onSfx = (p: { sfx?: string }) => sfxLog.push(p);
    bus.on('audio:sfx', onSfx);

    try {
      const scene = new BossScene();
      const h = attachFakePhaserToBossScene(scene);
      scene.create();
      sendKey(scene, 'Enter');
      scene.setBossHpForTest(4);
      h.step(650);

      // 2-word Hammerhead armor break
      const [hammer] = scene.spawnHelperWave('hammerhead');
      const [w1, w2] = hammer.wordsQueue!;
      expect(hammer.pill.getArmorPipsLabel()).toBe('[● ○]');
      typeWord(scene, w1);
      expect(scene.getHelpersForTest().some((c) => c.id === hammer.id)).toBe(true);
      expect(hammer.word).toBe(w2);
      expect(hammer.pill.getArmorPipsLabel()).toBe('[✓ ●]');
      typeWord(scene, w2);
      expect(scene.getHelpersForTest().some((c) => c.id === hammer.id)).toBe(false);

      // Diver collision at x <= 110 + +90px mercy pushback on nearby torpedo & helper
      const torpedo = scene.getProjectilesForTest()[0];
      torpedo.container.x = 180; // inside mercy radius (90 + 180 = 270)
      torpedo.x = 180;

      const [bitingEscort] = scene.spawnHelperWave('reef_shark');
      const [nearbyEscort] = scene.spawnHelperWave('barracuda');
      bitingEscort.visual.x = BOSS_DIVER_HIT_X + 1;
      bitingEscort.x = BOSS_DIVER_HIT_X + 1;
      nearbyEscort.visual.x = 200;
      nearbyEscort.x = 200;

      h.step(50);
      expect(scene.getLivesForTest()).toBe(2);
      expect(sfxLog.some((e) => e.sfx === 'diver_wounded')).toBe(true);
      expect(torpedo.x).toBeGreaterThan(220); // pushed back +90 px (minus 1 tick travel)
      expect(nearbyEscort.x).toBeGreaterThan(240);
    } finally {
      bus.off('audio:sfx', onSfx);
    }
  });

  it('freezes all phases on Escape pause, deduplicates R5 KeyboardEvents, defeats Megalodon at 0 HP, and cleans up on SHUTDOWN', () => {
    const endedEvents: Array<{
      won: boolean;
      score: number;
      clearTimeSec: number;
      accuracy: number;
      mastery?: { stars: 1 | 2 | 3 };
    }> = [];
    const onEnded = (p: (typeof endedEvents)[number]) => endedEvents.push(p);
    eventBus.on('match:ended', onEnded);

    try {
      const scene = new BossScene();
      const h = attachFakePhaserToBossScene(scene);
      scene.create();
      sendKey(scene, 'Enter');
      h.step(700);
      scene.spawnHelperWave('reef_shark');

      // R5: duplicate KeyboardEvent reference must be ignored on replay
      const dupEscape = { key: 'Escape', preventDefault: vi.fn() };
      const rawOnKey = (scene as unknown as { onKey: (e: unknown) => void }).onKey;
      rawOnKey(dupEscape);
      rawOnKey(dupEscape); // Replayed same event object must NOT unpause!
      expect(scene.isPausedForTest()).toBe(true);

      const projBefore = scene.getProjectilesForTest()[0].x;
      const helperBefore = scene.getHelpersForTest()[0].x;
      const bossPhaseBefore = scene.getBossRigForTest()!.getSwimPhase();
      const backdropBefore = scene.getBackdropForTest()!.getTimeSec();

      h.step(500);
      expect(scene.getProjectilesForTest()[0].x).toBe(projBefore);
      expect(scene.getHelpersForTest()[0].x).toBe(helperBefore);
      expect(scene.getBossRigForTest()!.getSwimPhase()).toBe(bossPhaseBefore);
      expect(scene.getBackdropForTest()!.getTimeSec()).toBe(backdropBefore);

      // Resume from pause
      sendKey(scene, 'Escape');
      expect(scene.isPausedForTest()).toBe(false);

      // Simulate a +15,000ms hidden-tab performance.now() jump without pressing Escape:
      // must NOT inflate Boss clearTimeSec by +15s!
      const rawTimeObj = scene.time as unknown as { now: number };
      const jumpedNow = rawTimeObj.now + 15_016;
      Object.defineProperty(scene.time, 'now', { get: () => jumpedNow, configurable: true });
      scene.update(jumpedNow, 15_016);

      // Reduce Megalodon to 1 HP and deflect final torpedo -> victory!
      scene.setBossHpForTest(1);
      const finalTorpedo = scene.getProjectilesForTest()[0];
      typeWord(scene, finalTorpedo.word);
      h.flushAllTweens();

      expect(scene.getBossHpForTest()).toBe(0);
      expect(scene.getPhaseForTest()).toBe('defeated');
      expect(scene.getHelpersForTest()).toHaveLength(0);

      h.step(1400);
      expect(endedEvents).toHaveLength(1);
      expect(endedEvents[0].won).toBe(true);
      expect(endedEvents[0].clearTimeSec).toBeCloseTo(0.75, 2); // 0.70s battle + 0.05s clamped resume tick (0s hidden inflation!)
      expect(endedEvents[0].accuracy).toBe(1);
      expect(endedEvents[0].mastery?.stars).toBe(3);
      expect('wpm' in endedEvents[0]).toBe(false);

      // Trigger SHUTDOWN cleanup
      h.triggerShutdown();
      expect(scene.getProjectilesForTest()).toHaveLength(0);
      expect(scene.getHelpersForTest()).toHaveLength(0);
      expect(scene.getBossContainerForTest()).toBeUndefined();
      expect(scene.getDiverForTest()).toBeUndefined();
      expect(scene.getBackdropForTest()).toBeUndefined();
    } finally {
      eventBus.off('match:ended', onEnded);
    }
  });
});
