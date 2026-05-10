export interface Level {
  id: string;
  name: string;
  durationSeconds: number;
  spawnRate: number;
  words: string[];
}

export interface EchoMessage {
  text: string;
}

export interface EchoResponse {
  text: string;
  serverTimestamp: number;
}
