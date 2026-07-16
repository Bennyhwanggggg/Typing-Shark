/**
 * Shared creature texture loading + animation registration, used by both the
 * gameplay PreloadScene and the BossScene so the two stay in sync.
 *
 * Animated creatures load one texture per swim frame (`key_f0..key_fN`);
 * non-animated ones (the diver) load a single texture under their base key.
 */
import Phaser from 'phaser';
import {
  SPRITE_KEYS,
  SPRITE_BUILDERS,
  SWIM_FRAME_COUNT,
  buildFrames,
  isAnimated,
  frameKey,
  animKey,
} from './svg';

/** Queue every creature texture on the scene loader (call from preload()). */
export function loadCreatureTextures(scene: Phaser.Scene): void {
  for (const key of Object.values(SPRITE_KEYS)) {
    if (isAnimated(key)) {
      buildFrames(key).forEach((url, i) => scene.load.image(frameKey(key, i), url));
    } else {
      scene.load.image(key, SPRITE_BUILDERS[key]());
    }
  }
}

/** Register the looping swim/pulse animation for every animated creature
 *  (call from create(), after textures have loaded). Idempotent. */
export function createCreatureAnims(scene: Phaser.Scene): void {
  for (const key of Object.values(SPRITE_KEYS)) {
    if (!isAnimated(key)) continue;
    const ak = animKey(key);
    if (scene.anims.exists(ak)) continue;
    const frames = Array.from({ length: SWIM_FRAME_COUNT }, (_, i) => ({ key: frameKey(key, i) }));
    scene.anims.create({ key: ak, frames, frameRate: 10, repeat: -1 });
  }
}
