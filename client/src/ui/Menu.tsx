import { useState, useEffect } from 'react';
import type { Level, LevelSummary } from '../types/dto';
import { getLevel, getLevels } from '../net/api';
import { leaderboardService, type LeaderboardEntry } from '../leaderboard';
import { FALLBACK_LEVEL } from '../game/levels';
import { useRunStore } from '../state/runStore';
import { useAudioStore } from '../state/audioStore';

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

// Generate a minimal fallback level summary list (levels 1–30) for error cases
function buildFallbackSummaries(): LevelSummary[] {
  return Array.from({ length: 30 }, (_, i) => {
    const n = i + 1;
    const difficulty: 'easy' | 'medium' | 'hard' =
      n <= 10 ? 'easy' : n <= 20 ? 'medium' : 'hard';
    return {
      id: `level-${n}`,
      name: `Level ${n}`,
      difficulty,
      fishQuota: n <= 10 ? 10 + (n - 1) * 2 : n <= 20 ? 20 + (n - 11) * 2 : 32 + (n - 21) * 2,
    };
  });
}

function formatRunDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate.slice(0, 10);
  }
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function Menu({ onPlay, onBoss }: MenuProps) {
  const [summaries, setSummaries] = useState<LevelSummary[]>([]);
  const [topRuns, setTopRuns] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const highestUnlocked = useRunStore((s) => s.highestUnlocked);
  const startRun = useRunStore((s) => s.startRun);
  const setLevelIndex = useRunStore((s) => s.setLevelIndex);
  const muted = useAudioStore((s) => s.muted);
  const toggleMute = useAudioStore((s) => s.toggleMute);

  useEffect(() => {
    let active = true;
    getLevels()
      .then((items) => {
        if (active) setSummaries(items);
      })
      .catch(() => {
        if (active) setSummaries(buildFallbackSummaries());
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    leaderboardService
      .getTopRuns(5)
      .then((runs) => {
        if (active) setTopRuns(runs);
      })
      .catch(() => {
        if (active) setTopRuns([]);
      });

    return () => {
      active = false;
    };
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

  return (
    <div className="menu" style={{ padding: '1.5rem 1rem' }}>
      <h1>🦈 Typing Shark Web</h1>

      <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', marginBottom: '0.75rem' }}>
        <button onClick={handleNewRun} style={{ background: '#1a7acc', fontWeight: 'bold' }}>
          New Run
        </button>
        <button
          type="button"
          className={`audio-toggle-btn${muted ? ' is-muted' : ''}`}
          data-testid="menu-mute-toggle"
          aria-label={muted ? 'Unmute game audio' : 'Mute game audio'}
          aria-pressed={muted}
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.currentTarget.blur();
            toggleMute();
          }}
        >
          {muted ? '🔇 Muted' : '🔊 Sound On'}
        </button>
        {import.meta.env.DEV && onBoss && (
          <button onClick={onBoss} style={{ background: '#a02020' }} title="DEV only">
            ⚡ Boss (dev)
          </button>
        )}
      </div>

      {loading ? (
        <p style={{ opacity: 0.6 }}>Loading levels…</p>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, 1fr)',
            gap: '0.5rem',
            maxWidth: '600px',
            width: '100%',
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
                <span
                  style={{
                    fontSize: '0.6rem',
                    opacity: 0.8,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    maxWidth: '100%',
                  }}
                >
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

      <section
        aria-label="Local High-Score Leaderboard"
        style={{
          maxWidth: '600px',
          width: '100%',
          margin: '0.5rem auto 0',
          padding: '0.75rem 1rem',
          borderRadius: '8px',
          background: 'rgba(12, 36, 72, 0.72)',
          border: '1px solid rgba(58, 122, 255, 0.35)',
        }}
      >
        <h2
          style={{
            fontSize: '0.95rem',
            margin: '0 0 0.5rem 0',
            color: '#8ad4ff',
            textAlign: 'center',
            letterSpacing: '0.03em',
          }}
        >
          High Scores (Local)
        </h2>

        {topRuns.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.8rem', opacity: 0.65, textAlign: 'center' }}>
            No runs recorded yet — dive into Level 1 to set a high score.
          </p>
        ) : (
          <table
            aria-label="High Scores"
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '0.8rem',
              textAlign: 'right',
            }}
          >
            <thead>
              <tr style={{ opacity: 0.75, borderBottom: '1px solid rgba(255, 255, 255, 0.15)' }}>
                <th style={{ padding: '0.25rem 0.4rem', textAlign: 'left' }}>#</th>
                <th style={{ padding: '0.25rem 0.4rem' }}>Score</th>
                <th style={{ padding: '0.25rem 0.4rem' }}>WPM</th>
                <th style={{ padding: '0.25rem 0.4rem' }}>Acc</th>
                <th style={{ padding: '0.25rem 0.4rem' }}>Max Lv</th>
                <th style={{ padding: '0.25rem 0.4rem' }}>Date</th>
              </tr>
            </thead>
            <tbody>
              {topRuns.map((entry, idx) => (
                <tr
                  key={entry.runId}
                  style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.06)' }}
                >
                  <td style={{ padding: '0.3rem 0.4rem', textAlign: 'left', fontWeight: 'bold' }}>
                    #{idx + 1}
                  </td>
                  <td style={{ padding: '0.3rem 0.4rem', fontWeight: 'bold', color: '#ffd966' }}>
                    {entry.score}
                  </td>
                  <td style={{ padding: '0.3rem 0.4rem' }}>{entry.wpm.toFixed(1)}</td>
                  <td style={{ padding: '0.3rem 0.4rem' }}>
                    {(entry.accuracy * 100).toFixed(1)}%
                  </td>
                  <td style={{ padding: '0.3rem 0.4rem' }}>
                    Lv {entry.maxLevel}
                    {entry.defeatedBoss ? ' ★' : ''}
                  </td>
                  <td style={{ padding: '0.3rem 0.4rem', opacity: 0.8 }}>
                    {formatRunDate(entry.date)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p style={{ fontSize: '0.8rem', opacity: 0.5, marginTop: '0.75rem' }}>
        © 2025 Typing Shark Web Edition
      </p>
    </div>
  );
}
