/**
 * Shark — factory that builds a continuous 60–120+ FPS spine-rigged creature
 * (`CreatureRig`) paired with a stationary, fixed-left-anchor `WordPill`.
 *
 * Eliminates the legacy 8-frame stop-motion flipbook, opposing container/pill
 * bob tweens, and per-keystroke text re-centering jitter.
 */
import Phaser from 'phaser';
import type { Enemy } from './Enemy';
import { pickEnemyVisualKind } from '../sprites/variants';
import {
  CreatureRig,
  WORD_PILL_DEFAULT_FONT_PX,
  WORD_PILL_FIN_CLEARANCE_PX,
  WordPill,
  computeSwimOmega,
  type WordPillRole,
} from '../rendering/CreatureRig';

const DEFAULT_SPAWN_X = 820;

export function createShark(
  scene: Phaser.Scene,
  id: number,
  word: string,
  y: number,
  speed: number,
  spawnX: number = DEFAULT_SPAWN_X,
  spriteKeyOverride?: string,
): Enemy {
  const speciesKey = spriteKeyOverride ?? pickEnemyVisualKind(id, 'shark');
  const rig = new CreatureRig(scene, {
    id,
    speciesKey,
    speed,
  });

  const pillOffset = -Math.round(rig.logicalHeight / 2) - WORD_PILL_FIN_CLEARANCE_PX;
  const pill = new WordPill(scene, word, {
    fontSizePx: WORD_PILL_DEFAULT_FONT_PX,
    yOffset: pillOffset,
  });

  const laneY = Math.round(y);
  const container = scene.add.container(spawnX, laneY, [rig.view, pill.container]);
  container.setDepth?.(10);

  const omega = computeSwimOmega(speed);
  const wigglePeriodMs = Math.round(((Math.PI * 2) / omega) * 1000);

  const enemy: Enemy = {
    id,
    word,
    x: spawnX,
    type: 'shark',
    spriteKey: speciesKey,
    speed,
    visual: container,
    highlightedLength: 0,
    wigglePeriodMs,
    rig,
    pill,

    tick(dtSec: number) {
      const { dx, dy } = rig.tick(dtSec, enemy.speed);
      container.x += dx;
      container.y += dy;
      enemy.x = container.x;
      pill.tick(dtSec);
    },
    setProgress(typedLength: number, role: WordPillRole = 'primary') {
      enemy.highlightedLength = typedLength;
      pill.setProgress(typedLength, role);
      enemy.x = container.x;
    },
    clearHighlight() {
      enemy.highlightedLength = 0;
      pill.clearHighlight();
      enemy.x = container.x;
    },
    flashTypo() {
      pill.flashTypo();
    },
    stopMotion() {
      rig.stopMotion();
      pill.container.setVisible?.(false);
    },
    destroy() {
      rig.destroy();
      pill.destroy();
      scene.tweens?.killTweensOf?.(container);
      container.destroy?.(true);
    },
  };

  return enemy;
}
