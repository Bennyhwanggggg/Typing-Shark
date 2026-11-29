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
  /** Period (ms) of the tail-flap wiggle tween. Used by GameScene.update() to phase-lock the swim-cycle x-surge with each enemy's flap. Immutable after spawn. */
  wigglePeriodMs: number;
  /** Root Phaser container (sprite Image + word pill child container). */
  visual: Phaser.GameObjects.Container;
  /** Number of leading characters currently highlighted as matched prefix. */
  highlightedLength: number;
  /** Update highlight: typed prefix in green, remainder in white. */
  setProgress(typedLength: number): void;
  /** Restore to fully-white unhighlighted state. */
  clearHighlight(): void;
  /** Stop the repeating swim/bob tweens but keep the container alive, so a
   *  death effect can animate it before final teardown. Idempotent. */
  stopMotion(): void;
  /** Destroy sprite, word pill, and all associated tweens. */
  destroy(): void;
}
