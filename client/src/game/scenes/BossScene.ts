/**
 * BossScene — the Zone 6 Hadal Trench final encounter against the colossal Megalodon.
 *
 * Features:
 * 1. Colossal `400 × 200 px` Megalodon (~4.2x–5.6x the diver's size) rendered via
 *    16-slice WebGL `CreatureRig` spine deformation + dynamic spine-coupled glowing
 *    abyssal battle-scar fissures & predator eye glare.
 * 2. Crisp, bold `21px` stationary `WordPill` labels on all word-torpedoes and
 *    helper sea creatures.
 * 3. Exciting `2.9s` cinematic intro (`phase === 'intro'`, skippable via `Space`):
 *    - `0.0s–1.0s`: Diver swims in on left, trench water darkens & trembles, and a
 *      giant `520 px` abyssal shark silhouette sweeps left-to-right across the deep
 *      background kicking up rising bubble curtains.
 *    - `1.0s–2.2s`: `"⚠️ ABYSSAL ANOMALY DETECTED"` -> `"MEGALODON — APEX OF THE TRENCH"`
 *      as the colossal `400 px` Megalodon surges out of the right abyss with a
 *      jaw-lunge shockwave ring & bubble burst.
 *    - `2.2s–2.9s`: `"TYPE TORPEDOES TO DEFLECT • CLEAR ESCORTS!"` callout fades
 *      cleanly into `'battle'`.
 * 4. Helper Sea Creatures across all 3 Boss HP phases (`piranha` packs, `reef_shark`,
 *    lunging `barracuda`, diagonal-drifting `electric_jellyfish` that overloads to zap
 *    Megalodon for `-1` bonus HP + `0.8s` threat stun/slow, and 2-word `hammerhead`
 *    flankers) integrated into a single unified `TypingSystem` target pool.
 */
import Phaser from 'phaser';
import { eventBus, type AudioSfxName } from '../eventBus';
import {
  TypingSystem,
  computeTypingCue,
  typingCuesEqual,
  type Targetable,
  type TypingCueSnapshot,
} from '../systems/TypingSystem';
import { hasPrefixCollision, pickUniqueSchoolLetters } from '../systems/SpawnSystem';
import { ScoringSystem, calculateStageMastery } from '../systems/ScoringSystem';
import { createDiver } from '../entities/Diver';
import type { DiverEntity } from '../entities/Diver';
import type { Enemy, PlateCompletionResult } from '../entities/Enemy';
import { sparkBurst } from '../entities/zapFx';
import { SPRITE_KEYS } from '../sprites/svg';
import {
  ATLAS_DPR,
  CREATURES_ATLAS_KEY,
  DIVER_JOINT_SPEC,
  bodyFrameKey,
  ensureCreatureAtlas,
  getSpeciesAtlasSpec,
} from '../rendering/AtlasBuilder';
import {
  CreatureRig,
  WordPill,
  clampDeltaSec,
  computeSwimOmega,
  type WordPillRole,
} from '../rendering/CreatureRig';
import {
  MERCY_PUSHBACK_PX,
  buildLightningBolt,
  clearCombatFx,
  drawJaggedLightning,
  emitAtlasSparks,
  emitDiverWoundedCue,
  emitRisingBubbles,
  fireHarpoonPulse,
  playDiverChompAndMercyWave,
  playLightningZapDeath,
  stepCombatFx,
} from '../rendering/CombatFx';
import { UnderwaterBackdrop } from '../rendering/UnderwaterBackdrop';
import {
  CREATURE_ARCHETYPES,
  clampPlateKnockbackX,
  computeBarracudaSpeed,
  computeJellyfishPulse,
  computeRightPillMarginPx,
  type CreatureArchetypeKey,
} from '../creatures/archetypes';
import {
  BOSS_HUD_SAFE_TOP_Y,
  BOSS_SEABED_MAX_FRAC,
  clampPlayableY,
  computePlayableYBounds,
  sanitizeTypeableWord,
  stepBoundedDriftY,
  stepBoundedWaveY,
  type PlayableYBounds,
} from '../creatures/verticalBounds';
import { LANE_MARGIN_Y, buildPiranhaSchoolSlots, pickSpawnY } from '../creatures/lanePicker';
import { PiranhaSchoolTracker } from '../creatures/schoolTracker';

export const DIVER_X = 90;
export const BOSS_DIVER_HIT_X = 110;
export const BOSS_MAX_HP = 12;
export const START_LIVES = 3;
export const BOSS_DISPLAY_WIDTH = 410;
export const BOSS_DISPLAY_HEIGHT = 205;
export const BOSS_PILL_FONT_SIZE_PX = 21;
export const INTRO_DURATION_SEC = 2.9;
export const JELLYFISH_STUN_DURATION_SEC = 0.8;
export const JELLYFISH_STUN_SPEED_MULT = 0.35;

const FALLBACK_WIDTH = 1280;
const FALLBACK_HEIGHT = 720;
const MAX_ACTIVE_PROJECTILES = 4;
const MAX_ACTIVE_HELPERS = 5;
const SCORE_EMIT_INTERVAL = 100;
const BOSS_MERCY_RADIUS_PX = 180;
const BOSS_PIRANHA_WEAVE_AMP_PX = 4.6;

export type BossEncounterPhase = 'intro' | 'battle' | 'defeated';
export type BossHpTier = 1 | 2 | 3;

export type BossHelperArchetype =
  | 'piranha'
  | 'reef_shark'
  | 'barracuda'
  | 'electric_jellyfish'
  | 'hammerhead';

function emitBossAudioSfx(sfx: AudioSfxName, typedLength?: number): void {
  eventBus.emit('audio:sfx', typedLength !== undefined ? { sfx, typedLength } : { sfx });
}

function setSceneParticlesPaused(scene: Phaser.Scene, paused: boolean): void {
  const children = scene.children?.list;
  if (!Array.isArray(children)) return;
  for (const child of children) {
    const maybeEmitter = child as unknown as {
      type?: string;
      pause?: () => void;
      resume?: () => void;
    };
    if (maybeEmitter.type === 'ParticleEmitter') {
      if (paused) maybeEmitter.pause?.();
      else maybeEmitter.resume?.();
    }
  }
}

const TORPEDO_WORDS_PHASE1 = [
  'reef', 'tide', 'kelp', 'wave', 'foam', 'salt', 'crab', 'fish', 'dive', 'sand',
  'gulf', 'cove', 'wake', 'surf', 'vent', 'hull',
];
const TORPEDO_WORDS_PHASE2 = [
  'coral', 'ocean', 'shark', 'diver', 'abyss', 'pearl', 'squid', 'whale', 'shoal', 'brine',
  'trench', 'sonar', 'beacon', 'vortex', 'anchor', 'magma',
];
const TORPEDO_WORDS_PHASE3 = [
  'harpoon', 'current', 'trident', 'seaweed', 'torpedo', 'krakens', 'tidalwave', 'leviathan',
  'submarine', 'whirlpool', 'maelstrom', 'bathysphere', 'hydrothermal', 'pressure',
];

const HELPER_WORDS_SHORT = [
  'fin', 'jaw', 'eel', 'ray', 'cod', 'orb', 'jet', 'arc', 'zap', 'rib', 'maw', 'ink',
];
const HELPER_WORDS_MEDIUM = [
  'lance', 'surge', 'prowl', 'spike', 'fangs', 'flash', 'pulse', 'drift', 'stalk', 'crest',
  'ambush', 'charge', 'spark', 'chasm',
];
const HELPER_WORDS_LONG = [
  'predator', 'riptide', 'barracuda', 'voltage', 'overload', 'sentinel', 'thrasher', 'tempest',
];

/**
 * Maps current Megalodon HP (`1..12`) to one of the 3 escalating Boss HP tiers:
 * - Tier 1 (`HP > 8`): Opening Assault
 * - Tier 2 (`5 <= HP <= 8`): Enraged
 * - Tier 3 (`HP <= 4`): Final Stand
 */
export function getBossHpTier(hp: number): BossHpTier {
  if (hp > 8) return 1;
  if (hp >= 5) return 2;
  return 3;
}

/**
 * Returns `true` if `candidate` collides with any active torpedo/helper word
 * (including queued multi-word armor plates) OR starts with an in-progress
 * `activeTypedPrefix` so newly spawned threats never hijack mid-word typing.
 */
export function conflictsWithActivePrefix(
  candidate: string,
  activeWords: readonly string[],
  activeTypedPrefix = '',
): boolean {
  const c = candidate.trim().toLowerCase();
  if (!c) return true;
  if (hasPrefixCollision(c, activeWords)) {
    return true;
  }
  const prefix = activeTypedPrefix.trim().toLowerCase();
  if (prefix.length > 0 && (c.startsWith(prefix) || prefix.startsWith(c))) {
    return true;
  }
  return false;
}

export interface Projectile extends Targetable {
  readonly kind: 'torpedo';
  container: Phaser.GameObjects.Container;
  speed: number;
  baseSpeed: number;
  stunRemainingSec: number;
  stunSpeedMult: number;
  highlightedLength: number;
  pillFontSizePx: number;
  typed: Phaser.GameObjects.Text;
  remain: Phaser.GameObjects.Text;
  bg: Phaser.GameObjects.Rectangle;
  pill: WordPill;
  clampToViewport?(viewportW: number, viewportH: number): void;
  getPlayableYBounds?(): PlayableYBounds;
}

export interface BossHelper extends Enemy {
  readonly kind: 'helper';
  readonly archetype: BossHelperArchetype;
  readonly pillFontSizePx: number;
  readonly pill: WordPill;
  readonly rig: CreatureRig;
}

export type UnifiedBossTarget = Projectile | BossHelper;

interface CreateBossHelperOptions {
  readonly id: number;
  readonly archetype: BossHelperArchetype;
  readonly wordsQueue: readonly string[];
  readonly spawnX: number;
  readonly y: number;
  readonly baseSpeed: number;
  readonly schoolId?: number;
}

