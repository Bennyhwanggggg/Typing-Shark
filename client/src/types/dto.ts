export type Difficulty = 'easy' | 'medium' | 'hard';

export interface WordsByLength {
  short: string[];
  medium: string[];
  long: string[];
  xlong?: string[];
}

export interface VariantWeights {
  blueShark: number;
  orangeShark: number;
  greenShark: number;
  jelly: number;
  piranha: number;
}

export interface LevelStarTargets {
  levelNumber: number;
  /** Unavoidable WaveDirector / Boss phase spawn + breather floor (seconds). */
  spawnFloorSec: number;
  /** Maximum clear time (seconds, inclusive) required for 3-Star mastery. */
  threeStarMaxClearSec: number;
  /** Maximum clear time (seconds, inclusive) required for 2-Star mastery. */
  twoStarMaxClearSec: number;
  /** Minimum precision / accuracy [0, 1] required for 3-Star mastery. */
  threeStarMinAccuracy: number;
  /** Minimum precision / accuracy [0, 1] required for 2-Star mastery. */
  twoStarMinAccuracy: number;
}

export interface StageMasteryBreakdown {
  combatScore: number;
  accuracyBonus: number;
  accuracyTier: 'flawless' | 'precision' | 'none';
  timeBonus: number;
  totalScore: number;
  stars: 1 | 2 | 3;
  clearTimeSec: number;
  accuracy: number;
  threeStarMaxClearSec: number;
  twoStarMaxClearSec: number;
  threeStarMinAccuracy: number;
  twoStarMinAccuracy: number;
  metThreeStarTime: boolean;
  metThreeStarAccuracy: boolean;
  metTwoStarTime: boolean;
  metTwoStarAccuracy: boolean;
  livesRemaining: number;
}

export interface Level {
  id: string;
  name: string;
  difficulty?: Difficulty;
  durationSeconds: number;
  spawnRate: number;
  fishQuota?: number;
  baseSpeed?: number;
  maxActive?: number;
  words: string[];                            // legacy union
  wordsByLength?: WordsByLength;
  variantWeights?: VariantWeights;
  archetypeWeights?: Record<string, number>;
}

export interface LevelSummary {
  id: string;
  name: string;
  difficulty: Difficulty;
  fishQuota: number;
}

export type BonusEndReason = 'in_progress' | 'all_opened' | 'timeout';

export type BonusContinuation =
  | { kind: 'next_level'; levelNumber: number }
  | { kind: 'final_boss' };

export interface BonusStageSummary {
  zoneNumber: 1 | 2 | 3 | 4 | 5 | 6;
  zoneName: string;
  totalClams: number;
  clamsOpened: number;
  totalPearls: number;
  pearlsFound: number;
  shellPoints: number;
  pearlBonusPoints: number;
  totalBonusPoints: number;
  durationSec: number;
  remainingSec: number;
  endReason: BonusEndReason;
}

