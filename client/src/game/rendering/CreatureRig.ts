/**
 * CreatureRig — continuous 60–120+ FPS spine-mesh swimmer + zero-jitter WordPill.
 *
 * - In WebGL (`renderer.type === Phaser.WEBGL`), renders each creature as a
 *   16-slice horizontal `Phaser.GameObjects.Rope` (`u = 0` head at left,
 *   `u = 1` tail at right) deformed every tick by a biomechanically accurate
 *   head-to-tail travelling wave `sin(swimPhase - 2 * Math.PI * waves * u)`.
 * - In `Phaser.CANVAS` or headless `jsdom` unit tests, falls back seamlessly to
 *   `Phaser.GameObjects.Image` with identical phase, surge, knockback, and
 *   X-ray frame-swap semantics.
 * - Buoyancy bob and pitch apply strictly to `rig.view` — NEVER to the outer
 *   entity container or `WordPill` — eliminating opposing-tween text shimmer.
 * - `WordPill` anchors characters from a fixed left origin computed once per
 *   word so glyphs never shift horizontally by 1–2 px as letters are typed.
 */
import Phaser from 'phaser';
import {
  ATLAS_DPR,
  CREATURES_ATLAS_KEY,
  bodyFrameKey,
  bodySwimFrameKey,
  getAtlasLayout,
  getSpeciesAtlasSpec,
  xrayFrameKey,
} from './AtlasBuilder';
import { formatArmorPips } from '../creatures/archetypes';
import {
  ANIM_FRAME_COUNT,
  type LocomotionMode,
  type LocomotionProfile,
  computeLocomotionSliceOffset,
  computeMedusaBellScale,
  computeSwimFrameIndex,
  getLocomotionProfile,
  resolveLocomotionMode,
} from './LocomotionProfiles';

export {
  ANIM_FRAME_COUNT,
  type LocomotionMode,
  type LocomotionProfile,
  computeLocomotionSliceOffset,
  computeMedusaBellScale,
  computeSwimFrameIndex,
  getLocomotionProfile,
  resolveLocomotionMode,
};

export const ROPE_SLICE_COUNT = 16;
export const MAX_DELTA_MS = 50;

const TAU = Math.PI * 2;
const GOLDEN_ANGLE = 2.399963229728653;

export type WordPillRole = 'idle' | 'candidate' | 'primary' | 'typo-flash';

export interface SpineWaveParams {
  swimAmp: number;
  swimWaves: number;
  recoilAmp?: number;
  turnCurvature?: number;
  profile?: LocomotionProfile;
}

/**
 * Hard-caps frame delta at 50 ms (20 fps floor) and floors negative values at 0
 * so tab switches, GC pauses, or hitching frames never teleport creatures.
 */
export function clampDeltaSec(rawDeltaMs: number): number {
  if (!Number.isFinite(rawDeltaMs)) return 0;
  return Math.min(Math.max(rawDeltaMs, 0), MAX_DELTA_MS) / 1000;
}

/**
 * Maps current horizontal swim speed (px/s) smoothly to angular tail-beat
 * frequency `omega = 2 * pi * hz` (`1.4 Hz` slow cruise -> `4.2 Hz` sprint).
 */
export function computeSwimOmega(
  speedPxPerSec: number,
  minHz = 1.4,
  maxHz = 4.2,
): number {
  const clamped = Math.max(0, speedPxPerSec);
  const t = Math.min(1, clamped / 155);
  const hz = minHz + (maxHz - minHz) * Math.pow(t, 0.88);
  return TAU * hz;
}

/**
 * Evaluates lateral spine displacement (in logical 1x CSS pixels) at normalized
 * nose-to-tail coordinate `u` in `[0, 1]` (`u = 0` head, `u = 1` tail tip).
 *
 * Because the phase argument is `swimPhase - 2 * pi * waves * u`, increasing
 * `swimPhase` advances constant-phase crests toward larger `u` (`du/dt > 0`),
 * propagating body waves strictly from head to tail.
 */