function createBossHelperEntity(
  scene: Phaser.Scene,
  opts: CreateBossHelperOptions,
): BossHelper {
  const def = CREATURE_ARCHETYPES[opts.archetype as CreatureArchetypeKey];
  const fallbackWord = opts.archetype === 'piranha' ? 'a' : 'fangs';
  const rawQueue = opts.wordsQueue.length > 0 ? opts.wordsQueue : [fallbackWord];
  const queue = rawQueue.map((w) => sanitizeTypeableWord(w, fallbackWord));

  const computeNominalSpeed = (): number => {
    if (opts.archetype === 'piranha') {
      return Math.max(84, opts.baseSpeed * def.baseSpeedMultiplier);
    }
    if (opts.archetype === 'barracuda') {
      const vw = scene.scale?.width || FALLBACK_WIDTH;
      return opts.baseSpeed * computeBarracudaSpeed(opts.spawnX, vw).speedMultiplier;
    }
    return opts.baseSpeed * def.baseSpeedMultiplier;
  };

  const initialSpeed = computeNominalSpeed();
  const bobAmpPx =
    opts.archetype === 'piranha'
      ? 2.2
      : opts.archetype === 'electric_jellyfish'
        ? 1.8
        : opts.archetype === 'barracuda'
          ? 2.0
          : 3.2;

  const rig = new CreatureRig(scene, {
    id: opts.id,
    speciesKey: opts.archetype,
    speed: initialSpeed,
    bobAmp: bobAmpPx,
    bobHz:
      opts.archetype === 'piranha'
        ? 0.95
        : opts.archetype === 'electric_jellyfish'
          ? 1.15
          : 0.62,
    minSwimHz:
      opts.archetype === 'piranha'
        ? 3.4
        : opts.archetype === 'barracuda'
          ? 2.1
          : 1.3,
    maxSwimHz:
      opts.archetype === 'piranha'
        ? 4.7
        : opts.archetype === 'barracuda'
          ? 4.5
          : 3.9,
  });

  const pillOffset =
    -Math.round(rig.logicalHeight / 2) - (opts.archetype === 'piranha' ? 17 : 21);
  const pill = new WordPill(scene, queue[0], {
    fontSizePx: BOSS_PILL_FONT_SIZE_PX,
    yOffset: pillOffset,
    armorTotal: queue.length,
  });

  const getBounds = (viewportH = scene.scale?.height || FALLBACK_HEIGHT): PlayableYBounds =>
    computePlayableYBounds({
      viewportH,
      bodyHeightPx: rig.logicalHeight,
      pillOffsetY: pillOffset,
      pillHeightPx: pill.getPillHeight(),
      armorPlateCount: queue.length,
      bobAmpPx,
      spineFlexPx: Math.min(8, def.swimAmpPx),
      hudSafeTopY: BOSS_HUD_SAFE_TOP_Y,
      minAnchorFloorY: 168,
      maxPlayableCeilingFrac: BOSS_SEABED_MAX_FRAC,
    });

  const waveAmpConfig = def.laneWeave
    ? def.laneWeave.ampPx
    : opts.archetype === 'piranha'
      ? BOSS_PIRANHA_WEAVE_AMP_PX
      : 0;

  const clampAnchorForBounds = (rawY: number, b: PlayableYBounds): number => {
    const span = Math.max(0, b.maxPlayableY - b.minPlayableY);
    const effAmp = Math.min(waveAmpConfig, span * 0.45);
    const lo = b.minPlayableY + effAmp;
    const hi = Math.max(lo, b.maxPlayableY - effAmp);
    return Math.max(lo, Math.min(hi, rawY));
  };

  const initialBounds = getBounds();
  let anchorY = clampAnchorForBounds(Math.round(opts.y), initialBounds);
  const initialY = Math.round(clampPlayableY(anchorY, initialBounds));

  // Electric Jellyfish bio-electric halo ring so player spots the Boss-zapping opportunity!
  let bioHalo: Phaser.GameObjects.Arc | undefined;
  if (opts.archetype === 'electric_jellyfish' && typeof scene.add?.circle === 'function') {
    bioHalo = scene.add.circle(0, 0, 28, 0x38bdf8, 0.18);
    bioHalo.setStrokeStyle?.(1.6, 0x7ef9ff, 0.72);
    if (Phaser.BlendModes?.ADD !== undefined) {
      bioHalo.setBlendMode?.(Phaser.BlendModes.ADD);
    }
  }

  const children: Phaser.GameObjects.GameObject[] = [rig.view, pill.container];
  if (bioHalo) children.unshift(bioHalo);

  const container = scene.add.container(opts.spawnX, initialY, children);
  container.setDepth?.(opts.archetype === 'piranha' ? 15 : 14);

  const omega = computeSwimOmega(initialSpeed);
  const wigglePeriodMs = Math.round(((Math.PI * 2) / omega) * 1000);
  const phaseSeed = (Math.abs(opts.id) * 1.61803398875) % (Math.PI * 2);

  let elapsedSec = 0;
  let weavePhaseRad = phaseSeed;
  let driftDirection: -1 | 1 = -1;
  let lastVerticalVel = 0;
  let lastContainerY = initialY;
  let plateIndex = 0;
  let staggerRemainingSec = 0;
  let shockSlowRemainingSec = 0;
  let shockSlowMult = JELLYFISH_STUN_SPEED_MULT;
  let bubbleWakeAcc = 0;
  let sprintingState = opts.archetype === 'barracuda';

  const helper: BossHelper = {
    kind: 'helper',
    id: opts.id,
    archetype: opts.archetype,
    type: def.scoringType,
    word: queue[0],
    wordsQueue: queue,
    plateIndex: 0,
    schoolId: opts.schoolId,
    x: opts.spawnX,
    speed: initialSpeed,
    visual: container,
    highlightedLength: 0,
    wigglePeriodMs,
    rig,
    pill,
    pillFontSizePx: BOSS_PILL_FONT_SIZE_PX,

    remainingWords(): string[] {
      return [helper.word, ...queue.slice(plateIndex + 1)];
    },

    onPlateCompleted(viewportW: number): PlateCompletionResult {
      if (plateIndex + 1 < queue.length) {
        plateIndex++;
        helper.plateIndex = plateIndex;
        helper.word = queue[plateIndex];
        helper.highlightedLength = 0;

        pill.setWord(helper.word);
        pill.setArmorPips(queue.length, plateIndex);

        const prevX = container.x;
        const clampedX = clampPlateKnockbackX(
          prevX,
          def.plateKnockbackPx,
          viewportW,
          pill.getPillWidth(),
        );
        const appliedPx = clampedX - prevX;
        container.x = clampedX;
        helper.x = clampedX;

        const bounds = getBounds();
        anchorY = clampAnchorForBounds(anchorY, bounds);
        container.y = clampPlayableY(container.y, bounds);
        lastContainerY = container.y;

        staggerRemainingSec = def.plateStaggerMs / 1000;
        rig.triggerHitFlash(0.14);
        emitAtlasSparks(scene, clampedX, container.y, 10, 0x5ffbf1);
        helper.speed = computeNominalSpeed();

        return {
          destroyed: false,
          newWord: helper.word,
          knockbackAppliedPx: appliedPx,
          zapperGainPct: def.plateZapperGain,
          scoreMultiplier: 1.0,
        };
      }

      return {
        destroyed: true,
        newWord: helper.word,
        knockbackAppliedPx: 0,
        zapperGainPct: def.killZapperOverride ?? helper.word.length * 2,
        scoreMultiplier: def.finalKillScoreMultiplier,
      };
    },

    exitedTopNonLethally(): boolean {
      return false;
    },

    clampToViewport(viewportW: number, viewportH: number): void {
      const safeW =
        Number.isFinite(viewportW) && viewportW > 0
          ? Math.max(320, viewportW)
          : FALLBACK_WIDTH;
      const bounds = getBounds(viewportH);
      if (Math.abs(container.y - lastContainerY) > 0.01) {
        anchorY = container.y;
      }
      anchorY = clampAnchorForBounds(anchorY, bounds);
      container.y = clampPlayableY(container.y, bounds);
      lastContainerY = container.y;
      if (helper.highlightedLength > 0) {
        const rightMargin = computeRightPillMarginPx(pill.getPillWidth());
        container.x = Math.min(container.x, Math.max(DIVER_X + 120, safeW - rightMargin));
      } else if (container.x > safeW + 96) {
        container.x = safeW + 48;
      }
      helper.x = container.x;
    },

    getPlayableYBounds(): PlayableYBounds {
      return getBounds();
    },

    getVerticalVelocity(): number {
      return lastVerticalVel;
    },

    applyShockSlow(
      durationSec = JELLYFISH_STUN_DURATION_SEC,
      mult = JELLYFISH_STUN_SPEED_MULT,
    ): void {
      shockSlowRemainingSec = Math.max(shockSlowRemainingSec, durationSec);
      shockSlowMult = mult;
      rig.triggerHitFlash(0.14);
    },

    isShockSlowed(): boolean {
      return shockSlowRemainingSec > 0;
    },

    isSprinting(): boolean {
      return sprintingState;
    },

    tick(rawDtSec: number): void {
      if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) return;
      const dtSec = Math.min(rawDtSec, 0.05);

      elapsedSec += dtSec;

      const viewportW = scene.scale?.width || FALLBACK_WIDTH;
      const viewportH = scene.scale?.height || FALLBACK_HEIGHT;
      const bounds = getBounds(viewportH);

      if (Math.abs(container.y - lastContainerY) > 0.01) {
        anchorY = clampAnchorForBounds(container.y, bounds);
        container.y = clampPlayableY(container.y, bounds);
      }

      let shockFactor = 1.0;
      if (shockSlowRemainingSec > 0) {
        shockSlowRemainingSec = Math.max(0, shockSlowRemainingSec - dtSec);
        shockFactor = shockSlowMult;
      }

      let staggerFactor = 1.0;
      if (staggerRemainingSec > 0) {
        staggerRemainingSec = Math.max(0, staggerRemainingSec - dtSec);
        staggerFactor = 0.12;
      }

      let effectiveSpeed = computeNominalSpeed() * shockFactor * staggerFactor;
      let nextY = clampPlayableY(container.y, bounds);
      let effectiveVy = 0;
      let bellContract = 0;

      if (def.pulseDrift) {
        const pulsePhase =
          phaseSeed + elapsedSec * Math.PI * 2 * def.pulseDrift.pulseHz;
        const pulse = computeJellyfishPulse(pulsePhase, def.pulseDrift);
        bellContract = pulse.bellContract;
        effectiveSpeed = opts.baseSpeed * pulse.horizontalMultiplier * shockFactor;
        const jetSpeed =
          Math.max(28, opts.baseSpeed * pulse.upwardSpeedFactor) * shockFactor;
        const driftStep = stepBoundedDriftY({
          currentY: container.y,
          dtSec,
          speedMagnitudePxPerSec: jetSpeed,
          driftDirection,
          bounds,
        });
        driftDirection = driftStep.nextDriftDirection;
        nextY = driftStep.nextY;
        effectiveVy = driftStep.effectiveVy;
        anchorY = nextY;
      } else if (def.stealthLunge) {
        const lunge = computeBarracudaSpeed(container.x, viewportW, def.stealthLunge);
        sprintingState = lunge.sprinting;
        effectiveSpeed = opts.baseSpeed * lunge.speedMultiplier * shockFactor * staggerFactor;
        if (sprintingState) {
          bubbleWakeAcc += dtSec;
          if (bubbleWakeAcc >= 0.11) {
            bubbleWakeAcc = 0;
            emitRisingBubbles(
              scene,
              container.x + def.width * 0.42,
              nextY,
              2,
              false,
            );
          }
        }
        anchorY = clampPlayableY(anchorY, bounds);
        nextY = anchorY;
        effectiveVy = (nextY - container.y) / dtSec;
      } else if (def.laneWeave) {
        const weaveOmega = Math.PI * 2 * def.laneWeave.hz;
        weavePhaseRad = (weavePhaseRad + weaveOmega * shockFactor * dtSec) % (Math.PI * 64);
        const waveStep = stepBoundedWaveY({
          anchorY,
          currentY: container.y,
          dtSec,
          elapsedSec,
          wavePhaseRad: weavePhaseRad,
          waveAmpPx: def.laneWeave.ampPx,
          bounds,
        });
        anchorY = waveStep.clampedAnchorY;
        nextY = waveStep.nextY;
        effectiveVy = waveStep.effectiveVy;
      } else if (opts.archetype === 'piranha') {
        weavePhaseRad = (weavePhaseRad + 5.2 * shockFactor * dtSec) % (Math.PI * 64);
        const waveStep = stepBoundedWaveY({
          anchorY,
          currentY: container.y,
          dtSec,
          elapsedSec,
          wavePhaseRad: weavePhaseRad,
          waveAmpPx: BOSS_PIRANHA_WEAVE_AMP_PX,
          bounds,
        });
        anchorY = waveStep.clampedAnchorY;
        nextY = waveStep.nextY;
        effectiveVy = waveStep.effectiveVy;
      } else {
        anchorY = clampPlayableY(anchorY, bounds);
        nextY = anchorY;
        effectiveVy = (nextY - container.y) / dtSec;
      }

      helper.speed = effectiveSpeed;
      lastVerticalVel = effectiveVy;

      const prevX = container.x;
      const { dx } = rig.tick(dtSec, effectiveSpeed, effectiveVy);

      if (bioHalo) {
        bioHalo.y = rig.view.y ?? 0;
        bioHalo.setAlpha?.(0.16 + 0.22 * bellContract);
      }

      if (dx > 0) {
        const rightMargin = computeRightPillMarginPx(pill.getPillWidth());
        const maxRightX = Math.max(prevX, viewportW - rightMargin);
        container.x = Math.min(prevX + dx, maxRightX);
      } else {
        container.x = prevX + dx;
      }

      container.y = nextY;
      lastContainerY = nextY;
      helper.x = container.x;
      pill.tick(dtSec);
    },

    setProgress(typedLength: number, role: WordPillRole = 'primary'): void {
      helper.highlightedLength = typedLength;
      pill.setProgress(typedLength, role);
      helper.x = container.x;
    },

    clearHighlight(): void {
      helper.highlightedLength = 0;
      pill.clearHighlight();
      helper.x = container.x;
    },

    flashTypo(): void {
      pill.flashTypo();
    },

    stopMotion(): void {
      rig.stopMotion();
      bioHalo?.setVisible?.(false);
    },

    destroy(): void {
      bioHalo?.destroy?.();
      bioHalo = undefined;
      rig.destroy();
      pill.destroy();
      scene.tweens?.killTweensOf?.(container);
      container.destroy?.(true);
    },
  };

  return helper;
}

