/**
 * zapFx — the signature "electrocution" death effect played when a creature's
 * word is completed. Classic Typer Shark's most satisfying beat: the creature
 * is jolted, sparks fly, and it dissolves. This owns the container's teardown
 * for the FX path (do NOT also call enemy.destroy() when using this).
 */
import Phaser from 'phaser';
import type { Enemy } from './Enemy';
import { SPARK_KEY } from '../sprites/textures';

/**
 * Emit a one-shot electric spark burst + expanding ring at (x, y).
 * Reused by the enemy death effect and the boss-hit effect.
 */
export function sparkBurst(
  scene: Phaser.Scene,
  x: number,
  y: number,
  count = 14,
): void {
  const ring = scene.add.circle(x, y, 8, undefined, 0);
  ring.setStrokeStyle(3, 0x8fe3ff, 0.9);
  scene.tweens.add({
    targets: ring,
    scale: 4,
    alpha: 0,
    duration: 260,
    ease: 'Cubic.easeOut',
    onComplete: () => ring.destroy(),
  });

  if (scene.textures.exists(SPARK_KEY)) {
    const emitter = scene.add.particles(x, y, SPARK_KEY, {
      speed: { min: 60, max: 180 },
      angle: { min: 0, max: 360 },
      scale: { start: 1.1, end: 0 },
      lifespan: { min: 180, max: 360 },
      quantity: count,
      blendMode: 'ADD',
      emitting: false,
    });
    emitter.explode(count, x, y);
    scene.time.delayedCall(400, () => emitter.destroy());
  }
}

/**
 * Play an electrocution + dissolve on the enemy's container, then destroy it.
 * @param scene the active scene
 * @param enemy the enemy being killed (its container is consumed)
 * @param onDone optional callback fired after teardown
 */
export function playZapDeath(
  scene: Phaser.Scene,
  enemy: Enemy,
  onDone?: () => void,
): void {
  enemy.stopMotion();
  const c = enemy.visual;
  sparkBurst(scene, c.x, c.y, 14);

  // Jolt (angle flicker) then dissolve (scale + fade + spin out).
  scene.tweens.add({
    targets: c,
    angle: { from: -22, to: 22 },
    duration: 45,
    yoyo: true,
    repeat: 2,
  });
  scene.tweens.add({
    targets: c,
    scale: 0,
    alpha: 0,
    angle: '+=40',
    delay: 90,
    duration: 220,
    ease: 'Back.easeIn',
    onComplete: () => {
      c.destroy(true);
      onDone?.();
    },
  });
}