export function computeSpinePointY(
  u: number,
  swimPhase: number,
  params: SpineWaveParams,
): number {
  if (params.profile) {
    return computeLocomotionSliceOffset(
      u,
      swimPhase,
      params.profile,
      params.recoilAmp ?? 0,
      params.turnCurvature ?? 0,
    ).dy;
  }
  const clampedU = Math.max(0, Math.min(1, u));
  const envelope = 0.05 + 0.95 * Math.pow(clampedU, 1.65);
  const travelling =
    params.swimAmp * envelope * Math.sin(swimPhase - TAU * params.swimWaves * clampedU);
  const recoil = (params.recoilAmp ?? 0) * Math.sin(Math.PI * clampedU);
  const turn = (params.turnCurvature ?? 0) * clampedU * clampedU;
  return travelling + recoil + turn;
}

/**
 * Computes horizontal world displacement (`dx`) coupled to the species thrust
 * harmonic (`2 * swimPhase` for bilateral tail-beat swimmers; `1 * swimPhase`
 * for radial vortex-ring jet pulsers, both exact zero-mean modulation) plus
 * exponentially decaying knockback.
 */
export function computeSurgeDisplacement(
  speedPxPerSec: number,
  dtSec: number,
  swimPhase: number,
  surgeAmp: number,
  knockbackVel: number,
  harmonic: 1 | 2 = 2,
): { dx: number; nextKnockbackVel: number } {
  if (dtSec <= 0) {
    return { dx: 0, nextKnockbackVel: knockbackVel };
  }
  const surgeWave =
    harmonic === 1 ? Math.cos(swimPhase - 0.85) : Math.cos(2 * swimPhase - 0.6);
  const surgeFactor = 1 + surgeAmp * surgeWave;
  const dx = -speedPxPerSec * dtSec * surgeFactor + knockbackVel * dtSec;
  const nextKnockbackVel = knockbackVel * Math.exp(-10 * dtSec);
  return {
    dx,
    nextKnockbackVel: Math.abs(nextKnockbackVel) < 0.05 ? 0 : nextKnockbackVel,
  };
}

export function canUseWebGLRope(scene: Phaser.Scene): boolean {
  const webglConst = typeof Phaser.WEBGL === 'number' ? Phaser.WEBGL : 2;
  const rendererType = scene.game?.renderer?.type;
  return (
    rendererType === webglConst &&
    typeof scene.add?.rope === 'function' &&
    Boolean(scene.textures?.exists?.(CREATURES_ATLAS_KEY))
  );
}

// ── Stationary Fixed-Left-Anchor WordPill ────────────────────────────────────

export const WORD_PILL_DEFAULT_FONT_PX = 21;
export const WORD_PILL_CORNER_RADIUS_PX = 8;
export const WORD_PILL_STROKE_THICKNESS_PX = 3;
export const ARMOR_PIP_RADIUS_PX = 6.5;
export const WORD_PILL_FIN_CLEARANCE_PX = 28;

export interface WordPillOptions {
  fontSizePx?: number;
  yOffset: number;
  armorTotal?: number;
}

const ROLE_STYLE: Record<
  WordPillRole,
  {
    prefixColor: string;
    remainColor: string;
    borderColor: number;
    borderWidth: number;
    bgColor: number;
    bgAlpha: number;
  }
> = {
  idle: {
    prefixColor: '#5FFBF1',
    remainColor: '#F8FAFC',
    borderColor: 0x475569,
    borderWidth: 2,
    bgColor: 0x050e1c,
    bgAlpha: 0.93,
  },
  candidate: {
    prefixColor: '#FFD166',
    remainColor: '#F1F5F9',
    borderColor: 0xf4a261,
    borderWidth: 2,
    bgColor: 0x0b192e,
    bgAlpha: 0.95,
  },
  primary: {
    prefixColor: '#5FFBF1',
    remainColor: '#FFFFFF',
    borderColor: 0x38bdf8,
    borderWidth: 2.5,
    bgColor: 0x061a30,
    bgAlpha: 0.96,
  },
  'typo-flash': {
    prefixColor: '#FF6B6B',
    remainColor: '#FFFFFF',
    borderColor: 0xef4444,
    borderWidth: 2.5,
    bgColor: 0x320a14,
    bgAlpha: 0.96,
  },
};

export class WordPill {
  readonly container: Phaser.GameObjects.Container;
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly typedText: Phaser.GameObjects.Text;
  readonly remainText: Phaser.GameObjects.Text;

