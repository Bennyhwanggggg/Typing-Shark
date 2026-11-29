/**
 * ClamSprites — self-contained HiDPI (2x DPR) procedural Canvas2D textures &
 * hinged-opening animation curve for the Clam & Pearl Bonus Stage.
 *
 * Kept modular and independent of `AtlasBuilder.ts` so `BonusScene` registers
 * its own crisp textures on demand with zero risk of atlas crowding or sibling
 * PR conflicts.
 */

import type Phaser from 'phaser';

export const CLAM_TEXTURE_DPR = 2;

export const CLAM_TEXTURE_KEYS = Object.freeze({
  SAND_PAD: 'clam_sand_pad',
  CLOSED: 'clam_closed',
  LOWER_OPEN: 'clam_lower_open',
  UPPER_OPEN: 'clam_upper_open',
  PEARL_ORB: 'clam_pearl_orb',
  SPARKLE: 'clam_sparkle',
  BUBBLE: 'clam_bubble',
} as const);

export const ALL_CLAM_TEXTURE_KEYS: readonly string[] = Object.freeze(
  Object.values(CLAM_TEXTURE_KEYS),
);

export const CLAM_OPEN_ANIM_DURATION_SEC = 0.34;

export interface ClamOpenPose {
  progress: number;
  closedVisible: boolean;
  closedScaleY: number;
  closedOffsetY: number;
  openVisible: boolean;
  upperLidScaleY: number;
  pearlScale: number;
  done: boolean;
}

/**
 * Pure deterministic hinged bivalve-opening pose over `0..0.34s`:
 * - `0.00..0.38`: closed upper shell hinges upward toward rear umbo (`scaleY: 1.0 -> 0.14`)
 *   while revealing the mother-of-pearl lower basin underneath.
 * - `0.34..1.00`: open upper mother-of-pearl fan unfolds upward (`scaleY: 0.18 -> 1.05 -> 1.0`)
 *   and any hidden pearl springs out with a luminous `Back.easeOut` pop.
 */
export function evaluateClamOpenPose(
  elapsedSec: number,
  durationSec: number = CLAM_OPEN_ANIM_DURATION_SEC,
): ClamOpenPose {
  if (elapsedSec <= 0) {
    return {
      progress: 0,
      closedVisible: true,
      closedScaleY: 1,
      closedOffsetY: 0,
      openVisible: false,
      upperLidScaleY: 0.12,
      pearlScale: 0,
      done: false,
    };
  }

  if (elapsedSec >= durationSec) {
    return {
      progress: 1,
      closedVisible: false,
      closedScaleY: 0.12,
      closedOffsetY: -8,
      openVisible: true,
      upperLidScaleY: 1,
      pearlScale: 1,
      done: true,
    };
  }

  const p = Math.max(0, Math.min(1, elapsedSec / durationSec));
  if (p < 0.38) {
    const u = p / 0.38;
    const ease = u * u;
    return {
      progress: p,
      closedVisible: true,
      closedScaleY: 1 - 0.86 * ease,
      closedOffsetY: -8 * ease,
      openVisible: u > 0.25,
      upperLidScaleY: 0.16,
      pearlScale: Math.max(0, (u - 0.3) * 0.65),
      done: false,
    };
  }

  const u = (p - 0.38) / 0.62;
  const inv = 1 - u;
  const spring = 1 - inv * inv * inv + 0.08 * Math.sin(u * Math.PI);
  const pearlSpring = Math.min(1.16, spring * 1.08);
  const settledPearl = u > 0.82 ? 1 + (pearlSpring - 1) * ((1 - u) / 0.18) : pearlSpring;

  return {
    progress: p,
    closedVisible: false,
    closedScaleY: 0.12,
    closedOffsetY: -8,
    openVisible: true,
    upperLidScaleY: Math.max(0.16, spring),
    pearlScale: Math.max(0.25, settledPearl),
    done: false,
  };
}

