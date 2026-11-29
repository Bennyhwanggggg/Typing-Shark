/**
 * UnderwaterBackdrop — vibrant 6-zone multi-layer ocean compositor.
 *
 * Layers (back to front, all behind gameplay at depth >= 0):
 * - L0 (-50): `backdrop_gradient` 4-stop bathymetric gradient CanvasTexture
 * - L1 (-42): Swaying volumetric god-rays (Zones 1–4), abyssal veil (Zone 5),
 *             and rising hydrothermal vent plumes (Zone 6)
 * - L2 (-35): Animated surface sine ripples & scrolling seafloor caustic web
 * - L3 (-28): Far parallax seamount ridge (6 px/s) + distant micro-shoal silhouettes
 * - L4 (-18): Midground seabed + swaying Bezier kelp fronds + coral / basalt silhouettes
 * - L5 ( -8): Marine snow / bioluminescent motes + seabed bubble vents
 */
import Phaser from 'phaser';
import { CREATURES_ATLAS_KEY } from './AtlasBuilder';

export const BACKDROP_GRADIENT_KEY = 'backdrop_gradient';

export type OceanZoneIndex = 1 | 2 | 3 | 4 | 5 | 6;

export interface OceanZonePalette {
  zone: OceanZoneIndex;
  name: string;
  /** 4 vertical bathymetric hex stops from surface (0) to seafloor (1). */
  gradientStops: [number, number, number, number];
  rayColor: number;
  rayMaxAlpha: number;
  rayCount: number;
  ventPlumes: boolean;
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

export const OCEAN_ZONES: Record<OceanZoneIndex, OceanZonePalette> = {
  1: {
    zone: 1,
    name: 'Sunlit Shallows',
    gradientStops: [0x22d3ee, 0x089fd0, 0x056293, 0x053659],
    rayColor: 0xdff9ff,
    rayMaxAlpha: 0.16,
    rayCount: 7,
    ventPlumes: false,
    surfaceRippleAlpha: 0.24,
    causticAlpha: 0.16,
    farRidgeColor: 0x084c76,
    midRidgeColor: 0x063455,
    kelpDensity: 5,
    kelpColor: 0x0d9488,
    kelpHighlight: 0x2dd4bf,
    coralStyle: 'coral',
    coralAccentColor: 0x0e7490,
    moteTints: [0xfef9c3, 0xbae6fd, 0xffffff],
    bioluminescent: false,
  },
  2: {
    zone: 2,
    name: 'Coral Gardens',
    gradientStops: [0x0ea5e9, 0x027ec2, 0x064c84, 0x05284f],
    rayColor: 0xbae6fd,
    rayMaxAlpha: 0.14,
    rayCount: 6,
    ventPlumes: false,
    surfaceRippleAlpha: 0.2,
    causticAlpha: 0.14,
    farRidgeColor: 0x093e6d,
    midRidgeColor: 0x07294d,
    kelpDensity: 6,
    kelpColor: 0x0f766e,
    kelpHighlight: 0x14b8a6,
    coralStyle: 'coral',
    coralAccentColor: 0x155e75,
    moteTints: [0xe0f2fe, 0x67e8f9, 0xfde68a],
    bioluminescent: false,
  },
  3: {
    zone: 3,
    name: 'Kelp Forest',
    gradientStops: [0x11999e, 0x0c6e78, 0x074654, 0x042330],
    rayColor: 0x99f6e4,
    rayMaxAlpha: 0.13,
    rayCount: 6,
    ventPlumes: false,
    surfaceRippleAlpha: 0.16,
    causticAlpha: 0.12,
    farRidgeColor: 0x083b48,
    midRidgeColor: 0x052631,
    kelpDensity: 11,
    kelpColor: 0x0f766e,
    kelpHighlight: 0x34d399,
    coralStyle: 'kelp',
    coralAccentColor: 0x115e59,
    moteTints: [0xa7f3d0, 0x99f6e4, 0xfef08a],
    bioluminescent: false,
  },
  4: {
    zone: 4,
    name: 'Twilight Drop-off',
    gradientStops: [0x1d4ed8, 0x16357a, 0x0d1e4d, 0x050d26],
    rayColor: 0x60a5fa,
    rayMaxAlpha: 0.065,
    rayCount: 5,
    ventPlumes: false,
    surfaceRippleAlpha: 0.08,
    causticAlpha: 0.06,
    farRidgeColor: 0x0d1b42,
    midRidgeColor: 0x07102c,
    kelpDensity: 4,
    kelpColor: 0x1e3a5f,
    kelpHighlight: 0x38bdf8,
    coralStyle: 'basalt',
    coralAccentColor: 0x1e293b,
    moteTints: [0x67e8f9, 0x818cf8, 0xc4b5fd],
    bioluminescent: true,
  },
  5: {
    zone: 5,
    name: 'Midnight Abyss',
    gradientStops: [0x0d1e47, 0x081330, 0x050a1d, 0x02040c],
    rayColor: 0x38bdf8,
    rayMaxAlpha: 0.03,
    rayCount: 4,
    ventPlumes: false,
    surfaceRippleAlpha: 0.02,
    causticAlpha: 0.04,
    farRidgeColor: 0x091128,
    midRidgeColor: 0x040817,
    kelpDensity: 3,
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
    gradientStops: [0x071126, 0x050b1b, 0x0a0e22, 0x220f18],
    rayColor: 0xf97316,
    rayMaxAlpha: 0.11,
    rayCount: 5,
    ventPlumes: true,
    surfaceRippleAlpha: 0,
    causticAlpha: 0.07,
    farRidgeColor: 0x0d1326,
    midRidgeColor: 0x140c18,
    kelpDensity: 2,
    kelpColor: 0x1f2937,
    kelpHighlight: 0xfb923c,
    coralStyle: 'vents',
    coralAccentColor: 0x7c2d12,
    moteTints: [0xfb923c, 0x38bdf8, 0xfde047],
    bioluminescent: true,
  },
};

export function parseLevelNumber(levelId?: string): number {
  if (!levelId) return 1;
  const m = /(\d+)/.exec(levelId);
  if (!m) return 1;
  const n = Number.parseInt(m[1], 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

/** Maps Levels 1..30 into canonical Depth Zones 1..6 (5 levels per zone). */
export function levelIdToZoneIndex(levelId?: string): OceanZoneIndex {
  const n = Math.min(30, Math.max(1, parseLevelNumber(levelId)));
  return Math.min(6, Math.max(1, Math.ceil(n / 5))) as OceanZoneIndex;
}

/**
 * Maps Levels 1..30 to a continuous bathymetric depth parameter in `[1.0, 6.0]`
 * so sub-levels within a zone gently deepen toward the next ocean stratum.
 */
export function levelIdToContinuousDepth(levelId?: string): number {
  const n = Math.min(30, Math.max(1, parseLevelNumber(levelId)));
  const zoneIdx = Math.ceil(n / 5);
  const subProgress = ((n - 1) % 5) / 5; // 0..0.8 within zone
  return Math.min(6, zoneIdx + subProgress * 0.45);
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

  return {
    ...a,
    gradientStops: [
      lerpRgbColor(a.gradientStops[0], b.gradientStops[0], frac),
      lerpRgbColor(a.gradientStops[1], b.gradientStops[1], frac),
      lerpRgbColor(a.gradientStops[2], b.gradientStops[2], frac),
      lerpRgbColor(a.gradientStops[3], b.gradientStops[3], frac),
    ],
    rayColor: lerpRgbColor(a.rayColor, b.rayColor, frac),
    rayMaxAlpha: a.rayMaxAlpha + (b.rayMaxAlpha - a.rayMaxAlpha) * frac,
    surfaceRippleAlpha:
      a.surfaceRippleAlpha + (b.surfaceRippleAlpha - a.surfaceRippleAlpha) * frac,
    causticAlpha: a.causticAlpha + (b.causticAlpha - a.causticAlpha) * frac,
    farRidgeColor: lerpRgbColor(a.farRidgeColor, b.farRidgeColor, frac),
    midRidgeColor: lerpRgbColor(a.midRidgeColor, b.midRidgeColor, frac),
    kelpColor: lerpRgbColor(a.kelpColor, b.kelpColor, frac),
    kelpHighlight: lerpRgbColor(a.kelpHighlight, b.kelpHighlight, frac),
    coralAccentColor: lerpRgbColor(a.coralAccentColor, b.coralAccentColor, frac),
  };
}

/**
 * Evaluates a swaying cubic-Bezier kelp frond point `(x, y)` at normalized
 * height `t` in `[0, 1]` (`t = 0` holdfast root on seabed, `t = 1` tip).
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

interface KelpStalk {
  normX: number;
  heightFrac: number;
  phase: number;
  blades: number;
}

interface DistantFish {
  x: number;
  normY: number;
  speed: number;
  scale: number;
  phase: number;
}

export interface UnderwaterBackdropOptions {
  levelId?: string;
  zoneOverride?: number;
}

export class UnderwaterBackdrop {
  private readonly scene: Phaser.Scene;
  private palette: OceanZonePalette;
  private continuousDepth: number;
  private width: number;
  private height: number;
  private timeSec = 0;
  private ridgeScrollPx = 0;
  private paused = false;

  private gradientImage?: Phaser.GameObjects.Image;
  private fallbackBgRect?: Phaser.GameObjects.Rectangle;
  private raysLayer?: Phaser.GameObjects.Graphics;
  private causticsLayer?: Phaser.GameObjects.Graphics;
  private farRidgeLayer?: Phaser.GameObjects.Graphics;
  private midFloraLayer?: Phaser.GameObjects.Graphics;
  private motesEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  private seabedBubblesEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;

  private readonly kelpStalks: KelpStalk[] = [];
  private readonly distantShoal: DistantFish[] = [];

  constructor(scene: Phaser.Scene, opts: UnderwaterBackdropOptions = {}) {
    this.scene = scene;
    this.width = scene.scale?.width || 1280;
    this.height = scene.scale?.height || 720;

    this.continuousDepth =
      opts.zoneOverride !== undefined
        ? Math.max(1, Math.min(6, opts.zoneOverride))
        : levelIdToContinuousDepth(opts.levelId);
    this.palette = interpolateZonePalette(this.continuousDepth);

    this.seedFloraAndShoal();
    this.createLayers();
    this.redrawDynamicLayers();
  }

  getPalette(): OceanZonePalette {
    return this.palette;
  }

  getContinuousDepth(): number {
    return this.continuousDepth;
  }

  getTimeSec(): number {
    return this.timeSec;
  }

  setDepthZone(continuousDepth: number): void {
    this.continuousDepth = Math.max(1, Math.min(6, continuousDepth));
    this.palette = interpolateZonePalette(this.continuousDepth);
    this.seedFloraAndShoal();
    this.paintGradientTexture();
    this.rebuildParticles();
    this.redrawDynamicLayers();
  }

  resize(width: number, height: number): void {
    this.width = Math.max(320, width);
    this.height = Math.max(240, height);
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
    if (this.paused || dtSec <= 0) return;

    this.timeSec += dtSec;
    this.ridgeScrollPx = (this.ridgeScrollPx + 6 * dtSec) % 2400;

    for (const fish of this.distantShoal) {
      fish.x -= fish.speed * dtSec;
      if (fish.x < -60) {
        fish.x = this.width + 60;
      }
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
    this.motesEmitter?.destroy?.();
    this.seabedBubblesEmitter?.destroy?.();
  }

  // ── Internal Layer Construction & Painting ─────────────────────────────────

  private seedFloraAndShoal(): void {
    this.kelpStalks.length = 0;
    const count = this.palette.kelpDensity;
    for (let i = 0; i < count; i++) {
      const base = (i + 0.5) / count;
      const jitter = Math.sin(i * 7.13 + this.palette.zone) * (0.35 / count);
      const isKelpZone = this.palette.coralStyle === 'kelp';
      this.kelpStalks.push({
        normX: Math.max(0.04, Math.min(0.96, base + jitter)),
        heightFrac: isKelpZone
          ? 0.34 + ((i * 37) % 10) * 0.032
          : 0.14 + ((i * 29) % 8) * 0.02,
        phase: i * 1.37,
        blades: isKelpZone ? 9 : 5,
      });
    }

    if (this.distantShoal.length === 0) {
      for (let i = 0; i < 6; i++) {
        this.distantShoal.push({
          x: ((i * 233) % 1000) * (this.width / 1000),
          normY: 0.22 + ((i * 19) % 50) * 0.01,
          speed: 9 + (i % 3) * 4,
          scale: 0.55 + (i % 3) * 0.2,
          phase: i * 1.9,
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

    // Subtle upper skylight bloom (Zones 1–3) or seafloor hydrothermal glow (Zone 6)
    if (this.palette.ventPlumes) {
      const ventGlow = ctx.createRadialGradient(texW * 0.5, texH, 2, texW * 0.5, texH, texH * 0.42);
      ventGlow.addColorStop(0, 'rgba(249, 115, 22, 0.26)');
      ventGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = ventGlow;
      ctx.fillRect(0, 0, texW, texH);
    } else if (this.palette.surfaceRippleAlpha > 0.05) {
      const sunBloom = ctx.createRadialGradient(texW * 0.45, 0, 2, texW * 0.45, 0, texH * 0.5);
      sunBloom.addColorStop(0, 'rgba(224, 249, 255, 0.28)');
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

    this.motesEmitter = this.scene.add.particles(0, 0, CREATURES_ATLAS_KEY, {
      frame: 'marine_snow',
      x: { min: 0, max: this.width },
      y: { min: 0, max: this.height },
      speedX: { min: -16, max: -4 },
      speedY: this.palette.bioluminescent ? { min: -14, max: 10 } : { min: 4, max: 18 },
      scale: this.palette.bioluminescent
        ? { start: 0.7, end: 0.15 }
        : { start: 0.48, end: 0.12 },
      alpha: this.palette.bioluminescent
        ? { start: 0.72, end: 0 }
        : { start: 0.42, end: 0 },
      tint: this.palette.moteTints,
      lifespan: { min: 4200, max: 7800 },
      frequency: this.palette.bioluminescent ? 150 : 210,
      quantity: 1,
      blendMode: 'ADD',
    });
    this.motesEmitter.setDepth?.(-8);

    this.seabedBubblesEmitter = this.scene.add.particles(0, 0, CREATURES_ATLAS_KEY, {
      frame: 'bubble_sm',
      x: { min: 40, max: this.width - 40 },
      y: this.height + 8,
      speedY: { min: -62, max: -28 },
      speedX: { min: -9, max: 9 },
      scale: { min: 0.26, max: 0.52 },
      alpha: { start: 0.45, end: 0 },
      lifespan: { min: 4500, max: 8500 },
      frequency: 360,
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
    this.drawFarRidgeAndShoals();
    this.drawMidgroundFloraAndCoral();
  }

  /** L1 (-42): Swaying volumetric sunbeams OR Zone 6 seafloor hydrothermal plumes. */
  private drawVolumetricRaysOrVents(): void {
    const g = this.raysLayer;
    if (!g) return;
    g.clear();

    const w = this.width;
    const h = this.height;
    const count = this.palette.rayCount;

    if (this.palette.ventPlumes) {
      for (let i = 0; i < count; i++) {
        const vx = w * ((i + 0.6) / (count + 0.2));
        const sway = Math.sin(this.timeSec * 0.9 + i * 1.7) * 28;
        const pulse = 0.65 + 0.35 * Math.sin(this.timeSec * 1.3 + i);
        const alpha = this.palette.rayMaxAlpha * pulse;
        const topY = h * (0.42 + (i % 2) * 0.12);

        g.fillStyle(i % 2 === 0 ? 0xf97316 : 0x14b8a6, alpha);
        g.beginPath();
        g.moveTo(vx - 14, h);
        g.lineTo(vx + sway - 46, topY);
        g.lineTo(vx + sway + 46, topY);
        g.lineTo(vx + 14, h);
        g.closePath();
        g.fillPath();
      }
      return;
    }

    if (this.palette.rayMaxAlpha <= 0.005) return;

    for (let i = 0; i < count; i++) {
      const originX = w * (0.08 + (i / Math.max(1, count - 1)) * 0.84);
      const swayDeg = Math.sin(this.timeSec * 0.42 + i * 1.15) * 3.5;
      const swayRad = (swayDeg * Math.PI) / 180 + 0.18; // angled sunbeam slant
      const breathe = 0.55 + 0.45 * Math.sin(this.timeSec * 0.68 + i * 2.1);
      const alpha = this.palette.rayMaxAlpha * breathe;

      const topHalfW = 20 + (i % 3) * 9;
      const botHalfW = topHalfW * 2.65;
      const beamLen = h * 0.92;
      const botCenterX = originX + Math.tan(swayRad) * beamLen;

      g.fillStyle(this.palette.rayColor, alpha);
      g.beginPath();
      g.moveTo(originX - topHalfW, -20);
      g.lineTo(originX + topHalfW, -20);
      g.lineTo(botCenterX + botHalfW, beamLen);
      g.lineTo(botCenterX - botHalfW, beamLen);
      g.closePath();
      g.fillPath();
    }
  }

  /** L2 (-35): Dual overlapping surface sine-ribbons & scrolling seabed caustics. */
  private drawSurfaceRipplesAndCaustics(): void {
    const g = this.causticsLayer;
    if (!g) return;
    g.clear();

    const w = this.width;
    const h = this.height;
    const steps = 28;

    if (this.palette.surfaceRippleAlpha > 0.01) {
      for (let band = 0; band < 2; band++) {
        const baseY = 18 + band * 16;
        const alpha = this.palette.surfaceRippleAlpha * (band === 0 ? 1 : 0.62);
        g.lineStyle(band === 0 ? 3.2 : 2.0, 0xe0f2fe, alpha);
        g.beginPath();
        for (let s = 0; s <= steps; s++) {
          const x = (s / steps) * w;
          const y =
            baseY +
            Math.sin(x * 0.018 + this.timeSec * (1.5 + band * 0.4) + band) * 5 +
            Math.cos(x * 0.034 - this.timeSec * 1.1) * 2.5;
          if (s === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.strokePath();
      }
    }

    if (this.palette.causticAlpha > 0.01) {
      const floorY = h - 38;
      const causticCol = this.palette.ventPlumes ? 0xfb923c : 0x7ef9ff;
      g.lineStyle(1.6, causticCol, this.palette.causticAlpha);
      for (let web = 0; web < 2; web++) {
        g.beginPath();
        for (let s = 0; s <= steps; s++) {
          const x = (s / steps) * w;
          const phase = (x + this.ridgeScrollPx * (1.4 + web * 0.5)) * 0.022;
          const y =
            floorY +
            web * 12 +
            Math.sin(phase + this.timeSec * 1.8) * 6 * Math.cos(phase * 0.6 - this.timeSec);
          if (s === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.strokePath();
      }
    }
  }

  /** L3 (-28): Far parallax seamount ridge (6 px/s) + distant ambient fish silhouettes. */
  private drawFarRidgeAndShoals(): void {
    const g = this.farRidgeLayer;
    if (!g) return;
    g.clear();

    const w = this.width;
    const h = this.height;
    const baseLine = h * 0.82;
    const segs = 32;

    g.fillStyle(this.palette.farRidgeColor, 0.85);
    g.beginPath();
    g.moveTo(0, h);
    for (let i = 0; i <= segs; i++) {
      const x = (i / segs) * w;
      const wx = x + this.ridgeScrollPx;
      const ridgeH =
        Math.sin(wx * 0.0045) * (h * 0.065) +
        Math.cos(wx * 0.011 + 1.3) * (h * 0.032) +
        Math.sin(wx * 0.023) * (h * 0.014);
      g.lineTo(x, baseLine - ridgeH);
    }
    g.lineTo(w, h);
    g.closePath();
    g.fillPath();

    // Distant ambient micro-shoal silhouettes
    g.fillStyle(this.palette.farRidgeColor, 0.55);
    for (const fish of this.distantShoal) {
      const fy =
        fish.normY * h + Math.sin(this.timeSec * 1.2 + fish.phase) * 6;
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

  /** L4 (-18): Midground seafloor + swaying Bezier kelp fronds + coral / basalt spires. */
  private drawMidgroundFloraAndCoral(): void {
    const g = this.midFloraLayer;
    if (!g) return;
    g.clear();

    const w = this.width;
    const h = this.height;
    const floorBase = h * 0.91;
    const segs = 28;

    // 1. Midground reef / trench floor contour
    g.fillStyle(this.palette.midRidgeColor, 0.96);
    g.beginPath();
    g.moveTo(0, h);
    for (let i = 0; i <= segs; i++) {
      const x = (i / segs) * w;
      const wx = x + this.ridgeScrollPx * 1.85;
      const contour =
        Math.sin(wx * 0.007 + 0.5) * (h * 0.035) +
        Math.cos(wx * 0.017) * (h * 0.018);
      g.lineTo(x, floorBase - contour);
    }
    g.lineTo(w, h);
    g.closePath();
    g.fillPath();

    // 2. Coral mounds / Staghorn branches (Z1–Z2) OR Basalt Spires / Vents (Z4–Z6)
    const featureCount = 7;
    for (let i = 0; i < featureCount; i++) {
      const fx = ((i + 0.5) / featureCount) * w;
      const fy = h - 18;

      if (this.palette.coralStyle === 'coral' || this.palette.coralStyle === 'kelp') {
        // Brain coral dome + branching staghorn arms
        g.fillStyle(this.palette.coralAccentColor, 0.88);
        if (i % 2 === 0) {
          g.fillCircle(fx, fy + 6, 22 + (i % 3) * 5);
        } else {
          g.lineStyle(5, this.palette.coralAccentColor, 0.9);
          for (const dir of [-1, 0, 1]) {
            const sway = Math.sin(this.timeSec * 0.8 + i + dir) * 2.5;
            g.beginPath();
            g.moveTo(fx, fy + 10);
            g.lineTo(fx + dir * 16 + sway, fy - 26 - Math.abs(dir) * 6);
            g.strokePath();
          }
        }
      } else {
        // Jagged basalt spires & hydrothermal vent chimneys
        const spireH = 44 + (i % 3) * 24;
        g.fillStyle(this.palette.midRidgeColor, 0.98);
        g.fillTriangle(fx - 22, h, fx + 22, h, fx + (i % 2 === 0 ? -4 : 4), h - spireH);

        if (this.palette.coralStyle === 'vents') {
          g.fillStyle(0xf97316, 0.55 + 0.25 * Math.sin(this.timeSec * 2.4 + i));
          g.fillCircle(fx + (i % 2 === 0 ? -4 : 4), h - spireH + 4, 4.5);
        }
      }
    }

    // 3. Swaying procedural cubic-Bezier kelp fronds with alternating leaf blades
    const stalkSamples = 10;
    for (const stalk of this.kelpStalks) {
      const rootX = stalk.normX * w;
      const rootY = h - 8;
      const stalkH = stalk.heightFrac * h;

      g.lineStyle(3.4, this.palette.kelpColor, 0.9);
      g.beginPath();
      let prevPt = { x: rootX, y: rootY };
      g.moveTo(prevPt.x, prevPt.y);

      for (let s = 1; s <= stalkSamples; s++) {
        const t = s / stalkSamples;
        const pt = sampleKelpBezierPoint(
          rootX,
          rootY,
          stalkH,
          this.timeSec,
          stalk.phase,
          t,
        );
        g.lineTo(pt.x, pt.y);
        prevPt = pt;
      }
      g.strokePath();

      // Alternating kelp pneumatocyst/leaf blades along the swaying Bezier stem
      g.fillStyle(this.palette.kelpHighlight, 0.48);
      for (let b = 2; b <= stalk.blades; b++) {
        const t = b / (stalk.blades + 1);
        const pt = sampleKelpBezierPoint(
          rootX,
          rootY,
          stalkH,
          this.timeSec,
          stalk.phase,
          t,
        );
        const side = b % 2 === 0 ? 1 : -1;
        const bladeLen = (1 - t * 0.45) * 16;
        const flutter = Math.sin(this.timeSec * 2.1 + stalk.phase + b) * 3;
        g.fillTriangle(
          pt.x,
          pt.y - 3,
          pt.x + side * bladeLen,
          pt.y - 7 + flutter,
          pt.x,
          pt.y + 4,
        );
      }
    }
  }
}
