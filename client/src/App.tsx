import { useState } from 'react';
import { Menu } from './ui/Menu';
import { HUD } from './ui/HUD';
import { GameOver } from './ui/GameOver';
import { PauseOverlay } from './ui/PauseOverlay';
import { UnsupportedDevice } from './ui/UnsupportedDevice';
import { PhaserGame } from './game/PhaserGame';
import { useMatchStore } from './state/matchStore';
import type { Level } from './types/dto';

type AppState = 'menu' | 'playing' | 'gameover';

interface MatchResult {
  won: boolean;
  score: number;
  wpm: number;
  accuracy: number;
}

export function App() {
  const [appState, setAppState] = useState<AppState>('menu');
  const [level, setLevel] = useState<Level | null>(null);
  const [result, setResult] = useState<MatchResult | null>(null);
  const reset = useMatchStore((s) => s.reset);

  const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
  if (isCoarsePointer) {
    return <UnsupportedDevice />;
  }

  const handlePlay = (l: Level) => {
    reset();
    setLevel(l);
    setAppState('playing');
  };

  const handleEnd = (r: MatchResult) => {
    setResult(r);
    setAppState('gameover');
  };

  const handleQuit = () => {
    reset();
    setAppState('menu');
  };

  const handleReplay = () => {
    if (level) {
      reset();
      setAppState('playing');
    }
  };

  const handleMenu = () => {
    reset();
    setAppState('menu');
  };

  if (appState === 'menu') {
    return <Menu onPlay={handlePlay} />;
  }

  if (appState === 'playing' && level) {
    return (
      <div style={{ position: 'relative' }}>
        <HUD onQuit={handleQuit} />
        <PhaserGame level={level} onEnd={handleEnd} />
        <PauseOverlay />
      </div>
    );
  }

  if (appState === 'gameover' && result) {
    return <GameOver result={result} onReplay={handleReplay} onMenu={handleMenu} />;
  }

  return <Menu onPlay={handlePlay} />;
}