  private readonly scene: Phaser.Scene;
  private readonly fontSizePx: number;
  private readonly pillHeight: number;
  private word = '';
  private typedLength = 0;
  private role: WordPillRole = 'idle';
  private fixedLeftX = 0;
  private charAdvance = 12.6;
  private pillWidth = 38;
  private typoResetTimer = 0;
  private popScale = 1;
  private cloakAlpha = 1;
  private armorTotal = 1;
  private armorBroken = 0;
  private armorPipsLabel = '';
  private armorPipsText?: Phaser.GameObjects.Text;
  private pipObjects: Phaser.GameObjects.Arc[] = [];

  constructor(scene: Phaser.Scene, initialWord: string, opts: WordPillOptions) {
    this.scene = scene;
    this.fontSizePx = opts.fontSizePx ?? WORD_PILL_DEFAULT_FONT_PX;
    this.pillHeight = Math.round(this.fontSizePx + 12);

    const fontSpec = {
      fontSize: `${this.fontSizePx}px`,
      fontFamily:
        '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      fontStyle: 'bold',
      stroke: '#020814',
      strokeThickness: WORD_PILL_STROKE_THICKNESS_PX,
      shadow: {
        offsetX: 0,
        offsetY: 1,
        color: 'rgba(0, 0, 0, 0.85)',
        blur: 2,
        stroke: true,
        fill: true,
      },
    } as const;

    this.bg = scene.add.rectangle(0, 0, 44, this.pillHeight, 0x050e1c, 0.93);
    this.bg.setRounded?.(WORD_PILL_CORNER_RADIUS_PX);
    this.bg.setStrokeStyle?.(2, 0x475569);

    this.typedText = scene.add
      .text(0, 0, '', { ...fontSpec, color: '#5FFBF1' })
      .setOrigin(0, 0.5);
    this.remainText = scene.add
      .text(0, 0, initialWord, { ...fontSpec, color: '#F8FAFC' })
      .setOrigin(0, 0.5);

    const integerY = Math.round(opts.yOffset);
    this.container = scene.add.container(0, integerY, [
      this.bg,
      this.typedText,
      this.remainText,
    ]);

    this.setWord(initialWord);
    if (opts.armorTotal && opts.armorTotal > 1) {
      this.setArmorPips(opts.armorTotal, 0);
    }
  }

  /**
   * Measures the full word ONCE and locks `fixedLeftX`, `charAdvance`, and
   * `pillWidth` so individual characters never shift horizontally mid-word.
   */
  setWord(nextWord: string): void {
    this.word = nextWord;
    this.typedLength = 0;
    this.role = 'idle';

    this.typedText.setText('');
    this.remainText.setText(nextWord);

    const fallbackAdvance = Math.round(this.fontSizePx * 0.6 * 100) / 100;
    const rawMeasuredW =
      typeof this.remainText.width === 'number' && this.remainText.width > 0
        ? this.remainText.width
        : nextWord.length * fallbackAdvance;

    // Real Phaser Text adds `strokeThickness` once to total canvas width; subtract
    // that constant pad when computing per-character monospace advance so `remainText`
    // aligns seamlessly behind `typedText` with zero sub-pixel drift.
    const hasRealPhaserStyle = Boolean(
      (this.remainText as unknown as { style?: unknown }).style,
    );
    const strokePad =
      hasRealPhaserStyle && rawMeasuredW > WORD_PILL_STROKE_THICKNESS_PX
        ? WORD_PILL_STROKE_THICKNESS_PX
        : 0;
    const glyphSpanW = Math.max(0, rawMeasuredW - strokePad);

    this.charAdvance =
      nextWord.length > 0 ? glyphSpanW / nextWord.length : fallbackAdvance;
    this.fixedLeftX = -Math.round(rawMeasuredW / 2);
    this.pillWidth = Math.max(Math.ceil(rawMeasuredW) + 24, 36);

    this.bg.setSize?.(this.pillWidth, this.pillHeight);
    this.bg.setRounded?.(WORD_PILL_CORNER_RADIUS_PX);
    this.applyLayout();
    this.applyRoleStyle('idle');
  }

  getFontSizePx(): number {
    return this.fontSizePx;
  }

  getPillHeight(): number {
    return this.pillHeight;
  }

  getFixedLeftX(): number {
    return this.fixedLeftX;
  }

  getPillWidth(): number {
    return this.pillWidth;
  }

  getRole(): WordPillRole {
    return this.role;
  }

