/**
 * Piranha — fast single-letter predator driven by `CreatureRig` (continuous
 * high-cadence tail wave + 2*swimPhase surge) and a stationary `WordPill`.
 */
import Phaser from 'phaser';
import type { Enemy } from './Enemy';
import { SPRITE_KEYS } from '../sprites/svg';
import {
  clampPlayableY,
  computePlayableYBounds,
  sanitizeTypeableWord,
  type PlayableYBounds,
} from '../creatures/verticalBounds';
import {
  CreatureRig,
  WORD_PILL_DEFAULT_FONT_PX,
  WORD_PILL_FIN_CLEARANCE_PX,
  WordPill,
  computeSwimOmega,
  type WordPillRole,
} from '../rendering/CreatureRig';

const DEFAULT_SPAWN_X = 820;

export function createPiranha(
  scene: Phaser.Scene,
  id: number,
  letter: string,
  y: number,
  speed: number,
  spawnX: number = DEFAULT_SPAWN_X,
): Enemy {
  const safeLetter = sanitizeTypeableWord(letter, 'a').slice(0, 1);
  const rig = new CreatureRig(scene, {
    id,
    speciesKey: SPRITE_KEYS.piranha,
    speed,
    bobAmp: 2.2,
    bobHz: 0.85,
    minSwimHz: 2.6,
    maxSwimHz: 5.0,
  });

  const pillOffset = -Math.round(rig.logicalHeight / 2) - WORD_PILL_FIN_CLEARANCE_PX;
  const pill = new WordPill(scene, safeLetter, {
    fontSizePx: WORD_PILL_DEFAULT_FONT_PX,
    yOffset: pillOffset,
  });

  const getBounds = (viewportH = scene.scale?.height || 600): PlayableYBounds =>
    computePlayableYBounds({
      viewportH,
      bodyHeightPx: rig.logicalHeight,
      pillOffsetY: pillOffset,
      pillHeightPx: pill.getPillHeight(),
      bobAmpPx: 2.2,
    });

  let anchorY = clampPlayableY(Math.round(y), getBounds());
  const container = scene.add.container(spawnX, anchorY, [rig.view, pill.container]);
  container.setDepth?.(11);

  const omega = computeSwimOmega(speed, 2.6, 5.0);
  const wigglePeriodMs = Math.round(((Math.PI * 2) / omega) * 1000);
  let lastVy = 0;
  let lastContainerY = anchorY;

  const enemy: Enemy = {
    id,
    word: safeLetter,
    x: spawnX,
    type: 'piranha',
    spriteKey: SPRITE_KEYS.piranha,
    speed,
    visual: container,
    highlightedLength: 0,
    wigglePeriodMs,
    rig,
    pill,

    clampToViewport(_viewportW: number, viewportH: number) {
      const bounds = getBounds(viewportH);
      if (Math.abs(container.y - lastContainerY) > 0.01) {
        anchorY = container.y;
      }
      anchorY = clampPlayableY(anchorY, bounds);
      container.y = clampPlayableY(container.y, bounds);
      lastContainerY = container.y;
      enemy.x = container.x;
    },
    getPlayableYBounds() {
      return getBounds();
    },
    getVerticalVelocity() {
      return lastVy;
    },
    tick(dtSec: number) {
      const bounds = getBounds();
      if (Math.abs(container.y - lastContainerY) > 0.01) {
        anchorY = container.y;
      }
      anchorY = clampPlayableY(anchorY, bounds);
      const nextY = clampPlayableY(anchorY, bounds);
      const effectiveVy = dtSec > 0 ? (nextY - container.y) / dtSec : 0;
      const { dx } = rig.tick(dtSec, enemy.speed, effectiveVy);
      container.x += dx;
      container.y = nextY;
      lastContainerY = nextY;
      lastVy = effectiveVy;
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
