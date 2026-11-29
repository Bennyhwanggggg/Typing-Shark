/**
 * Diver — anatomically connected ~1.4x scuba swimmer with concentric circular
 * hip/ankle/shoulder ball-and-socket joints, calm ~0.92 Hz S-wave body
 * undulation, 180-degree out-of-phase twin scissor kicks + hydrofoil fin flex,
 * coupled `2 * kickPhase` forward-thrust surge, deterministic regulator bubble
 * streams, and subtle 2-pulse `0xff4444` wounded flash + `-7 px` recoil.
 */
import Phaser from 'phaser';
import {
  ATLAS_DPR,
  CREATURES_ATLAS_KEY,
  DIVER_JOINT_SPEC,
} from '../rendering/AtlasBuilder';
import {
  DIVER_WOUNDED_DURATION_SEC,
  DIVER_WOUNDED_RECOIL_PX,
  DIVER_WOUNDED_TINT,
  emitRisingBubbles,
  evaluateDiverWoundedPose,
  type Point2D,
} from '../rendering/CombatFx';
import { MAX_DELTA_MS, clampDeltaSec } from '../rendering/CreatureRig';

const TAU = Math.PI * 2;
const DEG_TO_RAD = Math.PI / 180;

/** Natural, unhurried scuba flutter-kick frequency (Hz), inside [0.85, 1.0]. */
export const DIVER_SWIM_HZ = 0.92;
/** Slow diagonal ocean-current drift frequency (Hz) preventing elevator bob. */
export const DIVER_GLIDE_HZ = 0.27;
/** Coordinated S-wave torso pitch amplitude (~5.5 deg in radians). */
export const DIVER_TORSO_PITCH_RAD = 5.5 * DEG_TO_RAD;
/** 180-deg out-of-phase hip scissor kick amplitude (~14 deg in radians). */
export const DIVER_LEG_KICK_RAD = 14 * DEG_TO_RAD;
/** Phase-lagged flexible rubber fin-blade whip (~13 deg in radians). */
export const DIVER_FIN_FLEX_RAD = 13 * DEG_TO_RAD;
/** Coupled `2 * kickPhase` propulsive horizontal kick-glide surge (px). */
export const DIVER_SURGE_AMP_PX = 3.0;

/** Wounded red-flash feedback constants (`playWoundedFlash()`). */
export const WOUNDED_FLASH_TINT = DIVER_WOUNDED_TINT;
export const WOUNDED_FLASH_DURATION_SEC = DIVER_WOUNDED_DURATION_SEC;
export const WOUNDED_RECOIL_PX = DIVER_WOUNDED_RECOIL_PX;

/** Breath cycle interval for staggered rising regulator bubbles (s). */
export const REGULATOR_BREATH_INTERVAL_SEC = 2.45;
const REGULATOR_PUFF_OFFSETS_SEC: readonly number[] = [0, 0.13, 0.26];

const HIP_PHASE_LAG_RAD = 0.52;
const FIN_PHASE_LAG_RAD = 0.68;
const LEG_STREAMLINE_TRIM_RAD = 0.045;
const TORSO_LOCAL_BASE_X = 16;
const BACK_HIP_DEPTH_OFFSET = { x: 0, y: 0 } as const;

// Derived local vectors from DIVER_JOINT_SPEC (1x logical CSS pixels)
const TORSO_HALF_W = DIVER_JOINT_SPEC.torso.w / 2;
const TORSO_HALF_H = DIVER_JOINT_SPEC.torso.h / 2;

const HIP_IN_TORSO = {
  x: DIVER_JOINT_SPEC.torso.hipX - TORSO_HALF_W,
  y: DIVER_JOINT_SPEC.torso.hipY - TORSO_HALF_H,
} as const;

const SHOULDER_IN_TORSO = {
  x: DIVER_JOINT_SPEC.torso.shoulderX - TORSO_HALF_W,
  y: DIVER_JOINT_SPEC.torso.shoulderY - TORSO_HALF_H,
} as const;

