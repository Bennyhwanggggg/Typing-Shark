/**
 * Enemy — the shared interface for Shark and Piranha visual entities.
 * Extends Targetable so the pure systems can work with it.
 */
import type Phaser from 'phaser';
import type { Targetable } from '../systems/TypingSystem';
import type { CreatureRig, WordPill, WordPillRole } from '../rendering/CreatureRig';

export interface Enemy extends Targetable {
  type: 'shark' | 'piranha';
  /** Current movement speed in px/s. */
  speed: number;
  /** Nominal tail-beat period (ms). */
  wigglePeriodMs: number;
  /** Root Phaser container (CreatureRig view + stationary WordPill). */
  visual: Phaser.GameObjects.Container;
  /** Number of leading characters currently highlighted as matched prefix. */
  highlightedLength: number;
  /** Continuous 60–120+ FPS spine rig (Rope in WebGL, Image fallback in Canvas). */
  rig?: CreatureRig;
  /** Stationary fixed-left-anchor word pill. */
  pill?: WordPill;
  /** Advance spine wave, 2*swimPhase surge, knockback decay, and pill timers. */
  tick?(dtSec: number): void;
  /** Update highlight: typed prefix highlighted, remainder in crisp white. */
  setProgress(typedLength: number, role?: WordPillRole): void;
  /** Restore to fully-white unhighlighted state. */
  clearHighlight(): void;
  /** Brief red shake feedback on mid-word typo. */
  flashTypo?(): void;
  /** Stop motion while keeping container alive for death FX teardown. */
  stopMotion(): void;
  /** Destroy rig, word pill, and all associated tweens. */
  destroy(): void;
}