  setProgress(typedLength: number, role: WordPillRole = 'primary'): void {
    const clamped = Math.max(0, Math.min(this.word.length, typedLength));
    const effectiveRole: WordPillRole = clamped === 0 ? 'idle' : role;
    const becamePrimary = effectiveRole === 'primary' && this.role !== 'primary';

    this.typedLength = clamped;
    this.role = effectiveRole;
    this.typoResetTimer = 0;
    this.container.x = 0;

    if (becamePrimary) {
      this.popScale = 1.05;
      this.container.setScale?.(this.popScale);
    }

    this.applyLayout();
    this.applyRoleStyle(effectiveRole);
  }

  clearHighlight(): void {
    this.setProgress(0, 'idle');
  }

  flashTypo(durationSec = 0.12): void {
    this.typoResetTimer = durationSec;
    this.applyRoleStyle('typo-flash');
  }

  setArmorPips(total: number, broken: number): void {
    for (const p of this.pipObjects) p.destroy();
    this.pipObjects = [];
    this.armorTotal = Math.max(1, total);
    this.armorBroken = Math.max(0, Math.min(total - 1, broken));

    if (total <= 1) {
      this.armorPipsLabel = '';
      this.armorPipsText?.destroy?.();
      this.armorPipsText = undefined;
      return;
    }

    const inner = formatArmorPips(total, this.armorBroken);
    this.armorPipsLabel = `[${inner}]`;
    const pipY = -Math.round(this.pillHeight / 2) - 11;

    if (typeof this.scene.add?.circle === 'function') {
      this.armorPipsText?.destroy?.();
      this.armorPipsText = undefined;
      const spacing = 18;
      const startX = -((total - 1) * spacing) / 2;
      for (let i = 0; i < total; i++) {
        const isBroken = i < this.armorBroken;
        const isActive = i === this.armorBroken;
        const fillColor = isBroken ? 0x34d399 : isActive ? 0x5ffbf1 : 0x0b192e;
        const fillAlpha = isBroken ? 0.95 : isActive ? 1.0 : 0.92;
        const strokeColor = isBroken ? 0x052e16 : isActive ? 0x38bdf8 : 0x94a3b8;
        const pip = this.scene.add.circle(
          Math.round((startX + i * spacing) * 10) / 10,
          pipY,
          ARMOR_PIP_RADIUS_PX,
          fillColor,
          fillAlpha,
        );
        pip.setStrokeStyle?.(2, strokeColor, 1);
        // Appended after [bg, typedText, remainText] so container.list[0..2] stays invariant
        this.container.add?.(pip);
        this.pipObjects.push(pip);
      }
    } else if (!this.armorPipsText && typeof this.scene.add?.text === 'function') {
      this.armorPipsText = this.scene.add
        .text(0, pipY, this.armorPipsLabel, {
          fontSize: '15px',
          fontFamily:
            '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          fontStyle: 'bold',
          color: '#7EF9FF',
          stroke: '#020814',
          strokeThickness: 2.5,
        })
        .setOrigin?.(0.5, 0.5) ?? undefined;
      if (this.armorPipsText) {
        this.container.add?.(this.armorPipsText);
      }
    } else if (this.armorPipsText) {
      this.armorPipsText.setText?.(this.armorPipsLabel);
      this.armorPipsText.setVisible?.(true);
    }
  }

  getArmorPipsLabel(): string {
    return this.armorPipsLabel;
  }

  getArmorPipRadiusPx(): number {
    return ARMOR_PIP_RADIUS_PX;
  }

  getArmorPipCount(): number {
    return this.pipObjects.length;
  }

  getArmorTotal(): number {
    return this.armorTotal;
  }

  getArmorBroken(): number {
    return this.armorBroken;
  }

  /** Modulates untyped remainder & pill background opacity for Anglerfish Ghost-Lure Cloak. */
  setCloakAlpha(alpha: number): void {
    const clamped = Math.max(0.05, Math.min(1, alpha));
    this.cloakAlpha = clamped;
    const style = ROLE_STYLE[this.role];
    this.remainText.setAlpha?.(clamped);
    this.bg.setFillStyle?.(style.bgColor, style.bgAlpha * clamped);
  }

  getCloakAlpha(): number {
    return this.cloakAlpha;
  }

