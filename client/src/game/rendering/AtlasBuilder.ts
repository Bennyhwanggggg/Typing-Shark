/**
 * AtlasBuilder — synchronous HiDPI (2x DPR) procedural Canvas2D texture atlas.
 *
 * Packs every sea creature's smooth cubic-Bezier rest pose (`${species}_body`),
 * matching electrocution skeleton pose (`${species}_xray`), articulated diver
 * parts (`diver_torso`, `diver_fin`), and shared FX sprites (`bubble_sm`,
 * `bubble_lg`, `marine_snow`, `harpoon_bolt`, `spark_star`, `armor_pip`) onto a
 * single 2048x2048 WebGL CanvasTexture (`creatures_atlas`).
 *
 * Orientation convention:
 * - All enemy creatures are drawn HEAD-LEFT (`x = 0`, `u = 0`), TAIL-RIGHT
 *   (`x = w`, `u = 1`) so creatures swimming right-to-left require zero flipX
 *   and `CreatureRig` spine waves (`sin(phase - 2*pi*waves*u)`) propagate
 *   cleanly from head (`u = 0`) to tail (`u = 1`).
 * - Diver sprites face RIGHT (`+x`) toward incoming threats.
 */
import type Phaser from 'phaser';
import { SPRITE_KEYS } from '../sprites/svg';

export const CREATURES_ATLAS_KEY = 'creatures_atlas';
export const ATLAS_SIZE = 2048;
export const ATLAS_DPR = 2;
const ATLAS_PADDING = 6;

export const SHARED_FX_FRAMES = [
  'bubble_sm',
  'bubble_lg',
  'marine_snow',
  'harpoon_bolt',
  'spark_star',
  'armor_pip',
] as const;

export type SharedFxFrame = (typeof SHARED_FX_FRAMES)[number];

export const DIVER_PART_FRAMES = ['diver_torso', 'diver_fin'] as const;

export type SpeciesShapeKind =
  | 'shark'
  | 'hammerhead'
  | 'barracuda'
  | 'swordfish'
  | 'eel'
  | 'piranha'
  | 'jellyfish'
  | 'octopus'
  | 'pufferfish'
  | 'anglerfish'
  | 'boss'
  | 'diver';

export interface SpeciesAtlasSpec {
  key: string;
  /** Logical 1x CSS dimensions (physical atlas pixels = w * ATLAS_DPR, h * ATLAS_DPR). */
  w: number;
  h: number;
  kind: SpeciesShapeKind;
  dorsalColor: string;
  flankColor: string;
  ventralColor: string;
  finColor: string;
  accentColor?: string;
  eyeColor?: string;
  blackTips?: boolean;
  stripes?: boolean;
  spots?: boolean;
  serratedTeeth?: boolean;
  /** Default spine-wave parameters used by CreatureRig. */
  swimAmp: number;
  swimWaves: number;
  surgeAmp: number;
}

/**
 * Canonical species table covering ALL legacy `SPRITE_KEYS` (preserving R3
 * parity with `variants.ts`) plus all 8 depth-zone creature archetypes.
 */
export const ATLAS_SPECIES_SPECS: readonly SpeciesAtlasSpec[] = [
  {
    key: 'reef_shark',
    w: 92,
    h: 38,
    kind: 'shark',
    dorsalColor: '#4f6d7a',
    flankColor: '#7b99a6',
    ventralColor: '#edf4f7',
    finColor: '#5c7c8a',
    accentColor: '#111920',
    eyeColor: '#0c141d',
    blackTips: true,
    swimAmp: 8.6,
    swimWaves: 0.92,
    surgeAmp: 0.14,
  },
  {
    key: SPRITE_KEYS.greatWhite,
    w: 96,
    h: 40,
    kind: 'shark',
    dorsalColor: '#3f5868',
    flankColor: '#678394',
    ventralColor: '#f1f6f9',
    finColor: '#354c5b',
    accentColor: '#dce7ee',
    eyeColor: '#090d12',
    serratedTeeth: true,
    swimAmp: 9.0,
    swimWaves: 0.9,
    surgeAmp: 0.15,
  },
  {
    key: 'great_white',
    w: 112,
    h: 46,
    kind: 'shark',
    dorsalColor: '#3b5363',
    flankColor: '#637f91',
    ventralColor: '#f3f7fa',
    finColor: '#2f4554',
    accentColor: '#dce7ee',
    eyeColor: '#090d12',
    serratedTeeth: true,
    swimAmp: 10.2,
    swimWaves: 0.9,
    surgeAmp: 0.15,
  },
  {
    key: SPRITE_KEYS.tiger,
    w: 96,
    h: 40,
    kind: 'shark',
    dorsalColor: '#5b492c',
    flankColor: '#8d744a',
    ventralColor: '#efe6cf',
    finColor: '#4c3c22',
    accentColor: '#2b200f',
    eyeColor: '#120e08',
    stripes: true,
    swimAmp: 9.0,
    swimWaves: 0.9,
    surgeAmp: 0.14,
  },
  {
    key: 'tiger_shark',
    w: 122,
    h: 50,
    kind: 'shark',
    dorsalColor: '#564326',
    flankColor: '#8b7146',
    ventralColor: '#f2ead4',
    finColor: '#47361d',
    accentColor: '#281d0c',
    eyeColor: '#120e08',
    stripes: true,
    serratedTeeth: true,
    swimAmp: 10.8,
    swimWaves: 0.9,
    surgeAmp: 0.14,
  },
  {
    key: SPRITE_KEYS.hammerhead,
    w: 96,
    h: 40,
    kind: 'hammerhead',
    dorsalColor: '#4b5f70',
    flankColor: '#73899b',
    ventralColor: '#e9eff4',
    finColor: '#3f5161',
    accentColor: '#c9d7e2',
    eyeColor: '#0b1117',
    swimAmp: 9.2,
    swimWaves: 0.94,
    surgeAmp: 0.14,
  },
  {
    key: 'hammerhead',
    w: 106,
    h: 44,
    kind: 'hammerhead',
    dorsalColor: '#465b6c',
    flankColor: '#6f879a',
    ventralColor: '#ecf2f6',
    finColor: '#3a4c5c',
    accentColor: '#c9d7e2',
    eyeColor: '#0b1117',
    swimAmp: 9.8,
    swimWaves: 0.94,
    surgeAmp: 0.14,
  },
  {
    key: SPRITE_KEYS.mako,
    w: 96,
    h: 36,
    kind: 'shark',
    dorsalColor: '#16538e',
    flankColor: '#3988cc',
    ventralColor: '#eef8ff',
    finColor: '#124374',
    accentColor: '#8ad4ff',
    eyeColor: '#07111c',
    serratedTeeth: true,
    swimAmp: 8.4,
    swimWaves: 0.98,
    surgeAmp: 0.16,
  },
  {
    key: 'barracuda',
    w: 114,
    h: 28,
    kind: 'barracuda',
    dorsalColor: '#2b4d66',
    flankColor: '#7aa2bd',
    ventralColor: '#eef6fb',
    finColor: '#254258',
    accentColor: '#1d3549',
    eyeColor: '#eab308',
    serratedTeeth: true,
    swimAmp: 7.4,
    swimWaves: 1.05,
    surgeAmp: 0.16,
  },
  {
    key: SPRITE_KEYS.swordfish,
    w: 104,
    h: 34,
    kind: 'swordfish',
    dorsalColor: '#254866',
    flankColor: '#5c89ab',
    ventralColor: '#eaf3f8',
    finColor: '#1d3952',
    accentColor: '#d7e6f0',
    eyeColor: '#0b1826',
    swimAmp: 7.8,
    swimWaves: 0.96,
    surgeAmp: 0.15,
  },
  {
    key: SPRITE_KEYS.eel,
    w: 96,
    h: 40,
    kind: 'eel',
    dorsalColor: '#2d5c28',
    flankColor: '#5c9644',
    ventralColor: '#b7df8e',
    finColor: '#3e7832',
    accentColor: '#1d3d19',
    eyeColor: '#facc15',
    spots: true,
    serratedTeeth: true,
    swimAmp: 12.8,
    swimWaves: 1.65,
    surgeAmp: 0.1,
  },
  {
    key: SPRITE_KEYS.piranha,
    w: 34,
    h: 22,
    kind: 'piranha',
    dorsalColor: '#3d4a35',
    flankColor: '#8b4c32',
    ventralColor: '#e13b2d',
    finColor: '#7c2419',
    accentColor: '#fbbf24',
    eyeColor: '#fde047',
    serratedTeeth: true,
    swimAmp: 4.4,
    swimWaves: 1.0,
    surgeAmp: 0.14,
  },
  {
    key: SPRITE_KEYS.jellyfish,
    w: 42,
    h: 44,
    kind: 'jellyfish',
    dorsalColor: '#a855f7',
    flankColor: '#d8b4fe',
    ventralColor: '#67e8f9',
    finColor: '#c084fc',
    accentColor: '#e0f2fe',
    swimAmp: 7.6,
    swimWaves: 1.35,
    surgeAmp: 0.18,
  },
  {
    key: 'electric_jellyfish',
    w: 44,
    h: 50,
    kind: 'jellyfish',
    dorsalColor: '#7c3aed',
    flankColor: '#38bdf8',
    ventralColor: '#a5f3fc',
    finColor: '#67e8f9',
    accentColor: '#f0fdfa',
    swimAmp: 8.2,
    swimWaves: 1.4,
    surgeAmp: 0.2,
  },
  {
    key: SPRITE_KEYS.octopus,
    w: 48,
    h: 40,
    kind: 'octopus',
    dorsalColor: '#b93822',
    flankColor: '#ea633c',
    ventralColor: '#fca586',
    finColor: '#992b18',
    accentColor: '#fed7aa',
    eyeColor: '#fef08a',
    swimAmp: 8.0,
    swimWaves: 1.45,
    surgeAmp: 0.15,
  },
  {
    key: SPRITE_KEYS.pufferfish,
    w: 44,
    h: 40,
    kind: 'pufferfish',
    dorsalColor: '#b7791f',
    flankColor: '#f6bd4b',
    ventralColor: '#fef3c7',
    finColor: '#d99b26',
    accentColor: '#78490a',
    eyeColor: '#0f172a',
    swimAmp: 5.2,
    swimWaves: 0.9,
    surgeAmp: 0.1,
  },
  {
    key: 'anglerfish',
    w: 94,
    h: 54,
    kind: 'anglerfish',
    dorsalColor: '#1e1035',
    flankColor: '#3b1f5e',
    ventralColor: '#25143d',
    finColor: '#311a4d',
    accentColor: '#7ef9ff',
    eyeColor: '#a5f3fc',
    serratedTeeth: true,
    swimAmp: 7.4,
    swimWaves: 0.88,
    surgeAmp: 0.1,
  },
  {
    key: SPRITE_KEYS.boss,
    w: 220,
    h: 110,
    kind: 'boss',
    dorsalColor: '#253341',
    flankColor: '#4a5d70',
    ventralColor: '#cfd9e2',
    finColor: '#1b2631',
    accentColor: '#ff5a3c',
    eyeColor: '#ff6b3d',
    serratedTeeth: true,
    swimAmp: 18.0,
    swimWaves: 0.85,
    surgeAmp: 0.11,
  },
  {
    key: SPRITE_KEYS.diver,
    w: 72,
    h: 44,
    kind: 'diver',
    dorsalColor: '#0ea5e9',
    flankColor: '#0284c7',
    ventralColor: '#0f172a',
    finColor: '#38bdf8',
    accentColor: '#facc15',
    eyeColor: '#bae6fd',
    swimAmp: 2.0,
    swimWaves: 0.6,
    surgeAmp: 0,
  },
] as const;

