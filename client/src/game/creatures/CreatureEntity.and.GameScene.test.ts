import { describe, it, expect, vi } from 'vitest';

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
      Scale: { Events: { RESIZE: 'resize' } },
      Scenes: { Events: { SHUTDOWN: 'shutdown' } },
    },
    Scene: FakeScene,
  };
});

const { GameScene } = await import('../scenes/GameScene');
const { createCreatureEntity } = await import('./CreatureEntity');
const {
  ALL_CREATURE_KEYS,
  CREATURE_ARCHETYPES,
} = await import('./archetypes');
const {
  CREATURES_ATLAS_KEY,
  bodyFrameKey,
  getAtlasLayout,
  xrayFrameKey,
} = await import('../rendering/AtlasBuilder');

function attachFakePhaserScene(scene: InstanceType<typeof GameScene>, startNow = 5000) {
  let fakeNow = startNow;
  let shutdownCb: (() => void) | undefined;

  Object.assign(scene, {
    game: { renderer: { type: 1 } },
    time: {
      get now() {
        return fakeNow;
      },
      paused: false,
      delayedCall: vi.fn(),
    },
    scale: { width: 800, height: 600, on: vi.fn(), off: vi.fn() },
    tweens: {
      add: vi.fn(),
      pauseAll: vi.fn(),
      resumeAll: vi.fn(),
      killTweensOf: vi.fn(),
    },
    anims: { pauseAll: vi.fn(), resumeAll: vi.fn() },
    cameras: { main: { shake: vi.fn() } },
    input: { keyboard: { on: vi.fn(), off: vi.fn() } },
    events: {
      once: vi.fn((_ev: string, cb: () => void) => {
        shutdownCb = cb;
      }),
    },
    textures: {
      exists: (k: string) => k === CREATURES_ATLAS_KEY,
      addCanvas: vi.fn(),
      get: () => ({ getCanvas: () => document.createElement('canvas'), refresh: vi.fn() }),
    },
    children: { list: [] },
    add: {
      rectangle: (_x: number, _y: number, w: number, h: number) => ({
        width: w,
        height: h,
        setOrigin() {
          return this;
        },
        setDepth() {
          return this;
        },
        setSize(nw: number, nh: number) {
          this.width = nw;
          this.height = nh;
          return this;
        },
        setFillStyle: vi.fn().mockReturnThis(),
        setStrokeStyle: vi.fn().mockReturnThis(),
        destroy: vi.fn(),
      }),
      graphics: () => ({
        setDepth: vi.fn().mockReturnThis(),
        setBlendMode: vi.fn().mockReturnThis(),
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
      }),
      image: (_x: number, _y: number, tex: string, frame?: string) => {
        const img = {
          x: _x,
          y: _y,
          rotation: 0,
          alpha: 1,
          visible: true,
          texture: { key: tex },
          frame,
          setOrigin: vi.fn(() => img),
          setDisplaySize: vi.fn(() => img),
          setDepth: vi.fn(() => img),
          setScale: vi.fn(() => img),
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
      text: (_x: number, _y: number, initial: string) => {
        const txt = {
          x: _x,
          y: _y,
          text: initial,
          visible: true,
          alpha: 1,
          width: initial.length * 11,
          setOrigin: vi.fn(() => txt),
          setDepth: vi.fn(() => txt),
          setText: vi.fn((s: string) => {
            txt.text = s;
            txt.width = s.length * 11;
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
        explode: vi.fn(),
        destroy: vi.fn(),
      }),
      container: (x: number, y: number, children: unknown[] = []) => {
        const list = [...children];
        const c = {
          x,
          y,
          active: true,
          list,
          add: vi.fn((child: unknown) => {
            list.push(child);
            return c;
          }),
          setDepth: vi.fn(() => c),
          setScale: vi.fn(() => c),
          setAlpha: vi.fn(() => c),
          destroy: vi.fn(() => {
            c.active = false;
          }),
        };
        return c;
      },
    },
  });

  return {
    advanceClock(ms: number) {
      fakeNow += ms;
      return fakeNow;
    },
    triggerShutdown() {
      shutdownCb?.();
    },
  };
}

function pressWord(scene: InstanceType<typeof GameScene>, word: string): void {
  const onKey = (scene as unknown as { onKey: (e: Partial<KeyboardEvent>) => void }).onKey;
  for (const ch of word) {
    onKey({ key: ch, preventDefault: vi.fn() });
  }
}

function pressSingleKey(scene: InstanceType<typeof GameScene>, k: string): void {
  const onKey = (scene as unknown as { onKey: (e: Partial<KeyboardEvent>) => void }).onKey;
  onKey({ key: k, preventDefault: vi.fn() });
}

describe('PR 3 Integration — 8 Sea Creature Archetypes & GameScene Behaviors', () => {
  it('R3 parity: instantiates all 8 archetypes with registered _body and _xray atlas frames', () => {
    const layout = getAtlasLayout();
    const scene = new GameScene();
    attachFakePhaserScene(scene);

    for (let i = 0; i < ALL_CREATURE_KEYS.length; i++) {
      const key = ALL_CREATURE_KEYS[i];
      expect(layout.byName[bodyFrameKey(key)]).toBeDefined();
      expect(layout.byName[xrayFrameKey(key)]).toBeDefined();

      const def = CREATURE_ARCHETYPES[key];
      const words = Array.from({ length: def.plateCount }, (_, p) => `word${p}`);
      const entity = createCreatureEntity(scene as never, {
        id: i + 1,
        archetype: key,
        wordsQueue: words,
        y: 260,
        baseLevelSpeed: 65,
      });
      expect(entity.archetype).toBe(key);
      expect(entity.wordsQueue).toHaveLength(def.plateCount);
      entity.tick?.(0.016);
      entity.destroy();
    }
  });

  it('Hammerhead 2-word armor: breaks Plate 1 ([● ○] -> [✓ ●]), clamps knockback inside viewport, +4% Zapper, and guards queued Plate 2 from prefix collisions', () => {
    const scene = new GameScene();
    scene.init({
      level: {
        id: 'level-11',
        name: 'Kelp Forest 11',
        durationSeconds: 90,
        spawnRate: 0,
        fishQuota: 10,
        words: ['reef', 'harpoon', 'harp', 'coral', 'kelp'],
        wordsByLength: {
          short: ['harp', 'kelp'],
          medium: ['coral'],
          long: ['harpoon'],
        },
        archetypeWeights: { reef_shark: 1 },
      },
    });
    const h = attachFakePhaserScene(scene);
    scene.create();
    scene.update(5000, 16);

    // 1. Spawn a Hammerhead near the right edge (x = 705 on an 800 px viewport)
    //    holding ['reef', 'harpoon'] to verify BOTH queued-plate collision guard AND
    //    dynamic viewport-clamped knockback (705 + 35 = 740 -> clamped cleanly to 800 - 76 = 724!).
    const hammer = createCreatureEntity(scene as never, {
      id: 101,
      archetype: 'hammerhead',
      wordsQueue: ['reef', 'harpoon'],
      y: 300,
      baseLevelSpeed: 65,
      spawnX: 705,
    });
    scene.getEnemiesForTest().push(hammer);

    expect(hammer.pill?.getArmorPipsLabel()).toBe('[● ○]');
    expect(hammer.remainingWords?.()).toEqual(['reef', 'harpoon']);

    // Force a SpawnSystem tick via GameScene: hidden Plate 2 ('harpoon') MUST block 'harp'
    (scene as unknown as { spawnSystem: { acc: number } }).spawnSystem.acc = 1;
    h.advanceClock(16);
    scene.update(5016, 16);
    const companion = scene.getEnemiesForTest().find((e) => e.id !== 101);
    expect(companion).toBeDefined();
    expect(companion!.word).not.toBe('harp');

    const xBeforeBreak = hammer.x;
    pressWord(scene, 'reef');

    // Hammerhead survives Plate 1, swaps to 'harpoon', updates pips to [✓ ●], +4% Zapper
    expect(scene.getEnemiesForTest().some((e) => e.id === 101)).toBe(true);
    expect(hammer.word).toBe('harpoon');
    expect(hammer.plateIndex).toBe(1);
    expect(hammer.pill?.getArmorPipsLabel()).toBe('[✓ ●]');
    expect(scene.getZapperChargeForTest()).toBe(4);
    expect(hammer.x).toBeGreaterThan(xBeforeBreak);
    const pillHalf = Math.ceil((hammer.pill?.getPillWidth() ?? 0) / 2);
    const dynamicMargin = Math.max(76, pillHalf + 16);
    expect(hammer.x).toBeLessThanOrEqual(800 - dynamicMargin);

    // Subsequent ticks must NEVER push Word 2's pill rightward past 800 - dynamicMargin
    hammer.tick?.(0.016);
    expect(hammer.x).toBeLessThanOrEqual(800 - dynamicMargin);

    // Also verify sniping a short Plate 1 near the right edge (x = 750 on 800px viewport)
    // revealing a 13-char XLONG Plate 2 ('bioluminescen') pulls X cleanly inside viewportW - rightMargin!
    const edgeHammer = createCreatureEntity(scene as never, {
      id: 102,
      archetype: 'hammerhead',
      wordsQueue: ['tide', 'bioluminescen'],
      y: 180,
      baseLevelSpeed: 65,
      spawnX: 750,
    });
    scene.getEnemiesForTest().push(edgeHammer);
    pressWord(scene, 'tide');
    const edgePillW = edgeHammer.pill?.getPillWidth() ?? 0;
    const edgeMargin = Math.max(76, Math.ceil(edgePillW / 2) + 16);
    expect(edgeHammer.x).toBeLessThanOrEqual(800 - edgeMargin);
    expect(edgeHammer.x + edgePillW / 2).toBeLessThanOrEqual(800 - 15.5);

    // Complete Plate 2 ('harpoon') -> Hammerhead #101 is destroyed!
    pressWord(scene, 'harpoon');
    expect(scene.getEnemiesForTest().some((e) => e.id === 101)).toBe(false);
    expect(scene.getTypedPrefixForTest()).toBe('');
  });

  it('Tiger Shark 3-word tank: [● ○ ○] -> [✓ ● ○] -> [✓ ✓ ●], +8% enrage per plate, 1.5x final kill score & +12% Zapper', () => {
    const scene = new GameScene();
    scene.init({
      level: {
        id: 'level-16',
        name: 'Twilight Drop-off 16',
        durationSeconds: 90,
        spawnRate: 0,
        fishQuota: 10,
        words: ['brine', 'current', 'leviathan'],
      },
    });
    attachFakePhaserScene(scene);
    scene.create();
    scene.update(5000, 16);

    const tiger = createCreatureEntity(scene as never, {
      id: 201,
      archetype: 'tiger_shark',
      wordsQueue: ['brine', 'current', 'leviathan'],
      y: 300,
      baseLevelSpeed: 80,
      spawnX: 520,
    });
    scene.getEnemiesForTest().push(tiger);

    const speedPlate0 = tiger.speed;
    expect(tiger.pill?.getArmorPipsLabel()).toBe('[● ○ ○]');

    pressWord(scene, 'brine');
    expect(tiger.word).toBe('current');
    expect(tiger.pill?.getArmorPipsLabel()).toBe('[✓ ● ○]');
    expect(tiger.speed).toBeCloseTo(speedPlate0 * 1.08, 4);
    expect(scene.getZapperChargeForTest()).toBe(4);

    pressWord(scene, 'current');
    expect(tiger.word).toBe('leviathan');
    expect(tiger.pill?.getArmorPipsLabel()).toBe('[✓ ✓ ●]');
    expect(tiger.speed).toBeCloseTo(speedPlate0 * 1.16, 4);
    expect(scene.getZapperChargeForTest()).toBe(8);

    pressWord(scene, 'leviathan');
    expect(scene.getEnemiesForTest()).toHaveLength(0);
    // +12% Zapper on Tiger final kill (8 + 12 = 20%)
    expect(scene.getZapperChargeForTest()).toBe(20);
  });

  it('Piranha School: awards +25 "SCHOOL CLEARED! +25" when all wiped by player, and 0 bonus when tainted by diver hit', () => {
    const scene = new GameScene();
    scene.init({
      level: {
        id: 'level-2',
        name: 'Shallows 2',
        durationSeconds: 90,
        spawnRate: 1.0,
        fishQuota: 20,
        words: ['reef'],
        variantWeights: {
          blueShark: 0,
          orangeShark: 0,
          greenShark: 0,
          jelly: 0,
          piranha: 1,
        },
      },
    });
    const h = attachFakePhaserScene(scene);
    scene.create();
    scene.update(5000, 16);

    // Spawn School #1 (3–5 unique single-letter piranhas)
    h.advanceClock(1000);
    scene.update(6000, 50);
    // Advance until accumulator >= 1 triggers school spawn
    for (let k = 0; k < 25 && scene.getEnemiesForTest().length === 0; k++) {
      h.advanceClock(50);
      scene.update(6000 + k * 50, 50);
    }

    const school1 = [...scene.getEnemiesForTest()];
    expect(school1.length).toBeGreaterThanOrEqual(3);
    expect(school1.length).toBeLessThanOrEqual(5);
    expect(new Set(school1.map((p) => p.word)).size).toBe(school1.length);

    for (const p of school1) {
      pressSingleKey(scene, p.word);
    }
    expect(scene.getEnemiesForTest()).toHaveLength(0);
    expect(scene.getLastBannerTextForTest()).toBe('SCHOOL CLEARED! +25');

    const scoreAfterCleanSchool = (scene as unknown as { scoringSystem: { score: number } })
      .scoringSystem.score;
    expect(scoreAfterCleanSchool).toBeGreaterThanOrEqual(school1.length * 5 + 25);

    // Spawn School #2 and let one member hit the diver -> taints school!
    (scene as unknown as { lastBannerText: string }).lastBannerText = '';
    for (let k = 0; k < 30 && scene.getEnemiesForTest().length === 0; k++) {
      h.advanceClock(50);
      scene.update(8000 + k * 50, 50);
    }
    const school2 = [...scene.getEnemiesForTest()];
    expect(school2.length).toBeGreaterThanOrEqual(3);

    // Force first member into diver collision range
    school2[0].visual.x = 100;
    school2[0].x = 100;
    h.advanceClock(16);
    scene.update(9600, 16);
    expect(scene.getLivesForTest()).toBe(2);

    // Kill remaining survivors — tainted school must NOT fire SCHOOL CLEARED! +25
    for (const survivor of [...scene.getEnemiesForTest()]) {
      pressSingleKey(scene, survivor.word);
    }
    expect(scene.getLastBannerTextForTest()).toBe('');
  });

  it('Electric Jellyfish: clamps upward drift within HUD-safe playable bounds, reverses vy smoothly without escaping top, and grants +12% Zapper + 0.5s shock-slow', () => {
    const scene = new GameScene();
    scene.init({
      level: {
        id: 'level-4',
        name: 'Shallows 4',
        durationSeconds: 90,
        spawnRate: 0,
        fishQuota: 10,
        words: ['jelly', 'ray', 'shark'],
      },
    });
    const h = attachFakePhaserScene(scene);
    scene.create();
    scene.update(5000, 16);

    // Even if passed an out-of-bounds y (-35), createCreatureEntity clamps immediately into playable water
    const boundedJelly = createCreatureEntity(scene as never, {
      id: 301,
      archetype: 'electric_jellyfish',
      wordsQueue: ['jelly'],
      y: -35,
      baseLevelSpeed: 95,
      spawnX: 680,
    });
    scene.getEnemiesForTest().push(boundedJelly);

    const initialBounds = boundedJelly.getPlayableYBounds!();
    expect(boundedJelly.visual.y).toBeGreaterThanOrEqual(initialBounds.minPlayableY);
    expect(boundedJelly.visual.y).toBeLessThanOrEqual(initialBounds.maxPlayableY);

    // Player partially types 'je' on the jellyfish
    pressWord(scene, 'je');
    expect(scene.getTypedPrefixForTest()).toBe('je');

    // Step 60 frames (3.0s): jellyfish reverses downward instead of flying off-screen, staying 100% reachable!
    let sawDownwardReversal = false;
    for (let i = 0; i < 60; i++) {
      h.advanceClock(50);
      scene.update(5050 + i * 50, 50);
      expect(boundedJelly.exitedTopNonLethally?.()).toBe(false);
      expect(boundedJelly.visual.y).toBeGreaterThanOrEqual(initialBounds.minPlayableY);
      expect(boundedJelly.visual.y).toBeLessThanOrEqual(initialBounds.maxPlayableY);
      if ((boundedJelly.getVerticalVelocity?.() ?? 0) > 0) {
        sawDownwardReversal = true;
      }
    }
    expect(sawDownwardReversal).toBe(true);
    expect(scene.getEnemiesForTest()).toHaveLength(1);
    expect(scene.getTypedPrefixForTest()).toBe('je');

    // Finish typing 'lly' -> jellyfish zapped cleanly!
    pressWord(scene, 'lly');
    expect(scene.getEnemiesForTest()).toHaveLength(0);
    expect(scene.getLivesForTest()).toBe(3);
    expect(scene.getTypedPrefixForTest()).toBe('');
    expect(scene.getZapperChargeForTest()).toBe(12);

    // Reset zapper charge and verify nearby shock-slow radius (dist 100 <= 320 vs dist 390 > 320)
    (scene as unknown as { zapperSystem: { charge: number } }).zapperSystem.charge = 0;

    const zapJelly = createCreatureEntity(scene as never, {
      id: 302,
      archetype: 'electric_jellyfish',
      wordsQueue: ['ray'],
      y: 300,
      baseLevelSpeed: 60,
      spawnX: 400,
    });
    const nearbyShark = createCreatureEntity(scene as never, {
      id: 303,
      archetype: 'reef_shark',
      wordsQueue: ['coral'],
      y: 340,
      baseLevelSpeed: 60,
      spawnX: 480,
    });
    const farShark = createCreatureEntity(scene as never, {
      id: 304,
      archetype: 'reef_shark',
      wordsQueue: ['kelp'],
      y: 300,
      baseLevelSpeed: 60,
      spawnX: 790,
    });
    scene.getEnemiesForTest().push(zapJelly, nearbyShark, farShark);

    pressWord(scene, 'ray');
    expect(scene.getZapperChargeForTest()).toBe(12); // +12% battery override even on 3-char word!
    expect(nearbyShark.isShockSlowed?.()).toBe(true);
    expect(farShark.isShockSlowed?.()).toBe(false);

    nearbyShark.tick?.(0.016);
    expect(nearbyShark.speed).toBeCloseTo(60 * 0.45, 3);
  });

  it('Barracuda Stealth Ambush & Anglerfish Ghost-Lure Cloak + SHUTDOWN cleanup', () => {
    const scene = new GameScene();
    scene.init({
      level: {
        id: 'level-21',
        name: 'Midnight Abyss 21',
        durationSeconds: 90,
        spawnRate: 0,
        fishQuota: 10,
        words: ['torpedo', 'abyssal'],
      },
    });
    const h = attachFakePhaserScene(scene);
    scene.create();
    scene.update(5000, 16);

    const barracuda = createCreatureEntity(scene as never, {
      id: 401,
      archetype: 'barracuda',
      wordsQueue: ['torpedo'],
      y: 220,
      baseLevelSpeed: 70,
      spawnX: 760, // outer 35% of 800 px viewport (x >= 520)
    });
    barracuda.tick?.(0.016);
    expect(barracuda.isSprinting?.()).toBe(true);
    expect(barracuda.speed).toBeCloseTo(70 * 1.65, 3);

    // Move inside cruise zone (x = 420 <= 520 - 24)
    barracuda.visual.x = 420;
    barracuda.x = 420;
    barracuda.tick?.(0.016);
    expect(barracuda.isSprinting?.()).toBe(false);
    expect(barracuda.speed).toBeCloseTo(70 * 1.1, 3);

    const angler = createCreatureEntity(scene as never, {
      id: 402,
      archetype: 'anglerfish',
      wordsQueue: ['abyssal'],
      y: 380,
      baseLevelSpeed: 70,
      spawnX: 660,
    });
    scene.getEnemiesForTest().push(barracuda, angler);

    // Step 26 x 50ms = 1.30s -> deepest cloak trough (0.30 alpha) while lure stays vivid
    for (let k = 0; k < 26; k++) {
      angler.tick?.(0.05);
    }
    expect(angler.getBodyAlpha?.()).toBeLessThan(0.35);
    expect(angler.getLureAlpha?.()).toBeGreaterThan(0.95);
    expect(angler.pill?.getCloakAlpha()).toBeLessThan(0.35);

    // Typing 'a' snaps Anglerfish immediately to 1.0 alpha on the same keystroke!
    pressSingleKey(scene, 'a');
    expect(angler.getBodyAlpha?.()).toBe(1.0);
    expect(angler.pill?.getCloakAlpha()).toBe(1.0);

    // Tab clears prefix -> cloak resumes immediately while still > 280 px from diver
    pressSingleKey(scene, 'Tab');
    expect(angler.getBodyAlpha?.()).toBeLessThan(0.45);

    // Moving within 280 px of diver (x = 340 <= 80 + 280) uncloaks automatically
    angler.visual.x = 340;
    angler.x = 340;
    angler.tick?.(0.016);
    expect(angler.getBodyAlpha?.()).toBe(1.0);

    // Scene SHUTDOWN destroys all active entities & Anglerfish ADD lure children cleanly
    h.triggerShutdown();
    expect(scene.getEnemiesForTest()).toHaveLength(0);
  });
});