  tick(dtSec: number): void {
    if (!Number.isFinite(dtSec) || dtSec <= 0) return;

    if (this.popScale > 1.001) {
      this.popScale = 1 + (this.popScale - 1) * Math.exp(-16 * dtSec);
      if (this.popScale < 1.002) this.popScale = 1;
      this.container.setScale?.(this.popScale);
    }

    if (this.typoResetTimer > 0) {
      this.typoResetTimer = Math.max(0, this.typoResetTimer - dtSec);
      if (this.typoResetTimer > 0) {
        this.container.x = Math.round(Math.sin(this.typoResetTimer * 95) * 3);
      } else {
        this.container.x = 0;
        this.applyRoleStyle(this.typedLength > 0 ? this.role : 'idle');
      }
    }
  }

  private applyLayout(): void {
    const prefix = this.word.slice(0, this.typedLength);
    const remain = this.word.slice(this.typedLength);

    this.typedText.setText(prefix);
    this.typedText.setVisible?.(prefix.length > 0);
    this.remainText.setText(remain);
    this.remainText.setVisible?.(remain.length > 0);

    this.typedText.setX(this.fixedLeftX);
    this.remainText.setX(
      Math.round((this.fixedLeftX + this.typedLength * this.charAdvance) * 100) / 100,
    );
  }

  private applyRoleStyle(role: WordPillRole): void {
    const style = ROLE_STYLE[role];
    this.typedText.setColor?.(style.prefixColor);
    this.typedText.setAlpha?.(1);
    this.remainText.setColor?.(style.remainColor);
    this.remainText.setAlpha?.(this.cloakAlpha);
    this.bg.setFillStyle?.(style.bgColor, style.bgAlpha * this.cloakAlpha);
    this.bg.setStrokeStyle?.(style.borderWidth, style.borderColor);
  }

  destroy(): void {
    for (const p of this.pipObjects) p.destroy();
    this.pipObjects = [];
    this.armorPipsText?.destroy?.();
    this.armorPipsText = undefined;
    this.container.destroy?.(true);
  }
}

// ── Continuous Spine-Mesh CreatureRig ────────────────────────────────────────

export interface CreatureRigConfig {
  id: number;
  speciesKey: string;
  speed: number;
  bobAmp?: number;
  bobHz?: number;
  minSwimHz?: number;
  maxSwimHz?: number;
  flipX?: boolean;
}

export class CreatureRig {
  readonly mode: 'rope' | 'image';
  readonly speciesKey: string;
  readonly locomotionProfile: LocomotionProfile;
  readonly view: Phaser.GameObjects.Rope | Phaser.GameObjects.Image;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly sliceCount = ROPE_SLICE_COUNT;

  private readonly canonicalSpeciesKey: string;
  private readonly points: Phaser.Types.Math.Vector2Like[] = [];
  private readonly basePointX: number[] = [];
  private readonly usesAtlasScale: boolean;
  private readonly surgeAmp: number;
  private readonly bobAmp: number;
  private readonly bobOmega: number;
  private readonly minSwimHz: number;
  private readonly maxSwimHz: number;

  private swimPhase: number;
  private bobPhase: number;
  private currentSwimFrameIdx: number;
  private recoilAmp = 0;
  private turnCurvature = 0;
  private knockbackVel = 0;
  private flashTimer = 0;
  private xrayActive = false;
  private chompTimer = 0;
  private frozen = false;

