import { describe, it, expect, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: {
    WEBGL: 2,
    CANVAS: 1,
    BlendModes: { ADD: 1 },
  },
}));

const {
  CreatureRig,
  WordPill,
  ROPE_SLICE_COUNT,
  clampDeltaSec,
  computeSpinePointY,
  computeSurgeDisplacement,
} = await import('./CreatureRig');
const { CREATURES_ATLAS_KEY } = await import('./AtlasBuilder');

function makeFakeScene(rendererType: 1 | 2) {
  const createdRopes: Array<{
    points: Array<{ x: number; y: number }>;
    frame: string;
    dirtyCalls: number;
    uvCalls: number;
  }> = [];
  const createdImages: Array<{ frame?: string }> = [];

  const scene = {
    game: { renderer: { type: rendererType } },
    textures: { exists: (k: string) => k === CREATURES_ATLAS_KEY },
    add: {
      rope: (
        _x: number,
        _y: number,
        _tex: string,
        frame: string,
        points: Array<{ x: number; y: number }>,
      ) => {
        const rec = {
          points,
          frame,
          dirtyCalls: 0,
          uvCalls: 0,
          x: 0,
          y: 0,
          rotation: 0,
          setScale: vi.fn().mockReturnThis(),
          setFlipX: vi.fn().mockReturnThis(),
          setTintFill: vi.fn().mockReturnThis(),
          setColors: vi.fn().mockReturnThis(),
          setFrame: vi.fn((nextFrame: string) => {
            rec.frame = nextFrame;
            return rec;
          }),
          updateUVs: vi.fn(() => {
            rec.uvCalls++;
          }),
          setDirty: vi.fn(() => {
            rec.dirtyCalls++;
            return rec;
          }),
          destroy: vi.fn(),
        };
        createdRopes.push(rec);
        return rec;
      },
      image: (_x: number, _y: number, tex: string, frame?: string) => {
        const rec = {
          x: 0,
          y: 0,
          rotation: 0,
          texture: { key: tex },
          frame,
          setScale: vi.fn().mockReturnThis(),
          setFlipX: vi.fn().mockReturnThis(),
          setTintFill: vi.fn().mockReturnThis(),
          clearTint: vi.fn().mockReturnThis(),
          setFrame: vi.fn((nextFrame: string) => {
            rec.frame = nextFrame;
            return rec;
          }),
          destroy: vi.fn(),
        };
        createdImages.push(rec);
        return rec;
      },
      rectangle: (_x: number, _y: number, w: number, h: number) => ({
        width: w,
        height: h,
        setSize(nw: number, nh: number) {
          this.width = nw;
          this.height = nh;
          return this;
        },
        setFillStyle: vi.fn().mockReturnThis(),
        setStrokeStyle: vi.fn().mockReturnThis(),
      }),
      text: (_x: number, _y: number, initial: string) => {
        const t = {
          text: initial,
          x: 0,
          width: initial.length * 11.4,
          setOrigin: vi.fn(() => t),
          setText: vi.fn((s: string) => {
            t.text = s;
            // Simulate real canvas glyph padding (+2px on each non-empty string)
            // which caused the old width-sum pill layout to twitch 1–2px!
            t.width = s.length > 0 ? s.length * 11.4 + 2 : 0;
            return t;
          }),
          setX: vi.fn((nx: number) => {
            t.x = nx;
            return t;
          }),
          setColor: vi.fn(() => t),
        };
        return t;
      },
      circle: () => ({
        setStrokeStyle: vi.fn().mockReturnThis(),
        destroy: vi.fn(),
      }),
      container: (_x: number, y: number) => ({
        x: 0,
        y,
        add: vi.fn(),
        setScale: vi.fn(),
        destroy: vi.fn(),
      }),
    },
  };

  return { scene: scene as never, createdRopes, createdImages };
}

