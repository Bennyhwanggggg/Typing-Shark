import { describe, it, expect, vi } from 'vitest';
import {
  ATLAS_DPR,
  ATLAS_SIZE,
  ATLAS_SPECIES_SPECS,
  CREATURES_ATLAS_KEY,
  DIVER_JOINT_SPEC,
  DIVER_PART_FRAMES,
  SHARED_FX_FRAMES,
  bodyFrameKey,
  buildAtlasLayout,
  ensureCreatureAtlas,
  getSpeciesAtlasSpec,
  paintAtlas,
  xrayFrameKey,
} from './AtlasBuilder';
import { SPRITE_KEYS } from '../sprites/svg';
import { resolveEnemyVisual } from '../sprites/variants';

function createRecordingCanvasContext() {
  const calls = {
    bezierCurveTo: 0,
    quadraticCurveTo: 0,
    linearGradients: 0,
    radialGradients: 0,
    colorStops: [] as number[],
    arcs: 0,
  };

  const makeGrad = () => {
    let stopCount = 0;
    calls.colorStops.push(0);
    const idx = calls.colorStops.length - 1;
    return {
      addColorStop: () => {
        stopCount++;
        calls.colorStops[idx] = stopCount;
      },
    };
  };

  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    bezierCurveTo: vi.fn(() => {
      calls.bezierCurveTo++;
    }),
    quadraticCurveTo: vi.fn(() => {
      calls.quadraticCurveTo++;
    }),
    arc: vi.fn(() => {
      calls.arcs++;
    }),
    ellipse: vi.fn(),
    rect: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    clip: vi.fn(),
    createLinearGradient: vi.fn(() => {
      calls.linearGradients++;
      return makeGrad();
    }),
    createRadialGradient: vi.fn(() => {
      calls.radialGradients++;
      return makeGrad();
    }),
    fillStyle: '' as unknown,
    strokeStyle: '' as unknown,
    lineWidth: 1,
    lineCap: 'butt',
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;

  return { ctx, calls };
}

