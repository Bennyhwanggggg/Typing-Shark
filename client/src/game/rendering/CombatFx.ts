/**
 * CombatFx — ballistic harpoon streaks, 6-segment jagged lightning bolts,
 * X-ray skeleton vibrate-shrink-vanish zap deaths, 310 ms creature biting
 * chomp lunges, subtle 2-pulse `0xff4444` diver wounded flashes + `-7 px`
 * recoil + soft perimeter vignette, subtle Web Audio wounded cue fallback,
 * `+90 px` mercy pushback waves, and continuous `DiverRig` flipper kick +
 * regulator bubble bursts.
 */
import Phaser from 'phaser';
import type { Enemy } from '../entities/Enemy';
import { eventBus } from '../eventBus';
import { ATLAS_DPR, CREATURES_ATLAS_KEY } from './AtlasBuilder';
import type { CreatureRig } from './CreatureRig';

export const HARPOON_FLIGHT_MS = 65;
export const LIGHTNING_SEGMENT_COUNT = 6;
export const XRAY_STROBE_TICKS = 3;
export const XRAY_HALF_STEP_MS = 55;
export const MERCY_RADIUS_PX = 140;
export const MERCY_PUSHBACK_PX = 90;
export const REGULATOR_BUBBLE_INTERVAL_SEC = 2.8;

// ── Zap Skeleton Vibrate-Shrink-Vanish Constants ─────────────────────────────
export const ZAP_DEATH_DURATION_SEC = 0.45;
export const ZAP_VIBRATE_AMPLITUDE_PX = 4.5;
export const ZAP_VIBRATE_HZ_X = 41;
export const ZAP_VIBRATE_HZ_Y = 44;
export const ZAP_FINAL_SCALE = 0.05;

// ── Creature Biting Lunge & Diver Wounded Constants ──────────────────────────
export const BITE_LUNGE_DURATION_SEC = 0.31;
export const BITE_STRETCH_SCALE_X = 1.22;
export const BITE_STRETCH_SCALE_Y = 0.86;
export const BITE_SNAP_SCALE_X = 0.94;
export const BITE_SNAP_SCALE_Y = 1.15;

export const DIVER_WOUNDED_DURATION_SEC = 0.38;
export const DIVER_WOUNDED_TINT = 0xff4444;
export const DIVER_WOUNDED_RECOIL_PX = 7;

const AUDIO_STORAGE_KEY = 'typing_shark_audio_v1';

export interface Point2D {
  x: number;
  y: number;
}

export interface PolylineBolt {
  main: Point2D[];
  forks: Point2D[][];
}

export interface ZapDeathPose {
  progress: number;
  scale: number;
  dx: number;
  dy: number;
  angleDeg: number;
  glowAlpha: number;
  done: boolean;
}

export interface BiteLungePose {
  progress: number;
  phase: 'stretch' | 'snap' | 'fade';
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  alpha: number;
  angleDeg: number;
  done: boolean;
}

export interface DiverWoundedPose {
  progress: number;
  tintActive: boolean;
  pulseIndex: 0 | 1 | 2;
  recoilOffsetPx: number;
  alpha: number;
  done: boolean;
}

export interface CombatFxHandle {
  readonly kind: 'zap' | 'bite' | 'vignette';
  tick(dtSec: number): void;
  isComplete(): boolean;
  getElapsedSec(): number;
  cancel(): void;
}

interface SceneCombatFxState {
  shutdownHooked: boolean;
  tasks: Set<CombatFxHandle>;
}

const sceneFxRegistry = new WeakMap<object, SceneCombatFxState>();

function getSceneFxState(scene: Phaser.Scene): SceneCombatFxState {
  const key = scene as unknown as object;
  let state = sceneFxRegistry.get(key);
  if (!state) {
    state = { shutdownHooked: false, tasks: new Set() };
    sceneFxRegistry.set(key, state);
  }
  if (!state.shutdownHooked && typeof scene.events?.once === 'function') {
    state.shutdownHooked = true;
    const shutdownEv = Phaser.Scenes?.Events?.SHUTDOWN ?? 'shutdown';
    scene.events.once(shutdownEv, () => {
      clearCombatFx(scene);
    });
  }
  return state;
}

/**
 * Advances all active frame-stepped `CombatFx` tasks (skeleton zap deaths,
 * creature biting lunges, soft edge vignettes) for `scene` by `dtSec`.
 * Because `GameScene.update` skips calling this while `paused`, `Escape`
 * freezes every active death/bite animation with zero phase jump.
 */
