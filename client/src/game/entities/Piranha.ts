/**
 * Piranha — single-letter enemy rendered as an animated swim sprite (same
 * contract as Shark), small and quick.
 */
import Phaser from 'phaser';
import type { Enemy } from './Enemy';
import { SPRITE_SIZES, frameKey, animKey, SPRITE_KEYS } from '../sprites/svg';

const PILL_FONT = { fontSize: '18px', fontFamily: 'monospace', fontStyle: 'bold' } as const;
const BOB_DURATION = 700;
const BOB_DELTA = 3;
const DEFAULT_SPAWN_X = 820;

function swimFrameRate(speed: number): number {
  return Math.max(10, Math.min(26, Math.round(speed / 6)));
}

export function createPiranha(
  scene: Phaser.Scene,
  id: number,
  letter: string,
  y: number,
  speed: number,
  spawnX: number = DEFAULT_SPAWN_X,
): Enemy {
  const key = SPRITE_KEYS.piranha;
  const size = SPRITE_SIZES.piranha;

  const sprite = scene.add.sprite(0, 0, frameKey(key, 0));
  sprite.setOrigin(0.5, 0.5);
  sprite.setFlipX(true);
  const frameRate = swimFrameRate(speed);
  const ak = animKey(key);
  if (scene.anims?.exists(ak)) {
    sprite.play({ key: ak, repeat: -1, frameRate });
    sprite.anims.setProgress((Math.abs(id) % 8) / 8);
  }

  const pillY = -(size.h / 2) - 14;
  const typedText = scene.add.text(0, 0, '', { ...PILL_FONT, color: '#7EE08F' }).setOrigin(0.5, 0.5);
  const remainText = scene.add.text(0, 0, letter, { ...PILL_FONT, color: '#ffffff' }).setOrigin(0.5, 0.5);
  const pillBg = scene.add.rectangle(0, 0, 24, 18, 0x111111, 0.75);
  pillBg.setStrokeStyle(1, 0x444444);
  const wordContainer = scene.add.container(0, pillY, [pillBg, typedText, remainText]);

  const container = scene.add.container(spawnX, y, [sprite, wordContainer]);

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
    word: letter,
    x: spawnX,
    type: 'piranha',
    speed,
    visual: container,
    highlightedLength: 0,
    wigglePeriodMs: Math.round((1000 / frameRate) * 8),

    setProgress(typedLength: number) {
      enemy.highlightedLength = typedLength;
      const typed = letter.slice(0, typedLength);
      const remain = letter.slice(typedLength);
      typedText.setText(typed);
      typedText.setVisible(typed.length > 0);
      remainText.setText(remain);
      remainText.setVisible(remain.length > 0);
      pillBg.setStrokeStyle(typedLength > 0 ? 1.5 : 1, typedLength > 0 ? 0x7ee08f : 0x444444);
      enemy.x = container.x;
    },
    clearHighlight() {
      enemy.highlightedLength = 0;
      typedText.setText('');
      typedText.setVisible(false);
      remainText.setText(letter);
      remainText.setVisible(true);
      pillBg.setStrokeStyle(1, 0x444444);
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
