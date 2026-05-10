import { useState } from 'react';
import type { Level } from '../types/dto';
import { getLevel } from '../net/api';
import { pingEcho } from '../net/ws';
import { FALLBACK_LEVEL } from '../game/levels';

interface MenuProps {
  onPlay: (level: Level) => void;
}

export function Menu({ onPlay }: MenuProps) {
  const [pingResult, setPingResult] = useState<string | null>(null);
  const [pinging, setPinging] = useState(false);

  const handlePlay = async () => {
    let level: Level;
    try {
      level = await getLevel('level-1');
    } catch {
      level = FALLBACK_LEVEL;
    }
    onPlay(level);
  };

  const handlePing = async () => {
    setPinging(true);
    setPingResult(null);
    try {
      const res = await pingEcho('hello');
      setPingResult(`Echo: "${res.text}" (t=${res.serverTimestamp})`);
    } catch (err) {
      setPingResult(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setPinging(false);
    }
  };

  return (
    <div className="menu">
      <h1>🦈 Typing Shark Web</h1>
      <button onClick={handlePlay}>Play Adventure Level 1</button>
      <button onClick={handlePing} disabled={pinging}>
        {pinging ? 'Pinging…' : 'Ping server'}
      </button>
      {pingResult && <p style={{ fontSize: '0.9rem', opacity: 0.8 }}>{pingResult}</p>}
      <p style={{ fontSize: '0.8rem', opacity: 0.5 }}>
        © 2025 Typing Shark Web Edition
      </p>
    </div>
  );
}
