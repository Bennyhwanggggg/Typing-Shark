import type Phaser from 'phaser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assertFiniteNumber, createMockEventBus, createSeededRng } from './prng';

vi.mock('phaser', () => {
  class FakeScene {
    constructor() {}
  }
  return {
    default: {
      Scene: FakeScene,
      Core: { Events: { READY: 'ready', DESTROY: 'destroy' } },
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

const { GameScene } = await import('../game/scenes/GameScene');
const { BossScene } = await import('../game/scenes/BossScene');
const { BonusScene } = await import('../game/scenes/BonusScene');
const { destroyPhaserGameCleanly } = await import('../game/phaserLifecycle');
const { CREATURES_ATLAS_KEY } = await import('../game/rendering/AtlasBuilder');
const { MAX_DELTA_MS, clampDeltaSec } = await import('../game/rendering/CreatureRig');
const {
  computeEntityScreenBoundsY,
  computePlayableYBounds,
  stepBoundedDriftY,
  stepBoundedWaveY,
} = await import('../game/creatures/verticalBounds');
const { pickSpawnY, buildPiranhaSchoolSlots } = await import(
  '../game/creatures/lanePicker'
);
const { levelCatalog } = await import('../catalog/levelRepository');
const { formatClearTime, formatParTime } = await import('../catalog/starTargets');
const { SpawnSystem, hasPrefixCollision } = await import('../game/systems/SpawnSystem');
const { CREATURE_ARCHETYPES } = await import('../game/creatures/archetypes');
const { BONUS_MILESTONE_LEVELS, shouldTriggerBonusAfterLevel } = await import(
  '../game/systems/ClamBonus'
);

const FUZZ_DT_MS_CORPUS: readonly number[] = [
  0,
  -0.001,
  -16.67,
  -5000,
  Number.NaN,
  Number.POSITIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
  0.001,
  0.1,
  8.333,
  16.667,
  33.333,
  50,
  500,
  60_000,
];

const FUZZ_VIEWPORTS: ReadonlyArray<readonly [number, number]> = [
  [320, 480],
  [480, 320],
  [640, 480],
  [800, 600],
  [1024, 768],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
  [0, 0],
  [-200, -100],
  [Number.NaN, Number.POSITIVE_INFINITY],
];

function createSimSceneHarness(initialW = 1280, initialH = 720) {
  let fakeNow = 500;
  const scaleBus = createMockEventBus();
  const eventsBus = createMockEventBus();
  const keyboardBus = createMockEventBus();

  const scaleState = {
    width: initialW,
    height: initialH,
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
      delayedCall: vi.fn(),
    },
    scale: scaleState,
    tweens: {
      add: vi.fn(),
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
          setPosition: vi.fn(() => rect),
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
    stepClock(deltaMs: number) {
      if (Number.isFinite(deltaMs) && deltaMs > 0) {
        fakeNow += deltaMs;
      }
      return fakeNow;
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

describe('Deterministic Fuzz Suite 2 — Simulation, Bounds, Viewport & Clock Fuzzer', () => {
  beforeEach(() => {
    const mathRng = createSeededRng(0x51a2b3c4);
    vi.spyOn(Math, 'random').mockImplementation(() => mathRng.nextFloat());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });
  it('fuzzes all 30 campaign levels across hostile dt values (0, negative, NaN, 0.001ms, 500ms, 60_000ms) and rapid 320x480..3840x2160 mid-wave resizes', () => {
    const rng = createSeededRng(31415926);
    const allLevels = levelCatalog.findAll();
    expect(allLevels).toHaveLength(30);

    for (let idx = 0; idx < allLevels.length; idx++) {
      const level = allLevels[idx];
      const [initW, initH] = FUZZ_VIEWPORTS[idx % 10];
      const scene = new GameScene();
      scene.init({ level });

      const harness = createSimSceneHarness(initW, initH);
      Object.assign(scene, harness.sceneProps);
      scene.create();

      // Run 90 fuzzed frames per level across all 30 levels (= 2,700 level frames)
      for (let frame = 0; frame < 90; frame++) {
        if (frame % 11 === 0) {
          const [rw, rh] = rng.pick(FUZZ_VIEWPORTS);
          harness.resize(rw, rh);
        }

        const rawDt =
          frame % 5 === 0
            ? rng.pick(FUZZ_DT_MS_CORPUS)
            : 16.667 + rng.nextFloat() * 25;

        const now = harness.stepClock(rawDt);
        scene.update(now, rawDt);

        const waveStatus = scene.getWaveStatusForTest();
        assertFiniteNumber(waveStatus.expectedTotalEntities, `L${idx + 1} expectedTotalEntities`);
        assertFiniteNumber(waveStatus.threatsCleared, `L${idx + 1} threatsCleared`);

        const curH = Math.max(240, harness.sceneProps.scale.height || 600);
        for (const enemy of scene.getEnemiesForTest()) {
          assertFiniteNumber(enemy.x, `L${idx + 1} enemy.x`);
          assertFiniteNumber(enemy.visual.x, `L${idx + 1} enemy.visual.x`);
          assertFiniteNumber(enemy.visual.y, `L${idx + 1} enemy.visual.y`);
          assertFiniteNumber(enemy.speed, `L${idx + 1} enemy.speed`);

          if (enemy.rig) {
            assertFiniteNumber(enemy.rig.getSwimPhase(), 'swimPhase');
            assertFiniteNumber(enemy.rig.getBobPhase(), 'bobPhase');
            for (const dy of enemy.rig.getLogicalSpineDisplacements()) {
              assertFiniteNumber(dy, 'spine dy');
            }
          }

          if (enemy.getPlayableYBounds) {
            const b = enemy.getPlayableYBounds();
            expect(b.minPlayableY).toBeLessThanOrEqual(b.maxPlayableY);
            expect(enemy.visual.y).toBeGreaterThanOrEqual(b.minPlayableY);
            expect(enemy.visual.y).toBeLessThanOrEqual(b.maxPlayableY);

            if (enemy.rig && enemy.pill) {
              const sb = computeEntityScreenBoundsY({
                containerY: enemy.visual.y,
                bodyHeightPx: enemy.rig.logicalHeight,
                pillOffsetY: enemy.pill.container.y,
                pillHeightPx: enemy.pill.getPillHeight(),
                armorPlateCount: enemy.wordsQueue?.length ?? 1,
                rigViewY: enemy.rig.view.y,
              });
              expect(sb.overallTopY).toBeGreaterThanOrEqual(b.hudSafeTopY - 1.5);
              expect(sb.overallBottomY).toBeLessThanOrEqual(curH - 4);
            }
          }
        }
      }

      // Verify hidden-tab 60_000ms delta jump caps elapsed battle time strictly by MAX_DELTA_MS (50ms)
      const scoringRef = (
        scene as unknown as { scoringSystem: { elapsedMs: number } }
      ).scoringSystem;
      const beforeSpikeMs = scoringRef.elapsedMs;
      const jumpNow = harness.stepClock(60_000);
      scene.update(jumpNow, 60_000);
      expect(scoringRef.elapsedMs - beforeSpikeMs).toBeLessThanOrEqual(MAX_DELTA_MS + 0.01);

      // Verify clean disposal on scene SHUTDOWN
      harness.shutdown();
      expect(scene.getEnemiesForTest()).toHaveLength(0);
      expect(scene.getActiveCombatFxCountsForTest().total).toBe(0);
    }
  });

  it('prevents 4K -> 320x480 down-resize from stranding off-screen or prefix-locked enemies and fuzzes BossScene + BonusScene bounds & clocks', () => {
    const rng = createSeededRng(27182818);

    // 1. 4K (3840x2160) -> compact (320x480) down-resize regression check on GameScene
    const level18 = levelCatalog.findById('level-18')!;
    const gameScene = new GameScene();
    gameScene.init({ level: level18 });
    const gHarness = createSimSceneHarness(3840, 2160);
    Object.assign(gameScene, gHarness.sceneProps);
    gameScene.create();

    for (let i = 0; i < 65; i++) {
      const now = gHarness.stepClock(45);
      gameScene.update(now, 45);
    }
    const spawnedOn4K = gameScene.getEnemiesForTest();
    expect(spawnedOn4K.length).toBeGreaterThanOrEqual(2);
    // Lock prefix on first enemy while it sits at x = 2900 on 4K
    spawnedOn4K[0].visual.x = 2900;
    spawnedOn4K[0].x = 2900;
    spawnedOn4K[0].setProgress(1, 'primary');

    gHarness.resize(320, 480);
    for (const e of spawnedOn4K) {
      // Off-screen enemies pulled to <= 320 + 68; locked enemy pulled inside 320px viewport!
      expect(e.x).toBeLessThanOrEqual(388);
    }
    expect(spawnedOn4K[0].x).toBeLessThanOrEqual(320);

    // Regression check: triggering a diver bite registers CombatFx's own
    // `scene.events.once('shutdown', ...)` listener; `shutdown()` MUST still invoke
    // BOTH `CombatFx`'s listener AND `GameScene`'s listener so 0 enemies or FX leak!
    if (gameScene.getEnemiesForTest().length >= 2) {
      const biter = gameScene.getEnemiesForTest()[0];
      biter.visual.x = 90;
      biter.x = 90;
      gameScene.update(gHarness.stepClock(20), 20);
      expect(gameScene.getActiveCombatFxCountsForTest().total).toBeGreaterThanOrEqual(1);
      expect(gameScene.getEnemiesForTest().length).toBeGreaterThanOrEqual(1);
    }
    gHarness.shutdown();
    expect(gameScene.getEnemiesForTest()).toHaveLength(0);
    expect(gameScene.getActiveCombatFxCountsForTest().total).toBe(0);

    // 2. BossScene clock + viewport fuzzing (320x480 .. 3840x2160 + NaN/negative/60s dt)
    const bossScene = new BossScene();
    const bHarness = createSimSceneHarness(1920, 1080);
    Object.assign(bossScene, bHarness.sceneProps);
    bossScene.create();

    for (let i = 0; i < 20; i++) {
      const dt = rng.pick(FUZZ_DT_MS_CORPUS);
      bossScene.update(bHarness.stepClock(dt), dt);
    }
    bossScene.skipIntro();
    bossScene.setBossHpForTest(4);
    bossScene.spawnHelperWave('piranha');
    bossScene.spawnHelperWave('electric_jellyfish');
    bossScene.spawnHelperWave('hammerhead');

    for (let frame = 0; frame < 180; frame++) {
      if (frame % 9 === 0) {
        const [vw, vh] = rng.pick(FUZZ_VIEWPORTS);
        bHarness.resize(vw, vh);
      }
      for (const h of bossScene.getHelpersForTest()) {
        if (h.x < 180) {
          h.visual.x = 760;
          h.x = 760;
        }
      }
      const dt = frame % 4 === 0 ? rng.pick(FUZZ_DT_MS_CORPUS) : 20;
      bossScene.update(bHarness.stepClock(dt), dt);

      for (const h of bossScene.getHelpersForTest()) {
        assertFiniteNumber(h.x, 'bossHelper.x');
        assertFiniteNumber(h.visual.y, 'bossHelper.y');
        const b = h.getPlayableYBounds!();
        expect(h.visual.y).toBeGreaterThanOrEqual(b.minPlayableY);
        expect(h.visual.y).toBeLessThanOrEqual(b.maxPlayableY);
      }
      for (const p of bossScene.getProjectilesForTest()) {
        assertFiniteNumber(p.x, 'torpedo.x');
        assertFiniteNumber(p.container.y, 'torpedo.y');
      }
    }
    bHarness.shutdown();
    expect(bossScene.getHelpersForTest()).toHaveLength(0);
    expect(bossScene.getProjectilesForTest()).toHaveLength(0);

    // 3. BonusScene clock + viewport fuzzing
    const bonusScene = new BonusScene();
    bonusScene.init({ zoneNumber: 4, seed: 404, durationSec: 30 });
    const cHarness = createSimSceneHarness(1280, 720);
    Object.assign(bonusScene, cHarness.sceneProps);
    bonusScene.create();

    for (let frame = 0; frame < 120; frame++) {
      if (frame % 8 === 0) {
        const [vw, vh] = rng.pick(FUZZ_VIEWPORTS);
        cHarness.resize(vw, vh);
      }
      const dt = rng.pick(FUZZ_DT_MS_CORPUS);
      bonusScene.update(cHarness.stepClock(dt), dt);

      const snap = bonusScene.getBonusSnapshotForTest();
      assertFiniteNumber(snap.remainingSec, 'bonus.remainingSec');
      expect(snap.remainingSec).toBeGreaterThanOrEqual(0);
      for (const clam of snap.clams) {
        assertFiniteNumber(clam.x, 'clam.x');
        assertFiniteNumber(clam.y, 'clam.y');
      }
    }
    cHarness.shutdown();
  });

  it('fuzzes pure verticalBounds, lanePicker, clampDeltaSec, formatClearTime, and phaserLifecycle rapid unmount teardown', async () => {
    const rng = createSeededRng(987654321);

    for (const badDt of [Number.NaN, Number.NEGATIVE_INFINITY, -999, 0]) {
      expect(clampDeltaSec(badDt)).toBe(0);
    }
    expect(clampDeltaSec(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampDeltaSec(60_000)).toBeCloseTo(0.05, 6);

    for (const extremeSec of [
      Number.NaN,
      Number.NEGATIVE_INFINITY,
      Number.POSITIVE_INFINITY,
      -500,
      0,
      59.96,
      1e20,
      Number.MAX_VALUE,
    ]) {
      const formatted = formatClearTime(extremeSec);
      const parFormatted = formatParTime(extremeSec);
      expect(formatted).not.toContain('NaN');
      expect(formatted).not.toContain('Infinity');
      expect(parFormatted).not.toContain('NaN');
      expect(parFormatted).not.toContain('Infinity');
    }

    for (let i = 0; i < 200; i++) {
      const [vw, vh] = rng.pick(FUZZ_VIEWPORTS);
      const bounds = computePlayableYBounds({
        viewportH: vh,
        bodyHeightPx: rng.nextInt(10, 120),
        pillOffsetY: -rng.nextInt(10, 90),
        pillHeightPx: rng.nextInt(20, 44),
        armorPlateCount: rng.nextInt(1, 3),
      });
      assertFiniteNumber(bounds.minPlayableY, 'minPlayableY');
      assertFiniteNumber(bounds.maxPlayableY, 'maxPlayableY');
      expect(bounds.minPlayableY).toBeLessThanOrEqual(bounds.maxPlayableY);

      const drift = stepBoundedDriftY({
        currentY: rng.pick([-500, 0, 250, 5000, Number.NaN]),
        dtSec: clampDeltaSec(rng.pick(FUZZ_DT_MS_CORPUS)),
        speedMagnitudePxPerSec: rng.nextInt(0, 400),
        driftDirection: rng.chance(0.5) ? -1 : 1,
        bounds,
      });
      assertFiniteNumber(drift.nextY, 'drift.nextY');
      assertFiniteNumber(drift.effectiveVy, 'drift.effectiveVy');

      const wave = stepBoundedWaveY({
        anchorY: rng.pick([-200, 300, 4000]),
        currentY: rng.pick([-200, 300, 4000, Number.NaN]),
        dtSec: clampDeltaSec(rng.pick(FUZZ_DT_MS_CORPUS)),
        elapsedSec: rng.nextFloat() * 10,
        wavePhaseRad: rng.nextFloat() * 20,
        waveAmpPx: rng.nextInt(0, 45),
        bounds,
      });
      assertFiniteNumber(wave.nextY, 'wave.nextY');
      assertFiniteNumber(wave.effectiveVy, 'wave.effectiveVy');

      const spawnPick = pickSpawnY(vw, vh, [], () => rng.nextFloat());
      assertFiniteNumber(spawnPick.y, 'spawnPick.y');

      const piranhaSlots = buildPiranhaSchoolSlots(
        rng.pick([-2, 0, 3, 5, 99, Number.NaN]),
        vw,
        spawnPick.y,
        vh,
      );
      expect(piranhaSlots.length).toBeGreaterThanOrEqual(1);
      for (const s of piranhaSlots) {
        assertFiniteNumber(s.spawnX, 'slot.spawnX');
        assertFiniteNumber(s.y, 'slot.y');
      }
    }

    // Verify destroyPhaserGameCleanly cancels pre-READY _pending scenes AND releases WebGL context on DESTROY
    const loseContextSpy = vi.fn();
    let destroyListener: (() => void) | undefined;
    const fakePreReadyGame = {
      isRunning: false,
      scene: {
        isBooted: false,
        _pending: [{ key: 'BossScene', autoStart: true }],
        _start: ['BossScene'],
      },
      renderer: {
        gl: {
          isContextLost: () => false,
          getExtension: (name: string) =>
            name === 'WEBGL_lose_context' ? { loseContext: loseContextSpy } : null,
        },
      },
      events: {
        once: vi.fn((ev: string, cb: () => void) => {
          if (ev === 'destroy') destroyListener = cb;
        }),
      },
      destroy: vi.fn(),
    };

    destroyPhaserGameCleanly(fakePreReadyGame as unknown as Phaser.Game);
    expect(fakePreReadyGame.scene._pending).toHaveLength(0);
    expect(fakePreReadyGame.scene._start).toHaveLength(0);
    expect(fakePreReadyGame.destroy).toHaveBeenCalledWith(true);

    // Simulate Phaser's native runDestroy() emitting DESTROY -> microtask releases WebGL context
    destroyListener?.();
    await Promise.resolve();

    expect(loseContextSpy).toHaveBeenCalledTimes(1);
  });

  it('fuzzes full 4-wave SpawnSystem runs across all 30 levels & 6 seeds, verifying monotonic Zone 1..6 progression, gentler Zone 3-5 pressure, and [5,10,15,20,25,30] bonus milestones', () => {
    expect([...BONUS_MILESTONE_LEVELS]).toEqual([5, 10, 15, 20, 25, 30]);

    const seeds = [1103, 2207, 3313, 4421, 5531, 6637];
    const zoneCharsPerSlot = [0, 0, 0, 0, 0, 0];
    const zoneEffectiveSpeed = [0, 0, 0, 0, 0, 0];
    const zoneMultiPlateRatio = [0, 0, 0, 0, 0, 0];
    const zoneSamples = [0, 0, 0, 0, 0, 0];

    for (let lv = 1; lv <= 30; lv++) {
      expect(shouldTriggerBonusAfterLevel(lv)).toBe(lv % 5 === 0);
      const level = levelCatalog.findById(`level-${lv}`)!;
      const waveScript = levelCatalog.findWaveScript(lv)!;
      const zoneIdx = Math.floor((lv - 1) / 5);

      for (const seed of seeds) {
        const rng = createSeededRng(seed * 97 + lv);
        const sys = new SpawnSystem(
          {
            wordsByLength: level.wordsByLength!,
            variantWeights: level.variantWeights!,
            baseSpawnRate: level.spawnRate,
            fishQuota: level.fishQuota!,
            maxActive: level.maxActive!,
            levelNumber: lv,
            waveBeats: waveScript.waves,
          },
          () => rng.nextFloat(),
        );
        sys.reset();

        const active: Array<{ wordsQueue: string[]; plateIdx: number }> = [];
        let slotCharsTotal = 0;
        let slotSpeedTotal = 0;
        let multiPlateSlots = 0;
        let slotsCounted = 0;
        let safetySteps = 0;

        while (!sys.isWaveScriptComplete() && safetySteps < 6000) {
          safetySteps++;
          const dtMs = 20 + rng.nextFloat() * 30;
          const curWaveBefore = sys.getCurrentWaveNumber();
          const activeWords = active.flatMap((e) => e.wordsQueue.slice(e.plateIdx));
          const reqs = sys.tick(dtMs, active.length, activeWords);

          if (reqs.length > 0) {
            const first = reqs[0];
            // Zone 4 (L16–20) Wave 1 warmup must never ambush with a 3-plate Tiger Shark
            if (lv >= 16 && lv <= 20 && curWaveBefore === 1) {
              expect(first.archetype).not.toBe('tiger_shark');
            }

            // Multi-plate queues must never self-collide on prefixes
            for (let i = 0; i < first.wordsQueue.length; i++) {
              for (let j = i + 1; j < first.wordsQueue.length; j++) {
                expect(
                  hasPrefixCollision(first.wordsQueue[i], [first.wordsQueue[j]]),
                ).toBe(false);
              }
            }

            const charsInBatch = reqs.reduce(
              (sum, r) => sum + r.wordsQueue.reduce((s, w) => s + w.length, 0),
              0,
            );
            const def = CREATURE_ARCHETYPES[first.archetype];
            slotCharsTotal += charsInBatch;
            slotSpeedTotal += (level.baseSpeed ?? 60) * def.baseSpeedMultiplier;
            if (first.wordsQueue.length > 1) multiPlateSlots += 1;
            slotsCounted += 1;

            for (const r of reqs) {
              active.push({ wordsQueue: r.wordsQueue, plateIdx: 0 });
            }
            // Non-school spawns strictly obey maxActive; coordinated 3–5 piranha schools trigger only when < maxActive
            if (reqs.length === 1) {
              expect(active.length).toBeLessThanOrEqual(level.maxActive!);
            }
          }

          // Simulate player clearing threats steadily so waves drain naturally
          if (active.length > 0 && (active.length >= level.maxActive! || rng.chance(0.35))) {
            const front = active[0];
            front.plateIdx += 1;
            if (front.plateIdx >= front.wordsQueue.length) {
              active.shift();
            }
          }
        }

        expect(sys.isWaveScriptComplete()).toBe(true);
        const finalStatus = sys.getWaveStatus();
        expect(finalStatus.spawnSlotsEmitted).toBe(level.fishQuota);
        expect(finalStatus.totalEntitiesSpawned).toBe(finalStatus.expectedTotalEntities);
        expect(slotsCounted).toBe(level.fishQuota);

        zoneCharsPerSlot[zoneIdx] += slotCharsTotal / slotsCounted;
        zoneEffectiveSpeed[zoneIdx] += slotSpeedTotal / slotsCounted;
        zoneMultiPlateRatio[zoneIdx] += multiPlateSlots / slotsCounted;
        zoneSamples[zoneIdx] += 1;
      }
    }

    const avgChars = zoneCharsPerSlot.map((sum, i) => sum / zoneSamples[i]);
    const avgSpeed = zoneEffectiveSpeed.map((sum, i) => sum / zoneSamples[i]);
    const avgMultiPlate = zoneMultiPlateRatio.map((sum, i) => sum / zoneSamples[i]);

    // Realized typing volume & approach speed climb strictly Zone 1 < Zone 2 < Zone 3 < Zone 4 < Zone 5 < Zone 6
    for (let z = 0; z < 5; z++) {
      expect(avgChars[z + 1]).toBeGreaterThan(avgChars[z]);
      expect(avgSpeed[z + 1]).toBeGreaterThan(avgSpeed[z]);
    }
    // Zones 3–5 stay noticeably gentler than the Zone 6 Hadal Trench finale
    expect(avgSpeed[5] - avgSpeed[4]).toBeGreaterThan(15);
    expect(avgChars[5]).toBeGreaterThan(avgChars[4] + 0.8);
    expect(avgMultiPlate[2]).toBeLessThan(avgMultiPlate[5]);
    expect(avgMultiPlate[3]).toBeLessThan(avgMultiPlate[5]);
  });
});
