import Phaser from 'phaser';
import type { Level } from '../../types/dto';

export class PreloadScene extends Phaser.Scene {
  private levelData?: Level;

  constructor() {
    super({ key: 'PreloadScene' });
  }

  init(data: { level?: Level }): void {
    this.levelData = data.level;
  }

  create(): void {
    this.scene.start('GameScene', { level: this.levelData });
  }
}
