export interface Level {
  id: string;
  name: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  durationSeconds: number;
  spawnRate: number;
  fishQuota?: number;
  baseSpeed?: number;
  maxActive?: number;
  words: string[];                            // legacy union
  wordsByLength?: { short: string[]; medium: string[]; long: string[]; xlong?: string[] };
  variantWeights?: { blueShark: number; orangeShark: number; greenShark: number; jelly: number; piranha: number };
}

export interface LevelSummary {
  id: string;
  name: string;
  difficulty: 'easy' | 'medium' | 'hard';
  fishQuota: number;
}

export interface EchoMessage {
  text: string;
}

export interface EchoResponse {
  text: string;
  serverTimestamp: number;
}
