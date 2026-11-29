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
      Math: { Between: (a: number, b: number) => Math.floor((a + b) / 2) },
      Scale: { Events: { RESIZE: 'resize' } },
      Scenes: { Events: { SHUTDOWN: 'shutdown' } },
    },
    Scene: FakeScene,
  };
});

const {
  UnderwaterBackdrop,
  interpolateZonePalette,
  levelIdToContinuousDepth,
  levelIdToDepthProgress,
  paletteAverageLuminance,
  rgbLuminance,
} = await import('./UnderwaterBackdrop');
const { GameScene } = await import('../scenes/GameScene');
const { BossScene } = await import('../scenes/BossScene');

function createMockScene(width = 1280, height = 720) {
  const moveToCalls: Array<{ x: number; y: number }> = [];
  const lineToCalls: Array<{ x: number; y: number }> = [];
  const makeGraphics = () => ({
    setDepth: vi.fn(),
    setBlendMode: vi.fn(),
    clear: vi.fn(),
    fillStyle: vi.fn(),
    lineStyle: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn((x: number, y: number) => moveToCalls.push({ x, y })),
    lineTo: vi.fn((x: number, y: number) => lineToCalls.push({ x, y })),
    closePath: vi.fn(),
    fillPath: vi.fn(),
    strokePath: vi.fn(),
    fillCircle: vi.fn(),
    strokeCircle: vi.fn(),
    fillEllipse: vi.fn(),
    fillTriangle: vi.fn(),
    destroy: vi.fn(),
  });

  const scene = {
    scale: { width, height, on: vi.fn(), off: vi.fn() },
    time: { now: 1000, paused: false, delayedCall: vi.fn() },
    tweens: { add: vi.fn(), killTweensOf: vi.fn(), pauseAll: vi.fn(), resumeAll: vi.fn() },
    anims: { pauseAll: vi.fn(), resumeAll: vi.fn() },
    input: { keyboard: { on: vi.fn(), off: vi.fn() } },
    events: { once: vi.fn() },
    textures: { exists: () => false },
    add: {
      rectangle: () => ({
        setOrigin: () => ({ setDepth: vi.fn() }),
        setSize: vi.fn(),
        setDepth: vi.fn(),
        setStrokeStyle: vi.fn().mockReturnThis(),
      }),
      graphics: makeGraphics,
      image: () => ({
        x: 0,
        y: 0,
        rotation: 0,
        setOrigin: vi.fn().mockReturnThis(),
        setScale: vi.fn().mockReturnThis(),
        setDisplaySize: vi.fn().mockReturnThis(),
        setDepth: vi.fn().mockReturnThis(),
        clearTint: vi.fn(),
        destroy: vi.fn(),
      }),
      text: (_x: number, _y: number, s: string) => ({
        width: s.length * 10,
        setOrigin: vi.fn().mockReturnThis(),
        setText: vi.fn().mockReturnThis(),
        setVisible: vi.fn().mockReturnThis(),
        setX: vi.fn().mockReturnThis(),
        setColor: vi.fn().mockReturnThis(),
        destroy: vi.fn(),
      }),
      ellipse: () => ({
        setStrokeStyle: vi.fn().mockReturnThis(),
        destroy: vi.fn(),
      }),
      container: (x: number, y: number) => ({
        x,
        y,
        setX: vi.fn(),
        setDepth: vi.fn(),
        setScale: vi.fn(),
        setAlpha: vi.fn(),
        destroy: vi.fn(),
      }),
    },
  };

  return { scene, moveToCalls, lineToCalls };
}