function createHiDpiCanvas(
  logicalW: number,
  logicalH: number,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null } | null {
  if (typeof document === 'undefined') return null;
  const isJsdom =
    typeof window !== 'undefined' &&
    Boolean(window.navigator?.userAgent?.includes('jsdom'));
  if (isJsdom) return null;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(logicalW * CLAM_TEXTURE_DPR);
  canvas.height = Math.round(logicalH * CLAM_TEXTURE_DPR);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(CLAM_TEXTURE_DPR, CLAM_TEXTURE_DPR);
  }
  return { canvas, ctx };
}

function drawScallopedFanPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  hingeY: number,
  rx: number,
  ry: number,
  ribs: number,
  invertY: boolean,
): void {
  const dir = invertY ? -1 : 1;
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.34, hingeY);

  const steps = ribs * 8;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = Math.PI * (1 - t); // pi (left) -> 0 (right)
    const scallop = 1 + 0.055 * Math.sin(t * ribs * Math.PI * 2 - Math.PI / 2);
    const x = cx + Math.cos(angle) * rx * scallop;
    const y = hingeY + dir * Math.sin(angle) * ry * scallop;
    ctx.lineTo(x, y);
  }

  ctx.lineTo(cx + rx * 0.34, hingeY);
  ctx.quadraticCurveTo(cx, hingeY - dir * 4, cx - rx * 0.34, hingeY);
  ctx.closePath();
}