  constructor(scene: Phaser.Scene, cfg: CreatureRigConfig) {
    this.speciesKey = cfg.speciesKey;
    const spec = getSpeciesAtlasSpec(cfg.speciesKey);
    const profile = getLocomotionProfile(spec.key, spec.kind);
    const layout = getAtlasLayout();

    this.canonicalSpeciesKey = spec.key;
    this.locomotionProfile = profile;
    this.logicalWidth = spec.w;
    this.logicalHeight = spec.h;
    this.surgeAmp = profile.surgeAmp;
    this.bobAmp = cfg.bobAmp ?? (spec.kind === 'piranha' ? 2.2 : 3.2);
    this.bobOmega = TAU * (cfg.bobHz ?? 0.62);
    this.minSwimHz = cfg.minSwimHz ?? profile.minSwimHz;
    this.maxSwimHz = cfg.maxSwimHz ?? profile.maxSwimHz;

    const seed = Math.abs(cfg.id);
    this.swimPhase = (seed * GOLDEN_ANGLE) % TAU;
    this.bobPhase = (seed * 1.13) % TAU;
    this.currentSwimFrameIdx = computeSwimFrameIndex(
      this.swimPhase,
      profile.mode,
      ANIM_FRAME_COUNT,
    );

    const initialFrameName = bodySwimFrameKey(spec.key, this.currentSwimFrameIdx);
    const rect = layout.byName[initialFrameName] ?? layout.byName[bodyFrameKey(spec.key)];

    const frameW = rect ? rect.w : spec.w * ATLAS_DPR;
    const halfFrameW = frameW / 2;
    for (let i = 0; i < ROPE_SLICE_COUNT; i++) {
      const u = i / (ROPE_SLICE_COUNT - 1);
      const bx = -halfFrameW + u * frameW;
      this.basePointX.push(bx);
      this.points.push({ x: bx, y: 0 });
    }

    if (canUseWebGLRope(scene)) {
      this.mode = 'rope';
      this.usesAtlasScale = true;
      const rope = scene.add.rope(
        0,
        0,
        CREATURES_ATLAS_KEY,
        initialFrameName,
        this.points,
        true,
      );
      const { scaleXMult, scaleYMult } = computeMedusaBellScale(this.swimPhase, profile);
      rope.setScale((1 / ATLAS_DPR) * scaleXMult, (1 / ATLAS_DPR) * scaleYMult);
      if (cfg.flipX) rope.setFlipX(true);
      this.view = rope;
      this.deformRopePoints();
    } else {
      this.mode = 'image';
      const hasAtlas = Boolean(scene.textures?.exists?.(CREATURES_ATLAS_KEY));
      this.usesAtlasScale = hasAtlas;
      const textureKey = hasAtlas ? CREATURES_ATLAS_KEY : spec.key;
      const frameArg = hasAtlas ? initialFrameName : undefined;
      const img = scene.add.image(0, 0, textureKey, frameArg);
      if (hasAtlas) {
        const { scaleXMult, scaleYMult } = computeMedusaBellScale(this.swimPhase, profile);
        img.setScale?.((1 / ATLAS_DPR) * scaleXMult, (1 / ATLAS_DPR) * scaleYMult);
      }
      if (cfg.flipX) img.setFlipX?.(true);
      this.view = img;
    }
  }

  getBodyHalfHeight(): number {
    return this.logicalHeight / 2;
  }

  getLocomotionMode(): LocomotionMode {
    return this.locomotionProfile.mode;
  }

  getCurrentFrameIndex(): number {
    return this.currentSwimFrameIdx;
  }

  getCurrentFrameName(): string {
    return this.xrayActive
      ? xrayFrameKey(this.canonicalSpeciesKey)
      : bodySwimFrameKey(this.canonicalSpeciesKey, this.currentSwimFrameIdx);
  }

  getSwimPhase(): number {
    return this.swimPhase;
  }

  getBobPhase(): number {
    return this.bobPhase;
  }

  getKnockbackVelocity(): number {
    return this.knockbackVel;
  }

  isXrayMode(): boolean {
    return this.xrayActive;
  }

  /**
   * Returns a defensive snapshot of logical 1x vertical displacements (`dy`) across
   * all 16 slices (`u = 0..1`) using the creature's species-accurate locomotion profile.
   */
  getLogicalSpineDisplacements(): number[] {
    const out: number[] = [];
    for (let i = 0; i < ROPE_SLICE_COUNT; i++) {
      const u = i / (ROPE_SLICE_COUNT - 1);
      out.push(
        computeLocomotionSliceOffset(
          u,
          this.swimPhase,
          this.locomotionProfile,
          this.recoilAmp,
          this.turnCurvature,
        ).dy,
      );
    }
    return out;
  }

  /**
   * Returns logical 1x `{ dx, dy }` slice offsets across `u = 0..1` (including
   * caudal peduncle horizontal foreshortening `dx`).
   */
  getLogicalSliceOffsets(): Array<{ dx: number; dy: number }> {
    const out: Array<{ dx: number; dy: number }> = [];
    for (let i = 0; i < ROPE_SLICE_COUNT; i++) {
      const u = i / (ROPE_SLICE_COUNT - 1);
      out.push(
        computeLocomotionSliceOffset(
          u,
          this.swimPhase,
          this.locomotionProfile,
          this.recoilAmp,
          this.turnCurvature,
        ),
      );
    }
    return out;
  }