describe('CreatureRig — Spine Wave Biomechanics, Clamping & Fallback', () => {
  it('clamps raw frame delta strictly into [0, 0.05] seconds (50 ms cap)', () => {
    expect(clampDeltaSec(-20)).toBe(0);
    expect(clampDeltaSec(0)).toBe(0);
    expect(clampDeltaSec(16.67)).toBeCloseTo(0.01667, 5);
    expect(clampDeltaSec(250)).toBe(0.05);
    expect(clampDeltaSec(5000)).toBe(0.05);
    expect(clampDeltaSec(Number.NaN)).toBe(0);
  });

  it('propagates body crests strictly anterior-to-posterior (head u=0 -> tail u=1) as phase increases', () => {
    const params = { swimAmp: 6, swimWaves: 0.85 };
    // Track peak crest location in u in [0.15, 0.85] across two consecutive phases
    const findCrestU = (phase: number): number => {
      let bestU = 0.15;
      let maxNormalized = -Infinity;
      for (let step = 150; step <= 850; step++) {
        const u = step / 1000;
        const env = 0.05 + 0.95 * Math.pow(u, 1.65);
        const rawWave = computeSpinePointY(u, phase, params) / env;
        if (rawWave > maxNormalized) {
          maxNormalized = rawWave;
          bestU = u;
        }
      }
      return bestU;
    };

    const uAtT0 = findCrestU(Math.PI * 1.1);
    const uAtT1 = findCrestU(Math.PI * 1.35);
    expect(uAtT1).toBeGreaterThan(uAtT0); // du/dt > 0 (head -> tail!)

    // Head stays nearly steady while tail sweeps full amplitude
    const maxHead = Math.max(
      ...Array.from({ length: 32 }, (_, k) =>
        Math.abs(computeSpinePointY(0, (k / 32) * Math.PI * 2, params)),
      ),
    );
    const maxTail = Math.max(
      ...Array.from({ length: 32 }, (_, k) =>
        Math.abs(computeSpinePointY(1, (k / 32) * Math.PI * 2, params)),
      ),
    );
    expect(maxTail).toBeGreaterThan(maxHead * 15);
  });

  it('couples horizontal thrust to 2*swimPhase harmonic with zero mean drift + decaying knockback', () => {
    const N = 1000;
    let totalDx = 0;
    const speed = 80;
    const dt = 0.001;

    for (let i = 0; i < N; i++) {
      const phase = (i / N) * Math.PI * 2;
      const { dx } = computeSurgeDisplacement(speed, dt, phase, 0.15, 0);
      totalDx += dx;
    }
    // Over one full cycle (1.0s across 1000 x 1ms samples), totalDx == -80 px
    expect(totalDx).toBeCloseTo(-speed * N * dt, 2);

    // Two thrust peaks per cycle: phase and phase + pi have identical surge!
    const s0 = computeSurgeDisplacement(speed, 0.016, 0.4, 0.15, 0).dx;
    const sHalf = computeSurgeDisplacement(speed, 0.016, 0.4 + Math.PI, 0.15, 0).dx;
    expect(s0).toBeCloseTo(sHalf, 8);

    // Positive knockback decays exponentially toward 0
    let kb = 160;
    for (let k = 0; k < 30; k++) {
      kb = computeSurgeDisplacement(speed, 0.016, 0, 0.15, kb).nextKnockbackVel;
    }
    expect(kb).toBeGreaterThan(0);
    expect(kb).toBeLessThan(20);
  });

  it('uses 16-slice Rope in WebGL and refreshes UVs + dirty flag on X-ray strobe', () => {
    const { scene, createdRopes, createdImages } = makeFakeScene(2);
    const rig = new CreatureRig(scene, {
      id: 3,
      speciesKey: 'shark_great_white',
      speed: 75,
    });

    expect(rig.mode).toBe('rope');
    expect(createdRopes).toHaveLength(1);
    expect(createdImages).toHaveLength(0);
    expect(createdRopes[0].points).toHaveLength(ROPE_SLICE_COUNT);

    const beforeDirty = createdRopes[0].dirtyCalls;
    const { dx } = rig.tick(0.016, 75);
    expect(dx).toBeLessThan(0);
    expect(createdRopes[0].dirtyCalls).toBeGreaterThan(beforeDirty);

    // X-ray swap updates frame AND refreshes Rope UVs immediately
    rig.setXrayMode(true);
    expect(rig.isXrayMode()).toBe(true);
    expect(createdRopes[0].frame).toBe('shark_great_white_xray');
    expect(createdRopes[0].uvCalls).toBeGreaterThanOrEqual(1);

    rig.setXrayMode(false);
    expect(createdRopes[0].frame).toBe('shark_great_white_body');
  });

  it('falls back cleanly to Phaser.GameObjects.Image when renderer.type === Phaser.CANVAS', () => {
    const { scene, createdRopes, createdImages } = makeFakeScene(1);
    const rig = new CreatureRig(scene, {
      id: 4,
      speciesKey: 'shark_tiger',
      speed: 65,
    });

    expect(rig.mode).toBe('image');
    expect(createdRopes).toHaveLength(0);
    expect(createdImages).toHaveLength(1);

    const { dx } = rig.tick(0.016, 65);
    expect(dx).toBeLessThan(0);

    rig.setXrayMode(true);
    expect(createdImages[0].frame).toBe('shark_tiger_xray');
  });
});

describe('WordPill — Stationary Fixed-Left-Anchor Zero-Twitch Layout', () => {
  it('keeps fixedLeftX and pillWidth completely invariant across every keystroke', () => {
    const { scene } = makeFakeScene(1);
    const pill = new WordPill(scene, 'hammerhead', { yOffset: -38 });

    const initialLeft = pill.getFixedLeftX();
    const initialWidth = pill.getPillWidth();
    const initialY = pill.container.y;

    expect(Number.isInteger(initialY)).toBe(true);

    for (let k = 1; k <= 'hammerhead'.length; k++) {
      pill.setProgress(k, k < 3 ? 'candidate' : 'primary');
      expect(pill.typedText.x).toBe(initialLeft);
      expect(pill.getPillWidth()).toBe(initialWidth);
      expect(pill.bg.width).toBe(initialWidth);
      expect(pill.container.y).toBe(initialY);
    }

    pill.flashTypo(0.12);
    pill.tick(0.04);
    expect(Math.abs(pill.container.x)).toBeLessThanOrEqual(3);
    pill.tick(0.12);
    expect(pill.container.x).toBe(0);
  });
});