const SPEC_BY_KEY = new Map<string, SpeciesAtlasSpec>(
  ATLAS_SPECIES_SPECS.map((s) => [s.key, s]),
);

export function getSpeciesAtlasSpec(speciesKey: string): SpeciesAtlasSpec {
  return SPEC_BY_KEY.get(speciesKey) ?? SPEC_BY_KEY.get(SPRITE_KEYS.greatWhite)!;
}

export const bodyFrameKey = (speciesKey: string): string => `${speciesKey}_body`;
export const xrayFrameKey = (speciesKey: string): string => `${speciesKey}_xray`;

export interface AtlasFrameRect {
  name: string;
  /** Physical pixel coordinates inside the 2048x2048 atlas. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Logical 1x CSS pixel dimensions. */
  logicalW: number;
  logicalH: number;
  kind: 'body' | 'xray' | 'diverPart' | 'fx';
  species?: SpeciesAtlasSpec;
}

export interface AtlasLayout {
  width: number;
  height: number;
  dpr: number;
  frames: AtlasFrameRect[];
  byName: Record<string, AtlasFrameRect>;
}

const FX_LOGICAL_SIZES: Record<SharedFxFrame, { w: number; h: number }> = {
  bubble_sm: { w: 16, h: 16 },
  bubble_lg: { w: 28, h: 28 },
  marine_snow: { w: 12, h: 12 },
  harpoon_bolt: { w: 46, h: 12 },
  spark_star: { w: 22, h: 22 },
  armor_pip: { w: 14, h: 14 },
};

const DIVER_PART_SIZES: Record<(typeof DIVER_PART_FRAMES)[number], { w: number; h: number }> = {
  diver_torso: { w: 68, h: 40 },
  diver_fin: { w: 30, h: 13 },
};

/**
 * Deterministically shelf-packs every body, xray, diver-part, and FX frame
 * into the 2048x2048 physical atlas with transparent gutter padding so linear
 * filtering never bleeds across neighboring frames.
 */
export function buildAtlasLayout(): AtlasLayout {
  const frames: AtlasFrameRect[] = [];
  const byName: Record<string, AtlasFrameRect> = {};

  let cursorX = ATLAS_PADDING;
  let cursorY = ATLAS_PADDING;
  let shelfHeight = 0;

  const alloc = (
    name: string,
    logicalW: number,
    logicalH: number,
    kind: AtlasFrameRect['kind'],
    species?: SpeciesAtlasSpec,
  ): AtlasFrameRect => {
    const w = Math.round(logicalW * ATLAS_DPR);
    const h = Math.round(logicalH * ATLAS_DPR);
    if (cursorX + w + ATLAS_PADDING > ATLAS_SIZE) {
      cursorX = ATLAS_PADDING;
      cursorY += shelfHeight + ATLAS_PADDING;
      shelfHeight = 0;
    }
    if (cursorY + h + ATLAS_PADDING > ATLAS_SIZE) {
      throw new Error(`AtlasBuilder overflow packing frame '${name}' (${w}x${h}) at y=${cursorY}`);
    }
    const rect: AtlasFrameRect = {
      name,
      x: cursorX,
      y: cursorY,
      w,
      h,
      logicalW,
      logicalH,
      kind,
      species,
    };
    cursorX += w + ATLAS_PADDING;
    if (h > shelfHeight) shelfHeight = h;
    frames.push(rect);
    byName[name] = rect;
    return rect;
  };

  for (const spec of ATLAS_SPECIES_SPECS) {
    const bodyRect = alloc(bodyFrameKey(spec.key), spec.w, spec.h, 'body', spec);
    // Register bare species key as an alias to the rest-pose body rect so
    // legacy callers using raw species names never hit __MISSING.
    byName[spec.key] = bodyRect;
    alloc(xrayFrameKey(spec.key), spec.w, spec.h, 'xray', spec);
  }

  for (const part of DIVER_PART_FRAMES) {
    const sz = DIVER_PART_SIZES[part];
    alloc(part, sz.w, sz.h, 'diverPart');
  }

  for (const fx of SHARED_FX_FRAMES) {
    const sz = FX_LOGICAL_SIZES[fx];
    alloc(fx, sz.w, sz.h, 'fx');
  }

  return {
    width: ATLAS_SIZE,
    height: ATLAS_SIZE,
    dpr: ATLAS_DPR,
    frames,
    byName,
  };
}

let cachedLayout: AtlasLayout | null = null;

export function getAtlasLayout(): AtlasLayout {
  if (!cachedLayout) {
    cachedLayout = buildAtlasLayout();
  }
  return cachedLayout;
}

