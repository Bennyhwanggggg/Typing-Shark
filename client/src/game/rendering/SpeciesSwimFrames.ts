/**
 * SpeciesSwimFrames — 6-frame procedural 2x HiDPI sprite-sheet pose renderers.
 *
 * Every creature is drawn HEAD-LEFT (`x ~ 3`), TAIL-RIGHT (`x ~ w - 3`) across
 * `ANIM_FRAME_COUNT = 6` distinct biomechanical phases (`frameIdx = 0..5`), with
 * all strokes, control points, and radial halos strictly inset inside
 * `[2.8, w - 2.8] x [2.8, h - 2.8]` so atlas cells have zero border/gutter bleed.
 */
import type { SpeciesAtlasSpec } from './AtlasBuilder';
import { ANIM_FRAME_COUNT, resolveLocomotionMode } from './LocomotionProfiles';

const TAU = Math.PI * 2;

function clampIn(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function makeBodyGradient(
  ctx: CanvasRenderingContext2D,
  h: number,
  spec: SpeciesAtlasSpec,
  horizonShift = 0,
): CanvasGradient {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, spec.dorsalColor);
  g.addColorStop(clampIn(0.54 + horizonShift, 0.36, 0.72), spec.flankColor);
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
  ventilation = 0,
): void {
  ctx.save();
  ctx.strokeStyle = `rgba(10, 22, 36, ${(0.5 + ventilation * 0.14).toFixed(2)})`;
  ctx.lineWidth = 1.15 + ventilation * 0.32;
  ctx.lineCap = 'round';
  const effSpacing = spacing * (1 + ventilation * 0.08);
  const bow = 1.2 + ventilation * 0.45;
  for (let i = 0; i < count; i++) {
    const gx = startX + i * effSpacing;
    const gh = halfH * (0.48 - i * 0.03);
    ctx.beginPath();
    ctx.moveTo(gx + 1.1, cy - gh);
    ctx.quadraticCurveTo(gx - bow, cy, gx + 1.1, cy + gh);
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
    const halo = ctx.createRadialGradient(ex, ey, r * 0.2, ex, ey, r * 2.1);
    halo.addColorStop(0, glowColor);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(ex, ey, r * 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(240, 249, 255, 0.88)';
  ctx.beginPath();
  ctx.arc(ex, ey, r * 1.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = irisColor;
  ctx.beginPath();
  ctx.arc(ex - r * 0.08, ey, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ex - r * 0.34, ey - r * 0.34, Math.max(0.85, r * 0.36), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPelagicSharkSwimFrame(
  ctx: CanvasRenderingContext2D,
  spec: SpeciesAtlasSpec,
  frameIdx: number,
): void {
  const { w, h } = spec;
  const cy = h * 0.5;
  const theta = (frameIdx / ANIM_FRAME_COUNT) * TAU;
  const lat = Math.sin(theta); // [-0.866..+0.866] lateral tail sweep (+ = near camera)
  const vel = Math.cos(theta); // [-1..+1] lateral velocity / gill ventilation
  const absLat = Math.abs(lat);
  const isBoss = spec.kind === 'boss';
  const isHammer = spec.kind === 'hammerhead';
  const isCarangiform = resolveLocomotionMode(spec.key, spec.kind) === 'carangiform';

  const noseX = isHammer ? w * 0.082 : w * 0.038;
  // Lateral sweep foreshortens caudal peduncle & tail horizontally in 2D side projection
  const peduncleX = w * (0.79 - absLat * (isCarangiform ? 0.048 : 0.036));
  const tailReachUpperX = clampIn(w * (0.974 - absLat * 0.112 + vel * 0.022), w * 0.82, w - 3.0);
  const tailReachLowerX = clampIn(w * (0.954 - absLat * 0.105 - vel * 0.018), w * 0.81, w - 3.2);
  const tailNotchX = peduncleX + (tailReachUpperX - peduncleX) * (0.45 + 0.1 * vel);
  const tailUpperY = clampIn(cy - h * (0.405 - absLat * 0.032) + lat * 1.25, 3.0, cy - 4);
  const tailLowerY = clampIn(cy + h * (0.345 - absLat * 0.028) + lat * 1.0, cy + 4, h - 3.0);
  const bodyH = h * (isBoss ? 0.3 : 0.28);

  // 1. Caudal fin with near-stroke specular highlight vs far-stroke countershade
  ctx.save();
  ctx.fillStyle = spec.finColor;
  ctx.globalAlpha = 0.95;
  ctx.beginPath();
  ctx.moveTo(peduncleX - 2, cy - bodyH * 0.24);
  ctx.bezierCurveTo(
    peduncleX + (tailReachUpperX - peduncleX) * 0.36,
    cy - h * 0.25,
    tailReachUpperX - w * 0.04,
    tailUpperY - 0.5,
    tailReachUpperX,
    tailUpperY,
  );
  ctx.bezierCurveTo(
    tailNotchX + w * 0.03,
    cy - h * 0.17,
    tailNotchX + w * 0.01,
    cy - h * 0.04,
    tailNotchX,
    cy + h * 0.02,
  );
  ctx.bezierCurveTo(
    tailNotchX + w * 0.02,
    cy + h * 0.14,
    tailReachLowerX - w * 0.02,
    tailLowerY - h * 0.05,
    tailReachLowerX,
    tailLowerY,
  );
  ctx.bezierCurveTo(
    peduncleX + (tailReachLowerX - peduncleX) * 0.45,
    cy + h * 0.28,
    peduncleX + w * 0.03,
    cy + h * 0.15,
    peduncleX - 2,
    cy + bodyH * 0.24,
  );
  ctx.closePath();
  ctx.fill();

  // Near/far lateral tail-lobe shading
  ctx.fillStyle = lat >= 0 ? `rgba(224,247,255,${(0.18 * absLat).toFixed(2)})` : `rgba(8,15,26,${(0.24 * absLat).toFixed(2)})`;
  ctx.fill();
  drawFinRays(ctx, peduncleX, cy - bodyH * 0.2, tailReachUpperX - 1.5, tailUpperY + 1.5, peduncleX, cy + bodyH * 0.2, 5);
  if (spec.blackTips) {
    ctx.fillStyle = spec.accentColor ?? '#0b1016';
    ctx.beginPath();
    ctx.arc(tailReachUpperX - w * 0.02, tailUpperY + h * 0.03, h * 0.055, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // 2. Primary falcate dorsal fin + second dorsal fin (trailing edge shimmers subtly)
  const dStart = w * 0.35;
  const dEnd = w * 0.53 + lat * 0.7;
  const dTipX = w * 0.48 + lat * 0.9;
  const dTipY = clampIn(cy - bodyH - h * (isHammer ? 0.175 : 0.155), 3.0, cy - 6);
  ctx.save();
  ctx.fillStyle = spec.finColor;
  ctx.globalAlpha = 0.95;
  ctx.beginPath();
  ctx.moveTo(dStart, cy - bodyH * 0.86);
  ctx.bezierCurveTo(w * 0.39, Math.max(3.4, cy - bodyH - h * 0.12), w * 0.44, dTipY, dTipX, dTipY);
  ctx.bezierCurveTo(w * 0.47, Math.max(3.8, cy - bodyH - h * 0.07), w * 0.49, cy - bodyH * 0.88, dEnd, cy - bodyH * 0.72);
  ctx.closePath();
  ctx.fill();
  drawFinRays(ctx, dStart + 2, cy - bodyH * 0.84, dTipX, dTipY + 1.2, dEnd - 2, cy - bodyH * 0.74, 4);

  if (spec.blackTips) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(dTipX - w * 0.048, dTipY + h * 0.09);
    ctx.lineTo(dTipX, dTipY);
    ctx.lineTo(dTipX + w * 0.006, dTipY + h * 0.09);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = spec.accentColor ?? '#0d131a';
    ctx.beginPath();
    ctx.moveTo(dTipX - w * 0.034, dTipY + h * 0.065);
    ctx.lineTo(dTipX, dTipY);
    ctx.lineTo(dTipX + w * 0.004, dTipY + h * 0.065);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = spec.finColor;
  ctx.beginPath();
  ctx.moveTo(peduncleX - w * 0.12, cy - bodyH * 0.44);
  ctx.quadraticCurveTo(peduncleX - w * 0.08 + lat * 1.1, cy - bodyH * 0.78, peduncleX - w * 0.05, cy - bodyH * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 3. Torpedo fuselage with lateral countershading horizon shift on carangiform swimmers
  const flankShift = isCarangiform ? lat * 0.065 : lat * 0.025;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(noseX, cy - h * 0.02);
  ctx.bezierCurveTo(w * 0.14, cy - bodyH * 0.92, w * 0.34, cy - bodyH * 1.08, w * 0.54, cy - bodyH * 0.82);
  ctx.bezierCurveTo(w * 0.66, cy - bodyH * 0.6, peduncleX - w * 0.05, cy - bodyH * 0.3, peduncleX + 2, cy - bodyH * 0.18);
  ctx.lineTo(peduncleX + 2, cy + bodyH * 0.18);
  ctx.bezierCurveTo(peduncleX - w * 0.06, cy + bodyH * 0.34, w * 0.62, cy + bodyH * 0.72, w * 0.46, cy + bodyH * 0.92);
  ctx.bezierCurveTo(w * 0.28, cy + bodyH * 1.04, w * 0.13, cy + bodyH * 0.8, noseX, cy - h * 0.02);
  ctx.closePath();
  ctx.fillStyle = makeBodyGradient(ctx, h, spec, flankShift);
  ctx.fill();
  ctx.clip();

  // Countershaded belly + lateral peduncle keel gleam
  const bellyLift = isCarangiform ? lat * 2.2 : lat * 0.9;
  ctx.fillStyle = spec.ventralColor;
  ctx.globalAlpha = 0.78;
  ctx.beginPath();
  ctx.moveTo(noseX, cy + h * 0.05);
  ctx.bezierCurveTo(w * 0.22, cy + bodyH * 0.22, w * 0.52, cy + bodyH * 0.28 + bellyLift, peduncleX + 2, cy + bodyH * 0.08 + bellyLift * 0.7);
  const bellyFloorY = Math.min(h - 3.6, cy + bodyH * 1.16);
  ctx.lineTo(peduncleX + 2, bellyFloorY);
  ctx.lineTo(noseX, bellyFloorY);
  ctx.closePath();
  ctx.fill();

  // Caudal peduncle lateral keel highlight / shadow
  ctx.globalAlpha = 0.34 + 0.22 * absLat;
  ctx.strokeStyle = lat >= 0 ? '#e0f7ff' : '#0f172a';
  ctx.lineWidth = Math.max(1.3, h * 0.026);
  ctx.beginPath();
  ctx.moveTo(w * 0.64, cy + lat * 1.2);
  ctx.lineTo(peduncleX + 1, cy + lat * 0.6);
  ctx.stroke();

  if (spec.stripes) {
    // Posterior vertical tiger bars compress/expand horizontally with lateral S-curvature!
    ctx.globalAlpha = 0.48;
    ctx.strokeStyle = spec.accentColor ?? '#281d0c';
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const posteriorWeight = Math.pow(i / 6, 1.35);
      const waveShift = lat * posteriorWeight * (w * 0.022) + vel * posteriorWeight * 1.4;
      const sx = w * (0.275 + i * 0.066) + waveShift;
      ctx.lineWidth = Math.max(2.0, w * 0.023 * (1 - 0.16 * lat * posteriorWeight));
      ctx.beginPath();
      ctx.moveTo(sx, cy - bodyH * 0.95);
      ctx.bezierCurveTo(sx + 3 + lat * 2, cy - bodyH * 0.3, sx - 3 - lat * 1.6, cy + bodyH * 0.15, sx + 1.5, cy + bodyH * 0.48);
      ctx.stroke();
    }
  }

  if (isBoss) {
    ctx.globalAlpha = 0.56;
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

  ctx.globalAlpha = 0.42;
  ctx.strokeStyle = '#e0f7ff';
  ctx.lineWidth = Math.max(1.2, h * 0.032);
  ctx.beginPath();
  ctx.moveTo(noseX + 4, cy - h * 0.04);
  ctx.bezierCurveTo(w * 0.18, cy - bodyH * 0.88, w * 0.38, cy - bodyH * 1.0, w * 0.68, cy - bodyH * 0.45);
  ctx.stroke();
  ctx.restore();

  // 4. Swept pectoral fin with ±2.4px hydrofoil pitch trim (strictly inside [3.0, h - 3.0])
  const pecTrim = Math.sin(theta - 0.55);
  const pecTipX = w * (0.458 + pecTrim * 0.014);
  const pecTipY = clampIn(cy + bodyH + h * (0.125 + pecTrim * 0.022), cy + bodyH * 0.6, h - 3.2);
  const pecCtrl2Y = clampIn(pecTipY + 1.1, cy + bodyH * 0.6, h - 3.0);
  ctx.save();
  ctx.fillStyle = spec.finColor;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(w * 0.28, cy + bodyH * 0.42);
  ctx.bezierCurveTo(w * 0.33, Math.min(cy + bodyH + h * 0.1, h - 4.4), w * 0.41, pecCtrl2Y, pecTipX, pecTipY);
  ctx.bezierCurveTo(pecTipX - w * 0.03, cy + bodyH * 0.9, w * 0.39, cy + bodyH * 0.64, w * 0.37, cy + bodyH * 0.48);
  ctx.closePath();
  ctx.fill();
  drawFinRays(ctx, w * 0.29, cy + bodyH * 0.45, pecTipX - 1, Math.max(cy + bodyH * 0.5, pecTipY - 0.8), w * 0.36, cy + bodyH * 0.48, 4);
  ctx.restore();

  // 5. Ventilating gill slits, respiratory jaw gape, hammerhead cephalofoil yaw, & eye
  drawGillSlits(ctx, w * 0.22, cy + h * 0.02, bodyH * 0.72, 5, Math.max(2.1, w * 0.022), vel * 0.85);

  const mouthStart = noseX + w * 0.035;
  const mouthEnd = w * 0.175;
  const mouthY = cy + bodyH * 0.34;
  const jawGape = (isBoss ? 2.6 : 1.1) * (0.5 + 0.5 * vel);
  ctx.save();
  ctx.fillStyle = '#1b0f16';
  ctx.beginPath();
  ctx.moveTo(mouthStart, mouthY - h * 0.03);
  ctx.quadraticCurveTo((mouthStart + mouthEnd) * 0.5, mouthY + h * 0.09 + jawGape, mouthEnd, mouthY + h * 0.02);
  ctx.quadraticCurveTo((mouthStart + mouthEnd) * 0.5, mouthY + h * 0.01 - jawGape * 0.25, mouthStart, mouthY - h * 0.03);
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
      ctx.lineTo(tx + tw * 0.5, mouthY + Math.max(2.2, h * 0.062) + jawGape * 0.45);
      ctx.lineTo(tx + tw, mouthY);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  if (isHammer) {
    // Cephalofoil hydrofoil yaw perspective: advancing eye-stalk lobe shifts forward & catches light!
    const yawShiftX = lat * (w * 0.012);
    const lobeAsymH = lat * (h * 0.035);
    const topY = clampIn(cy - h * 0.41 + lobeAsymH * 0.5, 3.2, cy - 8);
    const botY = clampIn(cy + h * 0.41 + lobeAsymH * 0.5, cy + 8, h - 3.2);
    const barX = clampIn(w * 0.032 - Math.abs(yawShiftX) * 0.3, 3.0, w * 0.08);
    const barW = w * 0.088 + vel * 0.8;
    ctx.save();
    const cephGrad = ctx.createLinearGradient(0, topY, 0, botY);
    cephGrad.addColorStop(0, lat >= 0 ? '#9bb2c5' : spec.dorsalColor);
    cephGrad.addColorStop(0.5, spec.flankColor);
    cephGrad.addColorStop(1, lat < 0 ? '#9bb2c5' : spec.dorsalColor);
    ctx.fillStyle = cephGrad;
    ctx.strokeStyle = spec.dorsalColor;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(barX, topY, barW, botY - topY, 4);
    ctx.fill();
    ctx.stroke();
    drawCatchlightEye(ctx, barX + barW * 0.3 + yawShiftX * 0.6, topY + h * 0.068, Math.max(1.8, h * 0.052), spec.eyeColor);
    drawCatchlightEye(ctx, barX + barW * 0.3 - yawShiftX * 0.6, botY - h * 0.068, Math.max(1.8, h * 0.052), spec.eyeColor);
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

function drawBarracudaSwimFrame(
  ctx: CanvasRenderingContext2D,
  spec: SpeciesAtlasSpec,
  frameIdx: number,
): void {
  const { w, h } = spec;
  const cy = h * 0.52;
  const bodyH = h * 0.3;
  const theta = (frameIdx / ANIM_FRAME_COUNT) * TAU;
  const lat = Math.sin(theta);
  const vel = Math.cos(theta);
  const absLat = Math.abs(lat);
  const finFlare = 0.5 + 0.5 * Math.sin(theta + 0.45);

  // Rapid forked homocercal tail snap with lateral foreshortening
  const tailBaseX = w * (0.82 - absLat * 0.038);
  const tailTipX = clampIn(w * (0.974 - absLat * 0.105 + vel * 0.022), w * 0.83, w - 3.0);
  const notchX = tailBaseX + (tailTipX - tailBaseX) * (0.46 + 0.1 * vel);
  const upperTipY = clampIn(cy - h * (0.415 - absLat * 0.038) + lat * 1.0, 3.0, cy - 4);
  const lowerTipY = clampIn(cy + h * (0.405 - absLat * 0.038) + lat * 1.0, cy + 4, h - 3.0);

  ctx.save();
  ctx.fillStyle = spec.finColor;
  ctx.beginPath();
  ctx.moveTo(tailBaseX, cy - bodyH * 0.35);
  ctx.lineTo(tailTipX, upperTipY);
  ctx.lineTo(notchX, cy + lat * 0.5);
  ctx.lineTo(tailTipX, lowerTipY);
  ctx.lineTo(tailBaseX, cy + bodyH * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = lat >= 0 ? `rgba(224,242,254,${(0.22 * absLat).toFixed(2)})` : `rgba(15,23,42,${(0.24 * absLat).toFixed(2)})`;
  ctx.fill();
  drawFinRays(ctx, tailBaseX + 1, cy - bodyH * 0.25, tailTipX - 1.5, upperTipY + 1.5, tailBaseX + 1, cy + bodyH * 0.25, 4);
  ctx.restore();

  // Twin separated dorsal fins + ventral pelvic stabilizer flaring on sprint strokes
  const flareLift = finFlare * 2.4;
  for (const [x0, x1] of [
    [0.42, 0.51],
    [0.64, 0.74],
  ]) {
    ctx.fillStyle = spec.finColor;
    ctx.beginPath();
    ctx.moveTo(w * x0, cy - bodyH * 0.85);
    ctx.quadraticCurveTo(
      w * ((x0 + x1) * 0.5 + 0.02) + lat * 0.8,
      clampIn(cy - h * 0.42 - flareLift, 3.0, cy - bodyH),
      w * x1,
      cy - bodyH * 0.75,
    );
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = spec.finColor;
  ctx.globalAlpha = 0.86;
  ctx.beginPath();
  ctx.moveTo(w * 0.45, cy + bodyH * 0.78);
  ctx.quadraticCurveTo(w * 0.5 + vel * 1.2, clampIn(cy + bodyH + 3.2 + flareLift * 0.8, cy + 4, h - 3.0), w * 0.54, cy + bodyH * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Arrow-straight silver torpedo fuselage (zero cetacean vertical arch)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(w * 0.022, cy + h * 0.03);
  ctx.bezierCurveTo(w * 0.12, cy - bodyH * 0.9, w * 0.35, cy - bodyH, tailBaseX + 2, cy - bodyH * 0.32);
  ctx.lineTo(tailBaseX + 2, cy + bodyH * 0.32);
  ctx.bezierCurveTo(w * 0.45, cy + bodyH, w * 0.14, cy + bodyH * 0.95, w * 0.022, cy + h * 0.03);
  ctx.closePath();
  ctx.fillStyle = makeBodyGradient(ctx, h, spec, lat * 0.035);
  ctx.fill();
  ctx.clip();

  // Chevron ambush bars + travelling silver lateral-line flash
  ctx.strokeStyle = spec.accentColor ?? '#1d3549';
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 2.0;
  for (let i = 0; i < 9; i++) {
    const pw = Math.pow(i / 8, 1.5);
    const bx = w * (0.26 + i * 0.056) + lat * pw * 2.2;
    ctx.beginPath();
    ctx.moveTo(bx + 3, cy - bodyH);
    ctx.lineTo(bx - 2, cy);
    ctx.lineTo(bx + 3, cy + bodyH * 0.45);
    ctx.stroke();
  }

  const glintX = w * (0.18 + ((frameIdx / ANIM_FRAME_COUNT + 0.15) % 1) * 0.56);
  const glintGrad = ctx.createLinearGradient(glintX - 18, cy, glintX + 18, cy);
  glintGrad.addColorStop(0, 'rgba(255,255,255,0)');
  glintGrad.addColorStop(0.5, 'rgba(240,249,255,0.55)');
  glintGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = glintGrad;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(w * 0.16, cy - 0.8);
  ctx.lineTo(tailBaseX, cy - 0.4);
  ctx.stroke();
  ctx.restore();

  drawGillSlits(ctx, w * 0.2, cy, bodyH * 0.7, 4, 2.2, vel * 0.7);

  // Fang-lined jutting underbite parting slightly on power strokes
  const jawDrop = 1.4 * Math.max(0, vel);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(w * 0.025, cy + h * 0.04 + jawDrop * 0.5);
  ctx.lineTo(w * 0.16, cy + bodyH * 0.35 + jawDrop);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 5; i++) {
    const tx = w * (0.042 + i * 0.022);
    ctx.beginPath();
    ctx.moveTo(tx, cy + h * 0.05);
    ctx.lineTo(tx + 1.3, cy + h * 0.15 + jawDrop * 0.35);
    ctx.lineTo(tx + 2.6, cy + h * 0.06);
    ctx.fill();
  }

  drawCatchlightEye(ctx, w * 0.13, cy - bodyH * 0.18, 2.3, '#0f172a', spec.eyeColor);
}

function drawPiranhaSwimFrame(
  ctx: CanvasRenderingContext2D,
  spec: SpeciesAtlasSpec,
  frameIdx: number,
): void {
  const { w, h } = spec;
  const cy = h * 0.5;
  const theta = (frameIdx / ANIM_FRAME_COUNT) * TAU;
  const lat = Math.sin(theta);
  const vel = Math.cos(theta);
  const absLat = Math.abs(lat);

  // High-Hz fluttering forked caudal fin
  const tailTipX = clampIn(w * (0.958 - absLat * 0.112 + vel * 0.025), w * 0.81, w - 3.0);
  const notchX = w * (0.865 - absLat * 0.06);
  const tailSpanY = h * (0.36 - absLat * 0.055);
  ctx.fillStyle = spec.finColor;
  ctx.beginPath();
  ctx.moveTo(w * 0.75, cy - 3);
  ctx.lineTo(tailTipX, clampIn(cy - tailSpanY + lat * 0.8, 3.0, cy - 3));
  ctx.lineTo(notchX, cy + lat * 0.4);
  ctx.lineTo(tailTipX, clampIn(cy + tailSpanY + lat * 0.8, cy + 3, h - 3.0));
  ctx.lineTo(w * 0.75, cy + 3);
  ctx.closePath();
  ctx.fill();

  // Dorsal & anal fins
  ctx.beginPath();
  ctx.moveTo(w * 0.44, cy - h * 0.34);
  ctx.quadraticCurveTo(w * 0.58 + lat * 0.7, clampIn(cy - h * 0.44, 3.0, cy - 6), w * 0.68, cy - h * 0.26);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w * 0.5, cy + h * 0.32);
  ctx.quadraticCurveTo(w * 0.62 - lat * 0.6, clampIn(cy + h * 0.43, cy + 6, h - 3.0), w * 0.72, cy + h * 0.2);
  ctx.closePath();
  ctx.fill();

  // Rigid deep rhomboid discoid body with crimson belly
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, spec.dorsalColor);
  g.addColorStop(0.48, spec.flankColor);
  g.addColorStop(1, spec.ventralColor);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(w * 0.065, cy + 1);
  ctx.bezierCurveTo(w * 0.15, cy - h * 0.42, w * 0.52, cy - h * 0.45, w * 0.79, cy - 2.5);
  ctx.lineTo(w * 0.79, cy + 2.5);
  ctx.bezierCurveTo(w * 0.52, cy + h * 0.45, w * 0.14, cy + h * 0.45, w * 0.058, cy + 2);
  ctx.closePath();
  ctx.fill();

  // Shimmering gold metallic flank speckles
  for (let i = 0; i < 6; i++) {
    const twinkle = 0.32 + 0.35 * (0.5 + 0.5 * Math.sin(theta + i * 1.1));
    ctx.fillStyle = `rgba(253, 224, 71, ${twinkle.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(w * (0.32 + i * 0.068), cy - 1 + ((i % 2) * 3 - 1.5), 0.95, 0, TAU);
    ctx.fill();
  }

  // Labriform translucent pectoral fin sculling (rows forward -> down -> back across frames 0..5!)
  const pecBaseX = w * 0.34;
  const pecBaseY = cy + h * 0.12;
  const pecReachX = clampIn(pecBaseX + w * (0.13 + 0.09 * vel), w * 0.28, w * 0.58);
  const pecReachY = clampIn(pecBaseY + h * (0.14 + 0.09 * lat), cy + 1, h - 3.2);
  ctx.save();
  ctx.fillStyle = 'rgba(254, 202, 202, 0.52)';
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.62)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(pecBaseX, pecBaseY - 1.5);
  ctx.quadraticCurveTo((pecBaseX + pecReachX) * 0.5 + 1.5, pecReachY - 2.5, pecReachX, pecReachY);
  ctx.quadraticCurveTo(pecBaseX + 2, pecReachY + 1.0, pecBaseX, pecBaseY + 1.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Bulldog underbite with sharp white teeth
  const chomp = 0.8 * (0.5 + 0.5 * vel);
  ctx.fillStyle = '#ffffff';
  for (let t = 0; t < 3; t++) {
    const tx = w * (0.075 + t * 0.055);
    ctx.beginPath();
    ctx.moveTo(tx, cy + 3.2 + chomp * 0.4);
    ctx.lineTo(tx + 1.2, cy + 0.3);
    ctx.lineTo(tx + 2.4, cy + 3.2 + chomp * 0.4);
    ctx.closePath();
    ctx.fill();
  }
  drawCatchlightEye(ctx, w * 0.22, cy - h * 0.14, 2.2, '#991b1b', spec.eyeColor);
}

/**
 * 6-pose medusa vortex-ring bell-jet cycle:
 *   0: relaxed neutral | 1: curling rim | 2: tight prolate systole jet squeeze
 *   3: early rebound + tentacle base crest | 4: wide diastole umbrella | 5: recovery
 */
const MEDUSA_BELL_POSES: ReadonlyArray<{
  bellRightFrac: number;
  bellHalfHFrac: number;
  rimCurl: number;
  tentacleAmp: number;
  wavePhase: number;
  arcEnergy: number;
}> = [
  { bellRightFrac: 0.44, bellHalfHFrac: 0.36, rimCurl: 0.02, tentacleAmp: 3.1, wavePhase: 0.0, arcEnergy: 0.35 },
  { bellRightFrac: 0.47, bellHalfHFrac: 0.32, rimCurl: 0.05, tentacleAmp: 2.1, wavePhase: 0.9, arcEnergy: 0.75 },
  { bellRightFrac: 0.51, bellHalfHFrac: 0.275, rimCurl: 0.075, tentacleAmp: 1.1, wavePhase: 1.9, arcEnergy: 1.0 },
  { bellRightFrac: 0.45, bellHalfHFrac: 0.34, rimCurl: 0.03, tentacleAmp: 3.6, wavePhase: 3.0, arcEnergy: 0.6 },
  { bellRightFrac: 0.395, bellHalfHFrac: 0.405, rimCurl: -0.02, tentacleAmp: 4.3, wavePhase: 4.2, arcEnergy: 0.3 },
  { bellRightFrac: 0.42, bellHalfHFrac: 0.385, rimCurl: 0.0, tentacleAmp: 3.5, wavePhase: 5.2, arcEnergy: 0.45 },
];

function drawJellyfishSwimFrame(
  ctx: CanvasRenderingContext2D,
  spec: SpeciesAtlasSpec,
  frameIdx: number,
): void {
  const { w, h } = spec;
  const cy = h * 0.5;
  const pose = MEDUSA_BELL_POSES[frameIdx % MEDUSA_BELL_POSES.length];
  const bellLeftX = Math.max(3.4, w * 0.06);
  const bellRightX = clampIn(w * pose.bellRightFrac, w * 0.34, w * 0.54);
  const bellHalfH = Math.min(h * 0.5 - 3.6, h * pose.bellHalfHFrac);
  const isElectric = spec.key === 'electric_jellyfish';

  ctx.save();
  // Trailing tentacles + frilled oral arms with phase-lagged S-wave propagation
  for (let i = 0; i < 6; i++) {
    const norm = (i - 2.5) / 2.5;
    const baseTy = clampIn(cy + norm * (bellHalfH * 0.78), 4.5, h - 4.5);
    const tipSpread = norm * (h * (pose.bellHalfHFrac * 0.88));
    const tipY = clampIn(cy + tipSpread + Math.sin(pose.wavePhase - 2.1 + i * 0.5) * 1.8, 4.0, h - 4.0);
    const c1Y = clampIn(
      baseTy + Math.sin(pose.wavePhase + i * 0.65) * pose.tentacleAmp,
      3.8,
      h - 3.8,
    );
    const c2Y = clampIn(
      cy + tipSpread * 0.85 + Math.sin(pose.wavePhase - 1.35 + i * 0.65) * pose.tentacleAmp * 1.1,
      3.8,
      h - 3.8,
    );
    ctx.strokeStyle = i % 2 === 0 ? spec.ventralColor : spec.finColor;
    ctx.globalAlpha = i === 2 || i === 3 ? 0.88 : 0.74;
    ctx.lineWidth = i === 2 || i === 3 ? 2.0 : 1.35;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bellRightX - w * 0.06, baseTy);
    ctx.bezierCurveTo(
      bellRightX + (w - 4 - bellRightX) * 0.33,
      c1Y,
      bellRightX + (w - 4 - bellRightX) * 0.68,
      c2Y,
      w - 3.8,
      tipY,
    );
    ctx.stroke();
  }

  // Translucent bioluminescent umbrella bell (prolate on systole -> wide oblate on diastole)
  const gradR = Math.max(8, Math.min(bellHalfH * 1.15, h * 0.45));
  const bellGrad = ctx.createRadialGradient(
    bellLeftX + (bellRightX - bellLeftX) * 0.36,
    cy - 2,
    1.8,
    bellLeftX + (bellRightX - bellLeftX) * 0.48,
    cy,
    gradR,
  );
  bellGrad.addColorStop(0, spec.accentColor ?? '#ffffff');
  bellGrad.addColorStop(0.46, spec.flankColor);
  bellGrad.addColorStop(1, spec.dorsalColor);
  ctx.globalAlpha = 0.9 + pose.arcEnergy * 0.08;
  ctx.fillStyle = bellGrad;
  ctx.beginPath();
  ctx.moveTo(bellRightX, cy - bellHalfH);
  ctx.bezierCurveTo(
    bellLeftX,
    clampIn(cy - bellHalfH * 1.08, 3.2, cy - 4),
    bellLeftX,
    clampIn(cy + bellHalfH * 1.08, cy + 4, h - 3.2),
    bellRightX,
    cy + bellHalfH,
  );
  const curlX = bellRightX - w * (0.055 + pose.rimCurl);
  for (let s = 3; s >= -3; s--) {
    const sy = cy + (s / 3.5) * (bellHalfH * 0.94);
    const nextSy = clampIn(sy - bellHalfH * 0.13, cy - bellHalfH, cy + bellHalfH);
    ctx.quadraticCurveTo(curlX, sy, bellRightX, nextSy);
  }
  ctx.closePath();
  ctx.fill();

  // Glowing radial canals + crackling bio-electric rim arcs on electric_jellyfish
  ctx.strokeStyle = `rgba(255,255,255,${(0.48 + 0.34 * pose.arcEnergy).toFixed(2)})`;
  ctx.lineWidth = 1.1 + pose.arcEnergy * 0.4;
  for (const dy of [-0.42, 0, 0.42]) {
    ctx.beginPath();
    ctx.moveTo(bellLeftX + w * 0.05, cy + bellHalfH * dy * 0.35);
    ctx.quadraticCurveTo(
      (bellLeftX + bellRightX) * 0.52,
      cy + bellHalfH * dy * 0.85,
      bellRightX - w * 0.04,
      cy + bellHalfH * dy * 0.92,
    );
    ctx.stroke();
  }

  if (isElectric) {
    ctx.strokeStyle = '#a5f3fc';
    ctx.globalAlpha = 0.55 + 0.4 * pose.arcEnergy;
    ctx.lineWidth = 1.15;
    for (let a = 0; a < 3; a++) {
      const ay = cy + (a - 1) * bellHalfH * 0.52;
      const jag = ((frameIdx + a) % 2 === 0 ? 1 : -1) * (1.6 + pose.arcEnergy * 1.8);
      ctx.beginPath();
      ctx.moveTo(bellRightX - 2, clampIn(ay - 3, 4, h - 4));
      ctx.lineTo(clampIn(bellRightX + 2.5, 5, w - 5), clampIn(ay + jag, 4, h - 4));
      ctx.lineTo(bellRightX - 1, clampIn(ay + 3, 4, h - 4));
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawAnglerfishSwimFrame(
  ctx: CanvasRenderingContext2D,
  spec: SpeciesAtlasSpec,
  frameIdx: number,
): void {
  const { w, h } = spec;
  const cy = h * 0.56;
  const theta = (frameIdx / ANIM_FRAME_COUNT) * TAU;
  const lat = Math.sin(theta);
  const vel = Math.cos(theta);
  const absLat = Math.abs(lat);

  // Ragged translucent abyssal caudal & dorsal fin rays sculling/fanning
  const tailReachX = clampIn(w * (0.96 - absLat * 0.045 + vel * 0.012), w * 0.86, w - 3.2);
  const tailSpanY = 13.5 - absLat * 2.2 + vel * 1.4;
  ctx.fillStyle = spec.finColor;
  ctx.beginPath();
  ctx.moveTo(w * 0.76, cy - 6);
  ctx.lineTo(tailReachX, clampIn(cy - tailSpanY + lat * 1.2, 3.2, cy - 4));
  ctx.lineTo(tailReachX - w * 0.045, cy + lat * 0.8);
  ctx.lineTo(tailReachX, clampIn(cy + tailSpanY + lat * 1.2, cy + 4, h - 3.2));
  ctx.lineTo(w * 0.76, cy + 6);
  ctx.closePath();
  ctx.fill();
  drawFinRays(ctx, w * 0.77, cy - 5, tailReachX - 1, cy - tailSpanY + 1.5, w * 0.77, cy + 5, 5, 'rgba(126,249,255,0.38)');

  // Soft abyssal dorsal fin rays
  ctx.save();
  ctx.fillStyle = spec.finColor;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(w * 0.54, cy - h * 0.28);
  ctx.quadraticCurveTo(w * 0.64 + lat * 1.8, clampIn(cy - h * 0.42 - vel * 1.4, 3.2, cy - 10), w * 0.72, cy - h * 0.16);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Cohesive globular bathypelagic body (never humped vertically!)
  ctx.beginPath();
  ctx.moveTo(w * 0.15, cy - h * 0.18);
  ctx.bezierCurveTo(w * 0.29, cy - h * 0.4, w * 0.62, cy - h * 0.35, w * 0.8, cy - 5);
  ctx.lineTo(w * 0.8, cy + 5);
  ctx.bezierCurveTo(w * 0.62, cy + h * 0.35, w * 0.23, cy + h * 0.38, w * 0.12, cy + h * 0.14);
  ctx.closePath();
  ctx.fillStyle = makeBodyGradient(ctx, h, spec, lat * 0.03);
  ctx.fill();

  // Rounded lobe-like pectoral fin rowing on mid-flank (lophiiform sculling!)
  const pecRootX = w * 0.46;
  const pecRootY = cy + h * 0.08;
  const pecSweepX = clampIn(pecRootX + w * (0.1 + 0.045 * vel), w * 0.48, w * 0.68);
  const pecSweepY = clampIn(pecRootY + h * (0.09 + 0.055 * lat), cy - 4, h - 4.0);
  ctx.save();
  ctx.fillStyle = 'rgba(76, 42, 118, 0.78)';
  ctx.strokeStyle = 'rgba(126, 249, 255, 0.46)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(pecRootX, pecRootY - 4);
  ctx.bezierCurveTo(pecSweepX, pecSweepY - 7, pecSweepX + 3, pecSweepY + 6, pecRootX, pecRootY + 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Cavernous upturned jaw with slow respiratory gape & needle fangs
  const gape = 1.6 * (0.5 + 0.5 * Math.sin(theta - 0.6));
  ctx.fillStyle = '#090414';
  ctx.beginPath();
  ctx.moveTo(w * 0.135, cy - h * 0.08 - gape * 0.3);
  ctx.quadraticCurveTo(w * 0.25, cy + h * 0.06, w * 0.35, cy + h * 0.04);
  ctx.quadraticCurveTo(w * 0.23, cy + h * 0.21 + gape, w * 0.12, cy + h * 0.12 + gape * 0.8);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(224, 242, 254, 0.92)';
  ctx.lineWidth = 1.15;
  for (let t = 0; t < 6; t++) {
    const tx = w * (0.14 + t * 0.032);
    ctx.beginPath();
    ctx.moveTo(tx, cy + h * 0.12 - t * 0.4 + gape * 0.65);
    ctx.lineTo(tx + 1, cy - h * 0.02 + gape * 0.15);
    ctx.stroke();
  }

  // Swaying arched illicium stalk + pulsing bioluminescent esca lantern lure (strictly inset!)
  const lurePulse = 0.5 + 0.5 * Math.cos(theta + 0.5);
  const lureHaloR = Math.min(13.2, Math.max(9.2, h * (0.148 + lurePulse * 0.022)));
  const safeMin = lureHaloR + 3.0;
  const lureX = clampIn(w * 0.125 + lat * 2.2, safeMin, w * 0.28);
  const lureY = clampIn(h * 0.235 + vel * 2.0, safeMin, cy - 8);
  ctx.strokeStyle = '#67e8f9';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.35, cy - h * 0.27);
  ctx.bezierCurveTo(
    w * 0.26,
    clampIn(h * 0.075 + vel * 1.2, 4.0, h * 0.3),
    lureX + 4,
    clampIn(h * 0.09 + vel * 1.5, 4.2, h * 0.32),
    lureX,
    lureY,
  );
  ctx.stroke();

  const lureHalo = ctx.createRadialGradient(lureX, lureY, 1, lureX, lureY, lureHaloR);
  lureHalo.addColorStop(0, '#ffffff');
  lureHalo.addColorStop(0.35, '#7ef9ff');
  lureHalo.addColorStop(0.7, `rgba(74, 222, 128, ${(0.38 + 0.2 * lurePulse).toFixed(2)})`);
  lureHalo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lureHalo;
  ctx.beginPath();
  ctx.arc(lureX, lureY, lureHaloR, 0, TAU);
  ctx.fill();

  drawCatchlightEye(ctx, w * 0.26, cy - h * 0.14, Math.max(2.5, h * 0.045), '#082f49', spec.accentColor);
}

function drawSwordfishSwimFrame(ctx: CanvasRenderingContext2D, spec: SpeciesAtlasSpec, frameIdx: number): void {
  const { w, h } = spec;
  const cy = h * 0.54;
  const snoutX = w * 0.27;
  const bodyH = h * 0.28;
  const theta = (frameIdx / ANIM_FRAME_COUNT) * TAU;
  const lat = Math.sin(theta);
  const vel = Math.cos(theta);
  const absLat = Math.abs(lat);

  const billGrad = ctx.createLinearGradient(3, cy, snoutX, cy);
  billGrad.addColorStop(0, '#f1f5f9');
  billGrad.addColorStop(1, spec.dorsalColor);
  ctx.fillStyle = billGrad;
  ctx.beginPath();
  ctx.moveTo(3.2, cy - 0.8);
  ctx.lineTo(snoutX + 3, cy - 2.6);
  ctx.lineTo(snoutX + 3, cy + 1.6);
  ctx.closePath();
  ctx.fill();

  const tailTipX = clampIn(w * (0.972 - absLat * 0.065 + vel * 0.014), w * 0.87, w - 3.2);
  ctx.fillStyle = spec.finColor;
  ctx.beginPath();
  ctx.moveTo(w * 0.82, cy - 2.5);
  ctx.quadraticCurveTo(w * 0.89, cy - h * 0.33, tailTipX, clampIn(cy - h * (0.43 - absLat * 0.03), 3.2, cy - 4));
  ctx.quadraticCurveTo(tailTipX - w * 0.075, cy + lat * 0.7, tailTipX, clampIn(cy + h * (0.41 - absLat * 0.03), cy + 4, h - 3.2));
  ctx.quadraticCurveTo(w * 0.89, cy + h * 0.3, w * 0.82, cy + 2.5);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(w * 0.35, cy - bodyH * 0.82);
  ctx.bezierCurveTo(w * 0.38, clampIn(cy - h * 0.45, 3.2, cy), w * 0.45, clampIn(cy - h * 0.46, 3.2, cy), w * 0.48 + lat * 0.8, clampIn(cy - h * 0.45, 3.2, cy));
  ctx.quadraticCurveTo(w * 0.45, cy - bodyH * 0.9, w * 0.52, cy - bodyH * 0.72);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(snoutX, cy - 1);
  ctx.bezierCurveTo(w * 0.36, cy - bodyH * 1.1, w * 0.56, cy - bodyH * 0.95, w * 0.84, cy - 2.2);
  ctx.lineTo(w * 0.84, cy + 2.2);
  ctx.bezierCurveTo(w * 0.56, cy + bodyH * 0.95, w * 0.36, cy + bodyH, snoutX, cy + 1.5);
  ctx.closePath();
  ctx.fillStyle = makeBodyGradient(ctx, h, spec, lat * 0.03);
  ctx.fill();

  drawGillSlits(ctx, w * 0.36, cy, bodyH * 0.65, 3, 2.2, vel * 0.7);
  drawCatchlightEye(ctx, w * 0.315, cy - bodyH * 0.16, 2.5, spec.eyeColor);
}

function drawMorayEelSwimFrame(ctx: CanvasRenderingContext2D, spec: SpeciesAtlasSpec, frameIdx: number): void {
  const { w, h } = spec;
  const cy = h * 0.5;
  const rHead = h * 0.21;
  const theta = (frameIdx / ANIM_FRAME_COUNT) * TAU;
  const lat = Math.sin(theta);
  const vel = Math.cos(theta);
  const tailX = clampIn(w * (0.968 - Math.abs(lat) * 0.03), w * 0.9, w - 3.2);

  ctx.save();
  ctx.fillStyle = spec.finColor;
  ctx.globalAlpha = 0.74;
  ctx.beginPath();
  ctx.moveTo(w * 0.16, cy - rHead * 0.9);
  ctx.bezierCurveTo(w * 0.42, cy - h * (0.36 + lat * 0.04), w * 0.75, cy - h * (0.32 - lat * 0.05), tailX, cy + lat * 1.8);
  ctx.bezierCurveTo(w * 0.76, cy + h * (0.3 + lat * 0.04), w * 0.48, cy + h * (0.31 - lat * 0.04), w * 0.28, cy + rHead * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(220, 252, 200, 0.32)';
  ctx.lineWidth = 0.85;
  for (let i = 0; i < 14; i++) {
    const rx = w * (0.22 + i * 0.048);
    const wave = Math.sin(theta - i * 0.55) * 2.2;
    ctx.beginPath();
    ctx.moveTo(rx, cy - h * 0.13 + wave * 0.4);
    ctx.lineTo(rx + 2.8, clampIn(cy - h * 0.28 + wave, 3.4, h - 3.4));
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(w * 0.038, cy - 1);
  ctx.bezierCurveTo(w * 0.14, cy - rHead * 1.15, w * 0.48, cy - rHead * (0.92 + lat * 0.12), tailX - 2, cy + lat * 1.6);
  ctx.bezierCurveTo(w * 0.48, cy + rHead * (0.92 - lat * 0.12), w * 0.14, cy + rHead * 1.15, w * 0.038, cy + 2);
  ctx.closePath();
  ctx.fillStyle = makeBodyGradient(ctx, h, spec, lat * 0.05);
  ctx.fill();
  ctx.clip();

  if (spec.spots) {
    ctx.fillStyle = spec.accentColor ?? '#1a3816';
    ctx.globalAlpha = 0.44;
    for (let i = 0; i < 13; i++) {
      const sx = w * (0.16 + i * 0.058) + Math.sin(theta - i * 0.45) * 1.8;
      const sy = cy + ((i % 3) - 1) * rHead * 0.42;
      ctx.beginPath();
      ctx.arc(sx, sy, 1.8 + (i % 2) * 0.8, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();

  ctx.strokeStyle = '#142911';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.04, cy + 1.5);
  ctx.lineTo(w * 0.14, cy + rHead * 0.45 + vel * 1.2);
  ctx.stroke();
  drawCatchlightEye(ctx, w * 0.095, cy - rHead * 0.3, 2.1, '#18181b', spec.eyeColor);
}

function drawOctopusSwimFrame(ctx: CanvasRenderingContext2D, spec: SpeciesAtlasSpec, frameIdx: number): void {
  const { w, h } = spec;
  const cy = h * 0.5;
  const pose = MEDUSA_BELL_POSES[frameIdx % MEDUSA_BELL_POSES.length];

  ctx.save();
  for (let i = 0; i < 6; i++) {
    const norm = (i - 2.5) / 2.5;
    const ay = clampIn(cy + norm * (h * 0.3), 4.5, h - 4.5);
    const wave = Math.sin(pose.wavePhase + i * 0.6) * pose.tentacleAmp;
    ctx.strokeStyle = i % 2 === 0 ? spec.flankColor : spec.finColor;
    ctx.lineWidth = 2.8 - Math.abs(i - 2.5) * 0.28;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.38, ay * 0.7 + cy * 0.3);
    ctx.bezierCurveTo(w * 0.58, clampIn(ay + wave, 4.0, h - 4.0), w * 0.78, clampIn(ay - wave, 4.0, h - 4.0), w - 4.2, clampIn(ay + wave * 0.4, 4.5, h - 4.5));
    ctx.stroke();

    ctx.fillStyle = spec.accentColor ?? '#fed7aa';
    for (let c = 1; c <= 3; c++) {
      ctx.beginPath();
      ctx.arc(w * (0.46 + c * 0.125), clampIn(ay + wave * (c === 2 ? -0.35 : 0.35), 4.5, h - 4.5), 0.9, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();

  const rx = w * (0.205 + (pose.bellRightFrac - 0.44) * 0.35);
  const ry = h * (0.33 * (pose.bellHalfHFrac / 0.36));
  const g = ctx.createRadialGradient(w * 0.22, cy - 4, 2, w * 0.25, cy, h * 0.38);
  g.addColorStop(0, spec.ventralColor);
  g.addColorStop(0.6, spec.flankColor);
  g.addColorStop(1, spec.dorsalColor);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(w * 0.25, cy, rx, Math.min(h * 0.42, ry), -0.08, 0, TAU);
  ctx.fill();

  drawCatchlightEye(ctx, w * 0.31, cy - h * 0.1, 2.9, '#0f172a', spec.eyeColor);
}

function drawPufferfishSwimFrame(ctx: CanvasRenderingContext2D, spec: SpeciesAtlasSpec, frameIdx: number): void {
  const { w, h } = spec;
  const cx = w * 0.42;
  const cy = h * 0.5;
  const theta = (frameIdx / ANIM_FRAME_COUNT) * TAU;
  const lat = Math.sin(theta);
  const vel = Math.cos(theta);
  const rx = w * 0.32;
  const ry = h * (0.35 + 0.015 * vel);

  // Rapid ostraciiform fanning caudal fin
  const tailX = clampIn(w * (0.945 - Math.abs(lat) * 0.055), w * 0.82, w - 3.2);
  ctx.fillStyle = spec.finColor;
  ctx.globalAlpha = 0.88;
  ctx.beginPath();
  ctx.moveTo(w * 0.7, cy - 4);
  ctx.quadraticCurveTo(tailX, cy - 8.5 + lat * 1.6, tailX, cy + lat * 1.4);
  ctx.quadraticCurveTo(tailX, cy + 8.5 + lat * 1.6, w * 0.7, cy + 4);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = spec.accentColor ?? '#78490a';
  const spikes = 12;
  for (let i = 0; i < spikes; i++) {
    const ang = (i / spikes) * TAU;
    const bx = cx + Math.cos(ang) * (rx - 1);
    const by = cy + Math.sin(ang) * (ry - 1);
    const tx = clampIn(cx + Math.cos(ang) * (rx + 4.4), 3.2, w - 3.2);
    const ty = clampIn(cy + Math.sin(ang) * (ry + 4.4), 3.2, h - 3.2);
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
  ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  ctx.fill();

  // Sculling translucent pectoral paddle
  ctx.fillStyle = 'rgba(254, 243, 199, 0.62)';
  ctx.beginPath();
  ctx.ellipse(cx + 2 + vel * 1.8, cy + 3 + lat * 1.6, 5.2, 3.2, lat * 0.35, 0, TAU);
  ctx.fill();

  drawCatchlightEye(ctx, w * 0.24, cy - 4, 3.0, spec.eyeColor);
}

/**
 * Dispatches any non-diver sea creature `spec` + `frameIdx` (`0..5`) to its
 * species-accurate Canvas2D pose renderer. Returns `true` if handled, `false`
 * for `diver` (which uses `AtlasBuilder`'s articulated wetsuit/scuba renderer).
 */
export function drawSpeciesSwimFrame(
  ctx: CanvasRenderingContext2D,
  spec: SpeciesAtlasSpec,
  frameIdx: number,
): boolean {
  switch (spec.kind) {
    case 'shark':
    case 'hammerhead':
    case 'boss':
      drawPelagicSharkSwimFrame(ctx, spec, frameIdx);
      return true;
    case 'barracuda':
      drawBarracudaSwimFrame(ctx, spec, frameIdx);
      return true;
    case 'swordfish':
      drawSwordfishSwimFrame(ctx, spec, frameIdx);
      return true;
    case 'eel':
      drawMorayEelSwimFrame(ctx, spec, frameIdx);
      return true;
    case 'piranha':
      drawPiranhaSwimFrame(ctx, spec, frameIdx);
      return true;
    case 'jellyfish':
      drawJellyfishSwimFrame(ctx, spec, frameIdx);
      return true;
    case 'octopus':
      drawOctopusSwimFrame(ctx, spec, frameIdx);
      return true;
    case 'pufferfish':
      drawPufferfishSwimFrame(ctx, spec, frameIdx);
      return true;
    case 'anglerfish':
      drawAnglerfishSwimFrame(ctx, spec, frameIdx);
      return true;
    case 'diver':
      return false;
  }
}
