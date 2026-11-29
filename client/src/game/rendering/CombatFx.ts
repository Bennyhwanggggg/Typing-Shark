/**
 * CombatFx — ballistic harpoon streaks, 6-segment jagged lightning bolts,
 * 3-tick X-ray skeleton electrocution strobes, jaw-chomp + crimson shake +
 * +90 px mercy pushback waves, and continuous DiverRig flipper kick +
 * regulator bubble bursts.
 */
import Phaser from 'phaser';
import type { Enemy } from '../entities/Enemy';
import { ATLAS_DPR, CREATURES_ATLAS_KEY } from './AtlasBuilder';
import type { CreatureRig } from './CreatureRig';

export const HARPOON_FLIGHT_MS = 65;
export const LIGHTNING_SEGMENT_COUNT = 6;
export const XRAY_STROBE_TICKS = 3;
export const XRAY_HALF_STEP_MS = 55;
export const MERCY_RADIUS_PX = 140;
export const MERCY_PUSHBACK_PX = 90;
export const REGULATOR_BUBBLE_INTERVAL_SEC = 2.8;

export interface Point2D {
  x: number;
  y: number;
}

export interface PolylineBolt {
  main: Point2D[];
  forks: Point2D[][];
}

/**
 * Deterministically (when `seed` is supplied) constructs a 6-segment jagged
 * lightning bolt between `(x0, y0)` and `(x1, y1)` plus subtle fork branches.
 */
export function buildLightningBolt(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  segments: number = LIGHTNING_SEGMENT_COUNT,
  jitterPx = 18,
  seed?: number,
): PolylineBolt {
  const count = Math.max(2, Math.round(segments));
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  let s = seed !== undefined ? (Math.abs(Math.round(seed)) + 1) * 2654435761 : 0;
  const randSigned = (): number => {
    if (seed === undefined) return Math.random() * 2 - 1;
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };

  const main: Point2D[] = [{ x: x0, y: y0 }];
  for (let i = 1; i < count; i++) {
    const t = i / count;
    // Parabolic envelope keeps endpoints pinned cleanly at diver & target
    const env = Math.sin(Math.PI * t);
    const offset = randSigned() * jitterPx * env;
    main.push({
      x: x0 + dx * t + nx * offset,
      y: y0 + dy * t + ny * offset,
    });
  }
  main.push({ x: x1, y: y1 });

  const forks: Point2D[][] = [];
  if (count >= 4) {
    for (const idx of [2, 4]) {
      if (idx >= main.length - 1) continue;
      const origin = main[idx];
      const side = randSigned() >= 0 ? 1 : -1;
      const forkLen = Math.min(42, len * 0.2);
      const mid: Point2D = {
        x: origin.x + (dx / len) * forkLen * 0.55 + nx * side * jitterPx * 0.65,
        y: origin.y + (dy / len) * forkLen * 0.55 + ny * side * jitterPx * 0.65,
      };
      const tip: Point2D = {
        x: origin.x + (dx / len) * forkLen + nx * side * jitterPx * 1.15,
        y: origin.y + (dy / len) * forkLen + ny * side * jitterPx * 1.15,
      };
      forks.push([origin, mid, tip]);
    }
  }

  return { main, forks };
}

export interface MercyPushable {
  id: number;
  x: number;
  visual: { x: number };
  rig?: Pick<CreatureRig, 'applyMercyBoost'>;
}

/**
 * Pushes every surviving enemy inside `[0, diverX + mercyRadiusPx]` rightward
 * by `+pushbackPx` (`+90 px` default) so stacked threats cannot drain 2 lives
 * on consecutive frames. Keeps `enemy.x === enemy.visual.x` synchronized.
 */
export function applyMercyPushbackWave(
  enemies: readonly MercyPushable[],
  diverX: number,
  mercyRadiusPx: number = MERCY_RADIUS_PX,
  pushbackPx: number = MERCY_PUSHBACK_PX,
): number[] {
  const pushedIds: number[] = [];
  const thresholdX = diverX + mercyRadiusPx;

  for (const enemy of enemies) {
    if (enemy.x <= thresholdX) {
      enemy.visual.x += pushbackPx;
      enemy.x = enemy.visual.x;
      enemy.rig?.applyMercyBoost(85);
      pushedIds.push(enemy.id);
    }
  }

  return pushedIds;
}

// ── Shared Particle & Lightning Drawing Helpers ──────────────────────────────

