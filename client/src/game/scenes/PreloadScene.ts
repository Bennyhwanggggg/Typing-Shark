import Phaser from 'phaser';
import type { Level } from '../../types/dto';
import {
  SPRITE_KEYS,
  diverSvg,
  sharkGreatWhiteSvg,
  sharkHammerheadSvg,
  sharkTigerSvg,
  piranhaSvg,
  jellyfishSvg,
} from '../sprites/svg';

export class PreloadScene extends Phaser.Scene {
  private levelData?: Level;

  constructor() {
    super({ key: 'PreloadScene' });
  }

  init(data: { level?: Level }): void {
    this.levelData = data.level;
  }

  preload(): void {
    // Load each SVG data URL as a texture via the canonical async loader path.
    // Phaser calls create() only after the loader's 'complete' event, so the
    // scene start below is race-free (resolves blocker B1).
    this.load.image(SPRITE_KEYS.diver,      diverSvg());
    this.load.image(SPRITE_KEYS.greatWhite, sharkGreatWhiteSvg());
    this.load.image(SPRITE_KEYS.hammerhead, sharkHammerheadSvg());
    this.load.image(SPRITE_KEYS.tiger,      sharkTigerSvg());
    this.load.image(SPRITE_KEYS.piranha,    piranhaSvg());
    this.load.image(SPRITE_KEYS.jellyfish,  jellyfishSvg());
  }

  create(): void {
    this.scene.start('GameScene', { level: this.levelData });
  }
}
