import Phaser from 'phaser';
import type { Level } from '../../types/dto';
import { loadCreatureTextures, createCreatureAnims } from '../sprites/loadSprites';
import { makeBubbleTexture, makeSparkTexture } from '../sprites/textures';

export class PreloadScene extends Phaser.Scene {
  private levelData?: Level;

  constructor() {
    super({ key: 'PreloadScene' });
  }

  init(data: { level?: Level }): void {
    this.levelData = data.level;
  }

  preload(): void {
    // Load every creature texture (one per swim frame for animated creatures)
    // via the canonical async loader path, so create() runs race-free after the
    // loader's 'complete' event.
    loadCreatureTextures(this);
    // Procedural FX textures: rising-bubble ambiance + electrocution sparks.
    makeBubbleTexture(this);
    makeSparkTexture(this);
  }

  create(): void {
    // Register looping swim animations now that frame textures exist.
    createCreatureAnims(this);
    this.scene.start('GameScene', { level: this.levelData });
  }
}
