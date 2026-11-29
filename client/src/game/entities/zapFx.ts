/**
 * zapFx — compatibility facade delegating electrocution death animations and
 * spark bursts to `CombatFx` (jagged lightning + X-ray skeleton vibrate-shrink-vanish).
 */
import Phaser from 'phaser';
import type { Enemy } from './Enemy';
import {
  emitAtlasSparks,
  playLightningZapDeath,
  type CombatFxHandle,
  type Point2D,
} from '../rendering/CombatFx';

export function sparkBurst(
  scene: Phaser.Scene,
  x: number,
  y: number,
  count = 14,
): void {
  emitAtlasSparks(scene, x, y, count);
}

export function playZapDeath(
  scene: Phaser.Scene,
  enemy: Enemy,
  onDone?: () => void,
  diverOrigin?: Point2D,
): CombatFxHandle {
  return playLightningZapDeath(scene, enemy, diverOrigin, onDone);
}
