/**
 * UnderwaterBackdrop — active diving-motion & bathymetric depth ocean compositor.
 *
 * Levels 1–30 (`showSeabed: false`):
 * - Continuous open-water downward dive: vertical parallax canyon/reef walls on
 *   left & right edges, swaying kelp ribbons & sea fans, upward-drifting shoals,
 *   rising dive bubbles, and marine snow / bioluminescent plankton all scroll
 *   continuously upward (`dy < 0`) with gentle horizontal current parallax.
 * - Strictly monotonic per-level water darkening (`depthProgress = (level - 1) / 29`)
 *   and progressive volumetric sunbeam narrowing/dimming from bright sunlit
 *   turquoise shallows (Level 1) down to pitch-dark bioluminescent abyss (Level 30).
 * - Zero bottom seabed floor on Levels 1–30 so the ocean stays open beneath the
 *   descending diver.
 *
 * Final Boss (`showSeabed: true` on `BossScene`):
 * - Dramatic Hadal ocean floor spanning the bottom ~24–25% of the viewport with
 *   jagged basalt formations, ancient sunken wreckage/leviathan ribs, deep-sea
 *   sponges, glowing hydrothermal vent chimneys, and rising mineral plumes.
 */
import Phaser from 'phaser';
import { CREATURES_ATLAS_KEY } from './AtlasBuilder';

export const BACKDROP_GRADIENT_KEY = 'backdrop_gradient';

export type OceanZoneIndex = 1 | 2 | 3 | 4 | 5 | 6;

export interface OceanZonePalette {
  zone: OceanZoneIndex;
  name: string;
  /** 4 vertical bathymetric hex stops from upper water (0) to lower water (1). */
  gradientStops: [number, number, number, number];
  rayColor: number;
  rayMaxAlpha: number;
  rayWidthScale: number;
  rayLengthFrac: number;
  rayCount: number;
  ventPlumes: boolean;
  ventPlumeAlpha: number;
  surfaceRippleAlpha: number;
  causticAlpha: number;
  farRidgeColor: number;
  midRidgeColor: number;
  kelpDensity: number;
  kelpColor: number;
  kelpHighlight: number;
  coralStyle: 'coral' | 'kelp' | 'basalt' | 'vents';
  coralAccentColor: number;
  moteTints: number[];
  bioluminescent: boolean;
}

/**
 * 6 canonical depth strata ordered so every single gradient stop and sunlight
 * parameter decreases strictly monotonically from Zone 1 (Sunlit Shallows) to
 * Zone 6 (Hadal Trench).
 */
export const OCEAN_ZONES: Record<OceanZoneIndex, OceanZonePalette> = {
  1: {
    zone: 1,
    name: 'Sunlit Shallows',
    gradientStops: [0x38e8ff, 0x0cb4e0, 0x0774ae, 0x064472],
    rayColor: 0xeefcff,
    rayMaxAlpha: 0.24,
    rayWidthScale: 1.0,
    rayLengthFrac: 0.96,
    rayCount: 8,
    ventPlumes: false,
    ventPlumeAlpha: 0,
    surfaceRippleAlpha: 0.3,
    causticAlpha: 0.18,
    farRidgeColor: 0x09598a,
    midRidgeColor: 0x073d63,
    kelpDensity: 6,
    kelpColor: 0x0d9488,
    kelpHighlight: 0x2dd4bf,
    coralStyle: 'coral',
    coralAccentColor: 0x0ea5e9,
    moteTints: [0xfef9c3, 0xbae6fd, 0xffffff],
    bioluminescent: false,
  },
  2: {
    zone: 2,
    name: 'Coral Gardens',
    gradientStops: [0x15aae8, 0x0880c4, 0x064f8a, 0x052e5a],
    rayColor: 0xbae6fd,
    rayMaxAlpha: 0.17,
    rayWidthScale: 0.86,
    rayLengthFrac: 0.86,
    rayCount: 7,
    ventPlumes: false,
    ventPlumeAlpha: 0,
    surfaceRippleAlpha: 0.2,
    causticAlpha: 0.13,
    farRidgeColor: 0x094270,
    midRidgeColor: 0x072c50,
    kelpDensity: 7,
    kelpColor: 0x0f766e,
    kelpHighlight: 0x14b8a6,
    coralStyle: 'coral',
    coralAccentColor: 0x0284c7,
    moteTints: [0xe0f2fe, 0x67e8f9, 0xfde68a],
    bioluminescent: false,
  },
  3: {
    zone: 3,
    name: 'Kelp Forest',
    gradientStops: [0x0d7fa8, 0x085b86, 0x05385e, 0x041f3c],
    rayColor: 0x8de8e0,
    rayMaxAlpha: 0.11,
    rayWidthScale: 0.72,
    rayLengthFrac: 0.74,
    rayCount: 6,
    ventPlumes: false,
    ventPlumeAlpha: 0,
    surfaceRippleAlpha: 0.1,
    causticAlpha: 0.07,
    farRidgeColor: 0x07324a,
    midRidgeColor: 0x052136,
    kelpDensity: 10,
    kelpColor: 0x0f766e,
    kelpHighlight: 0x34d399,
    coralStyle: 'kelp',
    coralAccentColor: 0x0d9488,
    moteTints: [0xa7f3d0, 0x99f6e4, 0xfef08a],
    bioluminescent: false,
  },
  4: {
    zone: 4,
    name: 'Twilight Drop-off',
    gradientStops: [0x0b4886, 0x073062, 0x051c40, 0x030e26],
    rayColor: 0x60a5fa,
    rayMaxAlpha: 0.045,
    rayWidthScale: 0.52,
    rayLengthFrac: 0.56,
    rayCount: 4,
    ventPlumes: false,
    ventPlumeAlpha: 0,
    surfaceRippleAlpha: 0.025,
    causticAlpha: 0.02,
    farRidgeColor: 0x081b3e,
    midRidgeColor: 0x05112a,
    kelpDensity: 5,
    kelpColor: 0x1e3a5f,
    kelpHighlight: 0x38bdf8,
    coralStyle: 'basalt',
    coralAccentColor: 0x1d4ed8,
    moteTints: [0x67e8f9, 0x818cf8, 0xc4b5fd],
    bioluminescent: true,
  },
  5: {
    zone: 5,
    name: 'Midnight Abyss',
    gradientStops: [0x062044, 0x04142e, 0x030b1c, 0x020611],
    rayColor: 0x38bdf8,
    rayMaxAlpha: 0.008,
    rayWidthScale: 0.34,
    rayLengthFrac: 0.34,
    rayCount: 2,
    ventPlumes: false,
    ventPlumeAlpha: 0,
    surfaceRippleAlpha: 0,
    causticAlpha: 0,
    farRidgeColor: 0x060f24,
    midRidgeColor: 0x030816,
    kelpDensity: 4,
    kelpColor: 0x172554,
    kelpHighlight: 0x22d3ee,
    coralStyle: 'basalt',
    coralAccentColor: 0x312e81,
    moteTints: [0x22d3ee, 0xc084fc, 0x4ade80],
    bioluminescent: true,
  },
  6: {
    zone: 6,
    name: 'Hadal Trench',
    gradientStops: [0x030b1b, 0x020713, 0x01040c, 0x010207],
    rayColor: 0x1e3a5f,
    rayMaxAlpha: 0,
    rayWidthScale: 0.18,
    rayLengthFrac: 0.18,
    rayCount: 0,
    ventPlumes: true,
    ventPlumeAlpha: 0.16,
    surfaceRippleAlpha: 0,
    causticAlpha: 0,
    farRidgeColor: 0x090f20,
    midRidgeColor: 0x130c18,
    kelpDensity: 3,
    kelpColor: 0x1f2937,
    kelpHighlight: 0xfb923c,
    coralStyle: 'vents',
    coralAccentColor: 0xc2410c,
    moteTints: [0x22d3ee, 0xa855f7, 0x4ade80, 0xfb923c],
    bioluminescent: true,
  },
};

