import Phaser from 'phaser';
import type { Level } from '../../types/dto';
import { ensureCreatureAtlas } from '../rendering/AtlasBuilder';

export class PreloadScene extends Phaser.Scene {
  private levelData?: Level;

  constructor() {
    super({ key: 'PreloadScene' });
  }

  init(data: { level?: Level }): void {
    this.levelData = data?.level;
  }

  preload(): void {
    // All creature bodies, X-ray skeletons, and FX sprites are baked
    // synchronously at 2x HiDPI in create() via ensureCreatureAtlas().
  }

  create(): void {
    ensureCreatureAtlas(this);
    this.scene.start('GameScene', { level: this.levelData });
  }
}
