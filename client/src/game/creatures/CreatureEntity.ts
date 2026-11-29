/**
 * CreatureEntity — unified Phaser + CreatureRig + WordPill entity driving all
 * 8 mechanical & visual sea creature archetypes across Depth Zones 1–6:
 *
 * 1. `reef_shark` (L1+): 1.00x baseline pelagic cruiser, black-tipped fins.
 * 2. `piranha` (L2+): 1.45x speed, 3.8 Hz buzz, spawns in 3–5 V-echelon schools.
 * 3. `electric_jellyfish` (L4+): 0.45x–1.30x pulsatile upward-diagonal jet drift,
 *    non-lethal top exit (`y < -40`), +12% Zapper battery + 0.5s nearby shock-slow.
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
  const queue = opts.wordsQueue.length > 0 ? [...opts.wordsQueue] : ['shark'];
  const spawnX = opts.spawnX ?? DEFAULT_SPAWN_X;
  const diverX = opts.diverX ?? DEFAULT_DIVER_X;
  const spawnAnchorY = Math.round(opts.y);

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

  const rig = new CreatureRig(scene, {
    id: opts.id,
    speciesKey: opts.archetype,
    speed: initialSpeed,
    bobAmp:
      opts.archetype === 'piranha'
        ? 2.0
        : opts.archetype === 'electric_jellyfish'
          ? 1.5
          : opts.archetype === 'barracuda'
            ? 1.8
            : 3.0,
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

  const container = scene.add.container(spawnX, spawnAnchorY, children);
  container.setDepth?.(opts.archetype === 'piranha' ? 11 : 10);

  const omega = computeSwimOmega(initialSpeed);
  const wigglePeriodMs = Math.round(((Math.PI * 2) / omega) * 1000);

  const phaseSeed = (Math.abs(opts.id) * 1.61803398875) % (Math.PI * 2);
  let elapsedSec = 0;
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
      return queue.slice(plateIndex);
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
      if (!def.pulseDrift) return false;
      return container.y < def.pulseDrift.topExitY;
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
      const dtSec = Math.min(Math.max(rawDtSec, 0), 0.05);
      if (dtSec <= 0) return;

      elapsedSec += dtSec;

      const viewportW = scene.scale?.width || 800;
      const viewportH = scene.scale?.height || 600;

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
      let verticalVel = 0;

      if (def.pulseDrift) {
        const pulsePhase =
          phaseSeed + elapsedSec * Math.PI * 2 * def.pulseDrift.pulseHz;
        const pulse = computeJellyfishPulse(pulsePhase, def.pulseDrift);
        effectiveSpeed = opts.baseLevelSpeed * pulse.horizontalMultiplier * shockFactor;
        verticalVel = -Math.max(26, opts.baseLevelSpeed * pulse.upwardSpeedFactor) * shockFactor;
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
              container.y,
              2,
              false,
            );
          }
        }
      } else if (def.laneWeave) {
        const weaveOmega = Math.PI * 2 * def.laneWeave.hz;
        verticalVel =
          def.laneWeave.ampPx *
          weaveOmega *
          Math.cos(phaseSeed + weaveOmega * elapsedSec) *
          shockFactor;
      } else if (opts.archetype === 'piranha') {
        verticalVel = Math.cos(phaseSeed + elapsedSec * 5.2) * 12 * shockFactor;
      }

      enemy.speed = effectiveSpeed;

      const prevX = container.x;
      const { dx, dy } = rig.tick(dtSec, effectiveSpeed, verticalVel);

      if (dx > 0) {
        const rightMargin = computeRightPillMarginPx(pill.getPillWidth());
        const maxRightX = Math.max(prevX, viewportW - rightMargin);
        container.x = Math.min(prevX + dx, maxRightX);
      } else {
        container.x = prevX + dx;
      }

      const topClampY = Math.max(158, Math.round(rig.logicalHeight / 2) + 92);
      const bottomClampY = Math.max(topClampY + 40, viewportH - 76);

      if (def.laneWeave) {
        const weavePhase = phaseSeed + Math.PI * 2 * def.laneWeave.hz * elapsedSec;
        const rawWeaveY = spawnAnchorY + def.laneWeave.ampPx * Math.sin(weavePhase);
        container.y = Math.max(topClampY, Math.min(bottomClampY, rawWeaveY));
      } else if (def.pulseDrift) {
        // Unclamped upward drift so Electric Jellyfish can exit cleanly past y < -40
        container.y += dy;
      } else {
        container.y = Math.max(topClampY, Math.min(bottomClampY, container.y + dy));
      }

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