function paintSandPad(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2 + 2;

  const shadowGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.47);
  shadowGrad.addColorStop(0, 'rgba(15, 23, 42, 0.46)');
  shadowGrad.addColorStop(0.58, 'rgba(180, 130, 70, 0.24)');
  shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.46, h * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle sunlit sand rim & tiny shell pebbles
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.24)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, w * 0.36, h * 0.26, 0, 0.15, Math.PI - 0.15);
  ctx.stroke();

  const pebbles = [
    { dx: -26, dy: 5, r: 2.1, c: 'rgba(251, 191, 36, 0.45)' },
    { dx: 27, dy: 4, r: 1.8, c: 'rgba(226, 232, 240, 0.42)' },
    { dx: -16, dy: 10, r: 1.5, c: 'rgba(244, 114, 182, 0.38)' },
    { dx: 18, dy: 9, r: 1.6, c: 'rgba(125, 211, 252, 0.36)' },
  ];
  for (const p of pebbles) {
    ctx.fillStyle = p.c;
    ctx.beginPath();
    ctx.arc(cx + p.dx, cy + p.dy, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintClosedClam(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const hingeY = 12;
  const ribs = 9;

  // 1. Lower shell lip peeking beneath closed seam
  ctx.save();
  ctx.fillStyle = '#7c2d58';
  ctx.beginPath();
  ctx.ellipse(cx, h - 13, 31, 10.5, 0, 0, Math.PI);
  ctx.fill();
  ctx.restore();

  // 2. Sculpted upper ribbed bivalve dome
  drawScallopedFanPath(ctx, cx, hingeY, 34, 30, ribs, false);
  const shellGrad = ctx.createRadialGradient(cx - 5, hingeY + 6, 3, cx, hingeY + 18, 36);
  shellGrad.addColorStop(0, '#fde68a');
  shellGrad.addColorStop(0.34, '#f472b6');
  shellGrad.addColorStop(0.72, '#be185d');
  shellGrad.addColorStop(1, '#581c87');
  ctx.fillStyle = shellGrad;
  ctx.fill();

  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#fbcfe8';
  ctx.stroke();

  // 3. Radial calcium-carbonate flutes fanning from rear umbo
  for (let i = 1; i < ribs; i++) {
    const t = i / ribs;
    const angle = Math.PI * (1 - t);
    const x1 = cx + Math.cos(angle) * 6;
    const y1 = hingeY + Math.sin(angle) * 4;
    const x2 = cx + Math.cos(angle) * 32.5;
    const y2 = hingeY + Math.sin(angle) * 28.5;

    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.34)' : 'rgba(49, 16, 66, 0.38)';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // 4. Concentric growth arc + wavy interlocking front lip seam
  ctx.strokeStyle = 'rgba(254, 249, 195, 0.36)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(cx, hingeY + 2, 22, 18, 0, 0.18, Math.PI - 0.18);
  ctx.stroke();

  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  for (let s = 0; s <= 24; s++) {
    const u = s / 24;
    const angle = Math.PI * (1 - u);
    const wave = Math.sin(u * ribs * Math.PI * 2) * 1.4;
    const lx = cx + Math.cos(angle) * 33;
    const ly = hingeY + Math.sin(angle) * 28.5 + wave;
    if (s === 0) ctx.moveTo(lx, ly);
    else ctx.lineTo(lx, ly);
  }
  ctx.stroke();

  // 5. Umbo hinge crown highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.ellipse(cx, hingeY + 3, 9, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
}

function paintLowerOpenClam(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const hingeY = 10;
  const ribs = 9;

  // Outer scalloped lower shell rim
  drawScallopedFanPath(ctx, cx, hingeY, 35, 30, ribs, false);
  const rimGrad = ctx.createLinearGradient(cx, hingeY, cx, h);
  rimGrad.addColorStop(0, '#9d174d');
  rimGrad.addColorStop(0.65, '#be185d');
  rimGrad.addColorStop(1, '#f472b6');
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#fbcfe8';
  ctx.stroke();

  // Iridescent mother-of-pearl (nacre) concave interior basin
  drawScallopedFanPath(ctx, cx, hingeY + 2, 29.5, 24.5, ribs, false);
  const nacreGrad = ctx.createRadialGradient(cx - 4, hingeY + 13, 2, cx, hingeY + 15, 28);
  nacreGrad.addColorStop(0, '#ffffff');
  nacreGrad.addColorStop(0.38, '#fdf4ff');
  nacreGrad.addColorStop(0.72, '#bae6fd');
  nacreGrad.addColorStop(1, '#f5d0fe');
  ctx.fillStyle = nacreGrad;
  ctx.fill();

  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
  ctx.stroke();

  // Soft pearl cradle depression in center of nacre basin
  const cradleGrad = ctx.createRadialGradient(cx, hingeY + 15, 1, cx, hingeY + 15, 11);
  cradleGrad.addColorStop(0, 'rgba(148, 163, 184, 0.34)');
  cradleGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = cradleGrad;
  ctx.beginPath();
  ctx.ellipse(cx, hingeY + 15, 11, 7, 0, 0, Math.PI * 2);
  ctx.fill();
}

function paintUpperOpenClam(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const hingeY = h - 4;
  const ribs = 9;

  // Upright hinged upper shell fan (anchored near bottom `hingeY`)
  drawScallopedFanPath(ctx, cx, hingeY, 33, 35, ribs, true);
  const outerGrad = ctx.createLinearGradient(cx, 2, cx, hingeY);
  outerGrad.addColorStop(0, '#f9a8d4');
  outerGrad.addColorStop(0.3, '#db2777');
  outerGrad.addColorStop(1, '#831843');
  ctx.fillStyle = outerGrad;
  ctx.fill();
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = '#fce7f3';
  ctx.stroke();

  // Inner mother-of-pearl lining on upright shell lid
  drawScallopedFanPath(ctx, cx, hingeY - 1.5, 28, 29.5, ribs, true);
  const innerGrad = ctx.createRadialGradient(cx, hingeY - 14, 3, cx, hingeY - 16, 28);
  innerGrad.addColorStop(0, '#fefce8');
  innerGrad.addColorStop(0.45, '#f5d0fe');
  innerGrad.addColorStop(0.82, '#a5f3fc');
  innerGrad.addColorStop(1, '#fbcfe8');
  ctx.fillStyle = innerGrad;
  ctx.fill();

  // Delicate nacre rib shimmer lines
  for (let i = 1; i < ribs; i++) {
    const t = i / ribs;
    const angle = Math.PI * (1 - t);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * 5, hingeY - Math.sin(angle) * 4);
    ctx.lineTo(cx + Math.cos(angle) * 26, hingeY - Math.sin(angle) * 27);
    ctx.stroke();
  }
}

function paintPearlOrb(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;

  // Outer golden-cyan iridescent halo
  const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 15.5);
  halo.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
  halo.addColorStop(0.55, 'rgba(103, 232, 249, 0.48)');
  halo.addColorStop(1, 'rgba(103, 232, 249, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 15.5, 0, Math.PI * 2);
  ctx.fill();

  // 3D spherical lustrous pearl body
  const orb = ctx.createRadialGradient(cx - 3.2, cy - 3.5, 1.2, cx, cy, 9.8);
  orb.addColorStop(0, '#ffffff');
  orb.addColorStop(0.32, '#fef9c3');
  orb.addColorStop(0.68, '#f5d0fe');
  orb.addColorStop(0.9, '#67e8f9');
  orb.addColorStop(1, '#c084fc');
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(cx, cy, 9.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  // Crisp specular starlight highlights
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - 3.2, cy - 3.4, 2.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.arc(cx + 3.4, cy + 3.2, 1.2, 0, Math.PI * 2);
  ctx.fill();
}

function paintSparkle(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const outer = w * 0.46;
  const inner = w * 0.11;

  const grad = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, outer);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.45, '#fef08a');
  grad.addColorStop(1, 'rgba(126, 249, 255, 0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i * Math.PI) / 4;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function paintBubble(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = w * 0.4;

  const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 0.5, cx, cy, r);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  grad.addColorStop(0.5, 'rgba(186, 230, 253, 0.32)');
  grad.addColorStop(1, 'rgba(125, 211, 252, 0.68)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(240, 249, 255, 0.9)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
}

/**
 * Ensures all 7 HiDPI procedural clam & pearl textures are registered on `scene.textures`.
 * Safe no-op in headless `jsdom` tests where 2D canvas context is unavailable.
 */
export function ensureClamTextures(scene: Phaser.Scene): boolean {
  if (!scene.textures || typeof scene.textures.addCanvas !== 'function') {
    return false;
  }

  const specs: Array<{
    key: string;
    w: number;
    h: number;
    paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  }> = [
    { key: CLAM_TEXTURE_KEYS.SAND_PAD, w: 96, h: 42, paint: paintSandPad },
    { key: CLAM_TEXTURE_KEYS.CLOSED, w: 78, h: 50, paint: paintClosedClam },
    { key: CLAM_TEXTURE_KEYS.LOWER_OPEN, w: 78, h: 46, paint: paintLowerOpenClam },
    { key: CLAM_TEXTURE_KEYS.UPPER_OPEN, w: 76, h: 44, paint: paintUpperOpenClam },
    { key: CLAM_TEXTURE_KEYS.PEARL_ORB, w: 32, h: 32, paint: paintPearlOrb },
    { key: CLAM_TEXTURE_KEYS.SPARKLE, w: 24, h: 24, paint: paintSparkle },
    { key: CLAM_TEXTURE_KEYS.BUBBLE, w: 16, h: 16, paint: paintBubble },
  ];

  let registeredAll = true;
  for (const spec of specs) {
    if (scene.textures.exists?.(spec.key)) continue;
    const surface = createHiDpiCanvas(spec.w, spec.h);
    if (!surface || !surface.ctx) {
      registeredAll = false;
      continue;
    }
    spec.paint(surface.ctx, spec.w, spec.h);
    scene.textures.addCanvas(spec.key, surface.canvas);
    if (!scene.textures.exists?.(spec.key)) {
      registeredAll = false;
    }
  }

  return registeredAll;
}