export function emitAtlasSparks(
  scene: Phaser.Scene,
  x: number,
  y: number,
  count = 12,
  tint = 0x7ef9ff,
): void {
  if (typeof scene.add?.circle === 'function') {
    const ring = scene.add.circle(x, y, 7, undefined, 0);
    ring.setStrokeStyle?.(2.5, tint, 0.9);
    scene.tweens?.add?.({
      targets: ring,
      scale: 3.6,
      alpha: 0,
      duration: 210,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  if (
    scene.textures?.exists?.(CREATURES_ATLAS_KEY) &&
    typeof scene.add?.particles === 'function'
  ) {
    const emitter = scene.add.particles(x, y, CREATURES_ATLAS_KEY, {
      frame: 'spark_star',
      speed: { min: 65, max: 210 },
      angle: { min: 0, max: 360 },
      scale: { start: 0.65, end: 0 },
      lifespan: { min: 150, max: 310 },
      quantity: count,
      tint,
      blendMode: 'ADD',
      emitting: false,
    });
    emitter.explode?.(count, 0, 0);
    scene.time?.delayedCall?.(360, () => emitter.destroy());
  }
}

export function emitRisingBubbles(
  scene: Phaser.Scene,
  x: number,
  y: number,
  count = 5,
  large = false,
): void {
  if (
    !scene.textures?.exists?.(CREATURES_ATLAS_KEY) ||
    typeof scene.add?.particles !== 'function'
  ) {
    return;
  }
  const emitter = scene.add.particles(x, y, CREATURES_ATLAS_KEY, {
    frame: large ? ['bubble_sm', 'bubble_lg'] : 'bubble_sm',
    speedY: { min: -95, max: -38 },
    speedX: { min: -22, max: 22 },
    scale: { start: 0.55, end: 0.2 },
    alpha: { start: 0.85, end: 0 },
    lifespan: { min: 450, max: 950 },
    quantity: count,
    blendMode: 'ADD',
    emitting: false,
  });
  emitter.explode?.(count, 0, 0);
  scene.time?.delayedCall?.(1050, () => emitter.destroy());
}

export function drawJaggedLightning(
  scene: Phaser.Scene,
  bolt: PolylineBolt,
  durationMs = 160,
): Phaser.GameObjects.Graphics | null {
  if (typeof scene.add?.graphics !== 'function') return null;
  const g = scene.add.graphics();
  g.setDepth?.(45);
  if (Phaser.BlendModes?.ADD !== undefined) {
    g.setBlendMode?.(Phaser.BlendModes.ADD);
  }

  const strokePoly = (pts: Point2D[], width: number, color: number, alpha: number) => {
    if (pts.length < 2) return;
    g.lineStyle(width, color, alpha);
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      g.lineTo(pts[i].x, pts[i].y);
    }
    g.strokePath();
  };

  // Outer electric cyan corona -> mid plasma -> white-hot core
  strokePoly(bolt.main, 7.5, 0x0ea5e9, 0.36);
  strokePoly(bolt.main, 3.6, 0x5ffbf1, 0.78);
  strokePoly(bolt.main, 1.7, 0xffffff, 0.98);

  for (const fork of bolt.forks) {
    strokePoly(fork, 3.2, 0x38bdf8, 0.42);
    strokePoly(fork, 1.2, 0xffffff, 0.88);
  }

  scene.tweens?.add?.({
    targets: g,
    alpha: 0,
    duration: durationMs,
    ease: 'Quad.easeOut',
    onComplete: () => g.destroy(),
  });

  return g;
}

/**
 * Fires a snappy 65 ms harpoon bolt streak from diver spear tip to `target`,
 * triggering micro-recoil + white/cyan flash + impact sparks on arrival.
 */
export function fireHarpoonPulse(
  scene: Phaser.Scene,
  fromX: number,
  fromY: number,
  target: Enemy,
): void {
  const halfW = (target.rig?.logicalWidth ?? 72) * 0.32;
  const toX = target.x - halfW;
  const toY = target.visual.y + (target.rig?.view.y ?? 0);
  const angle = Math.atan2(toY - fromY, toX - fromX);

  // Subtle fading slipstream wake line
  if (typeof scene.add?.graphics === 'function') {
    const wake = scene.add.graphics();
    wake.setDepth?.(32);
    if (Phaser.BlendModes?.ADD !== undefined) {
      wake.setBlendMode?.(Phaser.BlendModes.ADD);
    }
    wake.lineStyle(2.2, 0x5ffbf1, 0.55);
    wake.beginPath();
    wake.moveTo(fromX, fromY);
    wake.lineTo(toX, toY);
    wake.strokePath();
    scene.tweens?.add?.({
      targets: wake,
      alpha: 0,
      duration: 110,
      ease: 'Quad.easeOut',
      onComplete: () => wake.destroy(),
    });
  }

  if (
    scene.textures?.exists?.(CREATURES_ATLAS_KEY) &&
    typeof scene.add?.image === 'function'
  ) {
    const bolt = scene.add.image(fromX, fromY, CREATURES_ATLAS_KEY, 'harpoon_bolt');
    bolt.setScale?.(1 / ATLAS_DPR);
    bolt.setRotation?.(angle);
    bolt.setDepth?.(35);
    if (Phaser.BlendModes?.ADD !== undefined) {
      bolt.setBlendMode?.(Phaser.BlendModes.ADD);
    }

    scene.tweens?.add?.({
      targets: bolt,
      x: toX,
      y: toY,
      duration: HARPOON_FLIGHT_MS,
      ease: 'Quad.easeOut',
      onComplete: () => {
        bolt.destroy();
        if (target.visual?.active !== false) {
          target.rig?.applyHarpoonMicroRecoil(22, 2.8);
          emitAtlasSparks(scene, target.x - halfW * 0.6, target.visual.y, 5, 0x5ffbf1);
        }
      },
    });
  } else {
    target.rig?.applyHarpoonMicroRecoil(22, 2.8);
  }
}

/**
 * Plays 6-segment jagged lightning from diver pack + 3-tick X-ray skeleton
 * strobe (`xray <-> body` x3 at 40 ms steps) + rising bubbles + clean dissolve.
 * Owns `enemy.visual` teardown.
 */
export function playLightningZapDeath(
  scene: Phaser.Scene,
  enemy: Enemy,
  diverOrigin?: Point2D,
  onDone?: () => void,
): void {
  enemy.stopMotion();
  const c = enemy.visual;
  const targetX = c.x;
  const targetY = c.y + (enemy.rig?.view.y ?? 0);

  if (diverOrigin) {
    const bolt = buildLightningBolt(
      diverOrigin.x,
      diverOrigin.y,
      targetX,
      targetY,
      LIGHTNING_SEGMENT_COUNT,
      18,
    );
    drawJaggedLightning(scene, bolt, 240);
  }

  emitAtlasSparks(scene, targetX, targetY, 14, 0x7ef9ff);
  emitRisingBubbles(scene, targetX, targetY, 6, true);

  // 3-tick X-ray skeleton strobe (0ms ON, 40ms OFF, 80ms ON, 120ms OFF, 160ms ON)
  enemy.rig?.setXrayMode(true);
  const totalHalfSteps = XRAY_STROBE_TICKS * 2 - 1; // 5 transitions = 3 ON ticks
  for (let step = 1; step < totalHalfSteps; step++) {
    const xrayOn = step % 2 === 0;
    scene.time?.delayedCall?.(step * XRAY_HALF_STEP_MS, () => {
      if (c.active !== false) {
        enemy.rig?.setXrayMode(xrayOn);
      }
    });
  }

  // High-frequency electric jolt shiver without wild spinning
  const baseX = c.x;
  scene.tweens?.add?.({
    targets: c,
    x: { from: baseX - 3.5, to: baseX + 3.5 },
    angle: { from: -6, to: 6 },
    duration: 32,
    yoyo: true,
    repeat: 3,
  });

  const dissolveDelay = totalHalfSteps * XRAY_HALF_STEP_MS;
  scene.tweens?.add?.({
    targets: c,
    scaleX: 0.12,
    scaleY: 0.12,
    alpha: 0,
    y: c.y - 10,
    delay: dissolveDelay,
    duration: 185,
    ease: 'Back.easeIn',
    onComplete: () => {
      c.destroy?.(true);
      onDone?.();
    },
  });
}

/**
 * Fires simultaneous branching 6-segment Shark Zapper arcs from the diver's
 * pack to every enemy on screen, triggering an expanding shockwave + 3-tick
 * X-ray skeleton death on all targets.
 */
export function playZapperDischarge(
  scene: Phaser.Scene,
  diverOrigin: Point2D,
  targets: readonly Enemy[],
): void {
  const w = scene.scale?.width || 800;
  const h = scene.scale?.height || 600;

  // Crisp cyan screen flash
  if (typeof scene.add?.rectangle === 'function') {
    const flash = scene.add
      .rectangle(0, 0, w, h, 0x7ef9ff, 0.38)
      .setOrigin(0, 0)
      .setDepth(1000);
    scene.tweens?.add?.({
      targets: flash,
      alpha: 0,
      duration: 260,
      ease: 'Cubic.easeOut',
      onComplete: () => flash.destroy(),
    });
  }

  // Expanding electric shockwave ring from diver pack
  if (typeof scene.add?.circle === 'function') {
    const wave = scene.add.circle(diverOrigin.x, diverOrigin.y, 18, undefined, 0);
    wave.setStrokeStyle?.(4, 0x5ffbf1, 0.92);
    wave.setDepth?.(44);
    scene.tweens?.add?.({
      targets: wave,
      scale: Math.max(14, w / 28),
      alpha: 0,
      duration: 380,
      ease: 'Quad.easeOut',
      onComplete: () => wave.destroy(),
    });
  }

  for (const enemy of targets) {
    playLightningZapDeath(scene, enemy, diverOrigin);
  }
}

/**
 * Plays jaw-chomp bite arcs, 6 px crimson camera shake, diver hurt flicker,
 * and a +90 px acoustic mercy pushback wave on nearby enemies when a creature
 * reaches the diver.
 */
export function playDiverChompAndMercyWave(
  scene: Phaser.Scene,
  diverX: number,
  diverY: number,
  bitingEnemy: Enemy,
  survivingEnemies: readonly Enemy[],
  diver?: DiverRig | { triggerHurtFlicker?: () => void },
): number[] {
  const w = scene.scale?.width || 800;
  const h = scene.scale?.height || 600;
  const biteX = diverX + 24;
  const biteY = (bitingEnemy.visual?.y ?? diverY) * 0.65 + diverY * 0.35;

  // 1. Jaw-chomp snapping tooth crescents at bite point
  if (typeof scene.add?.graphics === 'function') {
    const jaws = scene.add.graphics({ x: biteX, y: biteY });
    jaws.setDepth?.(50);
    jaws.fillStyle(0xffffff, 0.96);
    jaws.lineStyle(2, 0xef4444, 0.9);
    for (let t = -3; t <= 3; t++) {
      const tx = t * 5.5;
      // Upper teeth
      jaws.fillTriangle(tx - 2.5, -14, tx + 2.5, -14, tx, -4);
      // Lower teeth
      jaws.fillTriangle(tx - 2.5, 14, tx + 2.5, 14, tx, 4);
    }
    scene.tweens?.add?.({
      targets: jaws,
      scaleY: 0.15,
      scaleX: 1.22,
      alpha: 0,
      duration: 175,
      ease: 'Back.easeIn',
      onComplete: () => jaws.destroy(),
    });
  }

  emitRisingBubbles(scene, biteX, biteY, 8, true);

  // 2. Crimson vignette flash + 6 px camera shake (160 ms)
  scene.cameras?.main?.shake?.(160, 0.006);
  if (typeof scene.add?.rectangle === 'function') {
    const crimson = scene.add
      .rectangle(0, 0, w, h, 0xdc2626, 0.28)
      .setOrigin(0, 0)
      .setDepth(999);
    scene.tweens?.add?.({
      targets: crimson,
      alpha: 0,
      duration: 190,
      ease: 'Quad.easeOut',
      onComplete: () => crimson.destroy(),
    });
  }

  diver?.triggerHurtFlicker?.();

  // 3. Mercy pushback shockwave (+90 px rightward clearance for nearby enemies)
  if (typeof scene.add?.circle === 'function') {
    const mercyRing = scene.add.circle(diverX + 10, diverY, 16, undefined, 0);
    mercyRing.setStrokeStyle?.(3, 0x7ef9ff, 0.85);
    mercyRing.setDepth?.(42);
    scene.tweens?.add?.({
      targets: mercyRing,
      scale: 12,
      alpha: 0,
      duration: 280,
      ease: 'Cubic.easeOut',
      onComplete: () => mercyRing.destroy(),
    });
  }

  return applyMercyPushbackWave(survivingEnemies, diverX, MERCY_RADIUS_PX, MERCY_PUSHBACK_PX);
}

// ── Articulated DiverRig (Continuous Flipper Kick + Regulator Bubbles) ───────

export class DiverRig {
  readonly container: Phaser.GameObjects.Container;
  private readonly scene: Phaser.Scene;
  private readonly torso: Phaser.GameObjects.Image;
  private readonly upperFin?: Phaser.GameObjects.Image;
  private readonly lowerFin?: Phaser.GameObjects.Image;

  private baseY: number;
  private kickPhase = 0;
  private floatPhase = 0;
  private spearRecoil = 0;
  private hurtTimer = 0;
  private bubbleElapsedSec = 1.9; // First regulator exhale arrives ~0.9s into dive

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.scene = scene;
    this.baseY = y;

    const hasAtlas = Boolean(scene.textures?.exists?.(CREATURES_ATLAS_KEY));
    if (hasAtlas) {
      this.upperFin = scene.add.image(-22, 1, CREATURES_ATLAS_KEY, 'diver_fin');
      this.upperFin.setOrigin?.(0.92, 0.5);
      this.upperFin.setScale?.(1 / ATLAS_DPR);

      this.lowerFin = scene.add.image(-21, 8, CREATURES_ATLAS_KEY, 'diver_fin');
      this.lowerFin.setOrigin?.(0.92, 0.5);
      this.lowerFin.setScale?.(1 / ATLAS_DPR);

      this.torso = scene.add.image(6, 0, CREATURES_ATLAS_KEY, 'diver_torso');
      this.torso.setScale?.(1 / ATLAS_DPR);

      this.container = scene.add.container(x, y, [
        this.upperFin,
        this.lowerFin,
        this.torso,
      ]);
    } else {
      this.torso = scene.add.image(0, 0, 'diver');
      this.container = scene.add.container(x, y, [this.torso]);
    }
    this.container.setDepth?.(20);
  }

  setBaseY(nextY: number): void {
    this.baseY = nextY;
    this.container.y = nextY + Math.sin(this.floatPhase) * 3.5;
  }

  getSpearTip(): Point2D {
    return {
      x: this.container.x + 34,
      y: this.container.y + 2,
    };
  }

  getPackOrigin(): Point2D {
    return {
      x: this.container.x - 4,
      y: this.container.y - 8,
    };
  }

  triggerSpearRecoil(): void {
    this.spearRecoil = 4.5;
  }

  triggerHurtFlicker(): void {
    this.hurtTimer = 0.48;
  }

  /**
   * Advances continuous scissor flipper-kick, gentle buoyancy float, spear
   * recoil recovery, hurt flicker, and rhythmic 2.8s regulator bubble bursts.
   * Freezes cleanly with zero phase jump whenever `GameScene` is paused.
   */
  tick(dtSec: number): void {
    if (dtSec <= 0) return;

    this.kickPhase = (this.kickPhase + dtSec * Math.PI * 2 * 3.1) % (Math.PI * 64);
    this.floatPhase = (this.floatPhase + dtSec * Math.PI * 2 * 0.65) % (Math.PI * 64);

    if (this.spearRecoil > 0.05) {
      this.spearRecoil *= Math.exp(-18 * dtSec);
    } else {
      this.spearRecoil = 0;
    }

    this.container.y = this.baseY + Math.sin(this.floatPhase) * 4.2;
    this.torso.x = (this.upperFin ? 6 : 0) - this.spearRecoil;

    const kickAngle = Math.sin(this.kickPhase) * 0.54; // ~31 deg visible scissor kick
    if (this.upperFin && this.lowerFin) {
      this.upperFin.rotation = kickAngle;
      this.lowerFin.rotation = -kickAngle;
    }

    if (this.hurtTimer > 0) {
      this.hurtTimer = Math.max(0, this.hurtTimer - dtSec);
      const blink = Math.sin(this.hurtTimer * 52) > 0 ? 0.38 : 1;
      this.container.setAlpha?.(this.hurtTimer > 0 ? blink : 1);
    }

    this.bubbleElapsedSec += dtSec;
    if (this.bubbleElapsedSec >= REGULATOR_BUBBLE_INTERVAL_SEC) {
      this.bubbleElapsedSec %= REGULATOR_BUBBLE_INTERVAL_SEC;
      emitRisingBubbles(
        this.scene,
        this.container.x + 14,
        this.container.y - 10,
        4,
        true,
      );
    }
  }

  destroy(): void {
    this.scene.tweens?.killTweensOf?.(this.container);
    this.container.destroy?.(true);
  }
}