export class BossScene extends Phaser.Scene {
  private typingSystem = new TypingSystem();
  private scoringSystem = new ScoringSystem();
  private lastTypingCue: TypingCueSnapshot | null = null;
  private schoolTracker = new PiranhaSchoolTracker(
    CREATURE_ARCHETYPES.piranha.schoolClearBonusPts,
  );

  private diver?: DiverEntity;
  private backdrop?: UnderwaterBackdrop;
  private boss?: Phaser.GameObjects.Container;
  private bossScaleGroup?: Phaser.GameObjects.Container;
  private bossRig?: CreatureRig;
  private bossAccentGfx?: Phaser.GameObjects.Graphics;
  private bossBaseY = 360;
  private bossHoverPhase = 0;
  private bossRecoilPx = 0;
  private bossScaleFactor = 1;

  // Cinematic intro overlay objects (destroyed cleanly on battle transition or shutdown)
  private introVeil?: Phaser.GameObjects.Rectangle;
  private introShadowContainer?: Phaser.GameObjects.Container;
  private introBannerContainer?: Phaser.GameObjects.Container;
  private introEyebrowText?: Phaser.GameObjects.Text;
  private introTitleText?: Phaser.GameObjects.Text;
  private introSubtitleText?: Phaser.GameObjects.Text;
  private introSkipHintText?: Phaser.GameObjects.Text;
  private introBannerBg?: Phaser.GameObjects.Rectangle;
  private introElapsedSec = 0;
  private introBubbleAccSec = 0;
  private introRumbleFired = false;
  private introSurgeFired = false;

  private phase: BossEncounterPhase = 'battle';
  private highestAnnouncedTier: BossHpTier = 1;
  private lastBannerText = '';

  private projectiles: Projectile[] = [];
  private deflectingProjectiles: Projectile[] = [];
  private helpers: BossHelper[] = [];
  private hp = BOSS_MAX_HP;
  private lives = START_LIVES;
  private nextId = 1;
  private nextSchoolId = 1;
  private helperWaveCount = 0;
  private phase2WaveIndex = 0;
  private phase3WaveIndex = 0;

  private startTime = -1;
  private battleStartTime = -1;
  private battleEndedAt = -1;
  private battleElapsedMs = 0;
  private scoreEmitAccMs = 0;
  private paused = false;
  private pausedAt = -1;
  private nextFireAt = 600;
  private nextHelperAt = 1350;
  private bossStunMs = 0;
  private gameEnded = false;
  private matchResultDispatched = false;
  private sceneShuttingDown = false;
  // R5: deduplicate intra-frame Phaser KeyboardManager event queue replays
  private seenKeyEvents = new WeakSet<object>();
  private requestedInitialLives = START_LIVES;

  constructor() {
    super({ key: 'BossScene' });
  }

  init(data?: { initialLives?: number }): void {
    this.requestedInitialLives =
      typeof data?.initialLives === 'number' && Number.isFinite(data.initialLives)
        ? Math.min(START_LIVES, Math.max(1, Math.round(data.initialLives)))
        : START_LIVES;
  }

  preload(): void {
    // Synchronous 2x HiDPI atlas built in create().
  }

  create(): void {
    if (import.meta.env.DEV) {
      (window as unknown as { __phaserGame: Phaser.Game }).__phaserGame = this.game;
    }

    ensureCreatureAtlas(this);

    this.typingSystem = new TypingSystem();
    this.scoringSystem = new ScoringSystem();
    this.lastTypingCue = null;
    this.schoolTracker.reset();

    this.projectiles = [];
    this.deflectingProjectiles = [];
    this.helpers = [];
    this.hp = BOSS_MAX_HP;
    this.lives = this.requestedInitialLives;
    this.nextId = 1;
    this.nextSchoolId = 1;
    this.helperWaveCount = 0;
    this.phase2WaveIndex = 0;
    this.phase3WaveIndex = 0;

    // R1: never capture this.time.now in create(); rebase on first update() tick.
    this.startTime = -1;
    this.battleStartTime = -1;
    this.battleEndedAt = -1;
    this.battleElapsedMs = 0;
    this.scoreEmitAccMs = 0;
    this.scoringSystem.enableTickClock();
    this.paused = false;
    this.pausedAt = -1;
    if (this.time) this.time.paused = false;
    this.nextFireAt = 600;
    this.nextHelperAt = 1350;
    this.bossStunMs = 0;
    this.gameEnded = false;
    this.matchResultDispatched = false;
    this.sceneShuttingDown = false;

    this.phase = 'intro';
    this.highestAnnouncedTier = 1;
    this.lastBannerText = '';
    this.introElapsedSec = 0;
    this.introBubbleAccSec = 0;
    this.introRumbleFired = false;
    this.introSurgeFired = false;
    this.bossHoverPhase = 0;
    this.bossRecoilPx = 0;

    const w = this.scale?.width || FALLBACK_WIDTH;
    const h = this.scale?.height || FALLBACK_HEIGHT;
    this.bossBaseY = h * 0.46;

    // Zone 6 Hadal Trench ocean floor with seabed & hydrothermal vent plumes
    this.backdrop = new UnderwaterBackdrop(this, {
      zoneOverride: 6,
      showSeabed: true,
    });

    // Diver created at battle baseX = DIVER_X; intro applies swim-in offset cleanly after tick()
    this.diver = createDiver(this, DIVER_X, h * 0.46);
    this.diver.container.x = -48;

    // Colossal 400 × 200 px Megalodon (~4.2x–5.6x the diver's width!)
    const bossAtlasSpec = getSpeciesAtlasSpec(SPRITE_KEYS.boss);
    this.bossScaleFactor = BOSS_DISPLAY_WIDTH / bossAtlasSpec.w;
    this.bossRig = new CreatureRig(this, {
      id: 99,
      speciesKey: SPRITE_KEYS.boss,
      speed: 88,
      bobAmp: 6,
      bobHz: 0.44,
      minSwimHz: 1.35,
      maxSwimHz: 3.2,
    });

    if (typeof this.add?.graphics === 'function') {
      this.bossAccentGfx = this.add.graphics();
      if (Phaser.BlendModes?.ADD !== undefined) {
        this.bossAccentGfx.setBlendMode?.(Phaser.BlendModes.ADD);
      }
    }

    const scaleChildren: Phaser.GameObjects.GameObject[] = [this.bossRig.view];
    if (this.bossAccentGfx) scaleChildren.push(this.bossAccentGfx);
    this.bossScaleGroup = this.add.container(0, 0, scaleChildren);
    this.bossScaleGroup.setScale?.(this.bossScaleFactor);

    // Hidden off-right in the trench abyss until Beat 2 (1.0s) of the intro
    const introOffRightX = w + BOSS_DISPLAY_WIDTH * 0.65;
    this.boss = this.add.container(introOffRightX, this.bossBaseY, [
      this.bossScaleGroup,
    ]);
    this.boss.setDepth?.(18);
    this.boss.setAlpha?.(0);
    this.redrawBossAbyssalAccents();

    this.buildIntroOverlay(w, h);

    const onResize = (gs: Phaser.Structs.Size) => {
      const safeW =
        Number.isFinite(gs.width) && gs.width > 0 ? Math.max(320, gs.width) : FALLBACK_WIDTH;
      const safeH =
        Number.isFinite(gs.height) && gs.height > 0 ? Math.max(240, gs.height) : FALLBACK_HEIGHT;
      this.backdrop?.resize(safeW, safeH);
      this.diver?.setBaseY(safeH * 0.46);
      this.bossBaseY = safeH * 0.46;
      if (this.phase === 'battle') {
        this.boss?.setX(this.computeBossBattleX(safeW) + this.bossRecoilPx);
      }
      for (const proj of this.projectiles) {
        proj.clampToViewport?.(safeW, safeH);
      }
      for (const hEntity of this.helpers) {
        hEntity.clampToViewport?.(safeW, safeH);
      }
      this.introVeil?.setSize?.(safeW, Math.round(safeH * 0.74));
      this.introBannerContainer?.setPosition?.(safeW / 2, safeH * 0.24);
    };
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);

    this.input.keyboard?.off('keydown', this.onKey, this);
    this.input.keyboard?.on('keydown', this.onKey, this);
    const onPauseRequested = () => {
      if (!this.gameEnded) this.togglePause();
    };
    eventBus.on('match:pauseRequested', onPauseRequested);
    this.events?.once?.(Phaser.Scenes.Events.SHUTDOWN, () => {
      eventBus.off('match:pauseRequested', onPauseRequested);
      this.scale.off?.(Phaser.Scale.Events.RESIZE, onResize);
      this.input.keyboard?.off('keydown', this.onKey, this);
      this.cleanupAllSceneObjects();
    });

