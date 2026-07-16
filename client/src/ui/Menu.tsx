import { useState, useEffect } from 'react';
import type { Level, LevelSummary } from '../types/dto';
import { getLevel, getLevels } from '../net/api';
import { pingEcho } from '../net/ws';
import { FALLBACK_LEVEL } from '../game/levels';
import { useRunStore } from '../state/runStore';

interface MenuProps {
  onPlay: (level: Level) => void;
  /** DEV-only shortcut to jump straight to the final boss (stripped in prod). */
  onBoss?: () => void;
}

const DIFFICULTY_COLORS: Record<string, string> = {
  easy: '#4caf50',
  medium: '#ff9800',
  hard: '#f44336',
};

// Generate a minimal fallback level summary list (levels 1–30) for offline/error cases
function buildFallbackSummaries(): LevelSummary[] {
  return Array.from({ length: 30 }, (_, i) => {
    const n = i + 1;
    const difficulty: 'easy' | 'medium' | 'hard' =
      n <= 10 ? 'easy' : n <= 20 ? 'medium' : 'hard';
    return {
      id: `level-${n}`,
      name: `Level ${n}`,
      difficulty,
      fishQuota: n <= 10 ? 15 + (n - 1) * 2 : n <= 20 ? 25 + (n - 11) * 2 : 40 + (n - 21) * 2,
    };
  });
}

export function Menu({ onPlay, onBoss }: MenuProps) {
  const [pingResult, setPingResult] = useState<string | null>(null);
  const [pinging, setPinging] = useState(false);
  const [summaries, setSummaries] = useState<LevelSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const highestUnlocked = useRunStore((s) => s.highestUnlocked);
  const startRun = useRunStore((s) => s.startRun);
  const setLevelIndex = useRunStore((s) => s.setLevelIndex);

  useEffect(() => {
    getLevels()
      .then(setSummaries)
      .catch(() => setSummaries(buildFallbackSummaries()))
      .finally(() => setLoading(false));
  }, []);

  const handleTileClick = async (summary: LevelSummary, locked: boolean) => {
    if (locked) return;
    const levelNum = parseInt(summary.id.replace('level-', ''), 10);
    setLevelIndex(levelNum);
    let level: Level;
    try {
      level = await getLevel(summary.id);
    } catch {
      level = { ...FALLBACK_LEVEL, id: summary.id, name: summary.name };
    }
    onPlay(level);
  };

  const handleNewRun = () => {
    startRun();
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

      <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', marginBottom: '1.5rem' }}>
        <button onClick={handleNewRun} style={{ background: '#1a7acc', fontWeight: 'bold' }}>
          New Run
        </button>
        <button onClick={handlePing} disabled={pinging}>
          {pinging ? 'Pinging…' : 'Ping server'}
        </button>
        {import.meta.env.DEV && onBoss && (
          <button onClick={onBoss} style={{ background: '#a02020' }} title="DEV only">
            ⚡ Boss (dev)
          </button>
        )}
      </div>

      {pingResult && (
        <p style={{ fontSize: '0.9rem', opacity: 0.8 }}>{pingResult}</p>
      )}

      {loading ? (
        <p style={{ opacity: 0.6 }}>Loading levels…</p>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, 1fr)',
            gap: '0.5rem',
            maxWidth: '600px',
            margin: '0 auto',
          }}
        >
          {summaries.map((s) => {
            const levelNum = parseInt(s.id.replace('level-', ''), 10);
            const locked = levelNum > highestUnlocked;
            return (
              <button
                key={s.id}
                onClick={() => handleTileClick(s, locked)}
                disabled={locked}
                aria-disabled={locked}
                title={locked ? `Locked — complete Level ${levelNum - 1} first` : s.name}
                style={{
                  padding: '0.5rem 0.25rem',
                  opacity: locked ? 0.4 : 1,
                  cursor: locked ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '0.25rem',
                  minWidth: 0,
                }}
              >
                <span style={{ fontSize: '1.2rem', fontWeight: 'bold' }}>{levelNum}</span>
                <span style={{ fontSize: '0.6rem', opacity: 0.8, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>
                  {s.name}
                </span>
                <span
                  style={{
                    fontSize: '0.55rem',
                    padding: '1px 4px',
                    borderRadius: '4px',
                    background: DIFFICULTY_COLORS[s.difficulty] ?? '#888',
                    color: '#fff',
                    textTransform: 'capitalize',
                  }}
                >
                  {locked ? '🔒' : s.difficulty}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <p style={{ fontSize: '0.8rem', opacity: 0.5, marginTop: '1.5rem' }}>
        © 2025 Typing Shark Web Edition
      </p>
    </div>
  );
}
