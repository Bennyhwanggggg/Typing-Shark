/**
 * Shark — factory function that builds a Phaser Container for a shark enemy.
 * Dark-blue wide rectangle carrying a multi-letter word.
 */
import Phaser from 'phaser';
import type { Enemy } from './Enemy';

export function createShark(
  scene: Phaser.Scene,
  id: number,
  word: string,
  y: number,
  speed: number,
): Enemy {
  const charW = 10;
  const padX = 20;
  const width = Math.max(80, word.length * charW + padX * 2);
  const height = 36;

  const bg = scene.add.rectangle(0, 0, width, height, 0x1a3a6e);
  bg.setStrokeStyle(2, 0x4a8acf);

  // Two text objects side-by-side: typed prefix (green) + remaining (white).
  const typedText = scene.add.text(-width / 2 + padX, 0, '', {
    fontSize: '14px',
    fontFamily: 'monospace',
    color: '#7EE08F',
  }).setOrigin(0, 0.5);

  const remainText = scene.add.text(-width / 2 + padX, 0, word, {
    fontSize: '14px',
    fontFamily: 'monospace',
    color: '#ffffff',
  }).setOrigin(0, 0.5);

  const visual = scene.add.container(820, y, [bg, typedText, remainText]);

  const enemy: Enemy = {
    id,
    word,
    x: 820,
    type: 'shark',
    speed,
    visual,

    setProgress(typedLength: number) {
      const typed = word.slice(0, typedLength);
      const remain = word.slice(typedLength);
      typedText.setText(typed);
      remainText.setText(remain);
      // Position remainText after typedText.
      remainText.setX(typedText.x + typedText.width);
      // Keep x in sync.
      enemy.x = visual.x;
    },

    clearHighlight() {
      typedText.setText('');
      remainText.setText(word);
      remainText.setX(typedText.x);
      enemy.x = visual.x;
    },
  };

  return enemy;
}
