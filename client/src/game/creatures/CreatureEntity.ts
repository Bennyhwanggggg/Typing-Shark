/**
 * CreatureEntity — unified Phaser + CreatureRig + WordPill entity driving all
 * 8 mechanical & visual sea creature archetypes across Depth Zones 1–6:
 *
 * 1. `reef_shark` (L1+): 1.00x baseline pelagic cruiser, black-tipped fins.
 * 2. `piranha` (L2+): 1.45x speed, 3.8 Hz buzz, spawns in 3–5 V-echelon schools.
 * 3. `electric_jellyfish` (L4+): 0.45x–1.30x pulsatile diagonal jet drift with
 *    smooth HUD-safe boundary reversal, +12% Zapper battery + 0.5s nearby shock-slow.
 * 4. `barracuda` (L6+): Stealth Ambush lunge (1.65x sprint across outer 35% of
 *    viewport with bubble wake -> 1.10x cruise).
 * 5. `great_white` (L8+): 1.05x apex cruiser, +15% surge, 1 long/xlong word.
 * 6. `hammerhead` (L11+): 0.90x speed, +/-18 px sinusoidal S-lane weave, 2-word
 *    armor (`[● ○]` -> `[✓ ●]`), +35 px viewport-clamped knockback stagger.
 * 7. `tiger_shark` (L16+): 0.78x base (+8% enrage per broken plate), 3-word armor
 *    (`[● ○ ○]` -> `[✓ ● ○]` -> `[✓ ✓ ●]`), +30 px clamped knockback, 1.5x kill bonus.
 * 8. `anglerfish` (L21+): 0.72x speed, articulated glowing cyan-lime lantern lure
 *    (`ADD` halo) + 2.6s Ghost-Lure Cloak down to 0.30 alpha (instant 1.0 uncloak
 *    on prefix match or within 280 px of diver).
 */

import Phaser from 'phaser';
import type { Enemy, PlateCompletionResult } from '../entities/Enemy';
import {
  CREATURE_ARCHETYPES,
  clampPlateKnockbackX,
  computeAnglerCloakState,
  computeBarracudaSpeed,
  computeJellyfishPulse,
  computeRightPillMarginPx,
  computeTigerEnrageMultiplier,
  type CreatureArchetypeKey,
} from './archetypes';
import {
  clampPlayableY,
  computePlayableYBounds,
  sanitizeTypeableWord,
  stepBoundedDriftY,
  stepBoundedWaveY,
  type PlayableYBounds,
} from './verticalBounds';
import {
  CreatureRig,
  WORD_PILL_DEFAULT_FONT_PX,
  WORD_PILL_FIN_CLEARANCE_PX,
  WordPill,
  computeSwimOmega,
  type WordPillRole,
} from '../rendering/CreatureRig';
import { emitAtlasSparks, emitRisingBubbles } from '../rendering/CombatFx';
import { ATLAS_DPR, CREATURES_ATLAS_KEY } from '../rendering/AtlasBuilder';

const DEFAULT_SPAWN_X = 868;
const DEFAULT_DIVER_X = 80;
const PIRANHA_WEAVE_AMP_PX = 4.2;

export interface CreateCreatureOptions {
  readonly id: number;
  readonly archetype: CreatureArchetypeKey;
  readonly wordsQueue: readonly string[];
  readonly y: number;
  readonly baseLevelSpeed: number;
  readonly spawnX?: number;
  readonly diverX?: number;
  readonly schoolId?: number;
}