const PACK_IN_TORSO = {
  x: DIVER_JOINT_SPEC.torso.packX - TORSO_HALF_W,
  y: DIVER_JOINT_SPEC.torso.packY - TORSO_HALF_H,
} as const;

const REGULATOR_IN_TORSO = {
  x: DIVER_JOINT_SPEC.torso.regulatorX - TORSO_HALF_W,
  y: DIVER_JOINT_SPEC.torso.regulatorY - TORSO_HALF_H,
} as const;

const ANKLE_FROM_HIP = {
  x: DIVER_JOINT_SPEC.leg.ankleX - DIVER_JOINT_SPEC.leg.hipOriginX,
  y: DIVER_JOINT_SPEC.leg.ankleY - DIVER_JOINT_SPEC.leg.hipOriginY,
} as const;

const SPEAR_TIP_FROM_SHOULDER = {
  x: DIVER_JOINT_SPEC.speargun.spearTipX - DIVER_JOINT_SPEC.speargun.shoulderOriginX,
  y: DIVER_JOINT_SPEC.speargun.spearTipY - DIVER_JOINT_SPEC.speargun.shoulderOriginY,
} as const;

export interface JointOverlapDiagnostic {
  name: 'hipFront' | 'hipBack' | 'ankleFront' | 'ankleBack' | 'shoulder';
  socket: Point2D;
  pivot: Point2D;
  centerDistancePx: number;
  radialOverlapPx: number;
  gapPx: number;
}

interface TintablePart {
  x: number;
  y: number;
  rotation: number;
  tint?: number;
  setOrigin?: (ox: number, oy: number) => unknown;
  setScale?: (sx: number, sy?: number) => unknown;
  setTint?: (color: number) => unknown;
  setTintFill?: (color: number) => unknown;
  clearTint?: () => unknown;
}

function rotate2D(vx: number, vy: number, angleRad: number): Point2D {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return {
    x: vx * c - vy * s,
    y: vx * s + vy * c,
  };
}

/**
 * Evaluates whether the 2-pulse crimson tint is active at normalized progress
 * `u` in `[0, 1)` across the 380 ms `playWoundedFlash()` window.
 */
export function isWoundedTintPulseOn(u: number): boolean {
  if (u < 0 || u >= 1) return false;
  return evaluateDiverWoundedPose(u * WOUNDED_FLASH_DURATION_SEC, WOUNDED_FLASH_DURATION_SEC)
    .tintActive;
}

export class DiverSwimRig {
  readonly container: Phaser.GameObjects.Container;
  readonly hasArticulatedParts: boolean;

  private readonly scene: Phaser.Scene;
  private readonly torso: Phaser.GameObjects.Image;
  private readonly legBack?: Phaser.GameObjects.Image;
  private readonly legFront?: Phaser.GameObjects.Image;
  private readonly finBack?: Phaser.GameObjects.Image;
  private readonly finFront?: Phaser.GameObjects.Image;
  private readonly speargun?: Phaser.GameObjects.Image;
  private readonly parts: TintablePart[] = [];

  private baseX: number;
  private baseY: number;
  private kickPhase = 0;
  private glidePhase = 0;
  private paused = false;

  private torsoPitchRad = 0;
  private frontLegRotRad = 0;
  private backLegRotRad = 0;
  private frontFinRotRad = 0;
  private backFinRotRad = 0;
  private spearArmRotRad = 0;

  private kickSurgeX = 0;
  private glideOffsetX = 0;
  private glideOffsetY = 0;
  private spearRecoilPx = 0;

  private woundedActive = false;
  private woundedElapsedSec = 0;
  private recoilOffsetPx = 0;
  private activeTint: number | null = null;

