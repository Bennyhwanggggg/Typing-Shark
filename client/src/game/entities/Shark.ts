/**
 * Shark — factory that builds a Phaser Container with a procedural SVG sprite,
 * a floating word pill above the sprite, and three animation tweens.
 */
import Phaser from 'phaser';
import type { Enemy } from './Enemy';
import { pickEnemyVisualKind } from '../sprites/variants';
import { SPRITE_SIZES } from '../sprites/svg';

const PILL_FONT = { fontSize: '20px', fontFamily: 'monospace', fontStyle: 'bold' } as const;
const BOB_DURATION = 700;
const BOB_DELTA = 4;
// Bigger, faster tail flap so the swim is clearly visible at this sprite size.
const WIGGLE_ANGLE = 14;
const WIGGLE_DURATION_AT_REF_SPEED = 220; // ms half-period at ~60 px/s
const REF_SPEED = 60; // px/s — sharks below this flap slower, above flap faster
// Subtle horizontal scale pulse for a "thrust" feel as the body undulates.
const THRUST_SCALE_DELTA = 0.06;
const DEFAULT_SPAWN_X = 820;

/** Map sprite key string → SPRITE_SIZES key */
const KEY_TO_SIZE: Record<string, keyof typeof SPRITE_SIZES> = {
  shark_great_white: 'greatWhite',
  shark_hammerhead: 'hammerhead',
  shark_tiger: 'tiger',
  jellyfish: 'jellyfish',
  piranha: 'piranha',
  diver: 'diver',
};

export function createShark(
  scene: Phaser.Scene,
  id: number,
  word: string,
  y: number,
  speed: number,
  spawnX: number = DEFAULT_SPAWN_X,
  spriteKeyOverride?: string,
  tint?: number,
): Enemy {
  const key = spriteKeyOverride ?? pickEnemyVisualKind(id, 'shark');
  const sizeKey: keyof typeof SPRITE_SIZES = KEY_TO_SIZE[key] ?? 'greatWhite';
  const size = SPRITE_SIZES[sizeKey];

  // ── Sprite image ──────────────────────────────────────────────────────────
  const image = scene.add.image(0, 0, key);
  // Pivot the wiggle around the tail (right edge): origin x=1 means rotation
  // happens at the rear of the sprite, so the head sweeps like a real swim.
  image.setOrigin(1, 0.5);
  image.setX(size.w / 2); // re-centre visually after origin shift
  // Sprites are drawn facing right; creatures swim right→left, so flip
  // horizontally so the head leads and the tail trails the swim direction.
  image.setFlipX(true);
  // Apply optional variant tint (blue/orange/green sharks).
  if (tint !== undefined) {
    image.setTint(tint);
  }

  // ── Word pill container (above the sprite) ────────────────────────────────
  const pillY = -(size.h / 2) - 18;

  const typedText = scene.add
    .text(0, 0, '', { ...PILL_FONT, color: '#7EE08F' })
    .setOrigin(0, 0.5);
  const remainText = scene.add
    .text(0, 0, word, { ...PILL_FONT, color: '#ffffff' })
    .setOrigin(0, 0.5);

  const pillBg = scene.add.rectangle(0, 0, word.length * 8 + 16, 20, 0x111111, 0.75);
  pillBg.setStrokeStyle(1, 0x444444);

  const wordContainer = scene.add.container(0, pillY, [pillBg, typedText, remainText]);

  // ── Outer container ───────────────────────────────────────────────────────
  const container = scene.add.container(spawnX, y, [image, wordContainer]);

  // Helper: lay out text inside pill
  function layoutPill(typed: string, remain: string): void {
    typedText.setText(typed);
    remainText.setText(remain);
    const totalW = typedText.width + remainText.width;
    const left = -totalW / 2;
    typedText.setX(left);
    remainText.setX(left + typedText.width);
    const bgW = Math.max(totalW + 16, 20);
    pillBg.setSize(bgW, 20);
  }

  layoutPill('', word);

  // ── Tweens ────────────────────────────────────────────────────────────────
  // Tail-flap cadence scales with swim speed: faster fish flap faster.
  const wiggleDuration = Math.max(
    120,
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

  // Subtle horizontal "thrust" pulse on the same cadence — body squashes/stretches
  // by ±6% as the tail flicks. Visually reinforces the swim cycle.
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

  // Counter-bob: opposite phase cancels outer bob so the word reads steadily.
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
    scaleY: { from: 1 - 0.025, to: 1 + 0.025 },
    duration: wiggleDuration,
    delay: wiggleDuration / 4,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  // Slow secondary y-bob for an organic float on top of the main bob.
  const slowBob = scene.tweens.add({
    targets: container,
    y: { from: y - 1.5, to: y + 1.5 },
    duration: 1400,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  // ── Enemy object ──────────────────────────────────────────────────────────
  const enemy: Enemy = {
    id,
    word,
    x: spawnX,
    type: 'shark',
    speed,
    visual: container,
    wigglePeriodMs: wiggleDuration,

    setProgress(typedLength: number) {
      layoutPill(word.slice(0, typedLength), word.slice(typedLength));
      enemy.x = container.x;
    },

    clearHighlight() {
      layoutPill('', word);
      enemy.x = container.x;
    },

    destroy() {
      wiggle.stop();
      thrust.stop();
      bob.stop();
      pillCounterBob.stop();
      flex.stop();
      slowBob.stop();
      scene.tweens.killTweensOf(container);
      scene.tweens.killTweensOf(image);
      scene.tweens.killTweensOf(wordContainer);
      container.destroy(true);
    },
  };

  return enemy;
}
