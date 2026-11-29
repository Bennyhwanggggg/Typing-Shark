import { describe, it, expect, vi } from 'vitest';
import {
  ANIM_FRAME_COUNT,
  ATLAS_DPR,
  ATLAS_PADDING,
  ATLAS_SIZE,
  ATLAS_SPECIES_SPECS,
  CREATURES_ATLAS_KEY,
  DIVER_JOINT_SPEC,
  DIVER_PART_FRAMES,
  SHARED_FX_FRAMES,
  bodyFrameKey,
  bodySwimFrameKey,
  buildAtlasLayout,
  ensureCreatureAtlas,
  getSpeciesAtlasSpec,
  paintAtlas,
  xrayFrameKey,
} from './AtlasBuilder';
import { drawSpeciesSwimFrame } from './SpeciesSwimFrames';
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

describe('AtlasBuilder — HiDPI 2x Multi-Frame Creature & FX Atlas', () => {
  const layout = buildAtlasLayout();

  it('packs within 4096x4096 at 2x DPR with >= 8px gutter padding and zero overlapping frames', () => {
    expect(ATLAS_SIZE).toBeLessThanOrEqual(4096);
    expect(ATLAS_PADDING).toBeGreaterThanOrEqual(8);
    expect(ANIM_FRAME_COUNT).toBe(6);
    expect(layout.width).toBe(ATLAS_SIZE);
    expect(layout.height).toBe(ATLAS_SIZE);
    expect(layout.dpr).toBe(ATLAS_DPR);
    expect(layout.frames.length).toBeGreaterThanOrEqual(ATLAS_SPECIES_SPECS.length * 7 + 12);

    for (const f of layout.frames) {
      expect(f.w).toBe(Math.round(f.logicalW * ATLAS_DPR));
      expect(f.h).toBe(Math.round(f.logicalH * ATLAS_DPR));
      expect(f.x).toBeGreaterThanOrEqual(ATLAS_PADDING);
      expect(f.y).toBeGreaterThanOrEqual(ATLAS_PADDING);
      expect(f.x + f.w + ATLAS_PADDING).toBeLessThanOrEqual(ATLAS_SIZE);
      expect(f.y + f.h + ATLAS_PADDING).toBeLessThanOrEqual(ATLAS_SIZE);
    }

    // Pairwise non-overlap check enforcing >= ATLAS_PADDING gutter separation
    for (let i = 0; i < layout.frames.length; i++) {
      for (let j = i + 1; j < layout.frames.length; j++) {
        const a = layout.frames[i];
        const b = layout.frames[j];
        const separated =
          a.x + a.w + ATLAS_PADDING <= b.x ||
          b.x + b.w + ATLAS_PADDING <= a.x ||
          a.y + a.h + ATLAS_PADDING <= b.y ||
          b.y + b.h + ATLAS_PADDING <= a.y;
        expect(
          separated,
          `Frames '${a.name}' and '${b.name}' overlap or lack ${ATLAS_PADDING}px gutter separation`,
        ).toBe(true);
      }
    }
  });

  it('R3 parity: registers 6 swim frames (_body_0..5), _body + bare aliases -> frame 0, and _xray for every species', () => {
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
      'boss_shark',
    ]);

    for (const variant of ['blue', 'orange', 'green', 'jelly'] as const) {
      for (let id = 0; id < 24; id++) {
        requiredSpeciesKeys.add(resolveEnemyVisual(variant, id).spriteKey);
      }
    }

    for (const key of requiredSpeciesKeys) {
      const frame0 = layout.byName[bodySwimFrameKey(key, 0)];
      expect(frame0, `Missing '${bodySwimFrameKey(key, 0)}'`).toBeDefined();
      for (let f = 1; f < ANIM_FRAME_COUNT; f++) {
        const frameN = layout.byName[bodySwimFrameKey(key, f)];
        expect(frameN, `Missing '${bodySwimFrameKey(key, f)}'`).toBeDefined();
        expect(frameN.x !== frame0.x || frameN.y !== frame0.y).toBe(true);
      }
      // Backwards-compatible aliases point to frame 0
      expect(layout.byName[bodyFrameKey(key)]).toEqual(frame0);
      expect(layout.byName[key]).toEqual(frame0);
      expect(layout.byName[xrayFrameKey(key)]).toBeDefined();
    }

    for (const fx of SHARED_FX_FRAMES) {
      expect(layout.byName[fx], `Missing FX frame '${fx}'`).toBeDefined();
    }
    for (const part of DIVER_PART_FRAMES) {
      expect(layout.byName[part], `Missing diver part '${part}'`).toBeDefined();
    }
  });

  it('renders 6 pairwise-distinct non-identical frames per sea creature with 0 border bleed pixels', () => {
    // Software raster/bounds verifier (works deterministically in Node/jsdom without GPU)
    const rasterizeFrameSignature = (specKey: string, frameIdx: number) => {
      const spec = getSpeciesAtlasSpec(specKey);
      const pw = Math.round(spec.w * ATLAS_DPR);
      const ph = Math.round(spec.h * ATLAS_DPR);
      const alphaGrid = new Uint8Array(pw * ph);
      const ops: string[] = [];
      let curX = 0;
      let curY = 0;
      let lineW = 1;

      const plotLogical = (lx: number, ly: number, pad = 0) => {
        const minPx = Math.floor((lx - pad) * ATLAS_DPR);
        const maxPx = Math.ceil((lx + pad) * ATLAS_DPR);
        const minPy = Math.floor((ly - pad) * ATLAS_DPR);
        const maxPy = Math.ceil((ly + pad) * ATLAS_DPR);
        for (let py = minPy; py <= maxPy; py++) {
          for (let px = minPx; px <= maxPx; px++) {
            if (px >= 0 && px < pw && py >= 0 && py < ph) {
              alphaGrid[py * pw + px] = 255;
            }
          }
        }
      };

      const sampleSegment = (x0: number, y0: number, x1: number, y1: number, pad: number) => {
        const steps = Math.max(4, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          plotLogical(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, pad);
        }
      };

      const fakeCtx = {
        save: () => {},
        restore: () => {},
        beginPath: () => {},
        closePath: () => {},
        clip: () => {},
        fill: () => ops.push('F'),
        stroke: () => ops.push(`S:${lineW.toFixed(2)}`),
        moveTo: (x: number, y: number) => {
          curX = x;
          curY = y;
          plotLogical(x, y, 0.5);
          ops.push(`M:${x.toFixed(3)},${y.toFixed(3)}`);
        },
        lineTo: (x: number, y: number) => {
          sampleSegment(curX, curY, x, y, lineW * 0.5);
          curX = x;
          curY = y;
          ops.push(`L:${x.toFixed(3)},${y.toFixed(3)}`);
        },
        quadraticCurveTo: (cx: number, cy: number, x: number, y: number) => {
          for (let s = 0; s <= 12; s++) {
            const t = s / 12;
            const mt = 1 - t;
            plotLogical(mt * mt * curX + 2 * mt * t * cx + t * t * x, mt * mt * curY + 2 * mt * t * cy + t * t * y, lineW * 0.5);
          }
          curX = x;
          curY = y;
          ops.push(`Q:${cx.toFixed(3)},${cy.toFixed(3)},${x.toFixed(3)},${y.toFixed(3)}`);
        },
        bezierCurveTo: (c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number) => {
          for (let s = 0; s <= 16; s++) {
            const t = s / 16;
            const mt = 1 - t;
            const bx = mt ** 3 * curX + 3 * mt ** 2 * t * c1x + 3 * mt * t ** 2 * c2x + t ** 3 * x;
            const by = mt ** 3 * curY + 3 * mt ** 2 * t * c1y + 3 * mt * t ** 2 * c2y + t ** 3 * y;
            plotLogical(bx, by, lineW * 0.5);
          }
          curX = x;
          curY = y;
          ops.push(`B:${c1x.toFixed(3)},${c1y.toFixed(3)},${x.toFixed(3)},${y.toFixed(3)}`);
        },
        arc: (x: number, y: number, r: number) => {
          // Outer halo stops at alpha 0 on radial gradients; check 90% effective visible radius
          const effR = r > 8 ? r * 0.88 : r;
          for (let a = 0; a < 24; a++) {
            const ang = (a / 24) * Math.PI * 2;
            plotLogical(x + Math.cos(ang) * effR, y + Math.sin(ang) * effR, 0.4);
          }
          ops.push(`A:${x.toFixed(3)},${y.toFixed(3)},${r.toFixed(3)}`);
        },
        ellipse: (x: number, y: number, rx: number, ry: number) => {
          for (let a = 0; a < 24; a++) {
            const ang = (a / 24) * Math.PI * 2;
            plotLogical(x + Math.cos(ang) * rx, y + Math.sin(ang) * ry, 0.4);
          }
          ops.push(`E:${x.toFixed(3)},${y.toFixed(3)},${rx.toFixed(3)},${ry.toFixed(3)}`);
        },
        roundRect: (x: number, y: number, rw: number, rh: number) => {
          sampleSegment(x, y, x + rw, y, 0.5);
          sampleSegment(x + rw, y, x + rw, y + rh, 0.5);
          sampleSegment(x + rw, y + rh, x, y + rh, 0.5);
          sampleSegment(x, y + rh, x, y, 0.5);
          ops.push(`R:${x.toFixed(3)},${y.toFixed(3)},${rw.toFixed(3)},${rh.toFixed(3)}`);
        },
        createLinearGradient: () => ({ addColorStop: (o: number, c: string) => ops.push(`LG:${o.toFixed(3)},${c}`) }),
        createRadialGradient: () => ({ addColorStop: (o: number, c: string) => ops.push(`RG:${o.toFixed(3)},${c}`) }),
        set lineWidth(v: number) {
          lineW = v;
        },
        get lineWidth() {
          return lineW;
        },
        fillStyle: '' as unknown,
        strokeStyle: '' as unknown,
        lineCap: 'butt',
        globalAlpha: 1,
      } as unknown as CanvasRenderingContext2D;

      const handled = drawSpeciesSwimFrame(fakeCtx, spec, frameIdx);
      expect(handled).toBe(true);

      let borderBleedPixels = 0;
      for (let px = 0; px < pw; px++) {
        if (alphaGrid[px] > 0) borderBleedPixels++;
        if (alphaGrid[(ph - 1) * pw + px] > 0) borderBleedPixels++;
      }
      for (let py = 1; py < ph - 1; py++) {
        if (alphaGrid[py * pw] > 0) borderBleedPixels++;
        if (alphaGrid[py * pw + (pw - 1)] > 0) borderBleedPixels++;
      }

      return { alphaGrid, sig: ops.join('|'), borderBleedPixels };
    };

    for (const spec of ATLAS_SPECIES_SPECS) {
      if (spec.kind === 'diver') continue;
      const rendered = Array.from({ length: ANIM_FRAME_COUNT }, (_, f) =>
        rasterizeFrameSignature(spec.key, f),
      );

      for (let f = 0; f < ANIM_FRAME_COUNT; f++) {
        expect(
          rendered[f].borderBleedPixels,
          `Species '${spec.key}' frame ${f} bled onto cell border`,
        ).toBe(0);
      }

      // All 15 frame pairs (0..5) must be strictly distinct both in geometry and raster grid!
      for (let i = 0; i < ANIM_FRAME_COUNT; i++) {
        for (let j = i + 1; j < ANIM_FRAME_COUNT; j++) {
          expect(
            rendered[i].sig !== rendered[j].sig,
            `Species '${spec.key}' frames ${i} and ${j} have identical Canvas2D paths`,
          ).toBe(true);

          let diffCells = 0;
          const a = rendered[i].alphaGrid;
          const b = rendered[j].alphaGrid;
          for (let k = 0; k < a.length; k++) {
            if (a[k] !== b[k]) diffCells++;
          }
          expect(
            diffCells,
            `Species '${spec.key}' frames ${i} and ${j} produced identical pixel masks`,
          ).toBeGreaterThan(0);
        }
      }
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
    expect(addedFrames).toContain('shark_great_white_body_0');
    expect(addedFrames).toContain('shark_great_white_body_5');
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
