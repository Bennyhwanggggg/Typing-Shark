/**
 * Piranha — factory for a single-letter enemy with procedural SVG sprite,
 * word pill, and three animation tweens (same contract as Shark).
 */
import Phaser from 'phaser';
import type { Enemy } from './Enemy';
import { pickEnemyVisualKind } from '../sprites/variants';
import { SPRITE_SIZES } from '../sprites/svg';

const PILL_FONT = { fontSize: '18px', fontFamily: 'monospace', fontStyle: 'bold' } as const;
const BOB_DURATION = 600;
const BOB_DELTA = 3;
// Piranhas are small + zippy; bigger angle, very fast flap.
const WIGGLE_ANGLE = 18;
const WIGGLE_DURATION_AT_REF_SPEED = 140; // ms half-period at ~100 px/s
const REF_SPEED = 100;
const THRUST_SCALE_DELTA = 0.08;
const DEFAULT_SPAWN_X = 820;

export function createPiranha(
  scene: Phaser.Scene,
  id: number,
  letter: string,
  y: number,
  speed: number,
  spawnX: number = DEFAULT_SPAWN_X,
): Enemy {
  const key = pickEnemyVisualKind(id, 'piranha');
  const size = SPRITE_SIZES.piranha;

  // ── Sprite image ──────────────────────────────────────────────────────────
  const image = scene.add.image(0, 0, key);
  // Tail-pivoted wiggle (see Shark.ts for rationale).
  image.setOrigin(1, 0.5);
  image.setX(size.w / 2);
  // Sprites are drawn facing right; creatures swim right→left, so flip
  // horizontally so the head leads and the tail trails the swim direction.
  image.setFlipX(true);

  // ── Word pill container ───────────────────────────────────────────────────
  const pillY = -(size.h / 2) - 14;

  const typedText = scene.add
    .text(0, 0, '', { ...PILL_FONT, color: '#7EE08F' })
    .setOrigin(0.5, 0.5);
  const remainText = scene.add
    .text(0, 0, letter, { ...PILL_FONT, color: '#ffffff' })
    .setOrigin(0.5, 0.5);

  const pillBg = scene.add.rectangle(0, 0, 24, 18, 0x111111, 0.75);
  pillBg.setStrokeStyle(1, 0x444444);

  const wordContainer = scene.add.container(0, pillY, [pillBg, typedText, remainText]);

  // ── Outer container ───────────────────────────────────────────────────────
  const container = scene.add.container(spawnX, y, [image, wordContainer]);

  // ── Tweens ────────────────────────────────────────────────────────────────
  const wiggleDuration = Math.max(
    80,
    Math.round(WIGGLE_DURATION_AT_REF_SPEED * (REF_SPEED / Math.max(speed, 10))),
  );
  const wiggle = scene.tweens.add({
    targets: image,
    angle: { from: -WIGGLE_ANGLE, to: WIGGLE_ANGLE },
    duration: wiggleDuration,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  const thrust = scene.tweens.add({
    targets: image,
    scaleX: { from: 1 - THRUST_SCALE_DELTA, to: 1 + THRUST_SCALE_DELTA },
    duration: wiggleDuration,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  const bob = scene.tweens.add({
    targets: container,
    y: { from: y - BOB_DELTA, to: y + BOB_DELTA },
    duration: BOB_DURATION,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  const pillCounterBob = scene.tweens.add({
    targets: wordContainer,
    y: { from: pillY + BOB_DELTA, to: pillY - BOB_DELTA },
    duration: BOB_DURATION,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  // Spine-flex: small vertical scale, same period as wiggle but 90° out of phase
  // (delay = wigglePeriod / 4) so the body 'flexes' between tail flaps.
  const flex = scene.tweens.add({
    targets: image,
    scaleY: { from: 1 - 0.02, to: 1 + 0.02 },
    duration: wiggleDuration,
    delay: wiggleDuration / 4,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  // Slow secondary y-bob for an organic float on top of the main bob.
  const slowBob = scene.tweens.add({
    targets: container,
    y: { from: y - 1, to: y + 1 },
    duration: 1100,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  // ── Enemy object ──────────────────────────────────────────────────────────
  const enemy: Enemy = {
    id,
    word: letter,
    x: spawnX,
    type: 'piranha',
    speed,
    visual: container,
    wigglePeriodMs: wiggleDuration,

    setProgress(typedLength: number) {
      typedText.setText(letter.slice(0, typedLength));
      remainText.setText(letter.slice(typedLength));
      enemy.x = container.x;
    },

    clearHighlight() {
      typedText.setText('');
      remainText.setText(letter);
      enemy.x = container.x;
    },

    stopMotion() {
      wiggle.stop();
      thrust.stop();
      bob.stop();
      pillCounterBob.stop();
      flex.stop();
      slowBob.stop();
    },

    destroy() {
      enemy.stopMotion();
      scene.tweens.killTweensOf(container);
      scene.tweens.killTweensOf(image);
      scene.tweens.killTweensOf(wordContainer);
      container.destroy(true);
    },
  };

  return enemy;
}