describe('UnderwaterBackdrop — Per-Level Darkening, Sunbeam Attenuation, Diving Motion & Boss-Only Seabed', () => {
  it('computes continuous depthProgress = (levelId - 1) / 29 from 0.0 (Level 1) to 1.0 (Level 30)', () => {
    expect(levelIdToDepthProgress('level-1')).toBe(0);
    expect(levelIdToDepthProgress('level-30')).toBe(1);
    expect(levelIdToDepthProgress('level-15')).toBeCloseTo(14 / 29, 6);
  });

  it('monotonically darkens water luminance and attenuates sunbeams across Levels 1 -> 10 -> 20 -> 30 (and every level 1..30)', () => {
    const palettes = Array.from({ length: 30 }, (_, idx) =>
      interpolateZonePalette(levelIdToContinuousDepth(`level-${idx + 1}`)),
    );
    const luminances = palettes.map(paletteAverageLuminance);

    // Every single level 2..30 is strictly darker than the previous level!
    for (let lv = 2; lv <= 30; lv++) {
      expect(luminances[lv - 1]).toBeLessThan(luminances[lv - 2]);
      // Top surface stop also darkens monotonically
      expect(rgbLuminance(palettes[lv - 1].gradientStops[0])).toBeLessThanOrEqual(
        rgbLuminance(palettes[lv - 2].gradientStops[0]),
      );
    }

    // Milestones: Level 1 -> Level 10 -> Level 20 -> Level 30
    const l1 = palettes[0];
    const l10 = palettes[9];
    const l20 = palettes[19];
    const l30 = palettes[29];

    expect(paletteAverageLuminance(l1)).toBeGreaterThan(paletteAverageLuminance(l10) + 35);
    expect(paletteAverageLuminance(l10)).toBeGreaterThan(paletteAverageLuminance(l20) + 35);
    expect(paletteAverageLuminance(l20)).toBeGreaterThan(paletteAverageLuminance(l30) + 12);

    // Sunbeam alpha & width attenuate monotonically and reach zero in the deep abyss
    expect(l1.rayMaxAlpha).toBeGreaterThan(l10.rayMaxAlpha);
    expect(l10.rayMaxAlpha).toBeGreaterThan(l20.rayMaxAlpha);
    expect(l20.rayMaxAlpha).toBeGreaterThan(l30.rayMaxAlpha);
    expect(l30.rayMaxAlpha).toBe(0);
    expect(l30.rayCount).toBe(0);

    expect(l1.rayWidthScale).toBeGreaterThan(l10.rayWidthScale);
    expect(l10.rayWidthScale).toBeGreaterThan(l20.rayWidthScale);
    expect(l20.rayWidthScale).toBeGreaterThan(l30.rayWidthScale);

    // Shallow levels are sunlit; deep abyss uses bioluminescent plankton motes
    expect(l1.bioluminescent).toBe(false);
    expect(l20.bioluminescent).toBe(true);
    expect(l30.bioluminescent).toBe(true);
  });

  it('continuously scrolls diving background elements upward (dy < 0) on tick(dt) and wraps seamlessly', () => {
    const { scene } = createMockScene(1280, 720);
    const backdrop = new UnderwaterBackdrop(scene as never, { levelId: 'level-4' });

    const snap0 = backdrop.getDivingElementsForTest();
    // Pick mid-screen elements well away from the top wrap boundary (-140 / -36)
    const sideTarget = snap0.sideFeatures.find((s) => s.y > 200)!;
    const fishTarget = snap0.distantShoal.find((f) => f.y > 200)!;
    const bubbleTarget = snap0.diveParticles.find((p) => p.kind === 'bubble' && p.y > 200)!;
    const moteTarget = snap0.diveParticles.find((p) => p.kind === 'mote' && p.y > 200)!;

    const yBefore = {
      side: sideTarget.y,
      fish: fishTarget.y,
      bubble: bubbleTarget.y,
      mote: moteTarget.y,
      scroll: backdrop.getDiveScrollPx(),
    };

    backdrop.tick(0.5);

    expect(sideTarget.y - yBefore.side).toBeLessThan(0);
    expect(fishTarget.y - yBefore.fish).toBeLessThan(0);
    expect(bubbleTarget.y - yBefore.bubble).toBeLessThan(0);
    expect(moteTarget.y - yBefore.mote).toBeLessThan(0);
    expect(backdrop.getDiveScrollPx()).toBeGreaterThan(yBefore.scroll);

    // Advance 30 seconds and verify all elements wrap cleanly inside viewport bounds
    for (let i = 0; i < 60; i++) {
      backdrop.tick(0.5);
    }
    for (const sf of snap0.sideFeatures) {
      expect(sf.y).toBeGreaterThanOrEqual(-140);
      expect(sf.y).toBeLessThanOrEqual(720 + 140);
    }
    for (const p of snap0.diveParticles) {
      expect(p.y).toBeGreaterThanOrEqual(-36);
      expect(p.y).toBeLessThanOrEqual(720 + 36);
    }
  });

  it('keeps showSeabed === false across Levels 1..30 (GameScene) and enables showSeabed === true ONLY on BossScene', () => {
    for (const lv of [1, 10, 20, 30]) {
      const { scene } = createMockScene(1280, 720);
      const b = new UnderwaterBackdrop(scene as never, { levelId: `level-${lv}` });
      expect(b.isShowingSeabed()).toBe(false);
      expect(b.getSeabedTopY()).toBeNull();
    }

    // GameScene leaves bottom water open (showSeabed === false)
    const gameMock = createMockScene(1280, 720);
    const gs = new GameScene();
    gs.init({
      level: {
        id: 'level-30',
        name: 'Hadal Trench 30',
        durationSeconds: 60,
        spawnRate: 1,
        fishQuota: 10,
        words: ['abyss', 'trench'],
      },
    });
    Object.assign(gs, gameMock.scene);
    gs.create();
    expect(gs.getBackdropForTest()?.isShowingSeabed()).toBe(false);
    expect(gs.getBackdropForTest()?.getSeabedTopY()).toBeNull();

    // BossScene enables the dramatic ocean seabed floor along bottom ~25% of viewport
    const bossMock = createMockScene(1280, 720);
    const bs = new BossScene();
    Object.assign(bs, bossMock.scene);
    bs.create();
    const bossBackdrop = bs.getBackdropForTest();
    expect(bossBackdrop).toBeDefined();
    expect(bossBackdrop?.isShowingSeabed()).toBe(true);
    expect(bossBackdrop?.getSeabedTopY()).toBe(Math.round(720 * 0.75));
  });
});
