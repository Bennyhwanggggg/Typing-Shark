import Phaser from 'phaser';
import type { Level } from '../../types/dto';
import { SPRITE_BUILDERS } from '../sprites/svg';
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
    // Load every registered sprite as a texture via the canonical async loader
    // path. Phaser calls create() only after the loader's 'complete' event, so
    // the scene start below is race-free (resolves blocker B1). Iterating over
    // SPRITE_BUILDERS keeps this in sync with svg.ts automatically — adding a
    // sprite there registers it here with no extra edit.
    for (const [key, build] of Object.entries(SPRITE_BUILDERS)) {
      this.load.image(key, build());
    }
    // Procedural FX textures: rising-bubble ambiance + electrocution sparks.
    makeBubbleTexture(this);
    makeSparkTexture(this);
  }

  create(): void {
    this.scene.start('GameScene', { level: this.levelData });
  }
}