export function parseLevelNumber(levelId?: string | number): number {
  if (typeof levelId === 'number') {
    return Number.isFinite(levelId) && levelId >= 1 ? Math.floor(levelId) : 1;
  }
  if (!levelId) return 1;
  const m = /(\d+)/.exec(levelId);
  if (!m) return 1;
  const n = Number.parseInt(m[1], 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

/**
 * Continuous normalized depth progression `depthProgress = (levelId - 1) / 29`
 * (`0.0` at Level 1 -> `1.0` at Level 30).
 */
export function levelIdToDepthProgress(levelId?: string | number): number {
  const n = Math.min(30, Math.max(1, parseLevelNumber(levelId)));
  return (n - 1) / 29;
}

/** Maps Levels 1..30 into canonical Depth Zones 1..6 (5 levels per zone). */
export function levelIdToZoneIndex(levelId?: string): OceanZoneIndex {
  const n = Math.min(30, Math.max(1, parseLevelNumber(levelId)));
  return Math.min(6, Math.max(1, Math.ceil(n / 5))) as OceanZoneIndex;
}

/**
 * Maps Levels 1..30 to a strictly monotonic continuous bathymetric parameter
 * in `[1.0, 6.0]` (`1 + depthProgress * 5`) so every single level darkens
 * smoothly with zero plateaus.
 */
export function levelIdToContinuousDepth(levelId?: string): number {
  return 1 + levelIdToDepthProgress(levelId) * 5;
}

/** Perceptual sRGB luminance in `[0, 255]` (`0.2126 R + 0.7152 G + 0.0722 B`). */
export function rgbLuminance(hex: number): number {
  const r = (hex >> 16) & 0xff;
  const g = (hex >> 8) & 0xff;
  const b = hex & 0xff;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Weighted water-column luminance across all 4 vertical gradient stops. */
export function paletteAverageLuminance(palette: OceanZonePalette): number {
  const [s0, s1, s2, s3] = palette.gradientStops;
  return (
    rgbLuminance(s0) * 0.22 +
    rgbLuminance(s1) * 0.3 +
    rgbLuminance(s2) * 0.28 +
    rgbLuminance(s3) * 0.2
  );
}

export function lerpRgbColor(hexA: number, hexB: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const rA = (hexA >> 16) & 0xff;
  const gA = (hexA >> 8) & 0xff;
  const bA = hexA & 0xff;
  const rB = (hexB >> 16) & 0xff;
  const gB = (hexB >> 8) & 0xff;
  const bB = hexB & 0xff;
  const r = Math.round(rA + (rB - rA) * k);
  const g = Math.round(gA + (gB - gA) * k);
  const b = Math.round(bA + (bB - bA) * k);
  return (r << 16) | (g << 8) | b;
}

export function hexToCss(hex: number): string {
  return `#${(hex & 0xffffff).toString(16).padStart(6, '0')}`;
}

export function interpolateZonePalette(continuousDepth: number): OceanZonePalette {
  const clamped = Math.max(1, Math.min(6, continuousDepth));
  const loIdx = Math.min(6, Math.max(1, Math.floor(clamped))) as OceanZoneIndex;
  const hiIdx = Math.min(6, loIdx + 1) as OceanZoneIndex;
  const frac = clamped - loIdx;

  const a = OCEAN_ZONES[loIdx];
  const b = OCEAN_ZONES[hiIdx];
  if (frac <= 0.001 || loIdx === hiIdx) {
    return a;
  }

  const pickHigher = frac >= 0.55;
  const src = pickHigher ? b : a;

  return {
    ...src,
    zone: loIdx,
    name: a.name,
    gradientStops: [
      lerpRgbColor(a.gradientStops[0], b.gradientStops[0], frac),
      lerpRgbColor(a.gradientStops[1], b.gradientStops[1], frac),
      lerpRgbColor(a.gradientStops[2], b.gradientStops[2], frac),
      lerpRgbColor(a.gradientStops[3], b.gradientStops[3], frac),
    ],
    rayColor: lerpRgbColor(a.rayColor, b.rayColor, frac),
    rayMaxAlpha: a.rayMaxAlpha + (b.rayMaxAlpha - a.rayMaxAlpha) * frac,
    rayWidthScale: a.rayWidthScale + (b.rayWidthScale - a.rayWidthScale) * frac,
    rayLengthFrac: a.rayLengthFrac + (b.rayLengthFrac - a.rayLengthFrac) * frac,
    rayCount: Math.round(a.rayCount + (b.rayCount - a.rayCount) * frac),
    ventPlumes: b.ventPlumes && frac >= 0.85,
    ventPlumeAlpha: a.ventPlumeAlpha + (b.ventPlumeAlpha - a.ventPlumeAlpha) * frac,
    surfaceRippleAlpha:
      a.surfaceRippleAlpha + (b.surfaceRippleAlpha - a.surfaceRippleAlpha) * frac,
    causticAlpha: a.causticAlpha + (b.causticAlpha - a.causticAlpha) * frac,
    farRidgeColor: lerpRgbColor(a.farRidgeColor, b.farRidgeColor, frac),
    midRidgeColor: lerpRgbColor(a.midRidgeColor, b.midRidgeColor, frac),
    kelpColor: lerpRgbColor(a.kelpColor, b.kelpColor, frac),
    kelpHighlight: lerpRgbColor(a.kelpHighlight, b.kelpHighlight, frac),
    coralAccentColor: lerpRgbColor(a.coralAccentColor, b.coralAccentColor, frac),
    bioluminescent: clamped >= 3.55 || a.bioluminescent,
  };
}

/**
 * Evaluates a swaying cubic-Bezier kelp frond point `(x, y)` at normalized
 * height `t` in `[0, 1]` (`t = 0` holdfast root, `t = 1` tip).
 */
export function sampleKelpBezierPoint(
  rootX: number,
  rootY: number,
  heightPx: number,
  timeSec: number,
  seedPhase: number,
  t: number,
): { x: number; y: number } {
  const sway1 = Math.sin(timeSec * 1.95 + seedPhase) * (heightPx * 0.16);
  const sway2 = Math.sin(timeSec * 2.85 + seedPhase + 1.1) * (heightPx * 0.25);

  const p0x = rootX;
  const p0y = rootY;
  const p1x = rootX + sway1 * 0.45;
  const p1y = rootY - heightPx * 0.34;
  const p2x = rootX - sway1 * 0.35 + sway2 * 0.65;
  const p2y = rootY - heightPx * 0.7;
  const p3x = rootX + sway2;
  const p3y = rootY - heightPx;

  const inv = 1 - t;
  const b0 = inv * inv * inv;
  const b1 = 3 * inv * inv * t;
  const b2 = 3 * inv * t * t;
  const b3 = t * t * t;

  return {
    x: b0 * p0x + b1 * p1x + b2 * p2x + b3 * p3x,
    y: b0 * p0y + b1 * p1y + b2 * p2y + b3 * p3y,
  };
}

export interface SideCliffFeature {
  id: number;
  side: 'left' | 'right';
  kind: 'kelp' | 'seafan' | 'ledge';
  y: number;
  riseSpeed: number;
  size: number;
  phase: number;
  blades: number;
}

export interface DistantFish {
  id: number;
  x: number;
  y: number;
  speedX: number;
  riseSpeed: number;
  scale: number;
  phase: number;
}

export interface DiveStreamParticle {
  id: number;
  kind: 'bubble' | 'mote' | 'streak';
  baseX: number;
  x: number;
  y: number;
  riseSpeed: number;
  swayAmp: number;
  swayHz: number;
  phase: number;
  radius: number;
  alpha: number;
  tint: number;
}

interface SeabedKelpStalk {
  normX: number;
  heightFrac: number;
  phase: number;
  blades: number;
}

export interface UnderwaterBackdropOptions {
  levelId?: string;
  zoneOverride?: number;
  /**
   * False on Levels 1–30 (open-water diving — no bottom seabed floor).
   * True ONLY on BossScene (Hadal ocean floor with rocks, wreckage & vents).
   */
  showSeabed?: boolean;
}

const WALL_WRAP_MARGIN = 140;
const PARTICLE_WRAP_MARGIN = 36;
const FAR_DIVE_SPEED_PX = 26;
const MID_DIVE_SPEED_PX = 52;

export class UnderwaterBackdrop {
  private readonly scene: Phaser.Scene;
  private readonly showSeabed: boolean;
  private palette: OceanZonePalette;
  private continuousDepth: number;
  private depthProgress: number;
  private width: number;
  private height: number;
  private timeSec = 0;
  private farWallScrollY = 0;
  private midWallScrollY = 0;
  private currentDriftX = 0;
  private descentBoostRemainingSec = 0;
  private paused = false;

  private gradientImage?: Phaser.GameObjects.Image;
  private fallbackBgRect?: Phaser.GameObjects.Rectangle;
  private raysLayer?: Phaser.GameObjects.Graphics;
  private causticsLayer?: Phaser.GameObjects.Graphics;
  private farRidgeLayer?: Phaser.GameObjects.Graphics;
  private midFloraLayer?: Phaser.GameObjects.Graphics;
  private diveStreamLayer?: Phaser.GameObjects.Graphics;
  private motesEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  private seabedBubblesEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;

  private readonly sideFeatures: SideCliffFeature[] = [];
  private readonly distantShoal: DistantFish[] = [];
  private readonly diveParticles: DiveStreamParticle[] = [];
  private readonly seabedKelp: SeabedKelpStalk[] = [];

  constructor(scene: Phaser.Scene, opts: UnderwaterBackdropOptions = {}) {
    this.scene = scene;
    this.width = scene.scale?.width || 1280;
    this.height = scene.scale?.height || 720;
    this.showSeabed = Boolean(opts.showSeabed);

    if (opts.zoneOverride !== undefined) {
      this.continuousDepth = Math.max(1, Math.min(6, opts.zoneOverride));
      this.depthProgress = (this.continuousDepth - 1) / 5;
    } else {
      this.depthProgress = levelIdToDepthProgress(opts.levelId);
      this.continuousDepth = levelIdToContinuousDepth(opts.levelId);
    }
    this.palette = interpolateZonePalette(this.continuousDepth);

    this.seedDivingWorld();
    this.createLayers();
    this.redrawDynamicLayers();
  }

  getPalette(): OceanZonePalette {
    return this.palette;
  }

  getContinuousDepth(): number {
    return this.continuousDepth;
  }

  getDepthProgress(): number {
    return this.depthProgress;
  }

  getWaterLuminance(): number {
    return paletteAverageLuminance(this.palette);
  }

  isShowingSeabed(): boolean {
    return this.showSeabed;
  }

  /** Top Y coordinate of the rendered seabed floor, or `null` during open-water diving. */
  getSeabedTopY(): number | null {
    return this.showSeabed ? Math.round(this.height * 0.75) : null;
  }

  getTimeSec(): number {
    return this.timeSec;
  }

  isDescending(): boolean {
    return this.descentBoostRemainingSec > 0;
  }

  getDescentBoostRemainingSec(): number {
    return this.descentBoostRemainingSec;
  }

  /**
   * Triggers a `~2.0s` mid-level Diver Descent breather surge between Wave 3
   * and Wave 4: accelerates upward canyon/bubble scroll and gently deepens
   * bathymetry. Halts cleanly whenever `paused === true`.
   */
  triggerDiverDescent(durationSec = 2.0): void {
    if (durationSec <= 0) return;
    this.descentBoostRemainingSec = Math.max(
      this.descentBoostRemainingSec,
      durationSec,
    );
    const nextDepth = Math.min(6, this.continuousDepth + 0.06);
    if (nextDepth > this.continuousDepth) {
      this.continuousDepth = nextDepth;
      this.palette = interpolateZonePalette(this.continuousDepth);
      this.paintGradientTexture();
    }
  }

  /** Cumulative upward scroll distance (px) of the midground canyon/reef layer. */
  getDiveScrollPx(): number {
    return this.midWallScrollY;
  }

  /** @testOnly — exposes tracked background elements to verify upward scroll (`dy < 0`). */
  getDivingElementsForTest(): {
    sideFeatures: readonly SideCliffFeature[];
    distantShoal: readonly DistantFish[];
    diveParticles: readonly DiveStreamParticle[];
  } {
    return {
      sideFeatures: this.sideFeatures,
      distantShoal: this.distantShoal,
      diveParticles: this.diveParticles,
    };
  }

  setDepthZone(continuousDepth: number): void {
    this.continuousDepth = Math.max(1, Math.min(6, continuousDepth));
    this.depthProgress = (this.continuousDepth - 1) / 5;
    this.palette = interpolateZonePalette(this.continuousDepth);
    this.seedDivingWorld();
    this.paintGradientTexture();
    this.rebuildParticles();
    this.redrawDynamicLayers();
  }

  resize(width: number, height: number): void {
    const prevW = this.width || 1;
    const prevH = this.height || 1;
    this.width = Number.isFinite(width) && width > 0 ? Math.min(15360, Math.max(320, width)) : 1280;
    this.height = Number.isFinite(height) && height > 0 ? Math.min(8640, Math.max(240, height)) : 720;

    const scaleX = this.width / prevW;
    const scaleY = this.height / prevH;
    for (const p of this.diveParticles) {
      p.baseX = Math.max(8, Math.min(this.width - 8, p.baseX * scaleX));
      p.x = p.baseX;
      p.y *= scaleY;
    }
    for (const f of this.distantShoal) {
      f.x *= scaleX;
      f.y *= scaleY;
    }
    for (const sf of this.sideFeatures) {
      sf.y *= scaleY;
    }

    this.gradientImage?.setDisplaySize?.(this.width, this.height);
    this.fallbackBgRect?.setSize?.(this.width, this.height);
    this.rebuildParticles();
    this.redrawDynamicLayers();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.motesEmitter?.pause?.();
      this.seabedBubblesEmitter?.pause?.();
    } else {
      this.motesEmitter?.resume?.();
      this.seabedBubblesEmitter?.resume?.();
    }
  }

  tick(dtSec: number): void {
    if (this.paused || !Number.isFinite(dtSec) || dtSec <= 0) return;

    this.timeSec += dtSec;
    this.currentDriftX = (this.currentDriftX + 7.5 * dtSec) % 2400;

    const isDivingBoost = this.descentBoostRemainingSec > 0;
    if (isDivingBoost) {
      this.descentBoostRemainingSec = Math.max(
        0,
        this.descentBoostRemainingSec - dtSec,
      );
    }

    const baseDiveFactor = this.showSeabed ? 0.18 : 1.0;
    const diveFactor = isDivingBoost ? baseDiveFactor * 2.4 : baseDiveFactor;
    this.farWallScrollY += FAR_DIVE_SPEED_PX * diveFactor * dtSec;
    this.midWallScrollY += MID_DIVE_SPEED_PX * diveFactor * dtSec;

    const sideSpan = this.height + WALL_WRAP_MARGIN * 2;
    for (const sf of this.sideFeatures) {
      sf.y -= sf.riseSpeed * diveFactor * dtSec;
      if (sf.y < -WALL_WRAP_MARGIN) {
        sf.y += sideSpan;
      }
    }

    const fishSpanY = this.height + 96;
    for (const fish of this.distantShoal) {
      fish.x -= fish.speedX * dtSec;
      if (fish.x < -64) {
        fish.x = this.width + 64;
      }
      fish.y -= fish.riseSpeed * diveFactor * dtSec;
      if (fish.y < -48) {
        fish.y += fishSpanY;
      }
    }

    const particleSpanY = this.height + PARTICLE_WRAP_MARGIN * 2;
    for (const p of this.diveParticles) {
      p.y -= p.riseSpeed * dtSec;
      if (p.y < -PARTICLE_WRAP_MARGIN) {
        p.y += particleSpanY;
      }
      const lateralCurrent =
        Math.sin(this.timeSec * p.swayHz + p.phase) * p.swayAmp -
        Math.sin(this.timeSec * 0.35 + p.id) * 4;
      p.x = ((p.baseX + lateralCurrent) % this.width + this.width) % this.width;
    }

    this.redrawDynamicLayers();
  }

  destroy(): void {
    this.gradientImage?.destroy?.();
    this.fallbackBgRect?.destroy?.();
    this.raysLayer?.destroy?.();
    this.causticsLayer?.destroy?.();
    this.farRidgeLayer?.destroy?.();
    this.midFloraLayer?.destroy?.();
    this.diveStreamLayer?.destroy?.();
    this.motesEmitter?.destroy?.();
    this.seabedBubblesEmitter?.destroy?.();
  }

  // ── Internal World Seeding & Layer Painting ────────────────────────────────

  private seedDivingWorld(): void {
    this.sideFeatures.length = 0;
    const sideCount = Math.max(6, this.palette.kelpDensity + 4);
    const sideSpan = this.height + WALL_WRAP_MARGIN * 2;
    const isKelp = this.palette.coralStyle === 'kelp';
    const isShallowOrMid = this.continuousDepth < 4.2;

    for (let i = 0; i < sideCount; i++) {
      const side: 'left' | 'right' = i % 2 === 0 ? 'left' : 'right';
      const kind: SideCliffFeature['kind'] =
        i % 3 === 0
          ? isKelp || isShallowOrMid
            ? 'kelp'
            : 'ledge'
          : i % 3 === 1
            ? 'seafan'
            : 'ledge';
      this.sideFeatures.push({
        id: i + 1,
        side,
        kind,
        y: -WALL_WRAP_MARGIN + ((i + 0.35) / sideCount) * sideSpan,
        riseSpeed: MID_DIVE_SPEED_PX + (i % 3) * 6,
        size: isKelp ? 92 + (i % 4) * 22 : 58 + (i % 4) * 16,
        phase: i * 1.41,
        blades: isKelp ? 8 : 5,
      });
    }

    if (this.distantShoal.length === 0) {
      for (let i = 0; i < 7; i++) {
        this.distantShoal.push({
          id: i + 1,
          x: ((i * 211 + 90) % 1000) * (this.width / 1000),
          y: ((i * 137 + 60) % 1000) * (this.height / 1000),
          speedX: 11 + (i % 3) * 4.5,
          riseSpeed: 34 + (i % 3) * 6,
          scale: 0.55 + (i % 3) * 0.2,
          phase: i * 1.9,
        });
      }
    }

    this.diveParticles.length = 0;
    const tints = this.palette.moteTints;
    const bubbleCount = this.showSeabed ? 12 : 16;
    const moteCount = this.palette.bioluminescent ? 22 : 16;
    const streakCount = this.showSeabed ? 0 : 8;
    const pSpan = this.height + PARTICLE_WRAP_MARGIN * 2;
    let pid = 1;

    for (let i = 0; i < bubbleCount; i++) {
      const bx = 36 + (((i * 173 + 41) % 997) / 997) * Math.max(80, this.width - 72);
      this.diveParticles.push({
        id: pid++,
        kind: 'bubble',
        baseX: bx,
        x: bx,
        y: -PARTICLE_WRAP_MARGIN + (((i * 131 + 17) % 1000) / 1000) * pSpan,
        riseSpeed: this.showSeabed ? 46 + (i % 4) * 10 : 64 + (i % 5) * 11,
        swayAmp: 6 + (i % 3) * 4,
        swayHz: 1.2 + (i % 3) * 0.4,
        phase: i * 1.13,
        radius: 2.2 + (i % 4) * 1.15,
        alpha: this.palette.bioluminescent ? 0.34 : 0.46,
        tint: this.showSeabed && i % 3 === 0 ? 0xfdba74 : 0xe0f2fe,
      });
    }

    for (let i = 0; i < moteCount; i++) {
      const bx = 20 + (((i * 257 + 83) % 991) / 991) * Math.max(80, this.width - 40);
      this.diveParticles.push({
        id: pid++,
        kind: 'mote',
        baseX: bx,
        x: bx,
        y: -PARTICLE_WRAP_MARGIN + (((i * 197 + 53) % 1000) / 1000) * pSpan,
        riseSpeed: this.showSeabed ? 22 + (i % 3) * 7 : 38 + (i % 4) * 8,
        swayAmp: 9 + (i % 3) * 4,
        swayHz: 0.9 + (i % 4) * 0.3,
        phase: i * 1.77,
        radius: this.palette.bioluminescent ? 2.4 + (i % 3) * 0.9 : 1.7 + (i % 2) * 0.6,
        alpha: this.palette.bioluminescent ? 0.68 : 0.38,
        tint: tints[i % tints.length],
      });
    }

    for (let i = 0; i < streakCount; i++) {
      const bx = 90 + (((i * 311 + 61) % 983) / 983) * Math.max(120, this.width - 180);
      this.diveParticles.push({
        id: pid++,
        kind: 'streak',
        baseX: bx,
        x: bx,
        y: -PARTICLE_WRAP_MARGIN + (((i * 223 + 29) % 1000) / 1000) * pSpan,
        riseSpeed: 92 + (i % 3) * 18,
        swayAmp: 3,
        swayHz: 0.8,
        phase: i * 0.9,
        radius: 18 + (i % 3) * 8,
        alpha: this.palette.bioluminescent ? 0.08 : 0.14,
        tint: this.palette.bioluminescent ? 0x38bdf8 : 0xbae6fd,
      });
    }

    this.seabedKelp.length = 0;
    if (this.showSeabed) {
      const kCount = 5;
      for (let i = 0; i < kCount; i++) {
        this.seabedKelp.push({
          normX: 0.09 + i * 0.2 + (i % 2 === 0 ? 0.02 : -0.02),
          heightFrac: 0.12 + (i % 3) * 0.028,
          phase: i * 1.5,
          blades: 5,
        });
      }
    }
  }

  private createLayers(): void {
    const texOk = this.paintGradientTexture();
    if (texOk && typeof this.scene.add?.image === 'function') {
      this.gradientImage = this.scene.add
        .image(0, 0, BACKDROP_GRADIENT_KEY)
        .setOrigin(0, 0);
      this.gradientImage.setDisplaySize?.(this.width, this.height);
      this.gradientImage.setDepth?.(-50);
    } else if (typeof this.scene.add?.rectangle === 'function') {
      this.fallbackBgRect = this.scene.add
        .rectangle(0, 0, this.width, this.height, this.palette.gradientStops[2])
        .setOrigin(0, 0);
      this.fallbackBgRect.setDepth?.(-50);
    }

    if (typeof this.scene.add?.graphics === 'function') {
      this.raysLayer = this.scene.add.graphics();
      this.raysLayer.setDepth?.(-42);
      if (Phaser.BlendModes?.ADD !== undefined) {
        this.raysLayer.setBlendMode?.(Phaser.BlendModes.ADD);
      }

      this.causticsLayer = this.scene.add.graphics();
      this.causticsLayer.setDepth?.(-35);
      if (Phaser.BlendModes?.ADD !== undefined) {
        this.causticsLayer.setBlendMode?.(Phaser.BlendModes.ADD);
      }

      this.farRidgeLayer = this.scene.add.graphics();
      this.farRidgeLayer.setDepth?.(-28);

      this.midFloraLayer = this.scene.add.graphics();
      this.midFloraLayer.setDepth?.(-18);

      this.diveStreamLayer = this.scene.add.graphics();
      this.diveStreamLayer.setDepth?.(-12);
    }

    this.rebuildParticles();
  }

  private paintGradientTexture(): boolean {
    if (typeof document === 'undefined' || !this.scene.textures) {
      return false;
    }

    const texW = 4;
    const texH = 512;
    const exists = Boolean(this.scene.textures.exists?.(BACKDROP_GRADIENT_KEY));
    let canvas: HTMLCanvasElement;
    let canvasTex: Phaser.Textures.CanvasTexture | null = null;

    if (exists) {
      const existing = this.scene.textures.get?.(
        BACKDROP_GRADIENT_KEY,
      ) as Phaser.Textures.CanvasTexture | undefined;
      if (!existing || typeof existing.getCanvas !== 'function') return false;
      canvas = existing.getCanvas();
      canvasTex = existing;
    } else {
      canvas = document.createElement('canvas');
      canvas.width = texW;
      canvas.height = texH;
    }

    const isJsdom =
      typeof window !== 'undefined' &&
      Boolean(window.navigator?.userAgent?.includes('jsdom'));
    const ctx = isJsdom ? null : canvas.getContext('2d');
    if (!ctx) return false;

    const grad = ctx.createLinearGradient(0, 0, 0, texH);
    const [s0, s1, s2, s3] = this.palette.gradientStops;
    grad.addColorStop(0, hexToCss(s0));
    grad.addColorStop(0.32, hexToCss(s1));
    grad.addColorStop(0.72, hexToCss(s2));
    grad.addColorStop(1, hexToCss(s3));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, texW, texH);

    // Sunlit upper skylight bloom (attenuating smoothly with surfaceRippleAlpha)
    // OR Boss-only seafloor hydrothermal magma glow when showSeabed === true.
    if (this.showSeabed && this.palette.ventPlumes) {
      const ventGlow = ctx.createRadialGradient(
        texW * 0.5,
        texH,
        2,
        texW * 0.5,
        texH,
        texH * 0.36,
      );
      ventGlow.addColorStop(0, 'rgba(249, 115, 22, 0.28)');
      ventGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = ventGlow;
      ctx.fillRect(0, 0, texW, texH);
    } else if (this.palette.surfaceRippleAlpha > 0.02) {
      const bloomAlpha = Math.min(0.34, this.palette.surfaceRippleAlpha * 1.1);
      const sunBloom = ctx.createRadialGradient(
        texW * 0.45,
        0,
        2,
        texW * 0.45,
        0,
        texH * 0.48,
      );
      sunBloom.addColorStop(0, `rgba(230, 251, 255, ${bloomAlpha.toFixed(3)})`);
      sunBloom.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = sunBloom;
      ctx.fillRect(0, 0, texW, texH);
    }

    if (!exists && typeof this.scene.textures.addCanvas === 'function') {
      this.scene.textures.addCanvas(BACKDROP_GRADIENT_KEY, canvas);
    } else if (canvasTex) {
      canvasTex.refresh?.();
    }

    return Boolean(this.scene.textures.exists?.(BACKDROP_GRADIENT_KEY));
  }

  private rebuildParticles(): void {
    this.motesEmitter?.destroy?.();
    this.seabedBubblesEmitter?.destroy?.();
    this.motesEmitter = undefined;
    this.seabedBubblesEmitter = undefined;

    if (
      !this.scene.textures?.exists?.(CREATURES_ATLAS_KEY) ||
      typeof this.scene.add?.particles !== 'function'
    ) {
      return;
    }

    // Upward-streaming marine snow / bioluminescent plankton (`speedY < 0`)
    this.motesEmitter = this.scene.add.particles(0, 0, CREATURES_ATLAS_KEY, {
      frame: 'marine_snow',
      x: { min: 0, max: this.width },
      y: { min: 0, max: this.height },
      speedX: { min: -14, max: 6 },
      speedY: this.showSeabed ? { min: -28, max: -8 } : { min: -58, max: -22 },
      scale: this.palette.bioluminescent
        ? { start: 0.72, end: 0.16 }
        : { start: 0.48, end: 0.12 },
      alpha: this.palette.bioluminescent
        ? { start: 0.76, end: 0 }
        : { start: 0.42, end: 0 },
      tint: this.palette.moteTints,
      lifespan: { min: 4000, max: 7200 },
      frequency: this.palette.bioluminescent ? 140 : 200,
      quantity: 1,
      blendMode: 'ADD',
    });
    this.motesEmitter.setDepth?.(-8);

    // Upward-streaming open-water dive bubbles (Levels 1-30) or vent bubbles (Boss)
    this.seabedBubblesEmitter = this.scene.add.particles(0, 0, CREATURES_ATLAS_KEY, {
      frame: 'bubble_sm',
      x: { min: 36, max: this.width - 36 },
      y: this.height + 10,
      speedY: { min: -92, max: -42 },
      speedX: { min: -10, max: 10 },
      scale: { min: 0.25, max: 0.52 },
      alpha: { start: 0.48, end: 0 },
      lifespan: { min: 4200, max: 8000 },
      frequency: this.showSeabed ? 240 : 290,
      quantity: 1,
      blendMode: 'ADD',
    });
    this.seabedBubblesEmitter.setDepth?.(-8);

    if (this.paused) {
      this.motesEmitter.pause?.();
      this.seabedBubblesEmitter.pause?.();
    }
  }

  private redrawDynamicLayers(): void {
    this.drawVolumetricRaysOrVents();
    this.drawSurfaceRipplesAndCaustics();
    this.drawFarCanyonAndShoals();
    if (this.showSeabed) {
      this.drawBossSeabedFloor();
    } else {
      this.drawDivingSideCliffsAndFlora();
    }
    this.drawDiveStreamParticles();
  }

  /**
   * L1 (-42): Progressively attenuating & narrowing volumetric sunbeams
   * (Levels 1..25 -> 0 in deep abyss) OR Boss seafloor hydrothermal plumes.
   */
  private drawVolumetricRaysOrVents(): void {
    const g = this.raysLayer;
    if (!g) return;
    g.clear();

    const w = this.width;
    const h = this.height;

    if (this.showSeabed && this.palette.ventPlumes) {
      const ventXs = [0.18, 0.38, 0.6, 0.8];
      const baseAlpha = Math.max(0.12, this.palette.ventPlumeAlpha);
      for (let i = 0; i < ventXs.length; i++) {
        const vx = w * ventXs[i];
        const mouthY = h * 0.81;
        const sway = Math.sin(this.timeSec * 0.95 + i * 1.7) * 26;
        const pulse = 0.68 + 0.32 * Math.sin(this.timeSec * 1.45 + i);
        const alpha = baseAlpha * pulse;
        const topY = h * (0.34 + (i % 2) * 0.1);

        g.fillStyle(i % 2 === 0 ? 0xf97316 : 0x14b8a6, alpha);
        g.beginPath();
        g.moveTo(vx - 14, mouthY);
        g.lineTo(vx + sway - 48, topY);
        g.lineTo(vx + sway + 48, topY);
        g.lineTo(vx + 14, mouthY);
        g.closePath();
        g.fillPath();
      }
      return;
    }

    const count = this.palette.rayCount;
    if (count <= 0 || this.palette.rayMaxAlpha <= 0.003) return;

    const widthScale = this.palette.rayWidthScale;
    const beamLen = h * this.palette.rayLengthFrac;

    for (let i = 0; i < count; i++) {
      const originX = w * (0.08 + (i / Math.max(1, count - 1)) * 0.84);
      const swayDeg = Math.sin(this.timeSec * 0.42 + i * 1.15) * 3.2;
      const swayRad = (swayDeg * Math.PI) / 180 + 0.16;
      const breathe = 0.58 + 0.42 * Math.sin(this.timeSec * 0.68 + i * 2.1);
      const alpha = this.palette.rayMaxAlpha * breathe;

      const topHalfW = (18 + (i % 3) * 8) * widthScale;
      const botHalfW = topHalfW * (1.85 + 0.75 * widthScale);
      const botCenterX = originX + Math.tan(swayRad) * beamLen;
      const rayHex =
        this.depthProgress < 0.22 && i % 2 === 1
          ? lerpRgbColor(this.palette.rayColor, 0xfef3c7, 0.35)
          : this.palette.rayColor;

      g.fillStyle(rayHex, alpha);
      g.beginPath();
      g.moveTo(originX - topHalfW, -20);
      g.lineTo(originX + topHalfW, -20);
      g.lineTo(botCenterX + botHalfW, beamLen);
      g.lineTo(botCenterX - botHalfW, beamLen);
      g.closePath();
      g.fillPath();
    }
  }

  /**
   * L2 (-35): Sunlit surface sine ripples & upper-water caustic ribbons in
   * shallow levels, or thermal fissure shimmer along the Boss seabed.
   */
  private drawSurfaceRipplesAndCaustics(): void {
    const g = this.causticsLayer;
    if (!g) return;
    g.clear();

    const w = this.width;
    const h = this.height;
    const steps = 28;

    if (!this.showSeabed && this.palette.surfaceRippleAlpha > 0.01) {
      for (let band = 0; band < 2; band++) {
        const baseY = 16 + band * 16;
        const alpha = this.palette.surfaceRippleAlpha * (band === 0 ? 1 : 0.62);
        g.lineStyle(band === 0 ? 3.0 : 1.9, 0xe0f2fe, alpha);
        g.beginPath();
        for (let s = 0; s <= steps; s++) {
          const x = (s / steps) * w;
          const y =
            baseY +
            Math.sin(x * 0.018 + this.timeSec * (1.5 + band * 0.4) + band) * 4.5 +
            Math.cos(x * 0.034 - this.timeSec * 1.1) * 2.2;
          if (s === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.strokePath();
      }
    }

    if (!this.showSeabed && this.palette.causticAlpha > 0.01) {
      // Drifting upper-column sunlit caustic lace (no seabed floor on Levels 1-30!)
      for (let web = 0; web < 2; web++) {
        const rawY = 58 + web * 34 - ((this.farWallScrollY * 0.35) % 44);
        const baseY = Math.max(26, rawY);
        g.lineStyle(1.4, 0x7ef9ff, this.palette.causticAlpha * (web === 0 ? 0.85 : 0.55));
        g.beginPath();
        for (let s = 0; s <= steps; s++) {
          const x = (s / steps) * w;
          const phase = (x + this.currentDriftX * (1.2 + web * 0.4)) * 0.02;
          const y =
            baseY +
            Math.sin(phase + this.timeSec * 1.6) * 5 * Math.cos(phase * 0.55 - this.timeSec);
          if (s === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.strokePath();
      }
    } else if (this.showSeabed && this.palette.ventPlumes) {
      // Glowing hydrothermal magma veins pulsing across the Hadal seabed
      const floorY = h * 0.86;
      g.lineStyle(2.0, 0xfb923c, 0.24 + 0.08 * Math.sin(this.timeSec * 2.2));
      for (let web = 0; web < 2; web++) {
        g.beginPath();
        for (let s = 0; s <= steps; s++) {
          const x = (s / steps) * w;
          const phase = (x + web * 90) * 0.022;
          const y =
            floorY +
            web * 22 +
            Math.sin(phase + this.timeSec * 1.2) * 5;
          if (s === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.strokePath();
      }
    }
  }

  /**
   * L3 (-28): Upward-scrolling far vertical canyon walls on left & right edges
   * + upward-drifting distant fish shoal silhouettes (plus far seabed ridge on Boss).
   */
  private drawFarCanyonAndShoals(): void {
    const g = this.farRidgeLayer;
    if (!g) return;
    g.clear();

    const w = this.width;
    const h = this.height;
    const vSegs = 24;

    // 1. Seamless upward-scrolling far vertical canyon walls along left & right edges
    const leftBaseW = Math.min(54, w * 0.044);
    const rightBaseW = Math.min(68, w * 0.055);
    g.fillStyle(this.palette.farRidgeColor, 0.62);

    // Left far canyon silhouette
    g.beginPath();
    g.moveTo(0, 0);
    for (let i = 0; i <= vSegs; i++) {
      const y = (i / vSegs) * h;
      const wy = y + this.farWallScrollY;
      const jut =
        leftBaseW +
        Math.sin(wy * 0.013) * 14 +
        Math.cos(wy * 0.031 + 1.1) * 7;
      g.lineTo(Math.max(8, jut), y);
    }
    g.lineTo(0, h);
    g.closePath();
    g.fillPath();

    // Right far canyon silhouette
    g.beginPath();
    g.moveTo(w, 0);
    for (let i = 0; i <= vSegs; i++) {
      const y = (i / vSegs) * h;
      const wy = y + this.farWallScrollY + 190;
      const jut =
        rightBaseW +
        Math.sin(wy * 0.012 + 2.0) * 16 +
        Math.cos(wy * 0.029) * 8;
      g.lineTo(w - Math.max(10, jut), y);
    }
    g.lineTo(w, h);
    g.closePath();
    g.fillPath();

    // 2. Boss-only far seamount ridge along the ocean floor (`y ~ 0.75h .. h`)
    if (this.showSeabed) {
      const baseLine = h * 0.77;
      const segs = 32;
      g.fillStyle(this.palette.farRidgeColor, 0.9);
      g.beginPath();
      g.moveTo(0, h);
      for (let i = 0; i <= segs; i++) {
        const x = (i / segs) * w;
        const ridgeH =
          Math.sin(x * 0.006 + 0.4) * (h * 0.042) +
          Math.cos(x * 0.015 + 1.3) * (h * 0.022);
        g.lineTo(x, baseLine - ridgeH);
      }
      g.lineTo(w, h);
      g.closePath();
      g.fillPath();
    }

    // 3. Distant ambient fish shoal silhouettes (drifting horizontally + scrolling upward!)
    const shoalColor = this.palette.bioluminescent
      ? lerpRgbColor(this.palette.farRidgeColor, 0x1e3a8a, 0.35)
      : this.palette.farRidgeColor;
    g.fillStyle(shoalColor, 0.56);
    for (const fish of this.distantShoal) {
      const fy = fish.y + Math.sin(this.timeSec * 1.4 + fish.phase) * 4;
      const rx = 10 * fish.scale;
      const ry = 3.6 * fish.scale;
      g.fillEllipse(fish.x, fy, rx * 2, ry * 2);
      g.fillTriangle(
        fish.x + rx - 1,
        fy,
        fish.x + rx + 6 * fish.scale,
        fy - 4 * fish.scale,
        fish.x + rx + 6 * fish.scale,
        fy + 4 * fish.scale,
      );
    }
  }

  /**
   * L4 (-18) for Levels 1–30 (`showSeabed === false`):
   * Open-water bottom (ZERO seabed floor!) with upward-scrolling midground side
   * reef cliffs, swaying kelp ribbons, & gorgonian sea fans framing left & right.
   */
  private drawDivingSideCliffsAndFlora(): void {
    const g = this.midFloraLayer;
    if (!g) return;
    g.clear();

    const w = this.width;
    const h = this.height;
    const vSegs = 26;

    // 1. Midground parallax vertical reef/cliff ledges on left & right margins
    const leftMidW = Math.min(30, w * 0.025);
    const rightMidW = Math.min(42, w * 0.034);
    g.fillStyle(this.palette.midRidgeColor, 0.78);

    g.beginPath();
    g.moveTo(0, 0);
    for (let i = 0; i <= vSegs; i++) {
      const y = (i / vSegs) * h;
      const wy = y + this.midWallScrollY;
      const jut =
        leftMidW +
        Math.sin(wy * 0.019 + 0.7) * 10 +
        Math.cos(wy * 0.043) * 5;
      g.lineTo(Math.max(4, jut), y);
    }
    g.lineTo(0, h);
    g.closePath();
    g.fillPath();

    g.beginPath();
    g.moveTo(w, 0);
    for (let i = 0; i <= vSegs; i++) {
      const y = (i / vSegs) * h;
      const wy = y + this.midWallScrollY + 310;
      const jut =
        rightMidW +
        Math.sin(wy * 0.018 + 2.3) * 13 +
        Math.cos(wy * 0.041 + 0.9) * 6;
      g.lineTo(w - Math.max(6, jut), y);
    }
    g.lineTo(w, h);
    g.closePath();
    g.fillPath();

    // 2. Upward-scrolling side flora & cliff outcrops (kelp ribbons, sea fans, ledges)
    for (const sf of this.sideFeatures) {
      if (sf.y < -120 || sf.y > h + 120) continue;

      const isLeft = sf.side === 'left';
      const dir = isLeft ? 1 : -1;
      const wallX = isLeft ? 12 : w - 14;

      if (sf.kind === 'kelp') {
        const rootX = isLeft ? 16 : w - 20;
        const stalkH = sf.size;
        g.lineStyle(3.2, this.palette.kelpColor, 0.86);
        g.beginPath();
        g.moveTo(rootX, sf.y);
        const samples = 8;
        for (let s = 1; s <= samples; s++) {
          const t = s / samples;
          const pt = sampleKelpBezierPoint(
            rootX,
            sf.y,
            stalkH,
            this.timeSec,
            sf.phase,
            t,
          );
          const leanedX = pt.x + dir * t * 14;
          g.lineTo(leanedX, pt.y);
        }
        g.strokePath();

        g.fillStyle(this.palette.kelpHighlight, 0.46);
        for (let b = 2; b <= sf.blades; b++) {
          const t = b / (sf.blades + 1);
          const pt = sampleKelpBezierPoint(
            rootX,
            sf.y,
            stalkH,
            this.timeSec,
            sf.phase,
            t,
          );
          const lx = pt.x + dir * t * 14;
          const sideSign = b % 2 === 0 ? 1 : -1;
          const bladeLen = (1 - t * 0.4) * 12;
          g.fillTriangle(
            lx,
            pt.y - 2,
            lx + sideSign * bladeLen,
            pt.y - 6,
            lx,
            pt.y + 3,
          );
        }
      } else if (sf.kind === 'seafan') {
        const sway = Math.sin(this.timeSec * 1.5 + sf.phase) * 4;
        g.lineStyle(2.4, this.palette.coralAccentColor, 0.78);
        for (let branch = -2; branch <= 2; branch++) {
          const reach = (22 + Math.abs(branch) * 3) * (sf.size / 70);
          g.beginPath();
          g.moveTo(wallX, sf.y);
          g.lineTo(
            wallX + dir * reach,
            sf.y + branch * 7 + sway,
          );
          g.strokePath();
        }
        if (this.palette.bioluminescent) {
          g.fillStyle(this.palette.kelpHighlight, 0.55);
          g.fillCircle(wallX + dir * 20, sf.y + sway, 2.8);
        }
      } else {
        // Jagged rocky canyon shelf outcrop scrolling upward
        const shelfW = 24 + (sf.id % 3) * 8;
        g.fillStyle(this.palette.midRidgeColor, 0.92);
        g.fillTriangle(
          isLeft ? 0 : w,
          sf.y - 16,
          wallX + dir * shelfW,
          sf.y - 3,
          isLeft ? 0 : w,
          sf.y + 18,
        );
      }
    }
  }

  /**
   * L4 (-18) ONLY for `BossScene` (`showSeabed === true`):
   * Dramatic ocean floor across the bottom ~24–25% of the viewport with jagged
   * abyssal rocks, sunken leviathan ribs/shipwreck timbers, deep sponges, and
   * glowing hydrothermal vent chimneys.
   */
  private drawBossSeabedFloor(): void {
    const g = this.midFloraLayer;
    if (!g) return;
    g.clear();

    const w = this.width;
    const h = this.height;
    const floorBase = h * 0.81;
    const segs = 32;

    // 1. Jagged abyssal basalt seabed contour (bottom ~22–25% of viewport)
    g.fillStyle(this.palette.midRidgeColor, 0.98);
    g.beginPath();
    g.moveTo(0, h);
    for (let i = 0; i <= segs; i++) {
      const x = (i / segs) * w;
      const contour =
        Math.sin(x * 0.008 + 0.5) * (h * 0.032) +
        Math.cos(x * 0.021) * (h * 0.016);
      g.lineTo(x, floorBase - contour);
    }
    g.lineTo(w, h);
    g.closePath();
    g.fillPath();

    // Darker foreground trench sediment shelf
    g.fillStyle(0x090611, 0.96);
    g.beginPath();
    g.moveTo(0, h);
    for (let i = 0; i <= 24; i++) {
      const x = (i / 24) * w;
      const rise = Math.sin(x * 0.012 + 1.9) * (h * 0.018);
      g.lineTo(x, h * 0.9 - rise);
    }
    g.lineTo(w, h);
    g.closePath();
    g.fillPath();

    // 2. Ancient sunken leviathan ribcage / shipwreck hull ribs in mid-trench
    const wreckCenterX = w * 0.49;
    const wreckBaseY = h * 0.86;
    g.lineStyle(4.2, 0x334155, 0.82);
    for (let r = -2; r <= 2; r++) {
      const rx = wreckCenterX + r * 22;
      const ribH = 38 - Math.abs(r) * 5;
      const tilt = r * 4;
      g.beginPath();
      g.moveTo(rx, wreckBaseY + 8);
      g.lineTo(rx + tilt * 0.5, wreckBaseY - ribH * 0.6);
      g.lineTo(rx + tilt + (r <= 0 ? 10 : -10), wreckBaseY - ribH);
      g.strokePath();
    }

    // 3. Hydrothermal black-smoker vent chimneys & basalt spires
    const ventPositions = [
      { nx: 0.18, spireH: 64, vent: true },
      { nx: 0.3, spireH: 46, vent: false },
      { nx: 0.38, spireH: 72, vent: true },
      { nx: 0.6, spireH: 68, vent: true },
      { nx: 0.71, spireH: 50, vent: false },
      { nx: 0.8, spireH: 76, vent: true },
      { nx: 0.91, spireH: 48, vent: false },
    ];

    for (let i = 0; i < ventPositions.length; i++) {
      const vp = ventPositions[i];
      const fx = vp.nx * w;
      const baseY = h * 0.88;
      const topY = baseY - vp.spireH;

      g.fillStyle(0x161122, 0.98);
      if (vp.vent) {
        // Flared volcanic vent chimney stack
        g.beginPath();
        g.moveTo(fx - 26, h);
        g.lineTo(fx - 11, topY);
        g.lineTo(fx + 11, topY);
        g.lineTo(fx + 26, h);
        g.closePath();
        g.fillPath();

        // Pulsing molten magma rim + rising vent bubbles
        const glowPulse = 0.62 + 0.32 * Math.sin(this.timeSec * 2.6 + i * 1.3);
        g.fillStyle(0xf97316, glowPulse);
        g.fillEllipse(fx, topY + 2, 18, 6);
        g.fillStyle(0xfef08a, glowPulse * 0.85);
        g.fillEllipse(fx, topY + 2, 9, 3);
      } else {
        // Jagged abyssal basalt crag + glowing deep-sea tube sponge cluster
        g.fillTriangle(fx - 22, h, fx + 22, h, fx + (i % 2 === 0 ? -5 : 5), topY);
        g.lineStyle(3.2, 0x22d3ee, 0.45);
        for (const dx of [-6, 0, 6]) {
          g.beginPath();
          g.moveTo(fx + dx, baseY - 6);
          g.lineTo(fx + dx * 1.3, baseY - 22 - Math.abs(dx));
          g.strokePath();
        }
      }
    }

    // 4. Deep-trench swaying kelp/tube fronds anchored to the Boss ocean floor
    for (const stalk of this.seabedKelp) {
      const rootX = stalk.normX * w;
      const rootY = h - 10;
      const stalkH = stalk.heightFrac * h;
      g.lineStyle(3.0, this.palette.kelpColor, 0.85);
      g.beginPath();
      g.moveTo(rootX, rootY);
      for (let s = 1; s <= 8; s++) {
        const pt = sampleKelpBezierPoint(
          rootX,
          rootY,
          stalkH,
          this.timeSec,
          stalk.phase,
          s / 8,
        );
        g.lineTo(pt.x, pt.y);
      }
      g.strokePath();
    }
  }

  /**
   * L4.5 (-12): Upward-streaming dive bubbles, marine snow / glowing
   * bioluminescent plankton motes, and subtle vertical dive-current streaks.
   */
  private drawDiveStreamParticles(): void {
    const g = this.diveStreamLayer;
    if (!g) return;
    g.clear();

    for (const p of this.diveParticles) {
      if (p.y < -28 || p.y > this.height + 28) continue;

      if (p.kind === 'streak') {
        g.lineStyle(1.2, p.tint, p.alpha);
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(p.x, p.y + p.radius);
        g.strokePath();
      } else if (p.kind === 'bubble') {
        g.lineStyle(1.15, p.tint, p.alpha);
        g.fillStyle(0xffffff, p.alpha * 0.35);
        g.fillCircle(p.x, p.y, p.radius);
        g.strokeCircle?.(p.x, p.y, p.radius);
        g.fillStyle(0xffffff, Math.min(0.85, p.alpha * 1.4));
        g.fillCircle(p.x - p.radius * 0.32, p.y - p.radius * 0.32, Math.max(0.8, p.radius * 0.28));
      } else {
        const pulse = this.palette.bioluminescent
          ? 0.55 + 0.45 * Math.sin(this.timeSec * 2.4 + p.phase)
          : 0.85;
        const a = p.alpha * pulse;
        if (this.palette.bioluminescent) {
          g.fillStyle(p.tint, a * 0.26);
          g.fillCircle(p.x, p.y, p.radius * 2.2);
        }
        g.fillStyle(p.tint, a);
        g.fillCircle(p.x, p.y, p.radius);
      }
    }
  }
}
