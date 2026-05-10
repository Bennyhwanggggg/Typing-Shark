/**
 * Enemy — the shared interface for Shark and Piranha visual entities.
 * Extends Targetable so the pure systems can work with it.
 */
import type Phaser from 'phaser';
import type { Targetable } from '../systems/TypingSystem';

export interface Enemy extends Targetable {
  type: 'shark' | 'piranha';
  /** Current movement speed in px/s. */
  speed: number;
  /** Root Phaser container (bg rect + typed prefix text + remaining text). */
  visual: Phaser.GameObjects.Container;
  /** Update highlight: typed prefix in green, remainder in white. */
  setProgress(typedLength: number): void;
  /** Restore to fully-white unlocked state. */
  clearHighlight(): void;
}
