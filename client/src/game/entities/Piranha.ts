/**
 * Piranha — factory function for a single-letter enemy.
 * Small orange rectangle, faster than a shark.
 */
import Phaser from 'phaser';
import type { Enemy } from './Enemy';

export function createPiranha(
  scene: Phaser.Scene,
  id: number,
  letter: string,
  y: number,
  speed: number,
): Enemy {
  const size = 30;

  const bg = scene.add.rectangle(0, 0, size, size, 0xe07820);
  bg.setStrokeStyle(2, 0xffc060);

  const typedText = scene.add.text(0, 0, '', {
    fontSize: '14px',
    fontFamily: 'monospace',
    color: '#7EE08F',
  }).setOrigin(0.5, 0.5);

  const remainText = scene.add.text(0, 0, letter, {
    fontSize: '14px',
    fontFamily: 'monospace',
    color: '#ffffff',
  }).setOrigin(0.5, 0.5);

  const visual = scene.add.container(820, y, [bg, typedText, remainText]);

  const enemy: Enemy = {
    id,
    word: letter,
    x: 820,
    type: 'piranha',
    speed,
    visual,

    setProgress() {
      // Piranhas complete in one keystroke — no partial highlight needed.
      enemy.x = visual.x;
    },

    clearHighlight() {
      typedText.setText('');
      remainText.setText(letter);
      enemy.x = visual.x;
    },
  };

  return enemy;
}