  /**
   * Advances multi-frame pose stepping, non-cetacean locomotion deformation,
   * buoyancy bob, flash decay, and phase-locked horizontal surge.
   */
  tick(rawOrClampedDtSec: number, currentSpeedPxPerSec: number, verticalVelPxPerSec = 0): { dx: number; dy: number } {
    if (this.frozen || !Number.isFinite(rawOrClampedDtSec) || rawOrClampedDtSec <= 0) {
      return { dx: 0, dy: 0 };
    }
    const safeSpeed = Number.isFinite(currentSpeedPxPerSec) ? Math.max(0, currentSpeedPxPerSec) : 0;
    const safeVy = Number.isFinite(verticalVelPxPerSec) ? verticalVelPxPerSec : 0;
    const dtSec = Math.min(rawOrClampedDtSec, MAX_DELTA_MS / 1000);

    const omega = computeSwimOmega(safeSpeed, this.minSwimHz, this.maxSwimHz);
    this.swimPhase = (this.swimPhase + omega * dtSec) % (TAU * 64);
    this.bobPhase = (this.bobPhase + this.bobOmega * dtSec) % (TAU * 64);

    const nextFrameIdx = computeSwimFrameIndex(
      this.swimPhase,
      this.locomotionProfile.mode,
      ANIM_FRAME_COUNT,
    );
    if (nextFrameIdx !== this.currentSwimFrameIdx) {
      this.currentSwimFrameIdx = nextFrameIdx;
      if (!this.xrayActive) {
        this.applyCurrentBodyFrame();
      }
    }

    if (Math.abs(this.recoilAmp) > 0.01) {
      this.recoilAmp *= Math.exp(-14 * dtSec);
    } else {
      this.recoilAmp = 0;
    }

    if (Math.abs(this.turnCurvature) > 0.01) {
      this.turnCurvature *= Math.exp(-6 * dtSec);
    } else {
      this.turnCurvature = 0;
    }

    const { dx, nextKnockbackVel } = computeSurgeDisplacement(
      safeSpeed,
      dtSec,
      this.swimPhase,
      this.surgeAmp,
      this.knockbackVel,
      this.locomotionProfile.surgeHarmonic,
    );
    this.knockbackVel = nextKnockbackVel;
    const dy = safeVy * dtSec;

    // Buoyancy bob & gentle hydrodynamic pitch apply ONLY to `this.view`!
    const yBob = this.bobAmp * Math.sin(this.bobPhase);
    const bobDy = this.bobAmp * this.bobOmega * Math.cos(this.bobPhase) * dtSec;
    const totalDy = dy + bobDy;
    const forwardDx = Math.max(0.5, Math.abs(dx));
    const microPitch = Math.sin(this.swimPhase) * this.locomotionProfile.microPitchRad;
    const pitch = Math.atan2(totalDy, forwardDx) * 0.28 + microPitch;

    this.view.y = yBob;

    const wasChomping = this.chompTimer > 0;
    let lunge = 0;
    if (wasChomping) {
      this.chompTimer = Math.max(0, this.chompTimer - dtSec);
      lunge = Math.sin((this.chompTimer / 0.16) * Math.PI);
    }

    if (this.usesAtlasScale && (wasChomping || this.locomotionProfile.bellPulseAmp > 0)) {
      const baseScale = 1 / ATLAS_DPR;
      const { scaleXMult, scaleYMult } = this.xrayActive
        ? { scaleXMult: 1, scaleYMult: 1 }
        : computeMedusaBellScale(this.swimPhase, this.locomotionProfile);
      this.view.setScale?.(
        baseScale * scaleXMult * (1 + 0.18 * lunge),
        baseScale * scaleYMult * (1 + 0.14 * lunge),
      );
    }

    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dtSec);
      if (this.flashTimer <= 0 && !this.xrayActive) {
        this.clearFlashTint();
      }
    }

    if (this.mode === 'rope') {
      this.deformRopePoints();
      this.view.rotation = pitch;
    } else {
      const img = this.view as Phaser.GameObjects.Image;
      img.rotation = pitch;
    }

    return { dx, dy };
  }

  applyHarpoonMicroRecoil(impulsePxPerSec = 22, spineFlexPx = 2.8): void {
    this.knockbackVel = Math.min(220, this.knockbackVel + impulsePxPerSec);
    this.recoilAmp = (Math.sin(this.swimPhase) >= 0 ? 1 : -1) * spineFlexPx;
    this.triggerHitFlash(0.065);
  }

  applyArmorBreakKnockback(impulsePxPerSec = 160): void {
    this.knockbackVel = Math.min(320, this.knockbackVel + impulsePxPerSec);
    this.recoilAmp = 5.5;
    this.triggerHitFlash(0.11);
  }

  applyMercyBoost(impulsePxPerSec = 85): void {
    this.knockbackVel = Math.min(280, this.knockbackVel + impulsePxPerSec);
    this.turnCurvature = 4.2;
  }

  playChompLunge(): void {
    this.chompTimer = 0.16;
  }

  triggerHitFlash(durationSec = 0.065): void {
    this.flashTimer = durationSec;
    if (this.mode === 'rope') {
      const rope = this.view as Phaser.GameObjects.Rope;
      rope.setTintFill?.(true);
      rope.setColors?.(0xdff9ff);
    } else {
      const img = this.view as Phaser.GameObjects.Image;
      img.setTintFill?.(0xdff9ff);
    }
  }

  setXrayMode(enabled: boolean): void {
    this.xrayActive = enabled;
    const frameName = enabled
      ? xrayFrameKey(this.canonicalSpeciesKey)
      : bodySwimFrameKey(this.canonicalSpeciesKey, this.currentSwimFrameIdx);

    if (this.mode === 'rope') {
      const rope = this.view as Phaser.GameObjects.Rope;
      rope.setTintFill?.(false);
      rope.setColors?.(0xffffff);
      if (enabled) {
        rope.setAlpha?.(1);
      }
      rope.setFrame?.(frameName);
      // R7: Rope only refreshes UVs automatically during anim frame steps; force
      // UV + vertex dirty update immediately on manual frame swap.
      (rope as unknown as { updateUVs?: () => void }).updateUVs?.();
      rope.setDirty?.();
    } else {
      const img = this.view as Phaser.GameObjects.Image;
      img.clearTint?.();
      if (enabled) {
        img.setAlpha?.(1);
      }
      if (img.texture?.key === CREATURES_ATLAS_KEY || !img.texture) {
        img.setFrame?.(frameName);
      }
    }
  }

  /**
   * Drives a high-frequency electric spine micro-shiver while the rig is frozen
   * in `${species}_xray` mode during zap electrocution.
   */
  applyElectricJolt(phaseRad: number): void {
    this.recoilAmp = Math.sin(phaseRad * 1.35) * 2.2;
    if (this.mode === 'rope') {
      this.deformRopePoints();
    }
  }

  stopMotion(): void {
    this.frozen = true;
  }

  private applyCurrentBodyFrame(): void {
    const frameName = bodySwimFrameKey(this.canonicalSpeciesKey, this.currentSwimFrameIdx);
    if (this.mode === 'rope') {
      const rope = this.view as Phaser.GameObjects.Rope;
      rope.setFrame?.(frameName);
      (rope as unknown as { updateUVs?: () => void }).updateUVs?.();
      rope.setDirty?.();
    } else {
      const img = this.view as Phaser.GameObjects.Image;
      if (img.texture?.key === CREATURES_ATLAS_KEY || !img.texture) {
        img.setFrame?.(frameName);
      }
    }
  }

  private clearFlashTint(): void {
    if (this.mode === 'rope') {
      const rope = this.view as Phaser.GameObjects.Rope;
      rope.setTintFill?.(false);
      rope.setColors?.(0xffffff);
    } else {
      const img = this.view as Phaser.GameObjects.Image;
      img.clearTint?.();
    }
  }

  private deformRopePoints(): void {
    const rope = this.view as Phaser.GameObjects.Rope;
    for (let i = 0; i < ROPE_SLICE_COUNT; i++) {
      const u = i / (ROPE_SLICE_COUNT - 1);
      const { dx, dy } = computeLocomotionSliceOffset(
        u,
        this.swimPhase,
        this.locomotionProfile,
        this.recoilAmp,
        this.turnCurvature,
      );
      this.points[i].x = this.basePointX[i] + dx * ATLAS_DPR;
      this.points[i].y = dy * ATLAS_DPR;
    }
    rope.setDirty?.();
  }

  destroy(): void {
    this.frozen = true;
    this.view.destroy?.();
  }
}
