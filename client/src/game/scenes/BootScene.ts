import Phaser from 'phaser';
import type { Level } from '../../types/dto';

export class BootScene extends Phaser.Scene {
  private levelData?: Level;
  private initialLives?: number;

  constructor() {
    super({ key: 'BootScene' });
  }

  init(data?: { level?: Level; initialLives?: number }): void {
    this.levelData = data?.level;
    this.initialLives = data?.initialLives;
  }

  create(): void {
    // If no level was passed yet (Phaser auto-started us at engine boot),
    // wait for the React side to call scene.start('BootScene', { level }).
    if (!this.levelData) return;
    this.scene.start('PreloadScene', {
      level: this.levelData,
      initialLives: this.initialLives,
    });
  }
}
