/**
 * Shark — factory that builds a Phaser Container with an animated swim sprite
 * (frame-by-frame body wave, not a rotating image), a floating word pill, and a
 * gentle vertical float. The swim animation frame-rate scales with speed so
 * faster creatures beat their tails faster.
 */
import Phaser from 'phaser';
import type { Enemy } from './Enemy';
import { pickEnemyVisualKind } from '../sprites/variants';
import { SPRITE_SIZES, KEY_TO_SIZE, frameKey, animKey } from '../sprites/svg';

const PILL_FONT = { fontSize: '20px', fontFamily: 'monospace', fontStyle: 'bold' } as const;
const BOB_DURATION = 900;
const BOB_DELTA = 4;
const REF_SPEED = 60; // px/s — speed at which swim plays at the base frame-rate
const DEFAULT_SPAWN_X = 820;

/** Map a swim speed to an animation frame-rate (faster fish flap faster). */
function swimFrameRate(speed: number): number {
  return Math.max(6, Math.min(22, Math.round(8 * (speed / REF_SPEED)) + 4));
}

export function createShark(
  scene: Phaser.Scene,
  id: number,
  word: string,
  y: number,
  speed: number,
  spawnX: number = DEFAULT_SPAWN_X,
  spriteKeyOverride?: string,
): Enemy {
  const key = spriteKeyOverride ?? pickEnemyVisualKind(id, 'shark');
  const sizeKey: keyof typeof SPRITE_SIZES = KEY_TO_SIZE[key] ?? 'greatWhite';
  const size = SPRITE_SIZES[sizeKey];

  // ── Animated swim sprite ────────────────────────────────────────────────────
  const sprite = scene.add.sprite(0, 0, frameKey(key, 0));
  sprite.setOrigin(0.5, 0.5);
  // Frames are drawn head-right; creatures swim right→left, so flip so the head
  // leads the direction of travel.
  sprite.setFlipX(true);
  const frameRate = swimFrameRate(speed);
  const ak = animKey(key);
  if (scene.anims?.exists(ak)) {
    sprite.play({ key: ak, repeat: -1, frameRate });
    // Stagger start frame so a shoal doesn't beat in unison.
    sprite.anims.setProgress((Math.abs(id) % 8) / 8);
  }

  // ── Word pill container (above the sprite) ────────────────────────────────
  const pillY = -(size.h / 2) - 18;
  const typedText = scene.add.text(0, 0, '', { ...PILL_FONT, color: '#7EE08F' }).setOrigin(0, 0.5);
  const remainText = scene.add.text(0, 0, word, { ...PILL_FONT, color: '#ffffff' }).setOrigin(0, 0.5);
  const pillBg = scene.add.rectangle(0, 0, word.length * 8 + 16, 20, 0x111111, 0.75);
  pillBg.setStrokeStyle(1, 0x444444);
  const wordContainer = scene.add.container(0, pillY, [pillBg, typedText, remainText]);

  const container = scene.add.container(spawnX, y, [sprite, wordContainer]);

  function layoutPill(typed: string, remain: string): void {
    typedText.setText(typed);
    typedText.setVisible(typed.length > 0);
    remainText.setText(remain);
    remainText.setVisible(remain.length > 0);
    const typedW = typed.length > 0 ? typedText.width : 0;
    const remainW = remain.length > 0 ? remainText.width : 0;
    const totalW = typedW + remainW;
    const left = -totalW / 2;
    typedText.setX(left);
    remainText.setX(left + typedW);
    pillBg.setSize(Math.max(totalW + 16, 20), 20);
    pillBg.setStrokeStyle(typed.length > 0 ? 1.5 : 1, typed.length > 0 ? 0x7ee08f : 0x444444);
  }
  layoutPill('', word);

  // ── Gentle vertical float (the swim itself is the frame animation) ─────────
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

  const enemy: Enemy = {
    id,
    word,
    x: spawnX,
    type: 'shark',
    speed,
    visual: container,
    highlightedLength: 0,
    wigglePeriodMs: Math.round((1000 / frameRate) * 8),

    setProgress(typedLength: number) {
      enemy.highlightedLength = typedLength;
      layoutPill(word.slice(0, typedLength), word.slice(typedLength));
      enemy.x = container.x;
    },
    clearHighlight() {
      enemy.highlightedLength = 0;
      layoutPill('', word);
      enemy.x = container.x;
    },
    stopMotion() {
      bob.stop();
      pillCounterBob.stop();
      sprite.anims?.stop();
    },
    destroy() {
      enemy.stopMotion();
      scene.tweens.killTweensOf(container);
      scene.tweens.killTweensOf(wordContainer);
      container.destroy(true);
    },
  };

  return enemy;
}
