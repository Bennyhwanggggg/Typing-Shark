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

const {
  LIGHTNING_SEGMENT_COUNT,
  MERCY_PUSHBACK_PX,
  REGULATOR_BUBBLE_INTERVAL_SEC,
  applyMercyPushbackWave,
  buildLightningBolt,
  DiverRig,
} = await import('./CombatFx');
const {
  OCEAN_ZONES,
  interpolateZonePalette,
  levelIdToZoneIndex,
  sampleKelpBezierPoint,
} = await import('./UnderwaterBackdrop');
const { GameScene, pickDeconflictedSpawnY } = await import('../scenes/GameScene');
const { CREATURES_ATLAS_KEY } = await import('./AtlasBuilder');

describe('CombatFx — Jagged Lightning, Mercy Pushback & DiverRig', () => {
  it('builds a 6-segment jagged lightning polyline with pinned endpoints and forks', () => {
    const bolt = buildLightningBolt(80, 300, 520, 220, LIGHTNING_SEGMENT_COUNT, 18, 42);
    expect(bolt.main).toHaveLength(LIGHTNING_SEGMENT_COUNT + 1);
    expect(bolt.main[0]).toEqual({ x: 80, y: 300 });
    expect(bolt.main[bolt.main.length - 1]).toEqual({ x: 520, y: 220 });
    expect(bolt.forks.length).toBeGreaterThanOrEqual(1);

    // Deterministic under identical seed
    const bolt2 = buildLightningBolt(80, 300, 520, 220, LIGHTNING_SEGMENT_COUNT, 18, 42);
    expect(bolt2).toEqual(bolt);
  });

  it('applies +90 px mercy pushback to stacked enemies near diver while sparing distant ones', () => {
    const boostA = vi.fn();
    const boostB = vi.fn();
    const enemies = [
      { id: 1, x: 115, visual: { x: 115 }, rig: { applyMercyBoost: boostA } },
      { id: 2, x: 210, visual: { x: 210 }, rig: { applyMercyBoost: boostB } },
      { id: 3, x: 540, visual: { x: 540 } },
    ];

    const pushed = applyMercyPushbackWave(enemies, 80);
    expect(pushed).toEqual([1, 2]);
    expect(enemies[0].x).toBe(115 + MERCY_PUSHBACK_PX);
    expect(enemies[0].visual.x).toBe(115 + MERCY_PUSHBACK_PX);
    expect(enemies[1].x).toBe(210 + MERCY_PUSHBACK_PX);
    expect(enemies[2].x).toBe(540);
    expect(boostA).toHaveBeenCalledTimes(1);
    expect(boostB).toHaveBeenCalledTimes(1);
  });

  it('drives continuous opposing diver flipper scissor-kick and 2.8s regulator bubble bursts', () => {
    let bubbleExplosions = 0;
    const createdImages: Array<{ rotation: number; x: number }> = [];
    const fakeScene = {
      textures: { exists: (k: string) => k === CREATURES_ATLAS_KEY },
      add: {
        image: () => {
          const img = {
            x: 0,
            y: 0,
            rotation: 0,
            setOrigin: vi.fn().mockReturnThis(),
            setScale: vi.fn().mockReturnThis(),
          };
          createdImages.push(img);
          return img;
        },
        container: (x: number, y: number) => ({
          x,
          y,
          setDepth: vi.fn(),
          setAlpha: vi.fn(),
          destroy: vi.fn(),
        }),
        particles: () => ({
          explode: vi.fn(() => {
            bubbleExplosions++;
          }),
          destroy: vi.fn(),
        }),
      },
      time: { delayedCall: vi.fn() },
      tweens: { killTweensOf: vi.fn() },
    };

    const diver = new DiverRig(fakeScene as never, 80, 300);
    diver.tick(0.15);

    // Upper and lower flippers rotate in exact opposite scissor phase
    expect(createdImages[0].rotation).not.toBe(0);
    expect(createdImages[0].rotation).toBeCloseTo(-createdImages[1].rotation, 6);

    // Regulator bubble bursts fire on 2.8s cadence
    diver.tick(REGULATOR_BUBBLE_INTERVAL_SEC);
    expect(bubbleExplosions).toBeGreaterThanOrEqual(1);
  });
});