  // First regulator exhale stream begins ~0.75s into the dive
  private breathElapsedSec = 1.7;
  private breathPuffStage: number = REGULATOR_PUFF_OFFSETS_SEC.length;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.scene = scene;
    this.baseX = x;
    this.baseY = y;

    const hasAtlas = Boolean(scene.textures?.exists?.(CREATURES_ATLAS_KEY));
    this.hasArticulatedParts = hasAtlas;

    if (hasAtlas) {
      const invDpr = 1 / ATLAS_DPR;
      const legOx = DIVER_JOINT_SPEC.leg.hipOriginX / DIVER_JOINT_SPEC.leg.w;
      const legOy = DIVER_JOINT_SPEC.leg.hipOriginY / DIVER_JOINT_SPEC.leg.h;
      const finOx = DIVER_JOINT_SPEC.fin.ankleOriginX / DIVER_JOINT_SPEC.fin.w;
      const finOy = DIVER_JOINT_SPEC.fin.ankleOriginY / DIVER_JOINT_SPEC.fin.h;
      const gunOx = DIVER_JOINT_SPEC.speargun.shoulderOriginX / DIVER_JOINT_SPEC.speargun.w;
      const gunOy = DIVER_JOINT_SPEC.speargun.shoulderOriginY / DIVER_JOINT_SPEC.speargun.h;

      this.finBack = scene.add.image(0, 0, CREATURES_ATLAS_KEY, 'diver_fin_back');
      this.finBack.setOrigin?.(finOx, finOy);
      this.finBack.setScale?.(invDpr);

      this.legBack = scene.add.image(0, 0, CREATURES_ATLAS_KEY, 'diver_leg_back');
      this.legBack.setOrigin?.(legOx, legOy);
      this.legBack.setScale?.(invDpr);

      this.finFront = scene.add.image(0, 0, CREATURES_ATLAS_KEY, 'diver_fin');
      this.finFront.setOrigin?.(finOx, finOy);
      this.finFront.setScale?.(invDpr);

      this.legFront = scene.add.image(0, 0, CREATURES_ATLAS_KEY, 'diver_leg_front');
      this.legFront.setOrigin?.(legOx, legOy);
      this.legFront.setScale?.(invDpr);

      this.torso = scene.add.image(TORSO_LOCAL_BASE_X, 0, CREATURES_ATLAS_KEY, 'diver_torso');
      this.torso.setOrigin?.(0.5, 0.5);
      this.torso.setScale?.(invDpr);

      this.speargun = scene.add.image(0, 0, CREATURES_ATLAS_KEY, 'diver_speargun');
      this.speargun.setOrigin?.(gunOx, gunOy);
      this.speargun.setScale?.(invDpr);

      const ordered = [
        this.finBack,
        this.legBack,
        this.finFront,
        this.legFront,
        this.torso,
        this.speargun,
      ];
      this.parts.push(...(ordered as unknown as TintablePart[]));
      this.container = scene.add.container(x, y, ordered);
    } else {
      this.torso = scene.add.image(0, 0, 'diver');
      this.parts.push(this.torso as unknown as TintablePart);
      this.container = scene.add.container(x, y, [this.torso]);
    }

