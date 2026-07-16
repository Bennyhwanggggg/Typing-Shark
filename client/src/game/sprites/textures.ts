/**
 * Procedural Phaser textures generated at load time (no SVG / no network).
 * Kept separate from svg.ts because this module imports Phaser, whereas svg.ts
 * is pure and unit-tested without a Phaser mock.
 */
import Phaser from 'phaser';

export const BUBBLE_KEY = 'fx_bubble';

/** A small soft-edged bubble used by the rising-bubble ambient emitter. */
export function makeBubbleTexture(scene: Phaser.Scene, key: string = BUBBLE_KEY): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0xbfefff, 0.35);
  g.fillCircle(8, 8, 6);
  g.lineStyle(1, 0xffffff, 0.7);
  g.strokeCircle(8, 8, 6);
  g.fillStyle(0xffffff, 0.9);
  g.fillCircle(6, 6, 1.8);
  g.generateTexture(key, 16, 16);
  g.destroy();
}

export const SPARK_KEY = 'fx_spark';

/** A small bright spark/particle used by the electrocution death effect. */
export function makeSparkTexture(scene: Phaser.Scene, key: string = SPARK_KEY): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(4, 4, 2.5);
  g.fillStyle(0xfff27a, 0.9);
  g.fillCircle(4, 4, 4);
  g.generateTexture(key, 8, 8);
  g.destroy();
}