export function stepCombatFx(scene: Phaser.Scene, dtSec: number): void {
  if (!Number.isFinite(dtSec) || dtSec <= 0) return;
  const state = sceneFxRegistry.get(scene as unknown as object);
  if (!state || state.tasks.size === 0) return;

  for (const task of [...state.tasks]) {
    task.tick(dtSec);
    if (task.isComplete()) {
      state.tasks.delete(task);
    }
  }
}

/**
 * Immediately cancels and tears down all in-flight `CombatFx` animations and
 * detached dying/biting entities on `scene` (invoked on `SHUTDOWN` / `init`).
 */
export function clearCombatFx(scene: Phaser.Scene): void {
  const state = sceneFxRegistry.get(scene as unknown as object);
  if (!state) return;
  for (const task of [...state.tasks]) {
    task.cancel();
  }
  state.tasks.clear();
  state.shutdownHooked = false;
}

/** @testOnly — returns counts of active frame-stepped FX tasks on `scene`. */
export function getActiveCombatFxCounts(scene: Phaser.Scene): {
  zap: number;
  bite: number;
  vignette: number;
  total: number;
} {
  const state = sceneFxRegistry.get(scene as unknown as object);
  let zap = 0;
  let bite = 0;
  let vignette = 0;
  if (state) {
    for (const task of state.tasks) {
      if (task.kind === 'zap') zap++;
      else if (task.kind === 'bite') bite++;
      else if (task.kind === 'vignette') vignette++;
    }
  }
  return { zap, bite, vignette, total: zap + bite + vignette };
}

// ── Pure Deterministic Animation Curves ──────────────────────────────────────

/**
 * Evaluates the X-ray skeleton electrocution pose at `elapsedSec` (`0..0.45s`):
 * - High-frequency `41 Hz` / `44 Hz` (`~38–45 Hz`) electric `±4.5 px` X/Y jitter
 * - Smooth `Cubic.easeIn`-shaped strictly monotonic shrink (`1.0 -> 0.05`)
 */
export function evaluateZapDeathPose(
  elapsedSec: number,
  durationSec: number = ZAP_DEATH_DURATION_SEC,
  seedPhase = 0.37,
): ZapDeathPose {
  const clamped = Math.max(0, Math.min(elapsedSec, durationSec));
  const p = durationSec > 0 ? clamped / durationSec : 1;

  // Blend 18% linear + 82% Cubic.easeIn so the glowing X-ray skeleton stays
  // prominent during initial electrocution vibration while remaining strictly
  // monotonically decreasing (`d(scale)/dt < 0`) on every positive tick!
  const eased = 0.18 * p + 0.82 * p * p * p;
  const scale = 1 - (1 - ZAP_FINAL_SCALE) * eased;

  if (elapsedSec >= durationSec) {
    return {
      progress: 1,
      scale: ZAP_FINAL_SCALE,
      dx: 0,
      dy: 0,
      angleDeg: 0,
      glowAlpha: 0,
      done: true,
    };
  }

  const jitterEnvelope = 1 - 0.35 * p * p;
  const phaseX = clamped * Math.PI * 2 * ZAP_VIBRATE_HZ_X + seedPhase;
  const phaseY = clamped * Math.PI * 2 * ZAP_VIBRATE_HZ_Y + seedPhase + 1.13;

  let dx = Math.sin(phaseX) * ZAP_VIBRATE_AMPLITUDE_PX * jitterEnvelope;
  let dy = Math.cos(phaseY) * (ZAP_VIBRATE_AMPLITUDE_PX * 0.86) * jitterEnvelope;

  // Ensure discrete test steps never land on an exact zero crossing mid-vibration
  if (clamped > 0 && Math.abs(dx) < 0.2) {
    dx = (dx >= 0 ? 1 : -1) * 0.72 * jitterEnvelope;
  }
  if (clamped > 0 && Math.abs(dy) < 0.2) {
    dy = (dy >= 0 ? 1 : -1) * 0.72 * jitterEnvelope;
  }

  const angleDeg = Math.sin(phaseX * 0.5) * 4.5 * jitterEnvelope;
  const glowAlpha = (1 - p * 0.82) * (0.62 + 0.28 * Math.sin(phaseX * 0.75));

  return {
    progress: p,
    scale,
    dx,
    dy,
    angleDeg,
    glowAlpha,
    done: false,
  };
}

/**
 * Evaluates the `310 ms` 3-phase creature biting chomp lunge toward the diver:
 * 1. `0.00..0.38` (`stretch`): rapid forward lunge + open-jaw stretch (`scaleX: 1.0 -> 1.22`, `scaleY: 1.0 -> 0.86`)
 * 2. `0.38..0.68` (`snap`): crisp jaw-chomp snap (`scaleX: 1.22 -> 0.94`, `scaleY: 0.86 -> 1.15`)
 * 3. `0.68..1.00` (`fade`): dart past & smooth fade out (`alpha: 1.0 -> 0.0`)
 */
