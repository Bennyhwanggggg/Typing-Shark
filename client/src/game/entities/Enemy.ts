/**
 * Enemy — the shared interface for all sea creature visual entities.
 * Extends Targetable so the pure systems can work with it.
 */
import type Phaser from 'phaser';
import type { Targetable } from '../systems/TypingSystem';
import type { CreatureRig, WordPill, WordPillRole } from '../rendering/CreatureRig';
import type { CreatureArchetypeKey } from '../creatures/archetypes';

export interface PlateCompletionResult {
  readonly destroyed: boolean;
  readonly newWord: string;
  readonly knockbackAppliedPx: number;
  readonly zapperGainPct: number;
  readonly scoreMultiplier: number;
}

export interface Enemy extends Targetable {
  type: 'shark' | 'piranha';
  archetype?: CreatureArchetypeKey;
  /** Optional registered sprite texture key (e.g. `'jellyfish'`, `'shark_tiger'`). */
  spriteKey?: string;
  /** Sequential armor word plates (length 1..3). `word` always equals `wordsQueue[plateIndex]`. */
  wordsQueue?: readonly string[];
  plateIndex?: number;
  schoolId?: number;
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
  /** Return active + hidden queued armor words (`wordsQueue.slice(plateIndex)`). */
  remainingWords?(): string[];
  /** Advance multi-word armor plate on word completion, or signal final kill. */
  onPlateCompleted?(viewportW: number): PlateCompletionResult;
  /** True when an Electric Jellyfish drifts past the top edge (`y < -40`) non-lethally. */
  exitedTopNonLethally?(): boolean;
  /** Apply temporary electric shock-slow (`0.5s` at `0.45x` speed). */
  applyShockSlow?(durationSec?: number, mult?: number): void;
  isShockSlowed?(): boolean;
  getBodyAlpha?(): number;
  getLureAlpha?(): number;
  isSprinting?(): boolean;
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