export function createCreatureEntity(
  scene: Phaser.Scene,
  opts: CreateCreatureOptions,
): Enemy {
  const def = CREATURE_ARCHETYPES[opts.archetype];
  const fallbackWord = opts.archetype === 'piranha' ? 'a' : 'shark';
  const rawQueue = opts.wordsQueue.length > 0 ? opts.wordsQueue : [fallbackWord];
  const queue = rawQueue.map((w) => sanitizeTypeableWord(w, fallbackWord));
  const spawnX = opts.spawnX ?? DEFAULT_SPAWN_X;
  const diverX = opts.diverX ?? DEFAULT_DIVER_X;

  const computeNominalSpeed = (plateIdx: number): number => {
    if (opts.archetype === 'piranha') {
      return Math.max(78, opts.baseLevelSpeed * def.baseSpeedMultiplier);
    }
    if (opts.archetype === 'barracuda') {
      const vw = scene.scale?.width || 800;
      return opts.baseLevelSpeed * computeBarracudaSpeed(spawnX, vw).speedMultiplier;
    }
    if (opts.archetype === 'tiger_shark') {
      return (
        opts.baseLevelSpeed *
        def.baseSpeedMultiplier *
        computeTigerEnrageMultiplier(plateIdx)
      );
    }
    return opts.baseLevelSpeed * def.baseSpeedMultiplier;
  };

  const initialSpeed = computeNominalSpeed(0);
  const bobAmpPx =
    opts.archetype === 'piranha'
      ? 2.0
      : opts.archetype === 'electric_jellyfish'
        ? 1.5
        : opts.archetype === 'barracuda'
          ? 1.8
          : 3.0;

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
        ? 3.3
        : opts.archetype === 'barracuda'
          ? 2.0
          : 1.25,
    maxSwimHz:
      opts.archetype === 'piranha'
        ? 4.6
        : opts.archetype === 'barracuda'
          ? 4.5
          : 3.8,
  });

  const pillOffset = -Math.round(rig.logicalHeight / 2) - WORD_PILL_FIN_CLEARANCE_PX;
  const pill = new WordPill(scene, queue[0], {
    fontSizePx: WORD_PILL_DEFAULT_FONT_PX,
    yOffset: pillOffset,
    armorTotal: queue.length,
  });

  const getBounds = (viewportH = scene.scale?.height || 600): PlayableYBounds =>
    computePlayableYBounds({
      viewportH,
      bodyHeightPx: rig.logicalHeight,
      pillOffsetY: pillOffset,
      pillHeightPx: pill.getPillHeight(),
      armorPlateCount: queue.length,
      bobAmpPx,
      spineFlexPx: Math.min(8, def.swimAmpPx),
    });

  const waveAmpConfig = def.laneWeave
    ? def.laneWeave.ampPx
    : opts.archetype === 'piranha'
      ? PIRANHA_WEAVE_AMP_PX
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

  // Optional Anglerfish articulated glowing cyan-lime lantern lure (`ADD` halo)
  // Appended AFTER `[rig.view, pill.container]` so `visual.list[0..1]` stays invariant.
  let lureHalo: Phaser.GameObjects.Image | Phaser.GameObjects.Arc | undefined;
  let lureCore: Phaser.GameObjects.Arc | undefined;
  const lureBaseX = -Math.round(def.width * 0.42);
  const lureBaseY = -Math.round(def.height * 0.28);

  if (opts.archetype === 'anglerfish') {
    if (
      scene.textures?.exists?.(CREATURES_ATLAS_KEY) &&
      typeof scene.add?.image === 'function'
    ) {
      const star = scene.add.image(lureBaseX, lureBaseY, CREATURES_ATLAS_KEY, 'spark_star');
      star.setScale?.((1 / ATLAS_DPR) * 1.9);
      star.setTint?.(0x9eff6b);
      if (Phaser.BlendModes?.ADD !== undefined) {
        star.setBlendMode?.(Phaser.BlendModes.ADD);
      }
      lureHalo = star;
    } else if (typeof scene.add?.circle === 'function') {
      const halo = scene.add.circle(lureBaseX, lureBaseY, 15, 0x7ef9ff, 0.55);
      if (Phaser.BlendModes?.ADD !== undefined) {
        halo.setBlendMode?.(Phaser.BlendModes.ADD);
      }
      lureHalo = halo;
    }

    if (typeof scene.add?.circle === 'function') {
      const core = scene.add.circle(lureBaseX, lureBaseY, 5.5, 0xd9f99d, 0.96);
      core.setStrokeStyle?.(1.8, 0x7ef9ff, 0.95);
      if (Phaser.BlendModes?.ADD !== undefined) {
        core.setBlendMode?.(Phaser.BlendModes.ADD);
      }
      lureCore = core;
    }
  }

  const children: Phaser.GameObjects.GameObject[] = [rig.view, pill.container];
  if (lureHalo) children.push(lureHalo);
  if (lureCore) children.push(lureCore);

  const container = scene.add.container(spawnX, initialY, children);
  container.setDepth?.(opts.archetype === 'piranha' ? 11 : 10);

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
  let shockSlowMult = 0.45;
  let bubbleWakeAcc = 0;
  let bodyAlpha = 1.0;
  let lureAlpha = 1.0;
  let sprintingState = opts.archetype === 'barracuda';

  const destroyLureObjects = (): void => {
    lureHalo?.destroy?.();
    lureHalo = undefined;
    lureCore?.destroy?.();
    lureCore = undefined;
  };

  const syncAnglerCloak = (highlightedLen: number): void => {
    if (opts.archetype !== 'anglerfish') return;
    const state = computeAnglerCloakState({
      elapsedSec,
      highlightedLength: highlightedLen,
      x: container.x,
      diverX,
    });
    bodyAlpha = state.bodyAlpha;
    lureAlpha = state.lureAlpha;
    rig.view.setAlpha?.(bodyAlpha);
    pill.setCloakAlpha(bodyAlpha);

    const swayY = lureBaseY + (rig.view.y ?? 0) + Math.sin(elapsedSec * 4.2 + phaseSeed) * 2.4;
    const swayX = lureBaseX + Math.cos(elapsedSec * 3.1 + phaseSeed) * 1.4;
    if (lureHalo) {
      lureHalo.x = swayX;
      lureHalo.y = swayY;
      lureHalo.setAlpha?.(lureAlpha * 0.78);
    }
    if (lureCore) {
      lureCore.x = swayX;
      lureCore.y = swayY;
      lureCore.setAlpha?.(lureAlpha);
    }
  };

  syncAnglerCloak(0);

  const enemy: Enemy = {
    id: opts.id,
    archetype: opts.archetype,
    type: def.scoringType,
    word: queue[0],
    wordsQueue: queue,
    plateIndex: 0,
    schoolId: opts.schoolId,
    x: spawnX,
    speed: initialSpeed,
    visual: container,
    highlightedLength: 0,
    wigglePeriodMs,
    rig,
    pill,

    remainingWords(): string[] {
      return [enemy.word, ...queue.slice(plateIndex + 1)];
    },

    onPlateCompleted(viewportW: number): PlateCompletionResult {
      if (plateIndex + 1 < queue.length) {
        plateIndex++;
        enemy.plateIndex = plateIndex;
        enemy.word = queue[plateIndex];
        enemy.highlightedLength = 0;

        pill.setWord(enemy.word);
        pill.setArmorPips(queue.length, plateIndex);

        const prevX = container.x;
        const clampedX = clampPlateKnockbackX(
          prevX,
          def.plateKnockbackPx,
          viewportW,
          pill.getPillWidth(),
        );
        const appliedPx = Math.max(0, clampedX - prevX);
        container.x = clampedX;
        enemy.x = clampedX;

        const bounds = getBounds();
        anchorY = clampAnchorForBounds(anchorY, bounds);
        container.y = clampPlayableY(container.y, bounds);
        lastContainerY = container.y;

        staggerRemainingSec = def.plateStaggerMs / 1000;
        rig.triggerHitFlash(0.14);
        emitAtlasSparks(scene, clampedX, container.y, 10, 0x5ffbf1);

        enemy.speed = computeNominalSpeed(plateIndex);

        return {
          destroyed: false,
          newWord: enemy.word,
          knockbackAppliedPx: appliedPx,
          zapperGainPct: def.plateZapperGain,
          scoreMultiplier: 1.0,
        };
      }

      return {
        destroyed: true,
        newWord: enemy.word,
        knockbackAppliedPx: 0,
        zapperGainPct: def.killZapperOverride ?? enemy.word.length * 2,
        scoreMultiplier: def.finalKillScoreMultiplier,
      };
    },

    exitedTopNonLethally(): boolean {
      return false;
    },

    clampToViewport(viewportW: number, viewportH: number): void {
      const safeW =
        Number.isFinite(viewportW) && viewportW > 0 ? Math.max(320, viewportW) : 800;
      const bounds = getBounds(viewportH);
      if (Math.abs(container.y - lastContainerY) > 0.01) {
        anchorY = container.y;
      }
      anchorY = clampAnchorForBounds(anchorY, bounds);
      container.y = clampPlayableY(container.y, bounds);
      lastContainerY = container.y;
      if (enemy.highlightedLength > 0) {
        const rightMargin = computeRightPillMarginPx(pill.getPillWidth());
        container.x = Math.min(container.x, Math.max(diverX + 120, safeW - rightMargin));
      } else if (container.x > safeW + 96) {
        container.x = safeW + 68;
      }
      enemy.x = container.x;
    },

    getPlayableYBounds(): PlayableYBounds {
      return getBounds();
    },

    getVerticalVelocity(): number {
      return lastVerticalVel;
    },

    applyShockSlow(durationSec = 0.5, mult = 0.45): void {
      shockSlowRemainingSec = Math.max(shockSlowRemainingSec, durationSec);
      shockSlowMult = mult;
      rig.triggerHitFlash(0.12);
    },

    isShockSlowed(): boolean {
      return shockSlowRemainingSec > 0;
    },

    getBodyAlpha(): number {
      return bodyAlpha;
    },

    getLureAlpha(): number {
      return lureAlpha;
    },

    isSprinting(): boolean {
      return sprintingState;
    },

    tick(rawDtSec: number): void {
      if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) return;
      const dtSec = Math.min(rawDtSec, 0.05);

      elapsedSec += dtSec;

      const viewportW = scene.scale?.width || 800;
      const viewportH = scene.scale?.height || 600;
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

      let effectiveSpeed = computeNominalSpeed(plateIndex) * shockFactor * staggerFactor;
      let nextY = clampPlayableY(container.y, bounds);
      let effectiveVy = 0;

      if (def.pulseDrift) {
        const pulsePhase =
          phaseSeed + elapsedSec * Math.PI * 2 * def.pulseDrift.pulseHz;
        const pulse = computeJellyfishPulse(pulsePhase, def.pulseDrift);
        effectiveSpeed = opts.baseLevelSpeed * pulse.horizontalMultiplier * shockFactor;
        const jetSpeed =
          Math.max(26, opts.baseLevelSpeed * pulse.upwardSpeedFactor) * shockFactor;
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
        effectiveSpeed = opts.baseLevelSpeed * lunge.speedMultiplier * shockFactor * staggerFactor;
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
          waveAmpPx: PIRANHA_WEAVE_AMP_PX,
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

      enemy.speed = effectiveSpeed;
      lastVerticalVel = effectiveVy;

      const prevX = container.x;
      const { dx } = rig.tick(dtSec, effectiveSpeed, effectiveVy);

      if (dx > 0) {
        const rightMargin = computeRightPillMarginPx(pill.getPillWidth());
        const maxRightX = Math.max(prevX, viewportW - rightMargin);
        container.x = Math.min(prevX + dx, maxRightX);
      } else {
        container.x = prevX + dx;
      }

      container.y = nextY;
      lastContainerY = nextY;
      enemy.x = container.x;
      pill.tick(dtSec);
      syncAnglerCloak(enemy.highlightedLength);
    },

    setProgress(typedLength: number, role: WordPillRole = 'primary'): void {
      enemy.highlightedLength = typedLength;
      pill.setProgress(typedLength, role);
      enemy.x = container.x;
      syncAnglerCloak(typedLength);
    },

    clearHighlight(): void {
      enemy.highlightedLength = 0;
      pill.clearHighlight();
      enemy.x = container.x;
      syncAnglerCloak(0);
    },

    flashTypo(): void {
      pill.flashTypo();
    },

    stopMotion(): void {
      rig.stopMotion();
      rig.view.setAlpha?.(1);
      pill.container.setVisible?.(false);
      lureHalo?.setVisible?.(false);
      lureCore?.setVisible?.(false);
    },

    destroy(): void {
      destroyLureObjects();
      rig.destroy();
      pill.destroy();
      scene.tweens?.killTweensOf?.(container);
      container.destroy?.(true);
    },
  };

  return enemy;
}