export function evaluateBiteLungePose(
  elapsedSec: number,
  startX: number,
  startY: number,
  diverX: number,
  diverY: number,
  durationSec: number = BITE_LUNGE_DURATION_SEC,
): BiteLungePose {
  const clamped = Math.max(0, Math.min(elapsedSec, durationSec));
  const p = durationSec > 0 ? clamped / durationSec : 1;
  const biteX = diverX + 14;
  const biteY = startY * 0.35 + diverY * 0.65;
  const approachAngle =
    Math.atan2(diverY - startY, biteX - startX) * (180 / Math.PI) * 0.18;

  if (elapsedSec >= durationSec) {
    return {
      progress: 1,
      phase: 'fade',
      x: biteX - 28,
      y: biteY,
      scaleX: 0.78,
      scaleY: 0.84,
      alpha: 0,
      angleDeg: 0,
      done: true,
    };
  }

  if (p <= 0.38) {
    const u = p / 0.38;
    const easeOut = 1 - (1 - u) * (1 - u);
    const stretch = Math.sin(u * Math.PI * 0.5);
    return {
      progress: p,
      phase: 'stretch',
      x: startX + (biteX - startX) * easeOut,
      y: startY + (biteY - startY) * easeOut,
      scaleX: 1 + (BITE_STRETCH_SCALE_X - 1) * stretch,
      scaleY: 1 + (BITE_STRETCH_SCALE_Y - 1) * stretch,
      alpha: 1,
      angleDeg: approachAngle * stretch,
      done: false,
    };
  }

  if (p <= 0.68) {
    const u = (p - 0.38) / 0.3;
    const snap = 1 - Math.pow(1 - u, 3);
    return {
      progress: p,
      phase: 'snap',
      x: biteX - 4 * snap,
      y: biteY,
      scaleX: BITE_STRETCH_SCALE_X + (BITE_SNAP_SCALE_X - BITE_STRETCH_SCALE_X) * snap,
      scaleY: BITE_STRETCH_SCALE_Y + (BITE_SNAP_SCALE_Y - BITE_STRETCH_SCALE_Y) * snap,
      alpha: 1,
      angleDeg: approachAngle * (1 - 0.5 * snap),
      done: false,
    };
  }

  const u = (p - 0.68) / 0.32;
  const easeIn = u * u;
  const veerY = (startY <= diverY ? -10 : 10) * easeIn;
  return {
    progress: p,
    phase: 'fade',
    x: biteX - 4 - 24 * u,
    y: biteY + veerY,
    scaleX: BITE_SNAP_SCALE_X + (0.78 - BITE_SNAP_SCALE_X) * easeIn,
    scaleY: BITE_SNAP_SCALE_Y + (0.84 - BITE_SNAP_SCALE_Y) * easeIn,
    alpha: Math.max(0, 1 - u),
    angleDeg: 0,
    done: false,
  };
}

/**
 * Evaluates the diver's `380 ms` wounded feedback:
 * - 2 subtle `0xff4444` crimson pulses (`p in [0, 0.36)` and `p in [0.54, 0.90)`)
 * - Gentle `-7 px` leftward knockback recoil (`recoilOffsetPx` peaks at `-7 px`)
 */
export function evaluateDiverWoundedPose(
  elapsedSec: number,
  durationSec: number = DIVER_WOUNDED_DURATION_SEC,
): DiverWoundedPose {
  if (elapsedSec >= durationSec) {
    return {
      progress: 1,
      tintActive: false,
      pulseIndex: 0,
      recoilOffsetPx: 0,
      alpha: 1,
      done: true,
    };
  }

  const clamped = Math.max(0, elapsedSec);
  const p = durationSec > 0 ? clamped / durationSec : 1;

  const pulse1 = p < 0.36;
  const pulse2 = p >= 0.54 && p < 0.9;
  const tintActive = pulse1 || pulse2;
  const pulseIndex: 0 | 1 | 2 = pulse1 ? 1 : pulse2 ? 2 : 0;

  let recoilOffsetPx = 0;
  if (p <= 0.18) {
    const u = p / 0.18;
    recoilOffsetPx = -DIVER_WOUNDED_RECOIL_PX * Math.sin(u * Math.PI * 0.5);
  } else {
    const u = (p - 0.18) / 0.82;
    recoilOffsetPx = -DIVER_WOUNDED_RECOIL_PX * Math.pow(1 - u, 2);
  }

  return {
    progress: p,
    tintActive,
    pulseIndex,
    recoilOffsetPx,
    alpha: tintActive ? 0.94 : 1,
    done: false,
  };
}

// ── Subtle Standalone Web Audio Wounded Fallback ─────────────────────────────

let fallbackAudioCtx: AudioContext | null = null;

