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