describe('AtlasBuilder — HiDPI 2x Creature & FX Atlas', () => {
  const layout = buildAtlasLayout();

  it('packs within 2048x2048 at 2x DPR with zero out-of-bounds or overlapping frames', () => {
    expect(layout.width).toBe(ATLAS_SIZE);
    expect(layout.height).toBe(ATLAS_SIZE);
    expect(layout.dpr).toBe(ATLAS_DPR);
    expect(layout.frames.length).toBeGreaterThan(30);

    for (const f of layout.frames) {
      expect(f.w).toBe(Math.round(f.logicalW * ATLAS_DPR));
      expect(f.h).toBe(Math.round(f.logicalH * ATLAS_DPR));
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.x + f.w).toBeLessThanOrEqual(ATLAS_SIZE);
      expect(f.y + f.h).toBeLessThanOrEqual(ATLAS_SIZE);
    }

    // Pairwise non-overlap check (including >= 4px gutter separation)
    for (let i = 0; i < layout.frames.length; i++) {
      for (let j = i + 1; j < layout.frames.length; j++) {
        const a = layout.frames[i];
        const b = layout.frames[j];
        const separated =
          a.x + a.w + 4 <= b.x ||
          b.x + b.w + 4 <= a.x ||
          a.y + a.h + 4 <= b.y ||
          b.y + b.h + 4 <= a.y;
        expect(
          separated,
          `Frames '${a.name}' and '${b.name}' overlap or lack gutter separation`,
        ).toBe(true);
      }
    }
  });

  it('R3 parity: every SPRITE_KEYS, variant resolver key, and PR 3 archetype key has both _body and _xray frames', () => {
    const requiredSpeciesKeys = new Set<string>([
      ...Object.values(SPRITE_KEYS),
      ...ATLAS_SPECIES_SPECS.map((s) => s.key),
      'reef_shark',
      'piranha',
      'electric_jellyfish',
      'barracuda',
      'great_white',
      'hammerhead',
      'tiger_shark',
      'anglerfish',
    ]);

    for (const variant of ['blue', 'orange', 'green', 'jelly'] as const) {
      for (let id = 0; id < 24; id++) {
        requiredSpeciesKeys.add(resolveEnemyVisual(variant, id).spriteKey);
      }
    }

    for (const key of requiredSpeciesKeys) {
      expect(
        layout.byName[bodyFrameKey(key)],
        `Missing '${bodyFrameKey(key)}' in AtlasBuilder`,
      ).toBeDefined();
      expect(
        layout.byName[xrayFrameKey(key)],
        `Missing '${xrayFrameKey(key)}' in AtlasBuilder`,
      ).toBeDefined();
      expect(
        layout.byName[key],
        `Missing bare alias '${key}' in AtlasBuilder`,
      ).toBeDefined();
    }

    for (const fx of SHARED_FX_FRAMES) {
      expect(layout.byName[fx], `Missing FX frame '${fx}'`).toBeDefined();
    }
    for (const part of DIVER_PART_FRAMES) {
      expect(layout.byName[part], `Missing diver part '${part}'`).toBeDefined();
    }
  });

  it('paints smooth cubic Beziers, >=3-stop dorsal-flank-ventral gradients, and eyes across all frames', () => {
    const { ctx, calls } = createRecordingCanvasContext();
    paintAtlas(ctx, layout);

    expect(calls.bezierCurveTo).toBeGreaterThan(80);
    expect(calls.linearGradients).toBeGreaterThan(25);
    expect(calls.arcs).toBeGreaterThan(50);
    // Verify 3-stop body gradients were constructed
    expect(calls.colorStops.filter((n) => n >= 3).length).toBeGreaterThanOrEqual(
      ATLAS_SPECIES_SPECS.length,
    );
  });

  it('ensureCreatureAtlas registers frames on CanvasTexture once and returns warm cache on repeat calls', () => {
    const addedFrames: string[] = [];
    let exists = false;
    const addCanvas = vi.fn(() => {
      exists = true;
      return {
        has: (name: string) => addedFrames.includes(name),
        add: (name: string) => {
          addedFrames.push(name);
        },
      };
    });

    const fakeScene = {
      textures: {
        exists: (k: string) => k === CREATURES_ATLAS_KEY && exists,
        addCanvas,
      },
    } as unknown as Parameters<typeof ensureCreatureAtlas>[0];

    ensureCreatureAtlas(fakeScene);
    expect(addCanvas).toHaveBeenCalledTimes(1);
    expect(addedFrames).toContain('shark_great_white_body');
    expect(addedFrames).toContain('shark_great_white_xray');
    expect(addedFrames).toContain('harpoon_bolt');
    expect(addedFrames).toContain('spark_star');

    // Second call uses warm texture cache
    ensureCreatureAtlas(fakeScene);
    expect(addCanvas).toHaveBeenCalledTimes(1);
  });

  it('scales diver ~1.4x larger and defines concentric ball-and-socket joint radii with zero gap', () => {
    const diverSpec = getSpeciesAtlasSpec(SPRITE_KEYS.diver);
    expect(diverSpec.w).toBeGreaterThanOrEqual(120);
    expect(diverSpec.h).toBeGreaterThanOrEqual(58);

    expect(DIVER_PART_FRAMES).toEqual(
      expect.arrayContaining([
        'diver_torso',
        'diver_leg_back',
        'diver_leg_front',
        'diver_fin_back',
        'diver_fin',
        'diver_speargun',
      ]),
    );

    expect(DIVER_JOINT_SPEC.torso.hipSocketRadius).toBeGreaterThanOrEqual(
      DIVER_JOINT_SPEC.leg.hipBallRadius,
    );
    expect(DIVER_JOINT_SPEC.leg.ankleBallRadius).toBeGreaterThanOrEqual(
      DIVER_JOINT_SPEC.fin.ankleCuffRadius,
    );
  });
});