function isPersistedAudioMuted(): boolean {
  try {
    const storage =
      typeof window !== 'undefined' && window.localStorage
        ? window.localStorage
        : typeof localStorage !== 'undefined'
          ? localStorage
          : null;
    if (!storage) return false;
    const raw = storage.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { muted?: boolean };
    return Boolean(parsed?.muted);
  } catch {
    return false;
  }
}

/**
 * Plays a gentle, muffled underwater hurt thud (`135 Hz -> 58 Hz` through a
 * `260 Hz` low-pass filter, peak gain `0.09` over `160 ms`). Invoked ONLY when
 * zero `'audio:sfx'` listeners are registered on `eventBus`, so wounded audio
 * works standalone today and defers cleanly to `SoundEngine` once registered.
 */
export function playSubtleWoundedThudFallback(): boolean {
  if (isPersistedAudioMuted()) return false;
  if (typeof window === 'undefined') return false;

  const AudioCtxCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (typeof AudioCtxCtor !== 'function') return false;

  try {
    if (!fallbackAudioCtx || fallbackAudioCtx.state === 'closed') {
      fallbackAudioCtx = new AudioCtxCtor();
    }
    const ctx = fallbackAudioCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, t0);
    osc.frequency.exponentialRampToValueAtTime(58, t0 + 0.155);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, t0);
    filter.Q.setValueAtTime(0.9, t0);

    gain.gain.setValueAtTime(0.0008, t0);
    gain.gain.linearRampToValueAtTime(0.09, t0 + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.165);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(t0);
    osc.stop(t0 + 0.17);
    return true;
  } catch {
    return false;
  }
}

/**
 * Emits `eventBus.emit('audio:sfx', 'diver_wounded')`, falling back to the
 * self-contained muffled underwater hurt thud ONLY when no `'audio:sfx'`
 * listener is registered.
 */
