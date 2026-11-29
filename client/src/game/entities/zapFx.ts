/**
 * zapFx — compatibility facade delegating electrocution death strobes and
 * spark bursts to `CombatFx` (6-segment lightning + 3-tick X-ray skeleton strobe).
 */
import Phaser from 'phaser';
import type { Enemy } from './Enemy';
import {
  emitAtlasSparks,
  playLightningZapDeath,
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
): void {
  playLightningZapDeath(scene, enemy, diverOrigin, onDone);
}