// ── Procedural HiDPI Vector Art Renderers ────────────────────────────────────

function makeBodyGradient(
  ctx: CanvasRenderingContext2D,
  h: number,
  spec: SpeciesAtlasSpec,
): CanvasGradient {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, spec.dorsalColor);
  g.addColorStop(0.54, spec.flankColor);
  g.addColorStop(1, spec.ventralColor);
  return g;
}

function drawFinRays(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  xTip: number,
  yTip: number,
  x1: number,
  y1: number,
  count: number,
  stroke = 'rgba(255,255,255,0.22)',
): void {
  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 0.9;
  for (let i = 1; i <= count; i++) {
    const t = i / (count + 1);
    const bx = x0 + (x1 - x0) * t;
    const by = y0 + (y1 - y0) * t;
    const tx = xTip * 0.72 + bx * 0.28;
    const ty = yTip * 0.78 + by * 0.22;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo((bx + tx) * 0.5, (by + ty) * 0.5, tx, ty);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGillSlits(
  ctx: CanvasRenderingContext2D,
  startX: number,
  cy: number,
  halfH: number,
  count = 5,
  spacing = 2.6,
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(10, 22, 36, 0.52)';
  ctx.lineWidth = 1.15;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const gx = startX + i * spacing;
    const gh = halfH * (0.48 - i * 0.03);
    ctx.beginPath();
    ctx.moveTo(gx + 1.1, cy - gh);
    ctx.quadraticCurveTo(gx - 1.2, cy, gx + 1.1, cy + gh);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCatchlightEye(
  ctx: CanvasRenderingContext2D,
  ex: number,
  ey: number,
  r: number,
  irisColor = '#0b131e',
  glowColor?: string,
): void {
  ctx.save();
  if (glowColor) {
    const halo = ctx.createRadialGradient(ex, ey, r * 0.2, ex, ey, r * 2.3);
    halo.addColorStop(0, glowColor);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(ex, ey, r * 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sclera rim
  ctx.fillStyle = 'rgba(240, 249, 255, 0.88)';
  ctx.beginPath();
  ctx.arc(ex, ey, r * 1.18, 0, Math.PI * 2);
  ctx.fill();
  // Iris / pupil
  ctx.fillStyle = irisColor;
  ctx.beginPath();
  ctx.arc(ex - r * 0.08, ey, r, 0, Math.PI * 2);
  ctx.fill();
  // Corneal catchlight
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ex - r * 0.34, ey - r * 0.34, Math.max(0.85, r * 0.36), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws sleek pelagic sharks (reef, great white, tiger, mako, hammerhead, boss).
 * Head at left (`x = 2`), forked caudal tail at right (`x = w - 2`).
 */
function drawPelagicSharkBody(ctx: CanvasRenderingContext2D, spec: SpeciesAtlasSpec): void {
  const { w, h } = spec;
  const cy = h * 0.52;
  const isBoss = spec.kind === 'boss';
  const isHammer = spec.kind === 'hammerhead';
  const noseX = isHammer ? w * 0.08 : w * 0.03;
  const peduncleX = w * 0.79;
  const bodyH = h * (isBoss ? 0.34 : 0.31);

  // 1. Caudal fin (swept crescent lunate/heterocercal tail at right)
  ctx.save();
  ctx.fillStyle = spec.finColor;
  ctx.globalAlpha = 0.94;
  ctx.beginPath();
  ctx.moveTo(peduncleX - 2, cy - bodyH * 0.24);
  ctx.bezierCurveTo(w * 0.86, cy - h * 0.28, w * 0.94, cy - h * 0.45, w * 0.985, cy - h * 0.44);
  ctx.bezierCurveTo(w * 0.93, cy - h * 0.20, w * 0.89, cy - h * 0.05, w * 0.87, cy + h * 0.02);
  ctx.bezierCurveTo(w * 0.90, cy + h * 0.14, w * 0.94, cy + h * 0.30, w * 0.96, cy + h * 0.36);
  ctx.bezierCurveTo(w * 0.88, cy + h * 0.31, w * 0.83, cy + h * 0.16, peduncleX - 2, cy + bodyH * 0.24);
  ctx.closePath();
  ctx.fill();
  drawFinRays(ctx, peduncleX, cy - bodyH * 0.2, w * 0.97, cy - h * 0.41, peduncleX, cy + bodyH * 0.2, 5);
  if (spec.blackTips) {
    ctx.fillStyle = spec.accentColor ?? '#0b1016';
    ctx.beginPath();
    ctx.arc(w * 0.965, cy - h * 0.41, h * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 2. Primary falcate dorsal fin + second pelvic/adipose fin
  const dStart = w * 0.35;
  const dEnd = w * 0.53;
  const dTipX = w * 0.48;
  const dTipY = cy - bodyH - h * (isHammer ? 0.24 : 0.20);
  ctx.save();
  ctx.fillStyle = spec.finColor;
  ctx.globalAlpha = 0.95;
  ctx.beginPath();
  ctx.moveTo(dStart, cy - bodyH * 0.86);
  ctx.bezierCurveTo(w * 0.39, cy - bodyH - h * 0.15, w * 0.44, dTipY, dTipX, dTipY);
  ctx.bezierCurveTo(w * 0.47, cy - bodyH - h * 0.08, w * 0.49, cy - bodyH * 0.88, dEnd, cy - bodyH * 0.72);
  ctx.closePath();
  ctx.fill();
  drawFinRays(ctx, dStart + 2, cy - bodyH * 0.84, dTipX, dTipY + 1, dEnd - 2, cy - bodyH * 0.74, 4);

  if (spec.blackTips) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(w * 0.43, dTipY + h * 0.09);
    ctx.lineTo(dTipX, dTipY);
    ctx.lineTo(w * 0.485, dTipY + h * 0.09);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = spec.accentColor ?? '#0d131a';
    ctx.beginPath();
    ctx.moveTo(w * 0.445, dTipY + h * 0.065);
    ctx.lineTo(dTipX, dTipY);
    ctx.lineTo(w * 0.48, dTipY + h * 0.065);
    ctx.closePath();
    ctx.fill();
  }

  // Second small dorsal fin near peduncle
  ctx.fillStyle = spec.finColor;
  ctx.beginPath();
  ctx.moveTo(w * 0.67, cy - bodyH * 0.44);
  ctx.quadraticCurveTo(w * 0.71, cy - bodyH * 0.78, w * 0.74, cy - bodyH * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 3. Smooth cubic-Bezier fuselage with 3-stop dorsal-flank-ventral gradient
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(noseX, cy - h * 0.02);
  ctx.bezierCurveTo(w * 0.14, cy - bodyH * 0.92, w * 0.34, cy - bodyH * 1.08, w * 0.54, cy - bodyH * 0.82);
  ctx.bezierCurveTo(w * 0.66, cy - bodyH * 0.60, w * 0.74, cy - bodyH * 0.30, peduncleX + 2, cy - bodyH * 0.18);
  ctx.lineTo(peduncleX + 2, cy + bodyH * 0.18);
  ctx.bezierCurveTo(w * 0.73, cy + bodyH * 0.34, w * 0.62, cy + bodyH * 0.72, w * 0.46, cy + bodyH * 0.92);
  ctx.bezierCurveTo(w * 0.28, cy + bodyH * 1.04, w * 0.13, cy + bodyH * 0.80, noseX, cy - h * 0.02);
  ctx.closePath();
  ctx.fillStyle = makeBodyGradient(ctx, h, spec);
  ctx.fill();

  // Countershading belly highlight & specular dorsal rim
  ctx.clip();
  ctx.fillStyle = spec.ventralColor;
  ctx.globalAlpha = 0.78;
  ctx.beginPath();
  ctx.moveTo(noseX, cy + h * 0.05);
  ctx.bezierCurveTo(w * 0.22, cy + bodyH * 0.22, w * 0.52, cy + bodyH * 0.28, peduncleX + 2, cy + bodyH * 0.08);
  ctx.lineTo(peduncleX + 2, cy + h * 0.5);
  ctx.lineTo(noseX, cy + h * 0.5);
  ctx.closePath();
  ctx.fill();

  if (spec.stripes) {
    ctx.globalAlpha = 0.46;
    ctx.strokeStyle = spec.accentColor ?? '#281d0c';
    ctx.lineWidth = Math.max(2.2, w * 0.024);
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const sx = w * (0.28 + i * 0.068);
      ctx.beginPath();
      ctx.moveTo(sx, cy - bodyH * 0.95);
      ctx.bezierCurveTo(sx + 3, cy - bodyH * 0.3, sx - 3, cy + bodyH * 0.15, sx + 1.5, cy + bodyH * 0.48);
      ctx.stroke();
    }
  }

  if (isBoss) {
    // Battle scars along Megalodon flank
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#dce7f0';
    ctx.lineWidth = 1.8;
    for (const [sx, sy, dx, dy] of [
      [w * 0.28, cy - 10, 14, 16],
      [w * 0.31, cy - 12, 13, 16],
      [w * 0.51, cy - 6, -12, 18],
    ]) {
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + dx, sy + dy);
      ctx.stroke();
    }
  }

  // Specular dorsal water-sheen rim
  ctx.globalAlpha = 0.42;
  ctx.strokeStyle = '#e0f7ff';
  ctx.lineWidth = Math.max(1.2, h * 0.032);
  ctx.beginPath();
  ctx.moveTo(noseX + 4, cy - h * 0.04);
  ctx.bezierCurveTo(w * 0.18, cy - bodyH * 0.88, w * 0.38, cy - bodyH * 1.0, w * 0.68, cy - bodyH * 0.45);
  ctx.stroke();
  ctx.restore();

  // 4. Swept pectoral fin (translucent membrane + rays)
  ctx.save();
  ctx.fillStyle = spec.finColor;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(w * 0.28, cy + bodyH * 0.42);
  ctx.bezierCurveTo(w * 0.33, cy + bodyH + h * 0.16, w * 0.42, cy + bodyH + h * 0.24, w * 0.46, cy + bodyH + h * 0.20);
  ctx.bezierCurveTo(w * 0.43, cy + bodyH * 0.95, w * 0.39, cy + bodyH * 0.65, w * 0.37, cy + bodyH * 0.48);
  ctx.closePath();
  ctx.fill();
  drawFinRays(
    ctx,
    w * 0.29,
    cy + bodyH * 0.45,
    w * 0.45,
    cy + bodyH + h * 0.19,
    w * 0.36,
    cy + bodyH * 0.48,
    4,
  );
  ctx.restore();

  // 5. Gill slits, jaw/teeth, hammerhead cephalofoil, and eye with catchlight
  drawGillSlits(ctx, w * 0.22, cy + h * 0.02, bodyH * 0.72, 5, Math.max(2.1, w * 0.022));

  // Mouth & serrated teeth
  const mouthStart = noseX + w * 0.035;
  const mouthEnd = w * 0.175;
  const mouthY = cy + bodyH * 0.34;
  ctx.save();
  ctx.fillStyle = '#1b0f16';
  ctx.beginPath();
  ctx.moveTo(mouthStart, mouthY - h * 0.03);
  ctx.quadraticCurveTo((mouthStart + mouthEnd) * 0.5, mouthY + h * 0.09, mouthEnd, mouthY + h * 0.02);
  ctx.quadraticCurveTo((mouthStart + mouthEnd) * 0.5, mouthY + h * 0.01, mouthStart, mouthY - h * 0.03);
  ctx.fill();

  if (spec.serratedTeeth || isBoss) {
    ctx.fillStyle = '#f8fafc';
    const teethCount = isBoss ? 8 : 5;
    const span = mouthEnd - mouthStart - 2;
    for (let t = 0; t < teethCount; t++) {
      const tx = mouthStart + 1 + (t / teethCount) * span;
      const tw = span / teethCount;
      ctx.beginPath();
      ctx.moveTo(tx, mouthY - 0.5);
      ctx.lineTo(tx + tw * 0.5, mouthY + Math.max(2.2, h * 0.065));
      ctx.lineTo(tx + tw, mouthY);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  if (isHammer) {
    // Sculpted cephalofoil T-hammer lobes on nose with stalked lateral eyes
    ctx.save();
    ctx.fillStyle = spec.flankColor;
    ctx.strokeStyle = spec.dorsalColor;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(w * 0.03, cy - h * 0.42, w * 0.09, h * 0.84, 4);
    ctx.fill();
    ctx.stroke();
    drawCatchlightEye(ctx, w * 0.055, cy - h * 0.35, Math.max(1.8, h * 0.055), spec.eyeColor);
    drawCatchlightEye(ctx, w * 0.055, cy + h * 0.35, Math.max(1.8, h * 0.055), spec.eyeColor);
    ctx.restore();
  } else {
    drawCatchlightEye(
      ctx,
      w * 0.125,
      cy - bodyH * 0.24,
      Math.max(2.0, h * (isBoss ? 0.058 : 0.072)),
      spec.eyeColor,
      isBoss ? spec.accentColor : undefined,
    );
  }
}

function drawBarracudaBody(ctx: CanvasRenderingContext2D, spec: SpeciesAtlasSpec): void {
  const { w, h } = spec;
  const cy = h * 0.52;
  const bodyH = h * 0.30;

  // Forked tail
  ctx.fillStyle = spec.finColor;
  ctx.beginPath();
  ctx.moveTo(w * 0.82, cy - bodyH * 0.35);
  ctx.lineTo(w * 0.98, cy - h * 0.44);
  ctx.lineTo(w * 0.90, cy);
  ctx.lineTo(w * 0.98, cy + h * 0.44);
  ctx.lineTo(w * 0.82, cy + bodyH * 0.35);
  ctx.closePath();
  ctx.fill();
  drawFinRays(ctx, w * 0.83, cy - bodyH * 0.25, w * 0.97, cy - h * 0.4, w * 0.83, cy + bodyH * 0.25, 4);

  // Twin separated barracuda dorsal fins
  for (const [x0, x1] of [
    [0.42, 0.51],
    [0.64, 0.74],
  ]) {
    ctx.fillStyle = spec.finColor;
    ctx.beginPath();
    ctx.moveTo(w * x0, cy - bodyH * 0.85);
    ctx.quadraticCurveTo(w * ((x0 + x1) * 0.5 + 0.02), cy - h * 0.46, w * x1, cy - bodyH * 0.75);
    ctx.closePath();
    ctx.fill();
  }

  // Torpedo silver-blue body with jutting underbite snout
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(w * 0.015, cy + h * 0.03);
  ctx.bezierCurveTo(w * 0.12, cy - bodyH * 0.9, w * 0.35, cy - bodyH, w * 0.84, cy - bodyH * 0.32);
  ctx.lineTo(w * 0.84, cy + bodyH * 0.32);
  ctx.bezierCurveTo(w * 0.45, cy + bodyH, w * 0.14, cy + bodyH * 0.95, w * 0.015, cy + h * 0.03);
  ctx.closePath();
  ctx.fillStyle = makeBodyGradient(ctx, h, spec);
  ctx.fill();
  ctx.clip();

  // Chevron ambush bars
  ctx.strokeStyle = spec.accentColor ?? '#1d3549';
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 2.0;
  for (let i = 0; i < 9; i++) {
    const bx = w * (0.26 + i * 0.058);
    ctx.beginPath();
    ctx.moveTo(bx + 3, cy - bodyH);
    ctx.lineTo(bx - 2, cy);
    ctx.lineTo(bx + 3, cy + bodyH * 0.45);
    ctx.stroke();
  }
  ctx.restore();

  drawGillSlits(ctx, w * 0.20, cy, bodyH * 0.7, 4, 2.2);

  // Fang-lined jaw
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(w * 0.02, cy + h * 0.04);
  ctx.lineTo(w * 0.16, cy + bodyH * 0.35);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 5; i++) {
    const tx = w * (0.04 + i * 0.022);
    ctx.beginPath();
    ctx.moveTo(tx, cy + h * 0.05);
    ctx.lineTo(tx + 1.3, cy + h * 0.15);
    ctx.lineTo(tx + 2.6, cy + h * 0.06);
    ctx.fill();
  }

  drawCatchlightEye(ctx, w * 0.13, cy - bodyH * 0.18, 2.4, '#0f172a', spec.eyeColor);
}

function drawSwordfishBody(ctx: CanvasRenderingContext2D, spec: SpeciesAtlasSpec): void {
  const { w, h } = spec;
  const cy = h * 0.54;
  const snoutX = w * 0.27;
  const bodyH = h * 0.28;

  // Long rapier rostrum bill extending to x = 1.5
  const billGrad = ctx.createLinearGradient(0, cy, snoutX, cy);
  billGrad.addColorStop(0, '#f1f5f9');
  billGrad.addColorStop(1, spec.dorsalColor);
  ctx.fillStyle = billGrad;
  ctx.beginPath();
  ctx.moveTo(1.5, cy - 0.8);
  ctx.lineTo(snoutX + 3, cy - 2.6);
  ctx.lineTo(snoutX + 3, cy + 1.6);
  ctx.closePath();
  ctx.fill();

  // Deeply lunate pelagic caudal fin
  ctx.fillStyle = spec.finColor;
  ctx.beginPath();
  ctx.moveTo(w * 0.82, cy - 2.5);
  ctx.quadraticCurveTo(w * 0.90, cy - h * 0.35, w * 0.985, cy - h * 0.46);
  ctx.quadraticCurveTo(w * 0.91, cy, w * 0.985, cy + h * 0.44);
  ctx.quadraticCurveTo(w * 0.90, cy + h * 0.32, w * 0.82, cy + 2.5);
  ctx.closePath();
  ctx.fill();

  // Tall swept sail-dorsal fin
  ctx.beginPath();
  ctx.moveTo(w * 0.35, cy - bodyH * 0.82);
  ctx.bezierCurveTo(w * 0.38, cy - h * 0.48, w * 0.45, cy - h * 0.50, w * 0.48, cy - h * 0.48);
  ctx.quadraticCurveTo(w * 0.45, cy - bodyH * 0.9, w * 0.52, cy - bodyH * 0.72);
  ctx.closePath();
  ctx.fill();

  // Fuselage
  ctx.beginPath();
  ctx.moveTo(snoutX, cy - 1);
  ctx.bezierCurveTo(w * 0.36, cy - bodyH * 1.1, w * 0.56, cy - bodyH * 0.95, w * 0.84, cy - 2.2);
  ctx.lineTo(w * 0.84, cy + 2.2);
  ctx.bezierCurveTo(w * 0.56, cy + bodyH * 0.95, w * 0.36, cy + bodyH * 1.0, snoutX, cy + 1.5);
  ctx.closePath();
  ctx.fillStyle = makeBodyGradient(ctx, h, spec);
  ctx.fill();

  drawGillSlits(ctx, w * 0.36, cy, bodyH * 0.65, 3, 2.2);
  drawCatchlightEye(ctx, w * 0.315, cy - bodyH * 0.16, 2.5, spec.eyeColor);
}

function drawMorayEelBody(ctx: CanvasRenderingContext2D, spec: SpeciesAtlasSpec): void {
  const { w, h } = spec;
  const cy = h * 0.5;
  const rHead = h * 0.21;

  // Translucent dorsal-caudal-anal ribbon fin fold with fine fin rays
  ctx.save();
  ctx.fillStyle = spec.finColor;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.moveTo(w * 0.16, cy - rHead * 0.9);
  ctx.bezierCurveTo(w * 0.42, cy - h * 0.38, w * 0.75, cy - h * 0.34, w * 0.985, cy);
  ctx.bezierCurveTo(w * 0.76, cy + h * 0.32, w * 0.48, cy + h * 0.32, w * 0.28, cy + rHead * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(220, 252, 200, 0.30)';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 14; i++) {
    const rx = w * (0.22 + i * 0.05);
    ctx.beginPath();
    ctx.moveTo(rx, cy - h * 0.14);
    ctx.lineTo(rx + 3, cy - h * 0.30);
    ctx.stroke();
  }
  ctx.restore();

  // Sinuous muscular ribbon body
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(w * 0.03, cy - 1);
  ctx.bezierCurveTo(w * 0.12, cy - rHead * 1.15, w * 0.45, cy - rHead * 0.95, w * 0.97, cy);
  ctx.bezierCurveTo(w * 0.45, cy + rHead * 0.95, w * 0.12, cy + rHead * 1.15, w * 0.03, cy + 2);
  ctx.closePath();
  ctx.fillStyle = makeBodyGradient(ctx, h, spec);
  ctx.fill();
  ctx.clip();

  if (spec.spots) {
    ctx.fillStyle = spec.accentColor ?? '#1a3816';
    ctx.globalAlpha = 0.42;
    for (let i = 0; i < 13; i++) {
      const sx = w * (0.16 + i * 0.06);
      const sy = cy + ((i % 3) - 1) * rHead * 0.42;
      ctx.beginPath();
      ctx.arc(sx, sy, 1.8 + (i % 2) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Fierce open moray jaw
  ctx.strokeStyle = '#142911';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.03, cy + 1.5);
  ctx.lineTo(w * 0.14, cy + rHead * 0.45);
  ctx.stroke();
  drawCatchlightEye(ctx, w * 0.095, cy - rHead * 0.3, 2.1, '#18181b', spec.eyeColor);
}

function drawPiranhaBody(ctx: CanvasRenderingContext2D, spec: SpeciesAtlasSpec): void {
  const { w, h } = spec;
  const cy = h * 0.5;

  // Caudal fin
  ctx.fillStyle = spec.finColor;
  ctx.beginPath();
  ctx.moveTo(w * 0.76, cy - 3);
  ctx.lineTo(w * 0.97, cy - h * 0.38);
  ctx.lineTo(w * 0.89, cy);
  ctx.lineTo(w * 0.97, cy + h * 0.38);
  ctx.lineTo(w * 0.76, cy + 3);
  ctx.closePath();
  ctx.fill();

  // Dorsal & anal fins
  ctx.beginPath();
  ctx.moveTo(w * 0.44, cy - h * 0.36);
  ctx.quadraticCurveTo(w * 0.58, cy - h * 0.5, w * 0.68, cy - h * 0.28);
  ctx.closePath();
  ctx.fill();

  // Rhomboid deep body with blazing crimson belly
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, spec.dorsalColor);
  g.addColorStop(0.48, spec.flankColor);
  g.addColorStop(1, spec.ventralColor);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(w * 0.05, cy + 1);
  ctx.bezierCurveTo(w * 0.14, cy - h * 0.44, w * 0.52, cy - h * 0.48, w * 0.8, cy - 2.5);
  ctx.lineTo(w * 0.8, cy + 2.5);
  ctx.bezierCurveTo(w * 0.52, cy + h * 0.48, w * 0.12, cy + h * 0.48, w * 0.03, cy + 2);
  ctx.closePath();
  ctx.fill();

  // Gold metallic speckles
  ctx.fillStyle = 'rgba(253, 224, 71, 0.45)';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(w * (0.32 + i * 0.07), cy - 1 + ((i % 2) * 3 - 1.5), 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bulldog underbite with sharp white teeth
  ctx.fillStyle = '#ffffff';
  for (let t = 0; t < 3; t++) {
    const tx = w * (0.06 + t * 0.055);
    ctx.beginPath();
    ctx.moveTo(tx, cy + 3.2);
    ctx.lineTo(tx + 1.2, cy + 0.4);
    ctx.lineTo(tx + 2.4, cy + 3.2);
    ctx.closePath();
    ctx.fill();
  }
  drawCatchlightEye(ctx, w * 0.22, cy - h * 0.14, 2.3, '#991b1b', spec.eyeColor);
}

function drawJellyfishBody(ctx: CanvasRenderingContext2D, spec: SpeciesAtlasSpec): void {
  const { w, h } = spec;
  const cy = h * 0.5;
  // Bell dome on left (`u = 0..0.46`), trailing tentacles extending right (`u = 0.42..0.98`)
  // so horizontal Rope slices send smooth travelling waves down the tentacles!
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const ty = cy + ((i - 2.5) / 2.5) * (h * 0.30);
    ctx.strokeStyle = i % 2 === 0 ? spec.ventralColor : spec.finColor;
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = i === 2 || i === 3 ? 2.0 : 1.35;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.36, ty);
    ctx.bezierCurveTo(
      w * 0.56,
      ty + (i % 2 === 0 ? -3.5 : 3.5),
      w * 0.76,
      ty + (i % 2 === 0 ? 3.5 : -3.5),
      w * 0.97,
      ty + (i - 2.5) * 0.8,
    );
    ctx.stroke();
  }

  // Translucent bioluminescent umbrella bell
  const bellGrad = ctx.createRadialGradient(w * 0.20, cy - 3, 2, w * 0.26, cy, h * 0.44);
  bellGrad.addColorStop(0, spec.accentColor ?? '#ffffff');
  bellGrad.addColorStop(0.45, spec.flankColor);
  bellGrad.addColorStop(1, spec.dorsalColor);
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = bellGrad;
  ctx.beginPath();
  ctx.moveTo(w * 0.44, cy - h * 0.38);
  ctx.bezierCurveTo(w * 0.04, cy - h * 0.42, w * 0.04, cy + h * 0.42, w * 0.44, cy + h * 0.38);
  // Scalloped bell margin
  for (let s = 3; s >= -3; s--) {
    const sy = cy + (s / 3.5) * (h * 0.36);
    ctx.quadraticCurveTo(w * 0.39, sy, w * 0.44, sy - h * 0.05);
  }
  ctx.closePath();
  ctx.fill();

  // Glowing inner radial canals & specular crescent
  ctx.strokeStyle = 'rgba(255,255,255,0.58)';
  ctx.lineWidth = 1.1;
  for (const dy of [-0.18, 0, 0.18]) {
    ctx.beginPath();
    ctx.moveTo(w * 0.12, cy + h * dy * 0.4);
    ctx.quadraticCurveTo(w * 0.26, cy + h * dy, w * 0.40, cy + h * dy * 1.1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOctopusBody(ctx: CanvasRenderingContext2D, spec: SpeciesAtlasSpec): void {
  const { w, h } = spec;
  const cy = h * 0.5;

  // 6 trailing arms with pale suction cups extending rightward
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const ay = cy + ((i - 2.5) / 2.5) * (h * 0.32);
    ctx.strokeStyle = i % 2 === 0 ? spec.flankColor : spec.finColor;
    ctx.lineWidth = 3.0 - Math.abs(i - 2.5) * 0.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.38, ay * 0.7 + cy * 0.3);
    ctx.bezierCurveTo(w * 0.58, ay - 3, w * 0.78, ay + 3, w * 0.96, ay);
    ctx.stroke();

    // Suction cup dots
    ctx.fillStyle = spec.accentColor ?? '#fed7aa';
    for (let c = 1; c <= 3; c++) {
      ctx.beginPath();
      ctx.arc(w * (0.46 + c * 0.13), ay + (c % 2 === 0 ? 1 : -1), 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Bulbous mantle on left
  const g = ctx.createRadialGradient(w * 0.22, cy - 4, 2, w * 0.25, cy, h * 0.38);
  g.addColorStop(0, spec.ventralColor);
  g.addColorStop(0.6, spec.flankColor);
  g.addColorStop(1, spec.dorsalColor);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(w * 0.25, cy, w * 0.21, h * 0.34, -0.08, 0, Math.PI * 2);
  ctx.fill();

  drawCatchlightEye(ctx, w * 0.31, cy - h * 0.10, 3.0, '#0f172a', spec.eyeColor);
}

function drawPufferfishBody(ctx: CanvasRenderingContext2D, spec: SpeciesAtlasSpec): void {
  const { w, h } = spec;
  const cx = w * 0.42;
  const cy = h * 0.5;
  const rx = w * 0.33;
  const ry = h * 0.36;

  // Fanning caudal fin on right
  ctx.fillStyle = spec.finColor;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(w * 0.70, cy - 4);
  ctx.quadraticCurveTo(w * 0.96, cy - 9, w * 0.96, cy);
  ctx.quadraticCurveTo(w * 0.96, cy + 9, w * 0.70, cy + 4);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Radiating dermal spines
  ctx.fillStyle = spec.accentColor ?? '#78490a';
  const spikes = 12;
  for (let i = 0; i < spikes; i++) {
    const ang = (i / spikes) * Math.PI * 2;
    const bx = cx + Math.cos(ang) * (rx - 1);
    const by = cy + Math.sin(ang) * (ry - 1);
    const tx = cx + Math.cos(ang) * (rx + 4.8);
    const ty = cy + Math.sin(ang) * (ry + 4.8);
    ctx.beginPath();
    ctx.moveTo(bx - Math.sin(ang) * 2, by + Math.cos(ang) * 2);
    ctx.lineTo(tx, ty);
    ctx.lineTo(bx + Math.sin(ang) * 2, by - Math.cos(ang) * 2);
    ctx.closePath();
    ctx.fill();
  }

  const g = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
  g.addColorStop(0, spec.dorsalColor);
  g.addColorStop(0.5, spec.flankColor);
  g.addColorStop(1, spec.ventralColor);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  drawCatchlightEye(ctx, w * 0.24, cy - 4, 3.1, spec.eyeColor);
}

function drawAnglerfishBody(ctx: CanvasRenderingContext2D, spec: SpeciesAtlasSpec): void {
  const { w, h } = spec;
  const cy = h * 0.58;

  // Ragged translucent abyssal caudal & dorsal fin rays
  ctx.fillStyle = spec.finColor;
  ctx.beginPath();
  ctx.moveTo(w * 0.76, cy - 6);
  ctx.lineTo(w * 0.97, cy - 14);
  ctx.lineTo(w * 0.92, cy);
  ctx.lineTo(w * 0.97, cy + 13);
  ctx.lineTo(w * 0.76, cy + 6);
  ctx.closePath();
  ctx.fill();
  drawFinRays(ctx, w * 0.77, cy - 5, w * 0.96, cy - 12, w * 0.77, cy + 5, 5, 'rgba(126,249,255,0.35)');

  // Globular abyssal body
  ctx.beginPath();
  ctx.moveTo(w * 0.14, cy - h * 0.18);
  ctx.bezierCurveTo(w * 0.28, cy - h * 0.42, w * 0.62, cy - h * 0.36, w * 0.80, cy - 5);
  ctx.lineTo(w * 0.80, cy + 5);
  ctx.bezierCurveTo(w * 0.62, cy + h * 0.36, w * 0.22, cy + h * 0.40, w * 0.10, cy + h * 0.14);
  ctx.closePath();
  ctx.fillStyle = makeBodyGradient(ctx, h, spec);
  ctx.fill();

  // Cavernous upturned jaw with needle fangs
  ctx.fillStyle = '#090414';
  ctx.beginPath();
  ctx.moveTo(w * 0.12, cy - h * 0.08);
  ctx.quadraticCurveTo(w * 0.24, cy + h * 0.06, w * 0.34, cy + h * 0.04);
  ctx.quadraticCurveTo(w * 0.22, cy + h * 0.22, w * 0.10, cy + h * 0.12);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(224, 242, 254, 0.92)';
  ctx.lineWidth = 1.15;
  for (let t = 0; t < 6; t++) {
    const tx = w * (0.12 + t * 0.032);
    ctx.beginPath();
    ctx.moveTo(tx, cy + h * 0.12 - t * 0.4);
    ctx.lineTo(tx + 1, cy - h * 0.02);
    ctx.stroke();
  }

  // Arched illicium stalk + glowing bioluminescent esca lantern lure ahead of snout
  const lureX = w * 0.075;
  const lureY = h * 0.22;
  ctx.strokeStyle = '#67e8f9';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.34, cy - h * 0.28);
  ctx.bezierCurveTo(w * 0.24, h * 0.04, w * 0.11, h * 0.06, lureX, lureY);
  ctx.stroke();

  const lureHalo = ctx.createRadialGradient(lureX, lureY, 1, lureX, lureY, 10);
  lureHalo.addColorStop(0, '#ffffff');
  lureHalo.addColorStop(0.35, '#7ef9ff');
  lureHalo.addColorStop(0.7, 'rgba(74, 222, 128, 0.45)');
  lureHalo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lureHalo;
  ctx.beginPath();
  ctx.arc(lureX, lureY, 10, 0, Math.PI * 2);
  ctx.fill();

  drawCatchlightEye(ctx, w * 0.25, cy - h * 0.14, 2.5, '#082f49', spec.accentColor);
}

function drawDiverTorsoOnly(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cy = h * 0.54;
  // Scuba cylinder on back
  const tankGrad = ctx.createLinearGradient(0, cy - 12, 0, cy + 2);
  tankGrad.addColorStop(0, '#f8fafc');
  tankGrad.addColorStop(0.5, '#94a3b8');
  tankGrad.addColorStop(1, '#475569');
  ctx.fillStyle = tankGrad;
  ctx.beginPath();
  ctx.roundRect(w * 0.22, cy - 13, w * 0.30, 8.5, 4);
  ctx.fill();
  ctx.fillStyle = '#facc15';
  ctx.fillRect(w * 0.46, cy - 12.5, 3, 7.5);

  // Sleek streamlined horizontal wetsuit torso + legs stub
  const suitGrad = ctx.createLinearGradient(0, cy - 8, 0, cy + 12);
  suitGrad.addColorStop(0, '#38bdf8');
  suitGrad.addColorStop(0.45, '#0284c7');
  suitGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = suitGrad;
  ctx.beginPath();
  ctx.moveTo(w * 0.16, cy + 4);
  ctx.bezierCurveTo(w * 0.26, cy - 7, w * 0.52, cy - 8, w * 0.66, cy - 2);
  ctx.bezierCurveTo(w * 0.66, cy + 8, w * 0.45, cy + 11, w * 0.16, cy + 8);
  ctx.closePath();
  ctx.fill();

  // Cyan wetsuit racing stripe
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.22, cy + 3);
  ctx.quadraticCurveTo(w * 0.44, cy - 1, w * 0.62, cy + 2);
  ctx.stroke();

  // Hooded head + panoramic diving mask (facing right)
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(w * 0.68, cy - 4, 8.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5c6a5';
  ctx.beginPath();
  ctx.arc(w * 0.70, cy - 3.5, 6.2, -0.9, 1.1);
  ctx.fill();

  const maskGrad = ctx.createLinearGradient(w * 0.67, cy - 8, w * 0.78, cy);
  maskGrad.addColorStop(0, '#e0f2fe');
  maskGrad.addColorStop(0.5, '#38bdf8');
  maskGrad.addColorStop(1, '#0369a1');
  ctx.fillStyle = maskGrad;
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(w * 0.67, cy - 7.8, 9.5, 6.8, 2.5);
  ctx.fill();
  ctx.stroke();

  // Regulator hose curving from tank to mouthpiece
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(w * 0.52, cy - 9);
  ctx.bezierCurveTo(w * 0.62, cy - 14, w * 0.75, cy - 10, w * 0.74, cy - 1);
  ctx.stroke();

  // Extended arm & sleek harpoon speargun pointing right
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.58, cy + 3);
  ctx.lineTo(w * 0.78, cy + 3);
  ctx.stroke();

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.74, cy + 2.5);
  ctx.lineTo(w * 0.95, cy + 2.5);
  ctx.stroke();

  // Glowing cyan harpoon spearhead tip
  ctx.fillStyle = '#7ef9ff';
  ctx.beginPath();
  ctx.moveTo(w * 0.99, cy + 2.5);
  ctx.lineTo(w * 0.92, cy - 1);
  ctx.lineTo(w * 0.935, cy + 2.5);
  ctx.lineTo(w * 0.92, cy + 6);
  ctx.closePath();
  ctx.fill();
}

function drawDiverFinOnly(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cy = h * 0.5;
  const finGrad = ctx.createLinearGradient(0, 0, w, 0);
  finGrad.addColorStop(0, '#38bdf8');
  finGrad.addColorStop(0.65, '#0284c7');
  finGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = finGrad;
  ctx.beginPath();
  ctx.moveTo(w * 0.92, cy - 2);
  ctx.bezierCurveTo(w * 0.60, cy - 5.5, w * 0.22, cy - 6, 1.5, cy - 4.5);
  ctx.quadraticCurveTo(4, cy, 1.5, cy + 4.5);
  ctx.bezierCurveTo(w * 0.22, cy + 6, w * 0.60, cy + 5.5, w * 0.92, cy + 2);
  ctx.closePath();
  ctx.fill();
  drawFinRays(ctx, w * 0.85, cy - 1.5, 2, cy, w * 0.85, cy + 1.5, 3, 'rgba(224,242,254,0.45)');
}

function drawSpeciesBody(ctx: CanvasRenderingContext2D, spec: SpeciesAtlasSpec): void {
  switch (spec.kind) {
    case 'shark':
    case 'hammerhead':
    case 'boss':
      drawPelagicSharkBody(ctx, spec);
      return;
    case 'barracuda':
      drawBarracudaBody(ctx, spec);
      return;
    case 'swordfish':
      drawSwordfishBody(ctx, spec);
      return;
    case 'eel':
      drawMorayEelBody(ctx, spec);
      return;
    case 'piranha':
      drawPiranhaBody(ctx, spec);
      return;
    case 'jellyfish':
      drawJellyfishBody(ctx, spec);
      return;
    case 'octopus':
      drawOctopusBody(ctx, spec);
      return;
    case 'pufferfish':
      drawPufferfishBody(ctx, spec);
      return;
    case 'anglerfish':
      drawAnglerfishBody(ctx, spec);
      return;
    case 'diver': {
      ctx.save();
      ctx.translate(2, 6);
      drawDiverFinOnly(ctx, 26, 12);
      ctx.restore();
      ctx.save();
      ctx.translate(4, 18);
      drawDiverFinOnly(ctx, 26, 12);
      ctx.restore();
      ctx.save();
      ctx.translate(6, 2);
      drawDiverTorsoOnly(ctx, spec.w - 6, spec.h - 4);
      ctx.restore();
      return;
    }
  }
}

/**
 * Renders the matching `${species}_xray` electrocution skeleton frame:
 * glowing cyan-white shock silhouette + articulated skull, eye socket,
 * vertebral spine blocks, curved ribs, and caudal fin rays.
 */
function drawSpeciesXray(ctx: CanvasRenderingContext2D, spec: SpeciesAtlasSpec): void {
  const { w, h } = spec;
  const cy = h * 0.52;

  // 1. Electric cyan outer shock aura matching silhouette proportions
  ctx.save();
  const auraGrad = ctx.createLinearGradient(0, 0, 0, h);
  auraGrad.addColorStop(0, 'rgba(56, 189, 248, 0.45)');
  auraGrad.addColorStop(0.5, 'rgba(126, 249, 255, 0.62)');
  auraGrad.addColorStop(1, 'rgba(56, 189, 248, 0.45)');
  ctx.fillStyle = auraGrad;
  ctx.strokeStyle = '#a5f3fc';
  ctx.lineWidth = 1.6;

  if (spec.kind === 'jellyfish' || spec.kind === 'octopus') {
    ctx.beginPath();
    ctx.ellipse(w * 0.25, cy, w * 0.20, h * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Glowing nerve tentacles
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) {
      const ty = cy + (i - 2) * (h * 0.13);
      ctx.beginPath();
      ctx.moveTo(w * 0.28, ty);
      ctx.bezierCurveTo(w * 0.52, ty - 3, w * 0.74, ty + 3, w * 0.95, ty);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(w * 0.22, cy, h * 0.16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Fish/shark/diver translucent shock envelope
  ctx.beginPath();
  ctx.moveTo(w * 0.04, cy);
  ctx.bezierCurveTo(w * 0.16, cy - h * 0.38, w * 0.54, cy - h * 0.38, w * 0.84, cy - h * 0.09);
  ctx.lineTo(w * 0.97, cy - h * 0.38);
  ctx.lineTo(w * 0.90, cy);
  ctx.lineTo(w * 0.97, cy + h * 0.36);
  ctx.lineTo(w * 0.84, cy + h * 0.09);
  ctx.bezierCurveTo(w * 0.54, cy + h * 0.38, w * 0.16, cy + h * 0.38, w * 0.04, cy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 2. Bright white-cyan internal skull + jaw + vertebral column + ribs
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#f0fdfa';
  ctx.lineCap = 'round';

  const headLeft = spec.kind === 'swordfish' ? w * 0.24 : w * 0.07;
  const skullRight = headLeft + w * 0.15;
  const spineEnd = w * 0.84;

  if (spec.kind === 'swordfish') {
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(2, cy);
    ctx.lineTo(headLeft + 2, cy);
    ctx.stroke();
  }

  // Cranium & jawbone
  ctx.beginPath();
  ctx.moveTo(headLeft, cy - h * 0.04);
  ctx.quadraticCurveTo((headLeft + skullRight) * 0.5, cy - h * 0.24, skullRight, cy - h * 0.08);
  ctx.lineTo(skullRight, cy + h * 0.06);
  ctx.quadraticCurveTo((headLeft + skullRight) * 0.5, cy + h * 0.12, headLeft, cy - h * 0.04);
  ctx.closePath();
  ctx.fill();

  // Lower mandible
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(headLeft + 2, cy + h * 0.12);
  ctx.quadraticCurveTo((headLeft + skullRight) * 0.5, cy + h * 0.20, skullRight - 1, cy + h * 0.06);
  ctx.stroke();

  // Hollow dark eye socket with electric spark pupil
  ctx.fillStyle = '#042f4e';
  ctx.beginPath();
  ctx.arc(headLeft + w * 0.06, cy - h * 0.06, Math.max(2.0, h * 0.075), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7ef9ff';
  ctx.beginPath();
  ctx.arc(headLeft + w * 0.06, cy - h * 0.06, Math.max(0.9, h * 0.03), 0, Math.PI * 2);
  ctx.fill();

  // Segmented vertebral spine + curved pleural ribs
  const vertCount = Math.max(6, Math.min(14, Math.round(w / 9)));
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.4, h * 0.045);
  ctx.beginPath();
  ctx.moveTo(skullRight, cy - h * 0.02);
  ctx.lineTo(spineEnd, cy);
  ctx.stroke();

  for (let v = 0; v < vertCount; v++) {
    const t = v / Math.max(1, vertCount - 1);
    const vx = skullRight + 3 + t * (spineEnd - skullRight - 5);
    const taper = Math.sin(Math.PI * (0.18 + 0.72 * t));
    const ribH = h * 0.25 * taper;
    // Vertebra node
    ctx.fillRect(vx - 1.3, cy - 1.8, 2.6, 3.6);
    // Curved rib
    ctx.lineWidth = Math.max(1.0, h * 0.028);
    ctx.beginPath();
    ctx.moveTo(vx, cy - ribH * 0.85);
    ctx.quadraticCurveTo(vx + 2.2, cy, vx + 1.4, cy + ribH);
    ctx.stroke();
  }

  // Caudal fin rays
  ctx.lineWidth = 1.1;
  for (const ry of [-0.32, -0.18, 0, 0.18, 0.30]) {
    ctx.beginPath();
    ctx.moveTo(spineEnd, cy);
    ctx.lineTo(w * 0.95, cy + h * ry);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSharedFx(ctx: CanvasRenderingContext2D, name: SharedFxFrame, w: number, h: number): void {
  const cx = w * 0.5;
  const cy = h * 0.5;
  switch (name) {
    case 'bubble_sm':
    case 'bubble_lg': {
      const r = Math.min(w, h) * 0.42;
      const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
      g.addColorStop(0.65, 'rgba(125, 211, 252, 0.22)');
      g.addColorStop(1, 'rgba(186, 230, 253, 0.72)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.lineWidth = name === 'bubble_lg' ? 1.3 : 1.0;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - r * 0.35, cy - r * 0.35, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    case 'marine_snow': {
      const r = w * 0.45;
      const g = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, r);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      g.addColorStop(0.45, 'rgba(186, 230, 253, 0.55)');
      g.addColorStop(1, 'rgba(186, 230, 253, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    case 'harpoon_bolt': {
      const g = ctx.createLinearGradient(0, cy, w, cy);
      g.addColorStop(0, 'rgba(56, 189, 248, 0)');
      g.addColorStop(0.55, 'rgba(95, 251, 241, 0.85)');
      g.addColorStop(1, '#ffffff');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(2, cy - 1.2);
      ctx.lineTo(w - 9, cy - 2.2);
      ctx.lineTo(w - 1.5, cy);
      ctx.lineTo(w - 9, cy + 2.2);
      ctx.lineTo(2, cy + 1.2);
      ctx.closePath();
      ctx.fill();
      // Barb head
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(w - 1, cy);
      ctx.lineTo(w - 10, cy - 4.2);
      ctx.lineTo(w - 7.5, cy);
      ctx.lineTo(w - 10, cy + 4.2);
      ctx.closePath();
      ctx.fill();
      return;
    }
    case 'spark_star': {
      const outer = w * 0.46;
      const inner = w * 0.13;
      const g = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, outer);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.45, '#7ef9ff');
      g.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? outer : inner;
        const a = (i * Math.PI) / 4;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      return;
    }
    case 'armor_pip': {
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, 1.5);
      ctx.lineTo(w - 1.5, cy);
      ctx.lineTo(cx, h - 1.5);
      ctx.lineTo(1.5, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    }
  }
}

/**
 * Paints every packed frame in `layout` onto `ctx` at `layout.dpr` resolution.
 * Exported as a pure drawing entry point so unit tests can inspect exact
 * Canvas2D vector operations without requiring a GPU context.
 */
export function paintAtlas(ctx: CanvasRenderingContext2D, layout: AtlasLayout = getAtlasLayout()): void {
  ctx.clearRect(0, 0, layout.width, layout.height);

  for (const frame of layout.frames) {
    ctx.save();
    ctx.translate(frame.x, frame.y);
    ctx.scale(layout.dpr, layout.dpr);

    if (frame.kind === 'body' && frame.species) {
      drawSpeciesBody(ctx, frame.species);
    } else if (frame.kind === 'xray' && frame.species) {
      drawSpeciesXray(ctx, frame.species);
    } else if (frame.kind === 'diverPart') {
      if (frame.name === 'diver_torso') {
        drawDiverTorsoOnly(ctx, frame.logicalW, frame.logicalH);
      } else if (frame.name === 'diver_fin') {
        drawDiverFinOnly(ctx, frame.logicalW, frame.logicalH);
      }
    } else if (frame.kind === 'fx') {
      drawSharedFx(ctx, frame.name as SharedFxFrame, frame.logicalW, frame.logicalH);
    }

    ctx.restore();
  }
}

/**
 * Synchronously builds and registers `creatures_atlas` on `scene.textures` if
 * not already present. Safe to call on every `PreloadScene` / `BossScene` boot
 * (idempotent: warm cache returns immediately).
 */
export function ensureCreatureAtlas(scene: Phaser.Scene): AtlasLayout {
  const layout = getAtlasLayout();
  const texManager = scene.textures;
  if (!texManager || typeof texManager.exists !== 'function') {
    return layout;
  }
  if (texManager.exists(CREATURES_ATLAS_KEY)) {
    return layout;
  }

  if (typeof document === 'undefined') {
    return layout;
  }

  const canvas = document.createElement('canvas');
  canvas.width = layout.width;
  canvas.height = layout.height;
  const isJsdom =
    typeof window !== 'undefined' &&
    Boolean(window.navigator?.userAgent?.includes('jsdom'));
  const ctx = isJsdom ? null : canvas.getContext('2d');
  if (ctx) {
    paintAtlas(ctx, layout);
  }

  if (typeof texManager.addCanvas === 'function') {
    const atlasTex = texManager.addCanvas(CREATURES_ATLAS_KEY, canvas);
    if (atlasTex) {
      for (const [frameName, rect] of Object.entries(layout.byName)) {
        if (!atlasTex.has(frameName)) {
          atlasTex.add(frameName, 0, rect.x, rect.y, rect.w, rect.h);
        }
      }
    }
  }

  return layout;
}