describe('UnderwaterBackdrop — 6 Depth Zones & Kelp Bezier Sway', () => {
  it('maps Levels 1..30 cleanly across all 6 Ocean Depth Zones', () => {
    expect(levelIdToZoneIndex('level-1')).toBe(1);
    expect(levelIdToZoneIndex('level-5')).toBe(1);
    expect(levelIdToZoneIndex('level-6')).toBe(2);
    expect(levelIdToZoneIndex('level-11')).toBe(3);
    expect(levelIdToZoneIndex('level-16')).toBe(4);
    expect(levelIdToZoneIndex('level-21')).toBe(5);
    expect(levelIdToZoneIndex('level-26')).toBe(6);
    expect(levelIdToZoneIndex('level-30')).toBe(6);
  });

  it('interpolates bathymetric gradients smoothly from sunlit shallows to hadal vents', () => {
    const z1 = interpolateZonePalette(1.0);
    const z15 = interpolateZonePalette(1.5);
    const z5 = interpolateZonePalette(5.0);
    const z6 = interpolateZonePalette(6.0);

    expect(z1.name).toBe(OCEAN_ZONES[1].name);
    expect(z15.rayMaxAlpha).toBeLessThan(z1.rayMaxAlpha);
    expect(z15.rayMaxAlpha).toBeGreaterThan(OCEAN_ZONES[2].rayMaxAlpha);
    expect(z5.bioluminescent).toBe(true);
    expect(z6.ventPlumes).toBe(true);
  });

  it('keeps kelp holdfast pinned at root while tip sways smoothly over time', () => {
    const rootA = sampleKelpBezierPoint(200, 600, 240, 0.0, 0.5, 0);
    const rootB = sampleKelpBezierPoint(200, 600, 240, 1.4, 0.5, 0);
    expect(rootA).toEqual({ x: 200, y: 600 });
    expect(rootB).toEqual({ x: 200, y: 600 });

    const tipA = sampleKelpBezierPoint(200, 600, 240, 0.0, 0.5, 1);
    const tipB = sampleKelpBezierPoint(200, 600, 240, 1.1, 0.5, 1);
    expect(tipA.x).not.toBeCloseTo(tipB.x, 1);
    expect(tipA.y).toBe(360);
  });

  it('stretches a width-invariant gradient texture on resize without allocating extra WebGL textures', async () => {
    const { UnderwaterBackdrop } = await import('./UnderwaterBackdrop');
    const addCanvas = vi.fn();
    const setDisplaySize = vi.fn();
    const fakeScene = {
      scale: { width: 1280, height: 720 },
      textures: {
        exists: (k: string) => k === 'backdrop_gradient',
        addCanvas,
        get: () => ({ getCanvas: () => document.createElement('canvas'), refresh: vi.fn() }),
      },
      add: {
        image: () => ({
          setOrigin: () => ({ setDisplaySize, setDepth: vi.fn() }),
          setDisplaySize,
          setDepth: vi.fn(),
        }),
        rectangle: () => ({
          setOrigin: () => ({ setDepth: vi.fn() }),
          setSize: vi.fn(),
          setDepth: vi.fn(),
        }),
        graphics: () => ({
          setDepth: vi.fn(),
          setBlendMode: vi.fn(),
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
      },
    };

    const backdrop = new UnderwaterBackdrop(fakeScene as never, { levelId: 'level-1' });
    backdrop.resize(1440, 900);
    backdrop.resize(1920, 1080);
    backdrop.resize(1024, 768);

    expect(addCanvas).not.toHaveBeenCalled();
  });
});

describe('GameScene — Pause Phase Invariance & Spawn Lane De-confliction', () => {
  it('freezes tweens, anims, time, particles, and swim phase while paused with zero jump on resume', () => {
    const scene = new GameScene();
    scene.init({
      level: {
        id: 'level-1',
        name: 'Shallows',
        durationSeconds: 60,
        spawnRate: 0.5,
        fishQuota: 10,
        words: ['shark', 'coral', 'reef'],
      },
    });

    const emitterPause = vi.fn();
    const emitterResume = vi.fn();
    const tweensPause = vi.fn();
    const tweensResume = vi.fn();
    const animsPause = vi.fn();
    const animsResume = vi.fn();

    let fakeNow = 10_000;
    Object.assign(scene, {
      time: {
        get now() {
          return fakeNow;
        },
        paused: false,
        delayedCall: vi.fn(),
      },
      scale: { width: 1024, height: 700, on: vi.fn(), off: vi.fn() },
      tweens: { pauseAll: tweensPause, resumeAll: tweensResume, add: vi.fn(), killTweensOf: vi.fn() },
      anims: { pauseAll: animsPause, resumeAll: animsResume },
      input: { keyboard: { on: vi.fn(), off: vi.fn() } },
      textures: { exists: () => false },
      children: {
        list: [{ type: 'ParticleEmitter', pause: emitterPause, resume: emitterResume }],
      },
      add: {
        rectangle: () => ({ setOrigin: () => ({ setDepth: vi.fn() }), setSize: vi.fn(), setStrokeStyle: vi.fn() }),
        graphics: () => ({
          setDepth: vi.fn(),
          setBlendMode: vi.fn(),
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
        image: () => ({
          x: 0,
          y: 0,
          rotation: 0,
          setOrigin: vi.fn().mockReturnThis(),
          setScale: vi.fn().mockReturnThis(),
          clearTint: vi.fn(),
          destroy: vi.fn(),
        }),
        text: (_x: number, _y: number, s: string) => ({
          width: s.length * 11,
          setOrigin: vi.fn().mockReturnThis(),
          setText: vi.fn().mockReturnThis(),
          setX: vi.fn().mockReturnThis(),
          setColor: vi.fn().mockReturnThis(),
        }),
        container: (x: number, y: number) => ({
          x,
          y,
          setDepth: vi.fn(),
          setScale: vi.fn(),
          destroy: vi.fn(),
        }),
      },
    });

    scene.create();
    // Advance 1st update tick at t=10_000 + force a spawn
    scene.update(10_000, 16.67);
    fakeNow = 12_500;
    scene.update(12_500, 50);
    // Step until at least 1 enemy spawns
    for (let i = 0; i < 45 && scene.getEnemiesForTest().length === 0; i++) {
      fakeNow += 50;
      scene.update(fakeNow, 50);
    }
    expect(scene.getEnemiesForTest().length).toBeGreaterThanOrEqual(1);

    const enemy = scene.getEnemiesForTest()[0];
    const phaseAtPause = enemy.rig!.getSwimPhase();
    const xAtPause = enemy.x;

    // Pause for 25 full seconds of wall-clock time!
    scene.togglePause();
    expect(scene.isPausedForTest()).toBe(true);
    expect(tweensPause).toHaveBeenCalledTimes(1);
    expect(animsPause).toHaveBeenCalledTimes(1);
    expect(emitterPause).toHaveBeenCalledTimes(1);
    expect(scene.time.paused).toBe(true);

    fakeNow += 25_000;
    scene.update(fakeNow, 16.67);
    expect(enemy.rig!.getSwimPhase()).toBe(phaseAtPause);
    expect(enemy.x).toBe(xAtPause);

    // Resume — zero phase jump and level does NOT prematurely expire despite +25s wall-clock
    scene.togglePause();
    expect(scene.isPausedForTest()).toBe(false);
    expect(tweensResume).toHaveBeenCalledTimes(1);
    expect(animsResume).toHaveBeenCalledTimes(1);
    expect(emitterResume).toHaveBeenCalledTimes(1);
    expect(scene.time.paused).toBe(false);
    expect(enemy.rig!.getSwimPhase()).toBe(phaseAtPause);
  });

  it('de-conflicts spawn lanes away from crowded right-margin Y positions', () => {
    const existing = [
      { x: 960, visual: { y: 200 } },
      { x: 940, visual: { y: 240 } },
    ];
    for (let k = 0; k < 20; k++) {
      const y = pickDeconflictedSpawnY(700, 1000, existing, () => (k * 0.13) % 1);
      expect(Math.min(Math.abs(y - 200), Math.abs(y - 240))).toBeGreaterThan(45);
    }
  });
});