    eventBus.emit('match:livesChanged', { lives: this.lives });
    eventBus.emit('match:zapperChanged', { chargePct: 0 });
    eventBus.emit('boss:hpChanged', { hpPct: 100 });
    emitBossAudioSfx('boss_intro');
    this.emitTypingCue();
    this.emitScore();
  }

  private computeBossBattleX(viewportW = this.scale?.width || FALLBACK_WIDTH): number {
    const safeW = Math.max(640, viewportW);
    return Math.round(safeW - BOSS_DISPLAY_WIDTH / 2 - 26);
  }

  private buildIntroOverlay(w: number, h: number): void {
    // 1. Deep trench upper-water darkening veil (keeps bottom hydrothermal seabed vents vivid)
    if (typeof this.add?.rectangle === 'function') {
      this.introVeil = this.add
        .rectangle(0, 0, w, Math.round(h * 0.74), 0x020611, 0.28)
        .setOrigin(0, 0);
      this.introVeil.setDepth?.(-4);
    }

    // 2. Colossal distant dark Megalodon silhouette sweeping left-to-right (0.0s–1.05s)
    const bossSpec = getSpeciesAtlasSpec(SPRITE_KEYS.boss);
    const shadowScale = 520 / bossSpec.w;
    const shadowChildren: Phaser.GameObjects.GameObject[] = [];

    if (
      this.textures?.exists?.(CREATURES_ATLAS_KEY) &&
      typeof this.add?.image === 'function'
    ) {
      const shadowImg = this.add.image(
        0,
        0,
        CREATURES_ATLAS_KEY,
        bodyFrameKey(SPRITE_KEYS.boss),
      );
      shadowImg.setScale?.((1 / ATLAS_DPR) * shadowScale);
      // Nose in atlas is at left; flipX faces nose RIGHT for left-to-right stalk pass!
      shadowImg.setFlipX?.(true);
      shadowImg.setTint?.(0x040b18);
      shadowImg.setAlpha?.(0.84);
      shadowChildren.push(shadowImg);
    } else if (typeof this.add?.graphics === 'function') {
      const g = this.add.graphics();
      g.fillStyle(0x040b18, 0.84);
      g.fillEllipse(0, 0, 500, 140);
      shadowChildren.push(g);
    }

    // Glowing red predator eye glint on the distant silhouette
    if (typeof this.add?.circle === 'function') {
      const glint = this.add.circle(195, -14, 5.5, 0xff4d2e, 0.92);
      if (Phaser.BlendModes?.ADD !== undefined) {
        glint.setBlendMode?.(Phaser.BlendModes.ADD);
      }
      shadowChildren.push(glint);
    }

    this.introShadowContainer = this.add.container(-300, h * 0.48, shadowChildren);
    this.introShadowContainer.setDepth?.(-3);

    // 3. Tactical warning & boss title banner
    const bannerChildren: Phaser.GameObjects.GameObject[] = [];
    if (typeof this.add?.rectangle === 'function') {
      this.introBannerBg = this.add.rectangle(0, 8, 660, 108, 0x061020, 0.86);
      this.introBannerBg.setStrokeStyle?.(2, 0xff5a3c);
      bannerChildren.push(this.introBannerBg);
    }

    const monoFont =
      '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

    if (typeof this.add?.text === 'function') {
      this.introEyebrowText = this.add
        .text(0, -24, '⚠️ ABYSSAL ANOMALY DETECTED', {
          fontSize: '15px',
          fontFamily: monoFont,
          fontStyle: 'bold',
          color: '#FBBF24',
          stroke: '#1e0a0a',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 0.5);

      this.introTitleText = this.add
        .text(0, 6, '', {
          fontSize: '28px',
          fontFamily: monoFont,
          fontStyle: 'bold',
          color: '#FF6B4A',
          stroke: '#090d16',
          strokeThickness: 5,
        })
        .setOrigin(0.5, 0.5);
      this.introTitleText.setVisible?.(false);

      this.introSubtitleText = this.add
        .text(0, 38, '', {
          fontSize: '16px',
          fontFamily: monoFont,
          fontStyle: 'bold',
          color: '#7EF9FF',
          stroke: '#061527',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 0.5);
      this.introSubtitleText.setVisible?.(false);

      this.introSkipHintText = this.add
        .text(0, 74, '[Press SPACE to skip]', {
          fontSize: '12px',
          fontFamily: monoFont,
          color: '#94A3B8',
        })
        .setOrigin(0.5, 0.5);

      bannerChildren.push(
        this.introEyebrowText,
        this.introTitleText,
        this.introSubtitleText,
        this.introSkipHintText,
      );
    }

    this.introBannerContainer = this.add.container(w / 2, h * 0.24, bannerChildren);
    this.introBannerContainer.setDepth?.(80);
    this.introBannerContainer.setAlpha?.(0);
  }

  private destroyIntroOverlay(): void {
    this.introVeil?.destroy?.();
    this.introVeil = undefined;
    this.introShadowContainer?.destroy?.(true);
    this.introShadowContainer = undefined;
    this.introBannerContainer?.destroy?.(true);
    this.introBannerContainer = undefined;
    this.introEyebrowText = undefined;
    this.introTitleText = undefined;
    this.introSubtitleText = undefined;
    this.introSkipHintText = undefined;
    this.introBannerBg = undefined;
  }

  private enterBattlePhase(): void {
    if (this.phase !== 'intro') return;
    this.phase = 'battle';
    this.destroyIntroOverlay();

    const w = this.scale?.width || FALLBACK_WIDTH;
    const h = this.scale?.height || FALLBACK_HEIGHT;
    if (this.diver) {
      this.diver.container.x = DIVER_X;
      this.diver.setBaseY(h * 0.46);
    }
    if (this.boss) {
      this.boss.x = this.computeBossBattleX(w);
      this.boss.y = this.bossBaseY;
      this.boss.setAlpha?.(1);
    }

    if (this.startTime !== -1) {
      this.battleStartTime = this.time.now;
      this.scoringSystem.start(this.battleStartTime);
      this.scoringSystem.enableTickClock();
    } else {
      this.battleStartTime = -1;
    }
    this.battleElapsedMs = 0;
    this.scoreEmitAccMs = 0;
    this.nextFireAt = 550;
    this.nextHelperAt = 1250;
  }

  /** @testOnly — skips intro programmatically (same path as pressing Space). */
  public skipIntro(): void {
    if (this.phase === 'intro' && !this.gameEnded && !this.paused) {
      this.enterBattlePhase();
    }
  }

  update(_time: number, delta: number): void {
    if (this.gameEnded || this.paused) return;

    const now = this.time.now;
    if (this.startTime === -1) {
      this.startTime = now;
    }

    const dtSec = clampDeltaSec(delta);
    const clampedDeltaMs = dtSec * 1000;

    this.backdrop?.tick(dtSec);
    stepCombatFx(this, dtSec);

    if (this.phase === 'intro') {
      this.tickIntroSequence(dtSec);
      return;
    }

    if (this.battleStartTime === -1) {
      this.battleStartTime = now;
      this.battleElapsedMs = 0;
      this.scoreEmitAccMs = 0;
      this.scoringSystem.start(now);
      this.scoringSystem.enableTickClock();
    }

    this.battleElapsedMs += clampedDeltaMs;
    this.scoringSystem.tick(clampedDeltaMs);
    this.scoreEmitAccMs += clampedDeltaMs;

    this.diver?.tick(dtSec);

    // Megalodon spine-mesh speed & hover amplitude intensify across HP tiers 1 -> 2 -> 3
    const tier = getBossHpTier(this.hp);
    const bossSwimSpeed =
      tier === 1
        ? 86 + (BOSS_MAX_HP - this.hp) * 5
        : tier === 2
          ? 122 + (BOSS_MAX_HP - this.hp) * 6
          : 162 + (BOSS_MAX_HP - this.hp) * 7;
    const hoverHz = tier === 1 ? 0.24 : tier === 2 ? 0.34 : 0.46;
    const hoverAmp = tier === 1 ? 18 : tier === 2 ? 24 : 30;

    this.bossRig?.tick(dtSec, bossSwimSpeed);
    this.redrawBossAbyssalAccents();

    this.bossHoverPhase =
      (this.bossHoverPhase + dtSec * Math.PI * 2 * hoverHz) % (Math.PI * 64);

    if (this.bossRecoilPx > 0.2) {
      this.bossRecoilPx *= Math.exp(-8.5 * dtSec);
    } else {
      this.bossRecoilPx = 0;
    }

    if (this.boss) {
      const w = this.scale?.width || FALLBACK_WIDTH;
      this.boss.x = this.computeBossBattleX(w) + this.bossRecoilPx;
      this.boss.y = this.bossBaseY + Math.sin(this.bossHoverPhase) * hoverAmp;
    }

    if (this.bossStunMs > 0) {
      this.bossStunMs = Math.max(0, this.bossStunMs - dtSec * 1000);
    }

    const battleElapsedMs = this.battleElapsedMs;

    // 1. Spawn Megalodon word-torpedoes
    if (this.bossStunMs <= 0 && battleElapsedMs >= this.nextFireAt) {
      if (this.projectiles.length < MAX_ACTIVE_PROJECTILES) {
        this.fireProjectile();
      }
      this.nextFireAt = battleElapsedMs + this.fireInterval();
      this.bossRig?.playChompLunge();
    }

    // 2. Summon helper sea creature escorts across Phases 1, 2, and 3
    if (this.bossStunMs <= 0 && battleElapsedMs >= this.nextHelperAt) {
      if (this.helpers.length < MAX_ACTIVE_HELPERS) {
        this.spawnHelperWave();
      }
      this.nextHelperAt = battleElapsedMs + this.helperInterval();
    }

    // 3. Advance active word-torpedoes
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      let stunMult = 1.0;
      if (p.stunRemainingSec > 0) {
        p.stunRemainingSec = Math.max(0, p.stunRemainingSec - dtSec);
        stunMult = p.stunSpeedMult;
      }
      p.speed = p.baseSpeed * stunMult;
      p.container.x -= p.speed * dtSec;
      const pBounds = p.getPlayableYBounds?.();
      if (pBounds) {
        p.container.y = clampPlayableY(p.container.y, pBounds);
      }
      p.x = p.container.x;
      p.pill.tick(dtSec);

      if (p.x <= BOSS_DIVER_HIT_X) {
        const hitY = p.container.y;
        const removedId = p.id;
        this.destroyProjectile(i);
        this.typingSystem.onEnemyRemoved(removedId, this.getUnifiedTargets());
        this.syncHighlights();
        this.onThreatReachedDiver(hitY);
        if (this.gameEnded) return;
      }
    }

    // 4. Advance active helper sea creatures
    for (let i = this.helpers.length - 1; i >= 0; i--) {
      const hEntity = this.helpers[i];
      hEntity.tick?.(dtSec);

      // Electric Jellyfish non-lethal top exit (y < -40)
      if (hEntity.exitedTopNonLethally?.()) {
        const removedId = hEntity.id;
        this.helpers.splice(i, 1);
        hEntity.destroy();
        this.typingSystem.onEnemyRemoved(removedId, this.getUnifiedTargets());
        this.syncHighlights();
        continue;
      }

      if (hEntity.x <= BOSS_DIVER_HIT_X) {
        const hitY = hEntity.visual.y;
        const removedId = hEntity.id;
        this.schoolTracker.onMemberReachedDiver(hEntity.schoolId);
        this.helpers.splice(i, 1);
        this.typingSystem.onEnemyRemoved(removedId, this.getUnifiedTargets());
        this.syncHighlights();
        this.onThreatReachedDiver(hitY, hEntity);
        if (this.gameEnded) return;
      }
    }

    if (this.typingSystem.typedPrefix.length > 0) {
      this.typingSystem.syncTargets(this.getUnifiedTargets());
      this.syncHighlights();
    } else {
      this.emitTypingCue();
    }

    if (this.scoreEmitAccMs >= SCORE_EMIT_INTERVAL) {
      this.scoreEmitAccMs = 0;
      this.emitScore();
    }
  }

  private tickIntroSequence(dtSec: number): void {
    if (!this.introRumbleFired) {
      this.introRumbleFired = true;
      this.cameras?.main?.shake?.(950, 0.0038);
    }

    this.introElapsedSec += dtSec;
    const t = this.introElapsedSec;
    const w = this.scale?.width || FALLBACK_WIDTH;
    const h = this.scale?.height || FALLBACK_HEIGHT;

    // 1. 0.0s–1.0s: Diver swims smoothly into position on left + giant background silhouette pass
    const diverT = Math.min(1, t / 0.95);
    if (this.diver) {
      this.diver.tick(dtSec * (t < 0.95 ? 1.4 : 1.0));
      if (diverT < 1) {
        const swimInOffset = Math.round((-48 - DIVER_X) * Math.pow(1 - diverT, 3));
        this.diver.container.x += swimInOffset;
      }
    }

    if (this.introShadowContainer) {
      if (t <= 1.1) {
        const shadowProgress = Math.min(1, t / 1.05);
        const sx = -300 + (w + 620) * shadowProgress;
        const sy = h * 0.48 + Math.sin(t * 7.5) * 10;
        this.introShadowContainer.x = sx;
        this.introShadowContainer.y = sy;
        this.introShadowContainer.rotation = Math.sin(t * 6.5) * 0.03;

        this.introBubbleAccSec += dtSec;
        if (this.introBubbleAccSec >= 0.16) {
          this.introBubbleAccSec = 0;
          emitRisingBubbles(this, Math.max(40, Math.min(w - 40, sx - 90)), h - 36, 6, true);
        }
      } else {
        this.introShadowContainer.setVisible?.(false);
      }
    }

    // Banner warning reveal at t >= 0.22s
    if (this.introBannerContainer) {
      if (t < 0.22) {
        this.introBannerContainer.setAlpha?.(0);
      } else if (t < 2.45) {
        const fadeIn = Math.min(1, (t - 0.22) / 0.25);
        this.introBannerContainer.setAlpha?.(fadeIn);
      } else {
        const fadeOut = Math.max(0, 1 - (t - 2.45) / (INTRO_DURATION_SEC - 2.45));
        this.introBannerContainer.setAlpha?.(fadeOut);
      }
    }

    if (this.introEyebrowText && t >= 0.22 && t < 1.0) {
      const pulse = 0.68 + 0.32 * Math.sin(t * 16);
      this.introEyebrowText.setAlpha?.(pulse);
      this.lastBannerText = '⚠️ ABYSSAL ANOMALY DETECTED';
    }

    // 2. 1.0s–2.2s: Colossal 400px Megalodon surges forward out of the right abyss!
    this.bossRig?.tick(dtSec, t >= 1.0 ? 155 : 85);
    this.redrawBossAbyssalAccents();

    if (t >= 1.0) {
      const surgeProgress = Math.min(1, (t - 1.0) / 0.85);
      // Fierce overshoot-and-settle surge curve into battle stance
      const inv = 1 - surgeProgress;
      const surgeEase = 1 - inv * inv * inv;
      const startX = w + BOSS_DISPLAY_WIDTH * 0.65;
      const targetX = this.computeBossBattleX(w);

      if (this.boss) {
        this.boss.x = startX + (targetX - startX) * surgeEase;
        this.boss.y = this.bossBaseY + Math.sin(t * 3.2) * 10;
        this.boss.setAlpha?.(Math.min(1, surgeProgress * 2.2));
      }

      if (!this.introSurgeFired && t >= 1.15) {
        this.introSurgeFired = true;
        this.cameras?.main?.shake?.(340, 0.0075);
        this.bossRig?.playChompLunge();

        const jawX = (this.boss?.x ?? targetX) - BOSS_DISPLAY_WIDTH * 0.36;
        const jawY = this.boss?.y ?? this.bossBaseY;
        this.spawnBossJawShockwave(jawX, jawY);
        emitRisingBubbles(this, jawX, jawY + 24, 16, true);
        emitAtlasSparks(this, jawX, jawY, 14, 0xff6b3d);

        this.introEyebrowText?.setAlpha?.(1);
        this.introTitleText?.setText('MEGALODON — APEX OF THE TRENCH');
        this.introTitleText?.setVisible?.(true);
        this.lastBannerText = 'MEGALODON — APEX OF THE TRENCH';
      }
    }

    // 3. 2.2s–2.9s: Tactical combat callout & trench veil lift
    if (t >= 2.2) {
      this.introSubtitleText?.setText('TYPE TORPEDOES TO DEFLECT • CLEAR ESCORTS!');
      this.introSubtitleText?.setVisible?.(true);
      this.lastBannerText = 'TYPE TORPEDOES TO DEFLECT • CLEAR ESCORTS!';
    }

    if (this.introVeil) {
      const veilAlpha =
        t < 1.2
          ? 0.42
          : Math.max(0, 0.42 * (1 - (t - 1.2) / (INTRO_DURATION_SEC - 1.2)));
      this.introVeil.setAlpha?.(veilAlpha);
    }

    if (t >= INTRO_DURATION_SEC) {
      this.enterBattlePhase();
    }
  }

  private spawnBossJawShockwave(x: number, y: number): void {
    if (typeof this.add?.circle !== 'function') return;
    for (const [radius, color, delay, scale] of [
      [22, 0xff5a3c, 0, 9.5],
      [16, 0x7ef9ff, 70, 7.5],
    ] as const) {
      const ring = this.add.circle(x, y, radius, undefined, 0);
      ring.setStrokeStyle?.(3.5, color, 0.92);
      ring.setDepth?.(44);
      this.tweens?.add?.({
        targets: ring,
        scale,
        alpha: 0,
        delay,
        duration: 460,
        ease: 'Cubic.easeOut',
        onComplete: () => ring.destroy(),
      });
    }
  }

  /**
   * Draws glowing molten-abyssal battle scars & fiery predator eye aura directly
   * in Megalodon's local spine space (`220 × 110`, scaled up `1.818x` to `400 × 200`),
   * flexing every frame in lockstep with `bossRig`'s 16-slice spine displacements.
   */
  private redrawBossAbyssalAccents(): void {
    const g = this.bossAccentGfx;
    const rig = this.bossRig;
    if (!g || !rig) return;
    g.clear();

    if (rig.isXrayMode()) {
      return;
    }

    const spine = rig.getLogicalSpineDisplacements();
    const sampleSpineY = (u: number): number => {
      const clamped = Math.max(0, Math.min(1, u));
      const idx = clamped * (spine.length - 1);
      const lo = Math.floor(idx);
      const hi = Math.min(spine.length - 1, lo + 1);
      const frac = idx - lo;
      return spine[lo] * (1 - frac) + spine[hi] * frac;
    };

    const viewBobY = rig.view.y ?? 0;
    const tier = getBossHpTier(this.hp);
    const pulse = 0.65 + 0.35 * Math.sin(this.bossHoverPhase * 3.5);
    const glowColor = tier === 3 ? 0xff2e2e : tier === 2 ? 0xff6b3d : 0xff8a4c;
    const coreColor = tier === 3 ? 0xfef08a : 0xffedd5;

    // 1. Glowing predator eye aura & slit glare at u = 0.125 (nose at -110, tail at +110)
    const eyeX = -110 + 220 * 0.125;
    const eyeY = viewBobY + sampleSpineY(0.125) - 6.5;
    g.fillStyle(glowColor, (tier === 3 ? 0.52 : 0.36) * pulse);
    g.fillCircle(eyeX, eyeY, tier === 3 ? 11.5 : 9);
    g.fillStyle(coreColor, 0.92);
    g.fillCircle(eyeX - 0.8, eyeY, 2.8);

    // 2. Glowing abyssal battle-scar fissures along shoulder & flank (u = 0.28..0.52)
    const scars: readonly [number, number, number, number][] = [
      [0.27, -11, 0.33, 7],
      [0.31, -13, 0.365, 6],
      [0.48, -8, 0.43, 10],
    ];
    for (const [u0, dy0, u1, dy1] of scars) {
      const x0 = -110 + 220 * u0;
      const y0 = viewBobY + sampleSpineY(u0) + dy0;
      const x1 = -110 + 220 * u1;
      const y1 = viewBobY + sampleSpineY(u1) + dy1;

      g.lineStyle(3.2, glowColor, (tier === 1 ? 0.3 : 0.55) * pulse);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.strokePath();

      g.lineStyle(1.2, coreColor, (tier === 1 ? 0.55 : 0.88) * pulse);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.strokePath();
    }

    // 3. Enraged / Final Stand dorsal ridge bioluminescent flare
    if (tier >= 2) {
      g.lineStyle(2.0, glowColor, (tier === 3 ? 0.62 : 0.38) * pulse);
      g.beginPath();
      for (let step = 0; step <= 8; step++) {
        const u = 0.18 + (step / 8) * 0.58;
        const rx = -110 + 220 * u;
        const ry = viewBobY + sampleSpineY(u) - 18 * Math.sin(Math.PI * (0.15 + u * 0.7));
        if (step === 0) g.moveTo(rx, ry);
        else g.lineTo(rx, ry);
      }
      g.strokePath();
    }
  }

  private fireInterval(): number {
    const tier = getBossHpTier(this.hp);
    if (tier === 1) return 2250;
    if (tier === 2) return 1650;
    return 1200;
  }

  private helperInterval(): number {
    const tier = getBossHpTier(this.hp);
    if (tier === 1) return 3300;
    if (tier === 2) return 2650;
    return 2150;
  }

  private torpedoWordBank(): string[] {
    const tier = getBossHpTier(this.hp);
    if (tier === 1) return TORPEDO_WORDS_PHASE1;
    if (tier === 2) return TORPEDO_WORDS_PHASE2;
    return TORPEDO_WORDS_PHASE3;
  }

  private collectAllActiveWords(): string[] {
    const words: string[] = [];
    for (const p of this.projectiles) {
      words.push(p.word);
    }
    for (const h of this.helpers) {
      if (typeof h.remainingWords === 'function') {
        words.push(...h.remainingWords());
      } else {
        words.push(h.word);
      }
    }
    return words;
  }

  private pickSafeWord(
    preferredPools: readonly (readonly string[])[],
    extraBlocked: readonly string[] = [],
  ): string {
    const blocked = [...this.collectAllActiveWords(), ...extraBlocked];
    const activePrefix = this.typingSystem.typedPrefix;

    for (const pool of preferredPools) {
      const safe = pool.filter(
        (w) => !conflictsWithActivePrefix(w, blocked, activePrefix),
      );
      if (safe.length > 0) {
        return safe[Math.floor(Math.random() * safe.length)];
      }
    }

    const fallbackAll = [
      ...HELPER_WORDS_SHORT,
      ...HELPER_WORDS_MEDIUM,
      ...HELPER_WORDS_LONG,
      ...TORPEDO_WORDS_PHASE1,
      ...TORPEDO_WORDS_PHASE2,
      ...TORPEDO_WORDS_PHASE3,
    ];
    const safeAny = fallbackAll.filter(
      (w) => !conflictsWithActivePrefix(w, blocked, activePrefix),
    );
    if (safeAny.length > 0) {
      return safeAny[Math.floor(Math.random() * safeAny.length)];
    }
    return preferredPools[0]?.[0] ?? 'abyss';
  }

  private pickDeconflictedBossLaneY(viewportW: number, viewportH: number): number {
    const laneBounds = computePlayableYBounds({
      viewportH,
      bodyHeightPx: 54,
      pillOffsetY: -48,
      pillHeightPx: BOSS_PILL_FONT_SIZE_PX + 12,
      hudSafeTopY: BOSS_HUD_SAFE_TOP_Y,
      minAnchorFloorY: 180,
      maxPlayableCeilingFrac: BOSS_SEABED_MAX_FRAC,
    });
    const minLaneY = laneBounds.minPlayableY;
    const maxLaneY = laneBounds.maxPlayableY;
    const occupants = [
      ...this.projectiles.map((p) => ({
        x: p.x,
        y: p.container.y,
        halfHeight: 28,
      })),
      ...this.helpers.map((h) => ({
        x: h.x,
        y: h.visual.y,
        halfHeight: h.rig.logicalHeight / 2 + 18,
      })),
    ];
    const pickedY = pickSpawnY(viewportW, maxLaneY + LANE_MARGIN_Y, occupants).y;
    return Math.max(minLaneY, Math.min(maxLaneY, pickedY));
  }

  private fireProjectile(): void {
    if (this.phase !== 'battle' || this.gameEnded) return;

    const word = sanitizeTypeableWord(this.pickSafeWord([this.torpedoWordBank()]), 'reef');
    const w = this.scale?.width || FALLBACK_WIDTH;
    const h = this.scale?.height || FALLBACK_HEIGHT;
    const startX = Math.max(
      DIVER_X + 260,
      Math.round((this.boss?.x ?? this.computeBossBattleX(w)) - BOSS_DISPLAY_WIDTH * 0.4),
    );
    const baseSpeed = 58 + (BOSS_MAX_HP - this.hp) * 5;

    // Sleek glowing bio-plasma bone torpedo visual + crisp 21px WordPill
    const outerGlow = this.add.ellipse(0, 16, 40, 16, 0xff5a3c, 0.35);
    const body = this.add
      .ellipse(0, 16, 30, 12, 0xff6b3d)
      .setStrokeStyle?.(1.8, 0xfef08a);
    const pill = new WordPill(this, word, {
      fontSizePx: BOSS_PILL_FONT_SIZE_PX,
      yOffset: -8,
    });

    const getTorpedoBounds = (
      viewportH = this.scale?.height || FALLBACK_HEIGHT,
    ): PlayableYBounds =>
      computePlayableYBounds({
        viewportH,
        bodyHeightPx: 28,
        pillOffsetY: -8,
        pillHeightPx: pill.getPillHeight(),
        bobAmpPx: 0,
        spineFlexPx: 4,
        hudSafeTopY: BOSS_HUD_SAFE_TOP_Y,
        minAnchorFloorY: 154,
        maxPlayableCeilingFrac: BOSS_SEABED_MAX_FRAC,
      });

    const y = clampPlayableY(this.pickDeconflictedBossLaneY(w, h), getTorpedoBounds(h));

    const container = this.add.container(startX, Math.round(y), [
      outerGlow,
      body,
      pill.container,
    ]);
    container.setDepth?.(16);

    const p: Projectile = {
      kind: 'torpedo',
      id: this.nextId++,
      word,
      x: startX,
      speed: baseSpeed,
      baseSpeed,
      stunRemainingSec: 0,
      stunSpeedMult: 1,
      highlightedLength: 0,
      pillFontSizePx: BOSS_PILL_FONT_SIZE_PX,
      container,
      typed: pill.typedText,
      remain: pill.remainText,
      bg: pill.bg,
      pill,
      clampToViewport(viewportW: number, viewportH: number): void {
        const safeW =
          Number.isFinite(viewportW) && viewportW > 0
            ? Math.max(320, viewportW)
            : FALLBACK_WIDTH;
        container.y = clampPlayableY(container.y, getTorpedoBounds(viewportH));
        if (p.highlightedLength > 0) {
          const rightMargin = computeRightPillMarginPx(pill.getPillWidth());
          container.x = Math.min(container.x, Math.max(DIVER_X + 120, safeW - rightMargin));
        } else if (container.x > safeW + 96) {
          container.x = safeW + 48;
        }
        p.x = container.x;
      },
      getPlayableYBounds(): PlayableYBounds {
        return getTorpedoBounds();
      },
    };
    this.projectiles.push(p);

    if (this.typingSystem.typedPrefix.length > 0) {
      this.syncHighlights();
    }
    emitBossAudioSfx('torpedo_launch');
  }

  /**
   * Spawns phase-appropriate helper sea creatures alongside Megalodon's torpedoes:
   * - Phase 1 (`HP > 8`): Fast single-letter Piranha pairs/trios OR Reef Shark escort
   * - Phase 2 (`5 <= HP <= 8`): Electric Jellyfish (Boss -1 HP overload!), lunging Barracuda, Piranha pack
   * - Phase 3 (`HP <= 4`): 2-word Hammerhead flanker (`[● ○]`), fast Piranha trio, Barracuda / Jellyfish
   */
  public spawnHelperWave(forcedArchetype?: BossHelperArchetype): BossHelper[] {
    if (this.phase !== 'battle' || this.gameEnded) return [];
    const availableSlots = MAX_ACTIVE_HELPERS - this.helpers.length;
    if (availableSlots <= 0 && !forcedArchetype) return [];

    const tier = getBossHpTier(this.hp);
    const w = this.scale?.width || FALLBACK_WIDTH;
    const h = this.scale?.height || FALLBACK_HEIGHT;

    let chosen: BossHelperArchetype;
    if (forcedArchetype) {
      chosen = forcedArchetype;
    } else if (tier === 1) {
      chosen = this.helperWaveCount % 2 === 0 ? 'piranha' : 'reef_shark';
    } else if (tier === 2) {
      const hasJellyActive = this.helpers.some(
        (c) => c.archetype === 'electric_jellyfish',
      );
      const pattern: BossHelperArchetype[] = [
        'electric_jellyfish',
        'barracuda',
        'piranha',
      ];
      chosen = pattern[this.phase2WaveIndex % pattern.length];
      if (chosen === 'electric_jellyfish' && hasJellyActive) {
        chosen = 'barracuda';
      }
      this.phase2WaveIndex++;
    } else {
      const hasHammerActive = this.helpers.some((c) => c.archetype === 'hammerhead');
      const pattern: BossHelperArchetype[] = [
        'hammerhead',
        'piranha',
        'barracuda',
        'electric_jellyfish',
      ];
      chosen = pattern[this.phase3WaveIndex % pattern.length];
      if (chosen === 'hammerhead' && hasHammerActive) {
        chosen = 'piranha';
      }
      this.phase3WaveIndex++;
    }

    this.helperWaveCount++;

    const baseHelperSpeed =
      tier === 1 ? 56 : tier === 2 ? 64 : 70;

    if (chosen === 'piranha') {
      const desiredCount = tier === 1 ? (this.helperWaveCount % 4 === 1 ? 2 : 3) : 3;
      const packSize = forcedArchetype
        ? desiredCount
        : Math.max(1, Math.min(desiredCount, availableSlots));
      const blocked = [...this.collectAllActiveWords()];
      if (this.typingSystem.typedPrefix.length > 0) {
        blocked.push(this.typingSystem.typedPrefix);
      }
      const letters = pickUniqueSchoolLetters(packSize, Math.random, blocked);
      const schoolId = this.nextSchoolId++;
      this.schoolTracker.registerSchool(schoolId, letters.length);

      const centerY = this.pickDeconflictedBossLaneY(w, h);
      const piranhaBounds = computePlayableYBounds({
        viewportH: h,
        bodyHeightPx: CREATURE_ARCHETYPES.piranha.height,
        pillOffsetY: -Math.round(CREATURE_ARCHETYPES.piranha.height / 2) - 17,
        pillHeightPx: BOSS_PILL_FONT_SIZE_PX + 12,
        bobAmpPx: 2.2,
        spineFlexPx: Math.min(8, CREATURE_ARCHETYPES.piranha.swimAmpPx),
        hudSafeTopY: BOSS_HUD_SAFE_TOP_Y,
        minAnchorFloorY: 168,
        maxPlayableCeilingFrac: BOSS_SEABED_MAX_FRAC,
      });
      const slots = buildPiranhaSchoolSlots(letters.length, w + 34, centerY, h, {
        minY: piranhaBounds.minPlayableY + Math.ceil(BOSS_PIRANHA_WEAVE_AMP_PX),
        maxY: piranhaBounds.maxPlayableY - Math.ceil(BOSS_PIRANHA_WEAVE_AMP_PX),
      });
      const spawned: BossHelper[] = [];

      for (let i = 0; i < letters.length; i++) {
        const piranha = createBossHelperEntity(this, {
          id: this.nextId++,
          archetype: 'piranha',
          wordsQueue: [letters[i]],
          spawnX: slots[i].spawnX,
          y: slots[i].y,
          baseSpeed: baseHelperSpeed,
          schoolId,
        });
        this.helpers.push(piranha);
        spawned.push(piranha);
      }

      if (this.typingSystem.typedPrefix.length > 0) {
        this.syncHighlights();
      }
      return spawned;
    }

    if (chosen === 'hammerhead') {
      const word1 = this.pickSafeWord([HELPER_WORDS_SHORT, HELPER_WORDS_MEDIUM]);
      const word2 = this.pickSafeWord(
        [HELPER_WORDS_MEDIUM, HELPER_WORDS_LONG],
        [word1],
      );
      const laneY = this.pickDeconflictedBossLaneY(w, h);
      const hammer = createBossHelperEntity(this, {
        id: this.nextId++,
        archetype: 'hammerhead',
        wordsQueue: [word1, word2],
        spawnX: w + 46,
        y: laneY,
        baseSpeed: baseHelperSpeed,
      });
      this.helpers.push(hammer);

      if (this.typingSystem.typedPrefix.length > 0) {
        this.syncHighlights();
      }
      return [hammer];
    }

    if (chosen === 'electric_jellyfish') {
      const jellyWord = this.pickSafeWord([HELPER_WORDS_SHORT, HELPER_WORDS_MEDIUM]);
      // Spawns above the Hadal seabed and drifts diagonally within HUD-safe playable bounds!
      const jellyBounds = computePlayableYBounds({
        viewportH: h,
        bodyHeightPx: CREATURE_ARCHETYPES.electric_jellyfish.height,
        pillOffsetY: -Math.round(CREATURE_ARCHETYPES.electric_jellyfish.height / 2) - 21,
        pillHeightPx: BOSS_PILL_FONT_SIZE_PX + 12,
        bobAmpPx: 1.8,
        spineFlexPx: Math.min(8, CREATURE_ARCHETYPES.electric_jellyfish.swimAmpPx),
        hudSafeTopY: BOSS_HUD_SAFE_TOP_Y,
        minAnchorFloorY: 168,
        maxPlayableCeilingFrac: BOSS_SEABED_MAX_FRAC,
      });
      const jellyX = Math.round(w * (0.5 + Math.random() * 0.2));
      const jellyY = clampPlayableY(Math.round(h * 0.66), jellyBounds);
      const jelly = createBossHelperEntity(this, {
        id: this.nextId++,
        archetype: 'electric_jellyfish',
        wordsQueue: [jellyWord],
        spawnX: jellyX,
        y: jellyY,
        baseSpeed: baseHelperSpeed,
      });
      this.helpers.push(jelly);

      if (this.typingSystem.typedPrefix.length > 0) {
        this.syncHighlights();
      }
      return [jelly];
    }

    const pools =
      chosen === 'barracuda'
        ? [HELPER_WORDS_MEDIUM, HELPER_WORDS_LONG, HELPER_WORDS_SHORT]
        : [HELPER_WORDS_SHORT, HELPER_WORDS_MEDIUM];
    const word = this.pickSafeWord(pools);
    const laneY = this.pickDeconflictedBossLaneY(w, h);

    const escort = createBossHelperEntity(this, {
      id: this.nextId++,
      archetype: chosen,
      wordsQueue: [word],
      spawnX: w + 42,
      y: laneY,
      baseSpeed: baseHelperSpeed,
    });
    this.helpers.push(escort);

    if (this.typingSystem.typedPrefix.length > 0) {
      this.syncHighlights();
    }
    return [escort];
  }

  public getUnifiedTargets(): UnifiedBossTarget[] {
    return [...this.projectiles, ...this.helpers];
  }

  private onKey = (event: KeyboardEvent): void => {
    if (!event || typeof event !== 'object' || this.gameEnded) return;
    if (this.seenKeyEvents.has(event)) return;
    this.seenKeyEvents.add(event);
    if (event.ctrlKey || event.altKey || event.metaKey) return;

    if (event.key === 'Enter') {
      event.preventDefault?.();
      if (event.repeat) return;
      eventBus.emit('typing:keyFeedback', {
        key: 'Enter',
        code: event.code,
        outcome: 'action',
        timestamp: Date.now(),
      });
      this.togglePause();
      return;
    }
    if (this.paused) return;

    if (this.phase === 'intro') {
      if (event.key === ' ') {
        event.preventDefault?.();
        eventBus.emit('typing:keyFeedback', {
          key: ' ',
          code: event.code,
          outcome: 'correct',
          timestamp: Date.now(),
        });
        this.enterBattlePhase();
      }
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault?.();
      eventBus.emit('typing:keyFeedback', {
        key: 'Tab',
        code: event.code,
        outcome: 'action',
        timestamp: Date.now(),
      });
      if (this.typingSystem.typedPrefix.length > 0) {
        emitBossAudioSfx('backspace');
      }
      this.typingSystem.clearPrefix();
      this.syncHighlights();
      return;
    }
    if (event.key === 'Backspace') {
      eventBus.emit('typing:keyFeedback', {
        key: 'Backspace',
        code: event.code,
        outcome: 'action',
        timestamp: Date.now(),
      });
      this.typingSystem.backspace(this.getUnifiedTargets());
      this.syncHighlights();
      emitBossAudioSfx('backspace');
      return;
    }
    if (event.key.length === 1 && /^[a-zA-Z]$/.test(event.key)) {
      this.handleLetter(event.key.toLowerCase(), event.code);
    }
  };

  private handleLetter(letter: string, code?: string): void {
    const unified = this.getUnifiedTargets();
    const result = this.typingSystem.pressLetter(letter, unified);

    switch (result.kind) {
      case 'match': {
        this.scoringSystem.onCorrectChar();
        this.diver?.rig.triggerSpearRecoil();
        const primary = this.syncHighlights();
        if (primary?.kind === 'helper') {
          this.fireHarpoonAtHelper(primary);
        }
        eventBus.emit('typing:keyFeedback', {
          key: letter,
          code,
          outcome: 'correct',
          timestamp: Date.now(),
        });
        emitBossAudioSfx('key_match', this.typingSystem.typedPrefix.length);
        break;
      }

      case 'complete': {
        this.scoringSystem.onCorrectChar();
        this.diver?.rig.triggerSpearRecoil();
        eventBus.emit('typing:keyFeedback', {
          key: letter,
          code,
          outcome: 'correct',
          timestamp: Date.now(),
        });

        const projIdx = this.projectiles.findIndex((p) => p.id === result.enemyId);
        if (projIdx !== -1) {
          const p = this.projectiles[projIdx];
          this.scoringSystem.onZap(p.word, 'shark');
          this.projectiles.splice(projIdx, 1);
          this.deflectToBoss(p);
          this.syncHighlights();
          this.emitScore();
          break;
        }

        const helperIdx = this.helpers.findIndex((h) => h.id === result.enemyId);
        if (helperIdx !== -1) {
          this.completeHelperTarget(helperIdx);
        }

        this.syncHighlights();
        this.emitScore();
        break;
      }

      case 'miss': {
        this.scoringSystem.onMiss();
        const primary = this.syncHighlights();
        primary?.pill?.flashTypo();
        eventBus.emit('typing:keyFeedback', {
          key: letter,
          code,
          outcome: 'wrong',
          timestamp: Date.now(),
        });
        emitBossAudioSfx('key_miss');
        this.emitScore();
        break;
      }

      case 'noop':
        break;
    }
  }

  private completeHelperTarget(helperIdx: number): void {
    const helper = this.helpers[helperIdx];
    const completedWord = helper.word;
    helper.setProgress(completedWord.length, 'primary');
    this.fireHarpoonAtHelper(helper);

    const viewportW = this.scale?.width || FALLBACK_WIDTH;
    const plateRes = helper.onPlateCompleted!(viewportW);

    if (!plateRes.destroyed) {
      // Multi-word Hammerhead Plate 1 cracked (`[● ○]` -> `[✓ ●]`)
      this.scoringSystem.onZap(completedWord, helper.type, 1.0);
      const packOrigin = this.diver?.rig.getPackOrigin() ?? {
        x: DIVER_X - 4,
        y: (this.scale?.height || FALLBACK_HEIGHT) / 2 - 8,
      };
      const bolt = buildLightningBolt(
        packOrigin.x,
        packOrigin.y,
        helper.x,
        helper.visual.y,
        5,
        14,
        helper.id,
      );
      drawJaggedLightning(this, bolt, 160);
      emitBossAudioSfx('armor_break');
      return;
    }

    // Final kill on helper creature!
    this.scoringSystem.onZap(
      completedWord,
      helper.type,
      plateRes.scoreMultiplier,
    );

    const killX = helper.x;
    const killY = helper.visual.y;
    const archetype = helper.archetype;
    const schoolId = helper.schoolId;

    this.helpers.splice(helperIdx, 1);

    const packOrigin = this.diver?.rig.getPackOrigin() ?? {
      x: DIVER_X - 4,
      y: (this.scale?.height || FALLBACK_HEIGHT) / 2 - 8,
    };
    playLightningZapDeath(this, helper, packOrigin);

    if (archetype === 'piranha') {
      const schoolRes = this.schoolTracker.onMemberKilledByPlayer(schoolId);
      if (schoolRes.schoolClearedBonus) {
        this.scoringSystem.awardBonus(schoolRes.bonusPoints);
        this.spawnFloatingBanner(
          `PACK CLEARED! +${schoolRes.bonusPoints}`,
          killX,
          killY - 28,
          '#FFD166',
        );
        emitBossAudioSfx('school_cleared');
      } else {
        emitBossAudioSfx('word_zap');
      }
      return;
    }

    if (archetype === 'electric_jellyfish') {
      emitBossAudioSfx('jellyfish_zap');
      this.triggerJellyfishBossOverload(killX, killY);
      return;
    }

    emitBossAudioSfx('word_zap');
  }

  /**
   * Typing an `electric_jellyfish` overloads its bio-capacitor:
   * - Arcs forked cyan lightning straight into Megalodon for `-1` bonus Boss HP!
   * - Stuns/slows all active word-torpedoes & surviving helpers for `0.8s`!
   */
  private triggerJellyfishBossOverload(jellyX: number, jellyY: number): void {
    // 1. Stun/slow all active torpedoes and surviving helper creatures for 0.8s
    for (const p of this.projectiles) {
      p.stunRemainingSec = Math.max(p.stunRemainingSec, JELLYFISH_STUN_DURATION_SEC);
      p.stunSpeedMult = JELLYFISH_STUN_SPEED_MULT;
      const pArc = buildLightningBolt(
        jellyX,
        jellyY,
        p.x,
        p.container.y,
        5,
        12,
        p.id,
      );
      drawJaggedLightning(this, pArc, 240);
    }

    for (const other of this.helpers) {
      other.applyShockSlow?.(JELLYFISH_STUN_DURATION_SEC, JELLYFISH_STUN_SPEED_MULT);
      const hArc = buildLightningBolt(
        jellyX,
        jellyY,
        other.x,
        other.visual.y,
        5,
        12,
        other.id,
      );
      drawJaggedLightning(this, hArc, 240);
    }

    this.bossStunMs = Math.max(this.bossStunMs, JELLYFISH_STUN_DURATION_SEC * 1000);

    // 2. Expanding cyan EMP ring at jellyfish overload point
    if (typeof this.add?.circle === 'function') {
      const empRing = this.add.circle(jellyX, jellyY, 18, undefined, 0);
      empRing.setStrokeStyle?.(3.5, 0x5ffbf1, 0.95);
      empRing.setDepth?.(46);
      this.tweens?.add?.({
        targets: empRing,
        scale: 12,
        alpha: 0,
        duration: 380,
        ease: 'Cubic.easeOut',
        onComplete: () => empRing.destroy(),
      });
    }

    // 3. Massive cyan lightning bolt arcing from Jellyfish straight into Megalodon!
    const bossHitX = (this.boss?.x ?? this.computeBossBattleX()) - BOSS_DISPLAY_WIDTH * 0.25;
    const bossHitY = this.boss?.y ?? this.bossBaseY;
    const bossBolt = buildLightningBolt(jellyX, jellyY, bossHitX, bossHitY, 8, 24);
    drawJaggedLightning(this, bossBolt, 320);
    emitAtlasSparks(this, bossHitX, bossHitY, 18, 0x5ffbf1);

    this.spawnFloatingBanner(
      '⚡ JELLYFISH OVERLOAD! -1 BOSS HP',
      (jellyX + bossHitX) * 0.5,
      Math.min(jellyY, bossHitY) - 34,
      '#5FFBF1',
    );

    this.damageBoss(1, 'jellyfish');
  }

  private fireHarpoonAtHelper(target: BossHelper): void {
    const tip = this.diver?.rig.getSpearTip() ?? {
      x: DIVER_X + 34,
      y: (this.scale?.height || FALLBACK_HEIGHT) / 2,
    };
    fireHarpoonPulse(this, tip.x, tip.y, target);
  }

  private spawnFloatingBanner(
    label: string,
    x: number,
    y: number,
    color = '#FFD166',
  ): void {
    this.lastBannerText = label;
    if (typeof this.add?.text !== 'function') return;
    const w = this.scale?.width || FALLBACK_WIDTH;
    const clampedX = Math.max(180, Math.min(w - 180, Math.round(x)));
    const clampedY = Math.max(76, Math.round(y));

    const banner = this.add.text(clampedX, clampedY, label, {
      fontSize: '17px',
      fontFamily:
        '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      fontStyle: 'bold',
      color,
      stroke: '#061326',
      strokeThickness: 4,
    });
    banner.setOrigin?.(0.5, 0.5);
    banner.setDepth?.(65);

    this.tweens?.add?.({
      targets: banner,
      y: clampedY - 34,
      alpha: 0,
      duration: 950,
      ease: 'Cubic.easeOut',
      onComplete: () => banner.destroy?.(),
    });
  }

  private isHelperTarget(target: UnifiedBossTarget): target is BossHelper {
    return (target as { kind?: string }).kind === 'helper';
  }

  private emitTypingCue(): void {
    let next: TypingCueSnapshot;
    if (this.phase === 'intro') {
      next = {
        targetWord: 'SKIP INTRO',
        typedPrefix: '',
        nextKey: ' ',
        mode: 'suggested',
      };
    } else if (this.phase === 'battle') {
      next = computeTypingCue(
        this.getUnifiedTargets(),
        this.typingSystem.typedPrefix,
      );
    } else {
      next = {
        targetWord: null,
        typedPrefix: '',
        nextKey: null,
        mode: 'idle',
      };
    }

    if (!typingCuesEqual(this.lastTypingCue, next)) {
      this.lastTypingCue = next;
      eventBus.emit('typing:cueChanged', next);
    }
  }

  private syncHighlights(): UnifiedBossTarget | undefined {
    const prefix = this.typingSystem.typedPrefix;
    const unified = this.getUnifiedTargets();

    if (prefix.length === 0) {
      for (const target of unified) {
        if (this.isHelperTarget(target)) {
          target.clearHighlight();
        } else {
          this.setTorpedoProgress(target, 0, 'idle');
        }
      }
      this.emitTypingCue();
      return undefined;
    }

    const matches = unified
      .filter((t) => t.word.toLowerCase().startsWith(prefix))
      .sort((a, b) => (a.x !== b.x ? a.x - b.x : a.id - b.id));
    const primaryId = matches[0]?.id ?? null;

    for (const target of unified) {
      if (target.word.toLowerCase().startsWith(prefix)) {
        const role: WordPillRole = target.id === primaryId ? 'primary' : 'candidate';
        if (this.isHelperTarget(target)) {
          target.setProgress(prefix.length, role);
        } else {
          this.setTorpedoProgress(target, prefix.length, role);
        }
      } else if (this.isHelperTarget(target)) {
        target.clearHighlight();
      } else {
        this.setTorpedoProgress(target, 0, 'idle');
      }
    }

    this.emitTypingCue();
    return matches[0];
  }

  private setTorpedoProgress(
    p: Projectile,
    typedLength: number,
    role: WordPillRole = 'primary',
  ): void {
    p.highlightedLength = typedLength;
    if (p.pill) {
      p.pill.setProgress(typedLength, role);
      return;
    }
    const typedSlice = p.word.slice(0, typedLength);
    const remainSlice = p.word.slice(typedLength);
    p.typed.setText(typedSlice);
    p.typed.setVisible(typedSlice.length > 0);
    p.remain.setText(remainSlice);
    p.remain.setVisible(remainSlice.length > 0);
    p.bg.setStrokeStyle(typedLength > 0 ? 1.5 : 1, typedLength > 0 ? 0x7ee08f : 0xff6a4a);
  }

  private deflectToBoss(p: Projectile): void {
    emitBossAudioSfx('torpedo_deflect');
    const targetX =
      (this.boss?.x ?? this.computeBossBattleX()) - BOSS_DISPLAY_WIDTH * 0.3;
    const targetY = this.boss?.y ?? p.container.y;
    if (p.pill) {
      p.pill.setProgress(p.word.length, 'primary');
    } else {
      p.typed.setText(p.word);
      p.typed.setVisible(true);
      p.typed.setColor('#8fe3ff');
      p.remain.setText('');
      p.remain.setVisible(false);
    }

    this.deflectingProjectiles.push(p);
    this.tweens.add({
      targets: p.container,
      x: targetX,
      y: targetY,
      duration: 210,
      ease: 'Quad.easeIn',
      onComplete: () => {
        const idx = this.deflectingProjectiles.indexOf(p);
        if (idx !== -1) this.deflectingProjectiles.splice(idx, 1);
        p.pill?.destroy();
        p.container.destroy?.(true);
        if (!this.sceneShuttingDown) {
          this.damageBoss(1, 'torpedo');
        }
      },
    });
  }

  private damageBoss(amount = 1, source: 'torpedo' | 'jellyfish' = 'torpedo'): void {
    if (this.gameEnded) return;
    this.hp = Math.max(0, this.hp - amount);
    emitBossAudioSfx('boss_impact');
    eventBus.emit('boss:hpChanged', { hpPct: (this.hp / BOSS_MAX_HP) * 100 });

    // Heavy rightward boss recoil impulse
    this.bossRecoilPx = Math.min(40, this.bossRecoilPx + 24);

    if (this.boss) {
      const bx = this.boss.x - BOSS_DISPLAY_WIDTH * 0.24;
      const by = this.boss.y;
      sparkBurst(this, bx, by, 20);
      const bolt = buildLightningBolt(
        bx - 70,
        by - 18,
        bx + 95,
        by + 16,
        7,
        22,
      );
      drawJaggedLightning(this, bolt, 180);

      // 3-tick X-ray Megalodon skeleton strobe on impact
      this.bossRig?.setXrayMode(true);
      this.redrawBossAbyssalAccents();
      this.time?.delayedCall?.(55, () => {
        if (!this.gameEnded && !this.sceneShuttingDown) {
          this.bossRig?.setXrayMode(false);
          this.redrawBossAbyssalAccents();
        }
      });
      this.time?.delayedCall?.(110, () => {
        if (!this.gameEnded && !this.sceneShuttingDown) {
          this.bossRig?.setXrayMode(true);
          this.redrawBossAbyssalAccents();
        }
      });
      this.time?.delayedCall?.(165, () => {
        if (!this.gameEnded && !this.sceneShuttingDown) {
          this.bossRig?.setXrayMode(false);
          this.redrawBossAbyssalAccents();
        }
      });
    }

    this.flashScreen(source === 'jellyfish' ? 0x38bdf8 : 0xff5a3c, 0.25, 190);

    if (this.hp <= 0) {
      this.defeatBoss();
      return;
    }

    // Announce Phase 2 (Enraged) & Phase 3 (Final Stand) transitions & accelerate helper wave
    const nextTier = getBossHpTier(this.hp);
    if (nextTier > this.highestAnnouncedTier) {
      this.highestAnnouncedTier = nextTier;
      const w = this.scale?.width || FALLBACK_WIDTH;
      if (nextTier === 2) {
        this.spawnFloatingBanner(
          '⚡ ENRAGED! ESCORTS & JELLYFISH SURGING!',
          w * 0.5,
          122,
          '#FF9A4A',
        );
      } else if (nextTier === 3) {
        this.spawnFloatingBanner(
          '🔥 FINAL STAND! ARMORED HAMMERHEADS INBOUND!',
          w * 0.5,
          122,
          '#FF4D4D',
        );
      }
      if (this.battleStartTime !== -1) {
        this.nextHelperAt = Math.min(this.nextHelperAt, this.battleElapsedMs + 420);
      }
    }
  }

  private defeatBoss(): void {
    if (this.gameEnded) return;
    this.phase = 'defeated';
    this.gameEnded = true;
    this.battleEndedAt = this.time?.now ?? 0;
    this.input.keyboard?.off('keydown', this.onKey, this);
    this.emitScore();

    // Vaporize all remaining torpedoes and escort creatures in a victory shockwave
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      emitAtlasSparks(
        this,
        this.projectiles[i].x,
        this.projectiles[i].container.y,
        8,
        0x7ef9ff,
      );
      this.destroyProjectile(i);
    }
    const packOrigin = this.diver?.rig.getPackOrigin() ?? {
      x: DIVER_X,
      y: (this.scale?.height || FALLBACK_HEIGHT) / 2,
    };
    for (let i = this.helpers.length - 1; i >= 0; i--) {
      const hEntity = this.helpers[i];
      this.helpers.splice(i, 1);
      playLightningZapDeath(this, hEntity, packOrigin);
    }
    this.typingSystem.clearPrefix();

    this.bossRig?.stopMotion();
    this.bossRig?.setXrayMode(true);
    this.redrawBossAbyssalAccents();

    if (this.boss) {
      for (let i = 0; i < 6; i++) {
        this.time?.delayedCall?.(i * 115, () => {
          if (this.boss && !this.sceneShuttingDown) {
            const sx = this.boss.x + Phaser.Math.Between(-150, 150);
            const sy = this.boss.y + Phaser.Math.Between(-65, 65);
            sparkBurst(this, sx, sy, 16);
            emitRisingBubbles(this, sx, sy, 8, true);
          }
        });
      }
      this.flashScreen(0x7ef9ff, 0.52, 420);
      this.tweens.add({
        targets: this.boss,
        y: (this.scale.height || FALLBACK_HEIGHT) + 260,
        angle: 32,
        alpha: 0,
        duration: 940,
        delay: 300,
        ease: 'Cubic.easeIn',
      });
    }
    this.time?.delayedCall?.(1300, () => this.endMatch(true));
  }

  /**
   * Handles either an untyped torpedo or helper sea creature reaching the diver
   * (`x <= 110`): plays snapping jaw-bite / impact FX + red diver flash +
   * `'diver_wounded'` SFX + deducts `1` life + pushes nearby torpedoes AND
   * helpers rightward by `+90 px` mercy pushback!
   */
  private onThreatReachedDiver(impactY: number, bitingHelper?: BossHelper): void {
    const diverY =
      this.diver?.container.y ?? (this.scale?.height || FALLBACK_HEIGHT) * 0.46;
    const thresholdX = DIVER_X + BOSS_MERCY_RADIUS_PX;

    // Push nearby torpedoes rightward by +90 px mercy clearance
    for (const p of this.projectiles) {
      if (p.x <= thresholdX) {
        p.container.x += MERCY_PUSHBACK_PX;
        p.x = p.container.x;
      }
    }

    if (bitingHelper) {
      playDiverChompAndMercyWave(
        this,
        DIVER_X,
        diverY,
        bitingHelper,
        this.helpers,
        this.diver?.rig,
      );
    } else {
      const biteX = DIVER_X + 22;
      const biteY = impactY * 0.65 + diverY * 0.35;
      emitRisingBubbles(this, biteX, biteY, 8, true);
      this.cameras?.main?.shake?.(165, 0.0065);
      this.diver?.playWoundedFlash?.();
      this.diver?.rig.triggerHurtFlicker();
      emitDiverWoundedCue();
      this.flashScreen(0xdc2626, 0.24, 195);

      for (const hEntity of this.helpers) {
        if (hEntity.x <= thresholdX) {
          hEntity.visual.x += MERCY_PUSHBACK_PX;
          hEntity.x = hEntity.visual.x;
          hEntity.rig.applyMercyBoost(85);
        }
      }
    }

    // Deduct life & check defeat
    this.lives--;
    this.scoringSystem.onEnemyReachedDiver();
    eventBus.emit('match:livesChanged', { lives: this.lives });
    if (this.lives <= 0) {
      this.endMatch(false);
    }
  }

  public togglePause(): void {
    this.paused = !this.paused;
    if (this.paused) {
      this.pausedAt = this.time?.now ?? 0;
      this.tweens?.pauseAll?.();
      this.anims?.pauseAll?.();
      if (this.time) this.time.paused = true;
      this.backdrop?.setPaused(true);
      setSceneParticlesPaused(this, true);
    } else {
      const pauseDur =
        this.pausedAt >= 0 ? Math.max(0, (this.time?.now ?? 0) - this.pausedAt) : 0;
      if (this.startTime !== -1 && pauseDur > 0) {
        this.startTime += pauseDur;
      }
      if (this.battleStartTime !== -1 && pauseDur > 0) {
        this.battleStartTime += pauseDur;
        if (this.scoringSystem.startTime >= 0) {
          this.scoringSystem.startTime += pauseDur;
        }
      }
      this.pausedAt = -1;
      if (this.time) this.time.paused = false;
      this.tweens?.resumeAll?.();
      this.anims?.resumeAll?.();
      this.backdrop?.setPaused(false);
      setSceneParticlesPaused(this, false);
    }
    eventBus.emit('match:paused', { paused: this.paused });
  }

  private destroyProjectile(index: number): void {
    this.projectiles[index].pill.destroy();
    this.projectiles[index].container.destroy(true);
    this.projectiles.splice(index, 1);
  }

  private cleanupAllSceneObjects(): void {
    this.sceneShuttingDown = true;
    clearCombatFx(this);
    this.destroyIntroOverlay();
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      this.destroyProjectile(i);
    }
    for (const dp of this.deflectingProjectiles) {
      this.tweens?.killTweensOf?.(dp.container);
      dp.pill?.destroy();
      dp.container.destroy?.(true);
    }
    this.deflectingProjectiles = [];
    for (const hEntity of this.helpers) {
      hEntity.destroy();
    }
    this.helpers = [];
    this.bossAccentGfx?.destroy?.();
    this.bossAccentGfx = undefined;
    this.bossRig?.destroy();
    this.bossRig = undefined;
    this.bossScaleGroup?.destroy?.(true);
    this.bossScaleGroup = undefined;
    this.boss?.destroy?.(true);
    this.boss = undefined;
    this.diver?.destroy();
    this.diver = undefined;
    this.backdrop?.destroy();
    this.backdrop = undefined;
  }

  private flashScreen(color: number, alpha: number, duration: number): void {
    const flash = this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, color, alpha)
      .setOrigin(0, 0)
      .setDepth(1000);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      duration,
      onComplete: () => flash.destroy(),
    });
  }

  private emitScore(): void {
    const effectiveNow =
      this.battleEndedAt >= 0
        ? this.battleEndedAt
        : this.paused && this.pausedAt >= 0
          ? this.pausedAt
          : (this.time?.now ?? 0);
    eventBus.emit('match:scoreChanged', this.scoringSystem.snapshot(effectiveNow));
  }

  private endMatch(won: boolean): void {
    if (this.matchResultDispatched || this.sceneShuttingDown) return;
    if (this.gameEnded && !won) return;
    this.matchResultDispatched = true;
    this.gameEnded = true;
    this.input.keyboard?.off('keydown', this.onKey, this);
    const endNow = this.battleEndedAt >= 0 ? this.battleEndedAt : (this.time?.now ?? 0);
    const snap = this.scoringSystem.snapshot(endNow);
    if (won) {
      const mastery = calculateStageMastery({
        combatScore: snap.score,
        clearTimeSec: snap.clearTimeSec,
        accuracy: snap.accuracy,
        charsTyped: this.scoringSystem.charsTyped,
        livesRemaining: this.lives,
        levelNumber: 30,
        isBoss: true,
      });
      eventBus.emit('match:ended', {
        won: true,
        score: mastery.totalScore,
        clearTimeSec: snap.clearTimeSec,
        accuracy: snap.accuracy,
        charsCorrect: this.scoringSystem.charsCorrect,
        charsTyped: this.scoringSystem.charsTyped,
        livesRemaining: this.lives,
        mastery,
      });
      return;
    }
    eventBus.emit('match:ended', {
      won: false,
      score: snap.score,
      clearTimeSec: snap.clearTimeSec,
      accuracy: snap.accuracy,
      charsCorrect: this.scoringSystem.charsCorrect,
      charsTyped: this.scoringSystem.charsTyped,
      livesRemaining: this.lives,
    });
  }

  // ── @testOnly Inspection Accessors (Vitest & Playwright Real-Canvas E2E) ────

  /** @testOnly */
  public getPhaseForTest(): BossEncounterPhase {
    return this.phase;
  }

  /** @testOnly */
  public getIntroElapsedSecForTest(): number {
    return this.introElapsedSec;
  }

  /** @testOnly */
  public getProjectilesForTest(): Projectile[] {
    return this.projectiles;
  }

  /** @testOnly */
  public getHelpersForTest(): BossHelper[] {
    return this.helpers;
  }

  /** @testOnly */
  public getTypedPrefixForTest(): string {
    return this.typingSystem.typedPrefix;
  }

  /** @testOnly */
  public getBossHpForTest(): number {
    return this.hp;
  }

  /** @testOnly */
  public setBossHpForTest(nextHp: number): void {
    this.hp = Math.max(0, Math.min(BOSS_MAX_HP, nextHp));
    this.highestAnnouncedTier = getBossHpTier(this.hp);
    eventBus.emit('boss:hpChanged', { hpPct: (this.hp / BOSS_MAX_HP) * 100 });
  }

  /** @testOnly */
  public getLivesForTest(): number {
    return this.lives;
  }

  /** @testOnly */
  public isPausedForTest(): boolean {
    return this.paused;
  }

  /** @testOnly */
  public getBossDimensionsForTest(): {
    bossWidth: number;
    bossHeight: number;
    diverWidth: number;
    diverHeight: number;
    scaleRatio: number;
  } {
    const diverBodyW = DIVER_JOINT_SPEC?.torso?.w ?? getSpeciesAtlasSpec(SPRITE_KEYS.diver).w;
    const diverBodyH = DIVER_JOINT_SPEC?.torso?.h ?? getSpeciesAtlasSpec(SPRITE_KEYS.diver).h;
    const bossWidth = BOSS_DISPLAY_WIDTH;
    const bossHeight = BOSS_DISPLAY_HEIGHT;
    return {
      bossWidth,
      bossHeight,
      diverWidth: diverBodyW,
      diverHeight: diverBodyH,
      scaleRatio: bossWidth / diverBodyW,
    };
  }

  /** @testOnly */
  public getBossRigForTest(): CreatureRig | undefined {
    return this.bossRig;
  }

  /** @testOnly */
  public getBossContainerForTest(): Phaser.GameObjects.Container | undefined {
    return this.boss;
  }

  /** @testOnly */
  public getDiverForTest(): DiverEntity | undefined {
    return this.diver;
  }

  /** @testOnly */
  public getBackdropForTest(): UnderwaterBackdrop | undefined {
    return this.backdrop;
  }

  /** @testOnly */
  public getLastBannerTextForTest(): string {
    return this.lastBannerText;
  }
}
