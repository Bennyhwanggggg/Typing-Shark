import Phaser from 'phaser';
import type { Level } from '../../types/dto';
import { ensureCreatureAtlas } from '../rendering/AtlasBuilder';

export class PreloadScene extends Phaser.Scene {
  private levelData?: Level;
  private initialLives?: number;

  constructor() {
    super({ key: 'PreloadScene' });
  }

  init(data?: { level?: Level; initialLives?: number }): void {
    this.levelData = data?.level;
    this.initialLives = data?.initialLives;
  }

  preload(): void {
    // All creature bodies, X-ray skeletons, and FX sprites are baked
    // synchronously at 2x HiDPI in create() via ensureCreatureAtlas().
  }

  create(): void {
    ensureCreatureAtlas(this);
    this.scene.start('GameScene', {
      level: this.levelData,
      initialLives: this.initialLives,
    });
  }
}
