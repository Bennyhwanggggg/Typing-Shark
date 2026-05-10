/**
 * Diver — factory that builds a Container with the procedural diver sprite
 * and an idle vertical bob tween.
 */
import Phaser from 'phaser';
import { SPRITE_KEYS } from '../sprites/svg';

export interface DiverEntity {
  container: Phaser.GameObjects.Container;
  destroy(): void;
}

export function createDiver(
  scene: Phaser.Scene,
  x: number,
  y: number,
): DiverEntity {
  const image = scene.add.image(0, 0, SPRITE_KEYS.diver);

  const container = scene.add.container(x, y, [image]);

  const bob = scene.tweens.add({
    targets: container,
    y: { from: y - 4, to: y + 4 },
    duration: 1200,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  return {
    container,
    destroy() {
      bob.stop();
      scene.tweens.killTweensOf(container);
      scene.tweens.killTweensOf(image);
      container.destroy(true);
    },
  };
}