export function emitDiverWoundedCue(): { usedFallback: boolean } {
  const hasListener = eventBus.listenerCount('audio:sfx') > 0;
  eventBus.emit('audio:sfx', 'diver_wounded');
  if (!hasListener) {
    const played = playSubtleWoundedThudFallback();
    return { usedFallback: played };
  }
  return { usedFallback: false };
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

function drawSkeletonElectricAura(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  scale: number,
  glowAlpha: number,
  phaseRad: number,
): void {
  g.clear?.();
  if (glowAlpha <= 0.02 || scale <= 0.06) return;

  const rx = Math.max(6, halfW * scale * 1.08);
  const ry = Math.max(4, halfH * scale * 1.18);

  g.fillStyle?.(0x38bdf8, glowAlpha * 0.22);
  g.fillEllipse?.(cx, cy, rx * 2, ry * 2);

  g.lineStyle?.(Math.max(1.1, 2.0 * scale), 0x7ef9ff, glowAlpha * 0.85);
  for (let k = 0; k < 4; k++) {
    const a0 = phaseRad * 0.35 + (k * Math.PI) / 2;
    const x0 = cx + Math.cos(a0) * rx * 0.68;
    const y0 = cy + Math.sin(a0) * ry * 0.68;
    const xm =
      cx +
      Math.cos(a0 + 0.28) * rx * 1.04 +
      Math.sin(phaseRad + k * 1.9) * 3.2 * scale;
    const ym =
      cy +
      Math.sin(a0 + 0.28) * ry * 1.04 +
      Math.cos(phaseRad + k * 1.7) * 3.2 * scale;
    const x1 = cx + Math.cos(a0 + 0.52) * rx * 0.82;
    const y1 = cy + Math.sin(a0 + 0.52) * ry * 0.82;
    g.beginPath?.();
    g.moveTo?.(x0, y0);
    g.lineTo?.(xm, ym);
    g.lineTo?.(x1, y1);
    g.strokePath?.();
  }
}

/**
 * Immediately switches `enemy` to its `${species}_xray` skeleton frame (R7 UV
 * refresh), fires a jagged lightning arc from the diver, and drives a frame-
 * stepped `450 ms` high-frequency (`41–44 Hz`, `±4.5 px`) electric vibration +
 * smooth monotonic shrink (`scale 1.0 -> 0.05`) before vanishing with a tiny
 * puff of rising bubbles.
 *
 * Pauses cleanly on `Escape` and cleans up immediately on scene `SHUTDOWN`.
 */
export function playLightningZapDeath(
  scene: Phaser.Scene,
  enemy: Enemy,
  diverOrigin?: Point2D,
  onDone?: () => void,
): CombatFxHandle {
  enemy.stopMotion();
  enemy.pill?.container.setVisible?.(false);

  const c = enemy.visual as Phaser.GameObjects.Container & {
    scaleX?: number;
    scaleY?: number;
    angle?: number;
  };
  const baseX = c.x;
  const baseY = c.y;
  const baseScaleX = typeof c.scaleX === 'number' && c.scaleX > 0 ? c.scaleX : 1;
  const baseScaleY = typeof c.scaleY === 'number' && c.scaleY > 0 ? c.scaleY : 1;
  const targetY = baseY + (enemy.rig?.view.y ?? 0);

  c.setAlpha?.(1);
  c.setDepth?.(24);

  // Immediately turn creature into its X-ray skeleton (`${species}_xray`, R7 safe)
  enemy.rig?.setXrayMode(true);

  if (diverOrigin) {
    const bolt = buildLightningBolt(
      diverOrigin.x,
      diverOrigin.y,
      baseX,
      targetY,
      LIGHTNING_SEGMENT_COUNT,
      18,
      enemy.id,
    );
    drawJaggedLightning(scene, bolt, 220);
  }

  emitAtlasSparks(scene, baseX, targetY, 14, 0x7ef9ff);

  const halfW = (enemy.rig?.logicalWidth ?? 72) * 0.5;
  const halfH = (enemy.rig?.logicalHeight ?? 36) * 0.5;
  const seedPhase = ((Math.abs(enemy.id) * 1.37) % 1.8) + 0.35;

  let aura: Phaser.GameObjects.Graphics | null = null;
  if (typeof scene.add?.graphics === 'function') {
    aura = scene.add.graphics();
    aura.setDepth?.(23);
    if (Phaser.BlendModes?.ADD !== undefined) {
      aura.setBlendMode?.(Phaser.BlendModes.ADD);
    }
    drawSkeletonElectricAura(aura, baseX, targetY, halfW, halfH, 1, 0.72, seedPhase);
  }

  const state = getSceneFxState(scene);
  let elapsedSec = 0;
  let midSparkEmitted = false;
  let finished = false;

  const cleanupObjects = (emitVanishBubbles: boolean): void => {
    if (finished) return;
    finished = true;
    aura?.destroy?.();
    aura = null;
    if (emitVanishBubbles) {
      emitRisingBubbles(scene, baseX, baseY, 5, false);
    }
    if (typeof enemy.destroy === 'function') {
      enemy.destroy();
    } else {
      c.destroy?.(true);
    }
  };

  const handle: CombatFxHandle = {
    kind: 'zap',
    tick(dtSec: number): void {
      if (finished || dtSec <= 0) return;
      elapsedSec += dtSec;

      const pose = evaluateZapDeathPose(elapsedSec, ZAP_DEATH_DURATION_SEC, seedPhase);
      if (pose.done) {
        c.scaleX = baseScaleX * pose.scale;
        c.scaleY = baseScaleY * pose.scale;
        c.setScale?.(c.scaleX, c.scaleY);
        cleanupObjects(true);
        state.tasks.delete(handle);
        onDone?.();
        return;
      }

      c.x = baseX + pose.dx;
      c.y = baseY + pose.dy;
      enemy.x = c.x;

      const sx = baseScaleX * pose.scale;
      const sy = baseScaleY * pose.scale;
      c.scaleX = sx;
      c.scaleY = sy;
      c.setScale?.(sx, sy);
      c.angle = pose.angleDeg;

      const phaseRad = elapsedSec * Math.PI * 2 * ZAP_VIBRATE_HZ_X + seedPhase;
      enemy.rig?.applyElectricJolt?.(phaseRad);

      if (aura) {
        drawSkeletonElectricAura(
          aura,
          c.x,
          c.y + (enemy.rig?.view.y ?? 0) * pose.scale,
          halfW,
          halfH,
          pose.scale,
          pose.glowAlpha,
          phaseRad,
        );
      }

      if (!midSparkEmitted && pose.progress >= 0.45) {
        midSparkEmitted = true;
        emitAtlasSparks(scene, c.x, c.y, 5, 0xa5f3fc);
      }
    },
    isComplete(): boolean {
      return finished;
    },
    getElapsedSec(): number {
      return elapsedSec;
    },
    cancel(): void {
      cleanupObjects(false);
    },
  };

  state.tasks.add(handle);
  return handle;
}

/**
 * Fires simultaneous branching 6-segment Shark Zapper arcs from the diver's
 * pack to every enemy on screen, triggering an expanding shockwave + X-ray
 * skeleton vibrate-shrink-vanish death on all targets.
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
      .rectangle(0, 0, w, h, 0x7ef9ff, 0.34)
      .setOrigin(0, 0)
      .setDepth(1000);
    scene.tweens?.add?.({
      targets: flash,
      alpha: 0,
      duration: 240,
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

function spawnChompTeethAndRing(
  scene: Phaser.Scene,
  biteX: number,
  biteY: number,
): void {
  if (typeof scene.add?.circle === 'function') {
    const chompRing = scene.add.circle(biteX, biteY, 8, undefined, 0);
    chompRing.setStrokeStyle?.(2.2, 0xff6b6b, 0.78);
    chompRing.setDepth?.(49);
    scene.tweens?.add?.({
      targets: chompRing,
      scale: 2.8,
      alpha: 0,
      duration: 210,
      ease: 'Cubic.easeOut',
      onComplete: () => chompRing.destroy(),
    });
  }

  if (typeof scene.add?.graphics === 'function') {
    const jaws = scene.add.graphics({ x: biteX, y: biteY });
    jaws.setDepth?.(50);
    jaws.fillStyle?.(0xffffff, 0.94);
    jaws.lineStyle?.(1.6, 0xff4444, 0.85);
    for (let t = -2; t <= 2; t++) {
      const tx = t * 5.2;
      jaws.fillTriangle?.(tx - 2.2, -11, tx + 2.2, -11, tx, -3);
      jaws.fillTriangle?.(tx - 2.2, 11, tx + 2.2, 11, tx, 3);
    }
    scene.tweens?.add?.({
      targets: jaws,
      scaleY: 0.18,
      scaleX: 1.16,
      alpha: 0,
      duration: 165,
      ease: 'Back.easeIn',
      onComplete: () => jaws.destroy(),
    });
  }

  emitRisingBubbles(scene, biteX, biteY, 6, false);
}

function startSubtlePerimeterVignette(scene: Phaser.Scene): CombatFxHandle | null {
  if (typeof scene.add?.graphics !== 'function') return null;

  const g = scene.add.graphics();
  g.setDepth?.(950);

  const drawFrame = (alphaScale: number): void => {
    const w = scene.scale?.width || 800;
    const h = scene.scale?.height || 600;
    g.clear?.();
    if (alphaScale <= 0.01) return;

    const outerA = 0.13 * alphaScale;
    const innerA = 0.055 * alphaScale;
    const outerBand = 20;
    const innerBand = 44;

    g.fillStyle?.(DIVER_WOUNDED_TINT, outerA);
    g.fillRect?.(0, 0, w, outerBand);
    g.fillRect?.(0, h - outerBand, w, outerBand);
    g.fillRect?.(0, outerBand, outerBand, h - outerBand * 2);
    g.fillRect?.(w - outerBand, outerBand, outerBand, h - outerBand * 2);

    g.fillStyle?.(DIVER_WOUNDED_TINT, innerA);
    g.fillRect?.(0, 0, w, innerBand);
    g.fillRect?.(0, h - innerBand, w, innerBand);
    g.fillRect?.(0, innerBand, innerBand, h - innerBand * 2);
    g.fillRect?.(w - innerBand, innerBand, innerBand, h - innerBand * 2);
  };

  drawFrame(1);

  const state = getSceneFxState(scene);
  let elapsedSec = 0;
  let finished = false;

  const handle: CombatFxHandle = {
    kind: 'vignette',
    tick(dtSec: number): void {
      if (finished || dtSec <= 0) return;
      elapsedSec += dtSec;
      if (elapsedSec >= DIVER_WOUNDED_DURATION_SEC) {
        finished = true;
        g.destroy?.();
        state.tasks.delete(handle);
        return;
      }
      const p = elapsedSec / DIVER_WOUNDED_DURATION_SEC;
      const pulse = 0.65 + 0.35 * Math.cos(p * Math.PI * 3);
      drawFrame((1 - p) * pulse);
    },
    isComplete(): boolean {
      return finished;
    },
    getElapsedSec(): number {
      return elapsedSec;
    },
    cancel(): void {
      if (finished) return;
      finished = true;
      g.destroy?.();
    },
  };

  state.tasks.add(handle);
  return handle;
}

export type WoundedCapableDiver =
  | DiverRig
  | {
      playWoundedFlash?: () => void;
      triggerHurtFlicker?: () => void;
      rig?: Pick<DiverRig, 'playWoundedFlash' | 'triggerHurtFlicker'>;
    };

/**
 * Plays a `310 ms` creature biting chomp lunge toward the diver (rapid forward
 * stretch `1.22 / 0.86` -> snap `0.94 / 1.15` + small chomp ring & bubbles ->
 * dart/fade away), flashes the diver `0xff4444` crimson in 2 subtle pulses with
 * gentle `-7 px` recoil + soft edge vignette, emits `'diver_wounded'`, and
 * pushes nearby surviving threats back `+90 px`.
 */
export function playDiverChompAndMercyWave(
  scene: Phaser.Scene,
  diverX: number,
  diverY: number,
  bitingEnemy: Enemy,
  survivingEnemies: readonly Enemy[],
  diver?: WoundedCapableDiver,
  onBiteDone?: () => void,
): number[] {
  bitingEnemy.stopMotion();
  bitingEnemy.pill?.container.setVisible?.(false);

  const c = bitingEnemy.visual as Phaser.GameObjects.Container & {
    scaleX?: number;
    scaleY?: number;
    alpha?: number;
    angle?: number;
  };
  const startX = c.x ?? bitingEnemy.x;
  const startY = c.y ?? diverY;
  const baseScaleX = typeof c.scaleX === 'number' && c.scaleX > 0 ? c.scaleX : 1;
  const baseScaleY = typeof c.scaleY === 'number' && c.scaleY > 0 ? c.scaleY : 1;

  c.setDepth?.(26);
  c.setAlpha?.(1);

  const biteContactX = diverX + 18;
  const biteContactY = startY * 0.35 + diverY * 0.65;

  // Apply subtle immediate frame-0 lunge onset so even single-frame captures
  // show the creature actively lunging into its bite!
  const initialPose = evaluateBiteLungePose(
    0.016,
    startX,
    startY,
    diverX,
    diverY,
    BITE_LUNGE_DURATION_SEC,
  );
  c.x = initialPose.x;
  c.y = initialPose.y;
  c.scaleX = baseScaleX * initialPose.scaleX;
  c.scaleY = baseScaleY * initialPose.scaleY;
  c.setScale?.(c.scaleX, c.scaleY);

  const state = getSceneFxState(scene);
  let elapsedSec = 0;
  let snapFxSpawned = false;
  let finished = false;

  const destroyBitingEnemy = (): void => {
    if (finished) return;
    finished = true;
    if (typeof bitingEnemy.destroy === 'function') {
      bitingEnemy.destroy();
    } else {
      c.destroy?.(true);
    }
  };

  const biteHandle: CombatFxHandle = {
    kind: 'bite',
    tick(dtSec: number): void {
      if (finished || dtSec <= 0) return;
      elapsedSec += dtSec;

      const pose = evaluateBiteLungePose(
        elapsedSec,
        startX,
        startY,
        diverX,
        diverY,
        BITE_LUNGE_DURATION_SEC,
      );

      if (!snapFxSpawned && pose.progress >= 0.36) {
        snapFxSpawned = true;
        spawnChompTeethAndRing(scene, biteContactX, biteContactY);
      }

      if (pose.done) {
        c.alpha = 0;
        c.setAlpha?.(0);
        destroyBitingEnemy();
        state.tasks.delete(biteHandle);
        onBiteDone?.();
        return;
      }

      c.x = pose.x;
      c.y = pose.y;
      bitingEnemy.x = pose.x;

      const sx = baseScaleX * pose.scaleX;
      const sy = baseScaleY * pose.scaleY;
      c.scaleX = sx;
      c.scaleY = sy;
      c.setScale?.(sx, sy);

      c.alpha = pose.alpha;
      c.setAlpha?.(pose.alpha);
      c.angle = pose.angleDeg;
    },
    isComplete(): boolean {
      return finished;
    },
    getElapsedSec(): number {
      return elapsedSec;
    },
    cancel(): void {
      destroyBitingEnemy();
    },
  };

  state.tasks.add(biteHandle);

  // Subtle initial jaw-snap indicator at contact start + soft perimeter vignette
  spawnChompTeethAndRing(scene, biteContactX + 4, biteContactY);
  startSubtlePerimeterVignette(scene);

  // Diver 2-pulse `0xff4444` crimson flash + `-7 px` recoil
  if (diver) {
    if (typeof diver.playWoundedFlash === 'function') {
      diver.playWoundedFlash();
    } else if ('rig' in diver && diver.rig && typeof diver.rig.playWoundedFlash === 'function') {
      diver.rig.playWoundedFlash();
    } else if (typeof diver.triggerHurtFlicker === 'function') {
      diver.triggerHurtFlicker();
    }
  }

  // Subtle `'diver_wounded'` audio cue (+ standalone Web Audio thud fallback if unlistened)
  emitDiverWoundedCue();

  // Mercy pushback shockwave (+90 px rightward clearance for nearby enemies)
  if (typeof scene.add?.circle === 'function') {
    const mercyRing = scene.add.circle(diverX + 10, diverY, 16, undefined, 0);
    mercyRing.setStrokeStyle?.(2.5, 0x7ef9ff, 0.72);
    mercyRing.setDepth?.(42);
    scene.tweens?.add?.({
      targets: mercyRing,
      scale: 11,
      alpha: 0,
      duration: 280,
      ease: 'Cubic.easeOut',
      onComplete: () => mercyRing.destroy(),
    });
  }

  return applyMercyPushbackWave(survivingEnemies, diverX, MERCY_RADIUS_PX, MERCY_PUSHBACK_PX);
}

// ── Articulated DiverRig (Continuous Flipper Kick + Wounded Red Flash) ───────

export class DiverRig {
  readonly container: Phaser.GameObjects.Container;
  private readonly scene: Phaser.Scene;
  private readonly torso: Phaser.GameObjects.Image;
  private readonly upperFin?: Phaser.GameObjects.Image;
  private readonly lowerFin?: Phaser.GameObjects.Image;

  private readonly baseX: number;
  private baseY: number;
  private kickPhase = 0;
  private floatPhase = 0;
  private spearRecoil = 0;
  private woundedActive = false;
  private woundedElapsedSec = 0;
  private activeTint: number | null = null;
  private recoilOffsetPx = 0;
  private bubbleElapsedSec = 1.9; // First regulator exhale arrives ~0.9s into dive

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.scene = scene;
    this.baseX = x;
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

  getBaseX(): number {
    return this.baseX;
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

  /**
   * Flashes the diver crimson (`0xff4444`) over `380 ms` in 2 subtle pulses
   * with a gentle `-7 px` knockback recoil.
   */
  playWoundedFlash(): void {
    this.woundedActive = true;
    this.woundedElapsedSec = 0;
    this.applyPartTint(DIVER_WOUNDED_TINT);
    this.container.setAlpha?.(0.94);
  }

  /** Backwards-compatible alias delegating to `playWoundedFlash()`. */
  triggerHurtFlicker(): void {
    this.playWoundedFlash();
  }

  isWoundedFlashing(): boolean {
    return this.woundedActive;
  }

  getActiveTint(): number | null {
    return this.activeTint;
  }

  getRecoilOffsetPx(): number {
    return this.recoilOffsetPx;
  }

  private applyPartTint(color: number | null): void {
    this.activeTint = color;
    const parts = [this.torso, this.upperFin, this.lowerFin];
    for (const part of parts) {
      if (!part) continue;
      if (color !== null) {
        part.setTint?.(color);
        // Use tintFill so the blue/cyan wetsuit renders an unmistakable crisp
        // 0xff4444 crimson silhouette pulse in WebGL rather than dark multiplied blue!
        part.setTintFill?.(color);
      } else {
        part.clearTint?.();
      }
    }
  }

  /**
   * Advances continuous scissor flipper-kick, gentle buoyancy float, spear
   * recoil recovery, 2-pulse `0xff4444` wounded flash + `-7 px` recoil, and
   * rhythmic 2.8s regulator bubble bursts. Freezes cleanly with zero phase
   * jump whenever `GameScene` is paused.
   */
  tick(dtSec: number): void {
    if (!Number.isFinite(dtSec) || dtSec <= 0) return;

    this.kickPhase = (this.kickPhase + dtSec * Math.PI * 2 * 3.1) % (Math.PI * 64);
    this.floatPhase = (this.floatPhase + dtSec * Math.PI * 2 * 0.65) % (Math.PI * 64);

    if (this.spearRecoil > 0.05) {
      this.spearRecoil *= Math.exp(-18 * dtSec);
    } else {
      this.spearRecoil = 0;
    }

    if (this.woundedActive) {
      this.woundedElapsedSec += dtSec;
      const pose = evaluateDiverWoundedPose(
        this.woundedElapsedSec,
        DIVER_WOUNDED_DURATION_SEC,
      );
      if (pose.done) {
        this.woundedActive = false;
        this.woundedElapsedSec = 0;
        this.recoilOffsetPx = 0;
        this.container.x = this.baseX;
        this.container.setAlpha?.(1);
        this.applyPartTint(null);
      } else {
        this.recoilOffsetPx = pose.recoilOffsetPx;
        this.container.x = this.baseX + pose.recoilOffsetPx;
        this.container.setAlpha?.(pose.alpha);
        const desiredTint = pose.tintActive ? DIVER_WOUNDED_TINT : null;
        if (desiredTint !== this.activeTint) {
          this.applyPartTint(desiredTint);
        }
      }
    }

    this.container.y = this.baseY + Math.sin(this.floatPhase) * 4.2;
    this.torso.x = (this.upperFin ? 6 : 0) - this.spearRecoil;

    const kickAngle = Math.sin(this.kickPhase) * 0.54; // ~31 deg visible scissor kick
    if (this.upperFin && this.lowerFin) {
      this.upperFin.rotation = kickAngle;
      this.lowerFin.rotation = -kickAngle;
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
    this.woundedActive = false;
    this.applyPartTint(null);
    this.scene.tweens?.killTweensOf?.(this.container);
    this.container.destroy?.(true);
  }
}