    this.container.setDepth?.(20);
    this.syncKinematics();
  }

  getBaseX(): number {
    return this.baseX;
  }

  setBaseY(nextY: number): void {
    this.baseY = nextY;
    this.container.y = this.baseY + this.glideOffsetY;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  isPaused(): boolean {
    return this.paused;
  }

  getSwimHz(): number {
    return DIVER_SWIM_HZ;
  }

  getKickPhase(): number {
    return this.kickPhase;
  }

  getGlidePhase(): number {
    return this.glidePhase;
  }

  getTorsoPitchRad(): number {
    return this.torsoPitchRad;
  }

  getKickSurgeX(): number {
    return this.kickSurgeX;
  }

  getWorldSwimX(): number {
    return this.container.x + this.kickSurgeX + this.glideOffsetX;
  }

  getNetHorizontalOffsetX(): number {
    return this.kickSurgeX + this.glideOffsetX + this.recoilOffsetPx;
  }

  getVerticalGlideOffsetY(): number {
    return this.glideOffsetY;
  }

  getLegAnglesRad(): { front: number; back: number; finFront: number; finBack: number } {
    return {
      front: this.frontLegRotRad,
      back: this.backLegRotRad,
      finFront: this.frontFinRotRad,
      finBack: this.backFinRotRad,
    };
  }

  isWoundedFlashing(): boolean {
    return this.woundedActive;
  }

  getActiveTint(): number | null {
    return this.activeTint;
  }

  getCurrentTint(): number | null {
    return this.activeTint;
  }

  getRecoilOffsetPx(): number {
    return this.recoilOffsetPx;
  }

  getWoundedRecoilPx(): number {
    return Math.abs(this.recoilOffsetPx);
  }

  getSpearTip(): Point2D {
    if (!this.hasArticulatedParts) {
      return {
        x: this.getWorldSwimX() + 56,
        y: this.container.y + 2,
      };
    }
    const shoulder = this.computeTorsoSocketInContainer(SHOULDER_IN_TORSO);
    const recoilAxis = rotate2D(-this.spearRecoilPx, 0, this.spearArmRotRad);
    const armTip = rotate2D(
      SPEAR_TIP_FROM_SHOULDER.x,
      SPEAR_TIP_FROM_SHOULDER.y,
      this.spearArmRotRad,
    );
    return {
      x: this.container.x + shoulder.x + recoilAxis.x + armTip.x,
      y: this.container.y + shoulder.y + recoilAxis.y + armTip.y,
    };
  }

  getPackOrigin(): Point2D {
    const pack = this.computeTorsoSocketInContainer(PACK_IN_TORSO);
    return {
      x: this.container.x + pack.x,
      y: this.container.y + pack.y,
    };
  }

  getRegulatorOrigin(): Point2D {
    const reg = this.computeTorsoSocketInContainer(REGULATOR_IN_TORSO);
    return {
      x: this.container.x + reg.x,
      y: this.container.y + reg.y,
    };
  }

  triggerSpearRecoil(): void {
    this.spearRecoilPx = 3.2;
    this.syncKinematics();
  }

  /**
   * Flashes the diver crimson (`0xff4444`) over 380 ms in 2 subtle pulses
   * with a gentle `-7 px` knockback recoil that eases cleanly back to 0.
   * Safe across WebGL, Canvas, and headless jsdom unit tests.
   */
  playWoundedFlash(): void {
    this.woundedActive = true;
    this.woundedElapsedSec = 0;
    this.applyPartTint(WOUNDED_FLASH_TINT);
    this.container.setAlpha?.(0.94);
  }

  triggerHurtFlicker(): void {
    this.playWoundedFlash();
  }

  /**
   * Computes exact joint overlap diagnostics in container space so tests can
   * prove zero limb-to-torso or fin-to-calf separation across all swim phases.
   */
  getJointOverlapDiagnostics(): JointOverlapDiagnostic[] {
    if (
      !this.hasArticulatedParts ||
      !this.legFront ||
      !this.legBack ||
      !this.finFront ||
      !this.finBack ||
      !this.speargun
    ) {
      return [];
    }

    const hipSocket = this.computeTorsoSocketInContainer(HIP_IN_TORSO);
    const shoulderSocket = this.computeTorsoSocketInContainer(SHOULDER_IN_TORSO);

    const ankleFrontOff = rotate2D(ANKLE_FROM_HIP.x, ANKLE_FROM_HIP.y, this.legFront.rotation);
    const ankleFrontSocket = {
      x: this.legFront.x + ankleFrontOff.x,
      y: this.legFront.y + ankleFrontOff.y,
    };

    const ankleBackOff = rotate2D(ANKLE_FROM_HIP.x, ANKLE_FROM_HIP.y, this.legBack.rotation);
    const ankleBackSocket = {
      x: this.legBack.x + ankleBackOff.x,
      y: this.legBack.y + ankleBackOff.y,
    };

    const measure = (
      name: JointOverlapDiagnostic['name'],
      socket: Point2D,
      pivot: Point2D,
      socketR: number,
      ballR: number,
    ): JointOverlapDiagnostic => {
      const dist = Math.hypot(socket.x - pivot.x, socket.y - pivot.y);
      const overlap = socketR + ballR - dist;
      return {
        name,
        socket,
        pivot,
        centerDistancePx: dist,
        radialOverlapPx: overlap,
        gapPx: Math.max(0, -overlap),
      };
    };

    return [
      measure(
        'hipFront',
        hipSocket,
        { x: this.legFront.x, y: this.legFront.y },
        DIVER_JOINT_SPEC.torso.hipSocketRadius,
        DIVER_JOINT_SPEC.leg.hipBallRadius,
      ),
      measure(
        'hipBack',
        hipSocket,
        { x: this.legBack.x, y: this.legBack.y },
        DIVER_JOINT_SPEC.torso.hipSocketRadius,
        DIVER_JOINT_SPEC.leg.hipBallRadius,
      ),
      measure(
        'ankleFront',
        ankleFrontSocket,
        { x: this.finFront.x, y: this.finFront.y },
        DIVER_JOINT_SPEC.leg.ankleBallRadius,
        DIVER_JOINT_SPEC.fin.ankleCuffRadius,
      ),
      measure(
        'ankleBack',
        ankleBackSocket,
        { x: this.finBack.x, y: this.finBack.y },
        DIVER_JOINT_SPEC.leg.ankleBallRadius,
        DIVER_JOINT_SPEC.fin.ankleCuffRadius,
      ),
      measure(
        'shoulder',
        shoulderSocket,
        { x: this.speargun.x, y: this.speargun.y },
        DIVER_JOINT_SPEC.torso.shoulderSocketRadius,
        DIVER_JOINT_SPEC.speargun.shoulderBallRadius,
      ),
    ];
  }

  /**
   * Advances natural ~0.92 Hz scuba S-wave swimming, coupled `2 * kickPhase`
   * horizontal thrust glide, spear recoil, wounded red flash, and regulator
   * bubble streams. Hard-clamps `dtSec` to `<= 50 ms` (`MAX_DELTA_MS`).
   */
  tick(rawDtSec: number): void {
    if (this.paused || !Number.isFinite(rawDtSec) || rawDtSec <= 0) return;

    const dtSec = clampDeltaSec(rawDtSec * 1000);
    if (dtSec <= 0) return;

    this.kickPhase = (this.kickPhase + dtSec * TAU * DIVER_SWIM_HZ) % (TAU * 64);
    this.glidePhase = (this.glidePhase + dtSec * TAU * DIVER_GLIDE_HZ) % (TAU * 64);

    if (this.spearRecoilPx > 0.04) {
      this.spearRecoilPx *= Math.exp(-18 * dtSec);
    } else {
      this.spearRecoilPx = 0;
    }

    if (this.woundedActive) {
      this.woundedElapsedSec += Math.min(rawDtSec, WOUNDED_FLASH_DURATION_SEC);
      const pose = evaluateDiverWoundedPose(
        this.woundedElapsedSec,
        WOUNDED_FLASH_DURATION_SEC,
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
        const desiredTint = pose.tintActive ? WOUNDED_FLASH_TINT : null;
        if (desiredTint !== this.activeTint) {
          this.applyPartTint(desiredTint);
        }
      }
    } else {
      this.container.x = this.baseX;
    }

    this.syncKinematics();
    this.advanceRegulatorBubbles(dtSec);
  }

  private getLocalSwimSurgeX(): number {
    return this.kickSurgeX + this.glideOffsetX;
  }

  private computeTorsoSocketInContainer(localOffset: Point2D): Point2D {
    const torsoX =
      (this.hasArticulatedParts ? TORSO_LOCAL_BASE_X : 0) + this.getLocalSwimSurgeX();
    const rotated = rotate2D(localOffset.x, localOffset.y, this.torsoPitchRad);
    return {
      x: torsoX + rotated.x,
      y: rotated.y,
    };
  }

  private syncKinematics(): void {
    // S-wave torso pitch (~5.5 deg) + subtle hydrodynamic trim into the slow diagonal glide
    this.torsoPitchRad =
      Math.sin(this.kickPhase) * DIVER_TORSO_PITCH_RAD +
      Math.cos(this.glidePhase) * 0.026;

    // Two propulsive surges per full scissor cycle (`2 * kickPhase`) + horizontal swim glide
    // Applied locally inside `container` so `container.x` remains `baseX + recoilOffsetPx`
    // while every articulated diver part glides horizontally in lockstep!
    this.kickSurgeX =
      Math.sin(2 * (this.kickPhase - HIP_PHASE_LAG_RAD) - 0.3) * DIVER_SURGE_AMP_PX;
    this.glideOffsetX = Math.sin(this.glidePhase) * 3.8;
    this.glideOffsetY =
      Math.sin(this.glidePhase - 0.35) * 1.4 +
      Math.sin(this.kickPhase - 0.45) * 0.55;

    this.container.x = this.baseX + this.recoilOffsetPx;
    this.container.y = this.baseY + this.glideOffsetY;

    const hipKick = Math.sin(this.kickPhase - HIP_PHASE_LAG_RAD) * DIVER_LEG_KICK_RAD;
    const finWhip =
      Math.sin(this.kickPhase - HIP_PHASE_LAG_RAD - FIN_PHASE_LAG_RAD) * DIVER_FIN_FLEX_RAD;

    // Exact 180-deg out-of-phase twin scissor kicks (`+hipKick` vs `-hipKick`)
    this.frontLegRotRad = this.torsoPitchRad + LEG_STREAMLINE_TRIM_RAD + hipKick;
    this.backLegRotRad = this.torsoPitchRad + LEG_STREAMLINE_TRIM_RAD - hipKick;
    this.frontFinRotRad = this.frontLegRotRad + finWhip;
    this.backFinRotRad = this.backLegRotRad - finWhip;
    this.spearArmRotRad =
      this.torsoPitchRad * 0.58 + Math.sin(this.kickPhase + 0.35) * 0.032;

    this.torso.rotation = this.torsoPitchRad;
    const swimSurgeX = this.getLocalSwimSurgeX();

    if (
      this.hasArticulatedParts &&
      this.legFront &&
      this.legBack &&
      this.finFront &&
      this.finBack &&
      this.speargun
    ) {
      this.torso.x = TORSO_LOCAL_BASE_X + swimSurgeX;
      this.torso.y = 0;

      // 1. Concentric hip socket -> near & far legs
      const hipSocket = this.computeTorsoSocketInContainer(HIP_IN_TORSO);
      const backDepth = rotate2D(
        BACK_HIP_DEPTH_OFFSET.x,
        BACK_HIP_DEPTH_OFFSET.y,
        this.torsoPitchRad,
      );

      this.legFront.x = hipSocket.x;
      this.legFront.y = hipSocket.y;
      this.legFront.rotation = this.frontLegRotRad;

      this.legBack.x = hipSocket.x + backDepth.x;
      this.legBack.y = hipSocket.y + backDepth.y;
      this.legBack.rotation = this.backLegRotRad;

      // 2. Concentric ankle socket -> flexible hydrofoil fins
      const frontAnkle = rotate2D(ANKLE_FROM_HIP.x, ANKLE_FROM_HIP.y, this.frontLegRotRad);
      this.finFront.x = this.legFront.x + frontAnkle.x;
      this.finFront.y = this.legFront.y + frontAnkle.y;
      this.finFront.rotation = this.frontFinRotRad;

      const backAnkle = rotate2D(ANKLE_FROM_HIP.x, ANKLE_FROM_HIP.y, this.backLegRotRad);
      this.finBack.x = this.legBack.x + backAnkle.x;
      this.finBack.y = this.legBack.y + backAnkle.y;
      this.finBack.rotation = this.backFinRotRad;

      // 3. Concentric shoulder socket -> speargun arm (+ axial harpoon recoil)
      const shoulderSocket = this.computeTorsoSocketInContainer(SHOULDER_IN_TORSO);
      const recoilSlide = rotate2D(-this.spearRecoilPx, 0, this.spearArmRotRad);
      this.speargun.x = shoulderSocket.x + recoilSlide.x;
      this.speargun.y = shoulderSocket.y + recoilSlide.y;
      this.speargun.rotation = this.spearArmRotRad;
    } else {
      this.torso.x = swimSurgeX - this.spearRecoilPx;
      this.torso.y = 0;
    }
  }

  private advanceRegulatorBubbles(dtSec: number): void {
    const prevElapsed = this.breathElapsedSec;
    let nextElapsed = prevElapsed + dtSec;

    if (nextElapsed >= REGULATOR_BREATH_INTERVAL_SEC) {
      nextElapsed %= REGULATOR_BREATH_INTERVAL_SEC;
      this.breathPuffStage = 0;
    }
    this.breathElapsedSec = nextElapsed;

    while (
      this.breathPuffStage < REGULATOR_PUFF_OFFSETS_SEC.length &&
      this.breathElapsedSec >= REGULATOR_PUFF_OFFSETS_SEC[this.breathPuffStage]
    ) {
      const stage = this.breathPuffStage;
      this.breathPuffStage++;
      const reg = this.getRegulatorOrigin();
      emitRisingBubbles(
        this.scene,
        reg.x + (stage - 1) * 1.5,
        reg.y - 4 - stage * 2,
        stage === 0 ? 3 : 2,
        stage === 0,
      );
    }
  }

  private applyPartTint(tint: number | null): void {
    this.activeTint = tint;
    for (const part of this.parts) {
      if (tint !== null) {
        part.setTint?.(tint);
        // Use tintFill so the wetsuit renders an unmistakable 0xff4444 crimson
        // flash in WebGL (without calling `part.tint = tint`, which resets tintFill!).
        part.setTintFill?.(tint);
        if (
          typeof part.setTint !== 'function' &&
          typeof part.setTintFill !== 'function'
        ) {
          part.tint = tint;
        }
      } else {
        if (typeof part.clearTint === 'function') {
          part.clearTint();
        } else {
          part.tint = 0xffffff;
        }
      }
    }
  }

  destroy(): void {
    this.woundedActive = false;
    this.applyPartTint(null);
    this.scene.tweens?.killTweensOf?.(this.container);
    this.container.destroy?.(true);
  }
}

export interface DiverEntity {
  container: Phaser.GameObjects.Container;
  rig: DiverSwimRig;
  tick(dtSec: number): void;
  setBaseY(y: number): void;
  playWoundedFlash(): void;
  destroy(): void;
}

export function createDiver(
  scene: Phaser.Scene,
  x: number,
  y: number,
): DiverEntity {
  const rig = new DiverSwimRig(scene, x, y);

  return {
    container: rig.container,
    rig,
    tick(dtSec: number) {
      rig.tick(dtSec);
    },
    setBaseY(nextY: number) {
      rig.setBaseY(nextY);
    },
    playWoundedFlash() {
      rig.playWoundedFlash();
    },
    destroy() {
      rig.destroy();
    },
  };
}

export { MAX_DELTA_MS };
