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
  BOSS_HUD_SAFE_TOP_Y,
  HUD_SAFE_TOP_Y,
  clampPlayableY,
  computeEntityScreenBoundsY,
  computePlayableYBounds,
  sanitizeTypeableWord,
  stepBoundedDriftY,
  stepBoundedWaveY,
} = await import('./verticalBounds');
const { ALL_CREATURE_KEYS, CREATURE_ARCHETYPES } = await import('./archetypes');
const { buildPiranhaSchoolSlots, LANE_TOP_MARGIN_Y } = await import('./lanePicker');
const { createCreatureEntity } = await import('./CreatureEntity');
const { createShark } = await import('../entities/Shark');
const { createPiranha } = await import('../entities/Piranha');
const { GameScene } = await import('../scenes/GameScene');
const { BossScene } = await import('../scenes/BossScene');
const { TypingSystem } = await import('../systems/TypingSystem');
const { CREATURES_ATLAS_KEY } = await import('../rendering/AtlasBuilder');
const { levelCatalog } = await import('../../catalog/levelRepository');

function makeMockScene(viewportW = 1280, viewportH = 720) {
  let fakeNow = 1000;
  let resizeHandler: ((gs: { width: number; height: number }) => void) | undefined;
  let shutdownHandler: (() => void) | undefined;

  const scaleState = {
    width: viewportW,
    height: viewportH,
    on: vi.fn((ev: string, cb: (gs: { width: number; height: number }) => void) => {
      if (ev === 'resize') resizeHandler = cb;
    }),
    off: vi.fn(),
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
    input: { keyboard: { on: vi.fn(), off: vi.fn() } },
    events: {
      once: vi.fn((ev: string, cb: () => void) => {
        if (ev === 'shutdown') shutdownHandler = cb;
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
          setRounded: vi.fn(() => rect),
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
    resize(nextW: number, nextH: number) {
      scaleState.width = nextW;
      scaleState.height = nextH;
      resizeHandler?.({ width: nextW, height: nextH });
    },
    shutdown() {
      shutdownHandler?.();
    },
  };
}

describe('Vertical Bounds Enforcement — Pure Kinematics & Multi-Thousand-Frame Simulations', () => {
  it('smoothly decelerates Electric Jellyfish drift in cushion zone and reverses vy cleanly at both top and bottom boundaries', () => {
    const bounds = computePlayableYBounds({
      viewportH: 720,
      bodyHeightPx: 78,
      pillOffsetY: -67,
      pillHeightPx: 33,
      armorPlateCount: 1,
      bobAmpPx: 1.5,
      spineFlexPx: 6.4,
    });

    expect(bounds.minPlayableY).toBeGreaterThanOrEqual(LANE_TOP_MARGIN_Y);
    expect(bounds.maxPlayableY).toBeLessThanOrEqual(720 - 76);

    let y = 260;
    let dir: -1 | 1 = -1;
    let topBounces = 0;
    let bottomBounces = 0;
    let minObservedY = Infinity;
    let maxObservedY = -Infinity;

    // Simulate 3,000 frames (50 seconds @ 60 Hz) of continuous fast upward/downward drift
    for (let frame = 0; frame < 3000; frame++) {
      const res = stepBoundedDriftY({
        currentY: y,
        dtSec: 1 / 60,
        speedMagnitudePxPerSec: 125,
        driftDirection: dir,
        bounds,
      });
      y = res.nextY;
      if (res.bounced && dir === -1 && res.nextDriftDirection === 1) topBounces++;
      if (res.bounced && dir === 1 && res.nextDriftDirection === -1) bottomBounces++;
      dir = res.nextDriftDirection;

      if (y < minObservedY) minObservedY = y;
      if (y > maxObservedY) maxObservedY = y;

      expect(y).toBeGreaterThanOrEqual(bounds.minPlayableY);
      expect(y).toBeLessThanOrEqual(bounds.maxPlayableY);
      expect(Number.isFinite(res.effectiveVy)).toBe(true);
    }

    // Must bounce naturally multiple times off both top and bottom boundaries without sticking!
    expect(topBounces).toBeGreaterThanOrEqual(4);
    expect(bottomBounces).toBeGreaterThanOrEqual(4);
    expect(minObservedY).toBeCloseTo(bounds.minPlayableY, 1);
    expect(maxObservedY).toBeCloseTo(bounds.maxPlayableY, 1);
  });

  it('keeps all 8 sea creature archetypes, WordPills, armor pips, and bodies strictly inside HUD-safe & screen-safe bounds across 4,000+ frames and 8 viewport sizes', () => {
    const viewports: ReadonlyArray<readonly [number, number]> = [
      [800, 600],
      [1024, 768],
      [1280, 720],
      [1280, 800],
      [1366, 620],
      [1440, 900],
      [1920, 1080],
      [640, 380], // compact split-screen window
    ];

    const extremeSpawnYs = [-120, 0, 70, 158, 360, 640, 1200];

    for (const [vw, vh] of viewports) {
      const mock = makeMockScene(vw, vh);
      const fakeScene = mock.sceneProps as unknown as InstanceType<typeof GameScene>;

      for (let aIdx = 0; aIdx < ALL_CREATURE_KEYS.length; aIdx++) {
        const key = ALL_CREATURE_KEYS[aIdx];
        const def = CREATURE_ARCHETYPES[key];
        const spawnY = extremeSpawnYs[(aIdx + vw) % extremeSpawnYs.length];
        const wordsQueue =
          def.plateCount === 3
            ? ['coral', 'harpoon', 'bioluminescen']
            : def.plateCount === 2
              ? ['reef', 'leviathan']
              : key === 'piranha'
                ? ['z']
                : ['hydrothermal'];

        // Use Level 30 apex speed (208 px/s) to stress maximum vertical & horizontal velocities
        const entity = createCreatureEntity(fakeScene, {
          id: aIdx + 1,
          archetype: key,
          wordsQueue,
          y: spawnY,
          baseLevelSpeed: 208,
          spawnX: vw + 68,
        });

        // Simulate 600 frames per (archetype x viewport) = 38,400+ total entity ticks!
        // Include shock-slow pulses, harpoon micro-recoils, mercy boosts, and armor-plate breaks!
        for (let frame = 0; frame < 600; frame++) {
          const dtSec = frame % 7 === 0 ? 0.05 : 1 / 60; // variable frame pacing (60fps + 20fps hitches)

          if (frame === 90) {
            entity.applyShockSlow?.(0.5, 0.45);
          }
          if (frame === 140) {
            entity.rig?.applyHarpoonMicroRecoil(22, 2.8);
            entity.setProgress(1, 'primary');
          }
          if (frame === 210 && def.plateCount > 1) {
            entity.onPlateCompleted?.(vw);
          }
          if (frame === 320 && def.plateCount > 2) {
            entity.onPlateCompleted?.(vw);
          }
          if (frame === 400) {
            entity.rig?.applyMercyBoost(85);
          }

          // Re-anchor X periodically so long-lived vertical stability is tested without diver exit
          if (entity.x < 160) {
            entity.visual.x = vw - 120;
            entity.x = vw - 120;
          }

          entity.tick!(dtSec);

          const bounds = entity.getPlayableYBounds!();
          expect(bounds.minPlayableY).toBeLessThanOrEqual(bounds.maxPlayableY);
          expect(entity.visual.y).toBeGreaterThanOrEqual(bounds.minPlayableY);
          expect(entity.visual.y).toBeLessThanOrEqual(bounds.maxPlayableY);
          expect(entity.exitedTopNonLethally?.()).toBe(false);

          const screenBounds = computeEntityScreenBoundsY({
            containerY: entity.visual.y,
            bodyHeightPx: entity.rig!.logicalHeight,
            pillOffsetY: entity.pill!.container.y,
            pillHeightPx: entity.pill!.getPillHeight(),
            armorPlateCount: entity.wordsQueue!.length,
            rigViewY: entity.rig!.view.y,
            pillScale: (entity.pill!.container as unknown as { scaleX?: number }).scaleX ?? 1,
          });

          // Neither WordPill, armor pips, nor body may ever enter HUD or go off-screen!
          expect(screenBounds.overallTopY).toBeGreaterThanOrEqual(bounds.hudSafeTopY - 1.5);
          expect(screenBounds.overallTopY).toBeGreaterThan(0);
          expect(screenBounds.overallBottomY).toBeLessThanOrEqual(vh - 4);
        }

        entity.destroy();
      }
    }
  });

  it('keeps Piranha School V-echelon slots and legacy Shark/Piranha factories strictly inside playable bounds', () => {
    for (const vh of [380, 520, 600, 720, 1080]) {
      for (const centerY of [40, 158, vh / 2, vh - 30]) {
        const slots = buildPiranhaSchoolSlots(5, 1280, centerY, vh);
        expect(slots).toHaveLength(5);
        for (const slot of slots) {
          if (vh >= 520) {
            expect(slot.y).toBeGreaterThanOrEqual(LANE_TOP_MARGIN_Y);
            expect(slot.y).toBeLessThanOrEqual(vh - 96);
          } else {
            expect(slot.y).toBeGreaterThan(90);
            expect(slot.y).toBeLessThan(vh - 60);
          }
        }
      }
    }

    const mock = makeMockScene(1024, 600);
    const fakeScene = mock.sceneProps as unknown as InstanceType<typeof GameScene>;
    const legacyShark = createShark(fakeScene, 1, 'Reef-1!', -40, 80);
    const legacyPiranha = createPiranha(fakeScene, 2, 'Q', 980, 110);

    expect(legacyShark.word).toBe('reef');
    expect(legacyPiranha.word).toBe('q');
    expect(legacyShark.visual.y).toBeGreaterThanOrEqual(LANE_TOP_MARGIN_Y);
    expect(legacyPiranha.visual.y).toBeLessThanOrEqual(600 - 76);

    for (let i = 0; i < 120; i++) {
      legacyShark.tick!(1 / 60);
      legacyPiranha.tick!(1 / 60);
      expect(legacyShark.visual.y).toBeGreaterThanOrEqual(LANE_TOP_MARGIN_Y);
      expect(legacyPiranha.visual.y).toBeLessThanOrEqual(600 - 76);
    }

    legacyShark.destroy();
    legacyPiranha.destroy();
  });

  it('enforces BossScene vertical bounds (below Boss HP HUD >= 116px & above Hadal seabed) across 2,500 frames and dynamic viewport resizes', () => {
    const bossScene = new BossScene();
    const mock = makeMockScene(1280, 720);
    Object.assign(bossScene, mock.sceneProps);
    bossScene.create();
    bossScene.skipIntro();
    mock.advanceClock(16);
    bossScene.update(mock.advanceClock(0), 16);

    // Spawn every Boss helper archetype + multiple Megalodon word-torpedoes across Phases 1..3
    bossScene.setBossHpForTest(4);
    const spawnedHelpers = [
      ...bossScene.spawnHelperWave('piranha'),
      ...bossScene.spawnHelperWave('reef_shark'),
      ...bossScene.spawnHelperWave('barracuda'),
      ...bossScene.spawnHelperWave('electric_jellyfish'),
      ...bossScene.spawnHelperWave('hammerhead'),
    ];
    expect(spawnedHelpers.length).toBeGreaterThanOrEqual(7);

    // Step 2,500 frames across multiple live viewport resizes (1280x720 -> 1920x1080 -> 960x560 -> 1280x720)
    const resizeSchedule: Record<number, readonly [number, number]> = {
      400: [1920, 1080],
      900: [960, 560],
      1500: [1366, 640],
      2000: [1280, 720],
    };

    for (let frame = 1; frame <= 2500; frame++) {
      if (resizeSchedule[frame]) {
        const [nw, nh] = resizeSchedule[frame];
        mock.resize(nw, nh);
      }

      // Keep threats recycled horizontally before hitting diver so vertical trajectories run continuously
      for (const hEntity of bossScene.getHelpersForTest()) {
        if (hEntity.x < 200) {
          hEntity.visual.x = (mock.sceneProps.scale.width || 1280) - 140;
          hEntity.x = hEntity.visual.x;
        }
      }
      for (const proj of bossScene.getProjectilesForTest()) {
        if (proj.x < 200) {
          proj.container.x = (mock.sceneProps.scale.width || 1280) - 220;
          proj.x = proj.container.x;
        }
      }

      const now = mock.advanceClock(20);
      bossScene.update(now, 20);

      const curH = mock.sceneProps.scale.height;
      const seabedCeiling = Math.min(curH - 76, Math.round(curH * 0.68));

      for (const hEntity of bossScene.getHelpersForTest()) {
        const b = hEntity.getPlayableYBounds!();
        expect(hEntity.visual.y).toBeGreaterThanOrEqual(b.minPlayableY);
        expect(hEntity.visual.y).toBeLessThanOrEqual(b.maxPlayableY);
        expect(hEntity.visual.y).toBeLessThanOrEqual(seabedCeiling);

        const sb = computeEntityScreenBoundsY({
          containerY: hEntity.visual.y,
          bodyHeightPx: hEntity.rig.logicalHeight,
          pillOffsetY: hEntity.pill.container.y,
          pillHeightPx: hEntity.pill.getPillHeight(),
          armorPlateCount: hEntity.wordsQueue?.length ?? 1,
          rigViewY: hEntity.rig.view.y,
        });
        expect(sb.overallTopY).toBeGreaterThanOrEqual(b.hudSafeTopY - 1.5);
        expect(sb.overallBottomY).toBeLessThanOrEqual(curH - 16);
      }

      for (const proj of bossScene.getProjectilesForTest()) {
        const pb = proj.getPlayableYBounds!();
        expect(proj.container.y).toBeGreaterThanOrEqual(pb.minPlayableY);
        expect(proj.container.y).toBeLessThanOrEqual(pb.maxPlayableY);
        const pillTop = proj.container.y + proj.pill.container.y - proj.pill.getPillHeight() / 2;
        expect(pillTop).toBeGreaterThanOrEqual(pb.hudSafeTopY - 1.5);
      }
    }

    expect(bossScene.getHelpersForTest().some((h) => h.archetype === 'electric_jellyfish')).toBe(
      true,
    );
    mock.shutdown();
  });

  it('re-clamps active GameScene enemies immediately on resize (even while paused) and guarantees 100% TypingSystem targetability across all 30 levels', () => {
    const gameScene = new GameScene();
    const level30 = levelCatalog.findById('level-30')!;
    gameScene.init({ level: level30 });
    const mock = makeMockScene(1920, 1080);
    Object.assign(gameScene, mock.sceneProps);
    gameScene.create();

    let now = mock.advanceClock(16);
    gameScene.update(now, 16);

    // Spawn dense wave on 1080p including bottom-lane enemies near y ~ 984
    for (let i = 0; i < 60; i++) {
      now = mock.advanceClock(50);
      gameScene.update(now, 50);
    }
    const active = gameScene.getEnemiesForTest();
    expect(active.length).toBeGreaterThanOrEqual(4);

    // Force one shark to bottom of 1080p (y = 980), pause game, then resize window to 1280x580!
    active[0].visual.y = 980;
    gameScene.togglePause();
    expect(gameScene.isPausedForTest()).toBe(true);

    mock.resize(1280, 580);

    // Even while paused, resize handler immediately pulls every creature & WordPill inside 580px!
    for (const e of active) {
      const b = e.getPlayableYBounds!();
      expect(e.visual.y).toBeGreaterThanOrEqual(b.minPlayableY);
      expect(e.visual.y).toBeLessThanOrEqual(b.maxPlayableY);
      expect(e.visual.y).toBeLessThanOrEqual(580 - 76);
    }

    // Verify sanitizeTypeableWord + TypingSystem targetability across all 30 catalog levels
    expect(sanitizeTypeableWord('  Reef-Shark! 123 ')).toBe('reefshark');
    expect(sanitizeTypeableWord('   ', 'kelp')).toBe('kelp');
    expect(HUD_SAFE_TOP_Y).toBe(78);
    expect(BOSS_HUD_SAFE_TOP_Y).toBe(132);
    expect(clampPlayableY(Number.NaN, { minPlayableY: 158, maxPlayableY: 500 })).toBe(158);
    expect(
      stepBoundedWaveY({
        anchorY: 100,
        currentY: 100,
        dtSec: 0,
        elapsedSec: 1,
        wavePhaseRad: 1,
        waveAmpPx: 18,
        bounds: { minPlayableY: 170, maxPlayableY: 500 },
      }).clampedAnchorY,
    ).toBe(188);

    const allLevels = levelCatalog.findAll();
    expect(allLevels).toHaveLength(30);
    for (const lvl of allLevels) {
      expect(lvl.words.length).toBeGreaterThan(0);
      for (const w of lvl.words) {
        expect(/^[a-z]+$/.test(w)).toBe(true);
      }
    }

    // Verify every active enemy in GameScene can be locked and completed via TypingSystem
    gameScene.togglePause();
    const ts = new TypingSystem();
    const snapshotTargets = active.map((e) => ({ id: e.id, word: e.word, x: e.x }));
    for (const t of [...snapshotTargets].sort((a, b) => a.x - b.x || a.id - b.id)) {
      let completed = false;
      for (const ch of t.word) {
        const res = ts.pressLetter(ch, snapshotTargets);
        if (res.kind === 'complete') {
          completed = true;
          const idx = snapshotTargets.findIndex((s) => s.id === res.enemyId);
          if (idx !== -1) snapshotTargets.splice(idx, 1);
          break;
        }
      }
      expect(completed).toBe(true);
    }
    mock.shutdown();
  });
});
