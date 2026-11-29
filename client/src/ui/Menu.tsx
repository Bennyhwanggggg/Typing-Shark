import { useState, useEffect } from 'react';
import type { Level, LevelSummary } from '../types/dto';
import { getLevel, getLevels } from '../net/api';
import { leaderboardService, type LeaderboardEntry } from '../leaderboard';
import { FALLBACK_LEVEL } from '../game/levels';
import { useRunStore } from '../state/runStore';
import { useAudioStore } from '../state/audioStore';
import { ZONE_PROFILES, getZoneProfileForLevel } from '../catalog/waveScripts';
import {
  formatClearTime,
  formatParTime,
  getStarTargetsForLevel,
} from '../catalog/starTargets';

interface MenuProps {
  onPlay: (level: Level) => void;
  /** Launch the Clam & Pearl Bonus Stage directly from Menu / Level Select. */
  onBonus?: (zoneNumber?: number) => void;
  /** DEV-only shortcut to jump straight to the final boss (stripped in prod). */
  onBoss?: () => void;
}

const DIFFICULTY_COLORS: Record<string, string> = {
  easy: '#4caf50',
  medium: '#ff9800',
  hard: '#f44336',
};

const ZONE_ACCENT_COLORS: Record<number, string> = {
  1: '#22d3ee',
  2: '#38bdf8',
  3: '#34d399',
  4: '#818cf8',
  5: '#c084fc',
  6: '#fb923c',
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
      fishQuota: n <= 10 ? 5 + (n - 1) * 2 : n <= 20 ? 29 + (n - 11) * 2 : 53 + (n - 21) * 2,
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

function parseSummaryLevelNumber(id: string, fallbackIndex: number): number {
  const m = /(\d+)/.exec(id);
  if (!m) return fallbackIndex + 1;
  const n = Number.parseInt(m[1], 10);
  return Number.isFinite(n) && n >= 1 ? n : fallbackIndex + 1;
}

export function Menu({ onPlay, onBonus, onBoss }: MenuProps) {
  const [summaries, setSummaries] = useState<LevelSummary[]>([]);
  const [topRuns, setTopRuns] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const highestUnlocked = useRunStore((s) => s.highestUnlocked);
  const levelStars = useRunStore((s) => s.levelStars) ?? {};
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

  const handleTileClick = async (
    summary: LevelSummary,
    levelNum: number,
    locked: boolean,
  ) => {
    if (locked) return;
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

  // Group summaries cleanly across the 6 Depth Zones while preserving exact 1..30 button order
  const zoneBuckets = ZONE_PROFILES.map((zone) => {
    const items = summaries
      .map((summary, idx) => ({
        summary,
        levelNum: parseSummaryLevelNumber(summary.id, idx),
      }))
      .filter(({ levelNum }) => getZoneProfileForLevel(levelNum).zoneNumber === zone.zoneNumber);
    return { zone, items };
  }).filter((g) => g.items.length > 0);

  const totalEarnedStars = Object.values(levelStars).reduce<number>((a, b) => a + b, 0);

  return (
    <div className="menu" style={{ padding: '1rem 1rem 1.5rem', gap: '0.65rem' }}>
      <h1 style={{ margin: '0 0 0.1rem 0' }}>🦈 Typing Shark Web</h1>

      <div
        style={{
          display: 'flex',
          gap: '0.75rem',
          alignItems: 'center',
          justifyContent: 'center',
          flexWrap: 'wrap',
          marginBottom: '0.25rem',
        }}
      >
        <button onClick={handleNewRun} style={{ background: '#1a7acc', fontWeight: 'bold' }}>
          New Run
        </button>
        {onBonus && (
          <button
            type="button"
            data-testid="menu-bonus-stage"
            onClick={() =>
              onBonus(getZoneProfileForLevel(highestUnlocked ?? 1).zoneNumber)
            }
            style={{
              background: '#0e7490',
              borderColor: '#67e8f9',
              fontWeight: 'bold',
            }}
          >
            🦪 Bonus Stage
          </button>
        )}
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
        <span
          data-testid="menu-total-stars"
          style={{
            fontSize: '0.82rem',
            padding: '0.35rem 0.7rem',
            borderRadius: '6px',
            background: 'rgba(12, 36, 72, 0.8)',
            border: '1px solid rgba(255, 209, 102, 0.35)',
            color: '#ffd166',
            fontWeight: 600,
          }}
        >
          ★ {totalEarnedStars} / 90 Campaign Stars
        </span>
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
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
            maxWidth: '680px',
            width: '100%',
            margin: '0 auto',
          }}
        >
          {zoneBuckets.map(({ zone, items }) => {
            const accent = ZONE_ACCENT_COLORS[zone.zoneNumber] ?? '#38bdf8';
            const zoneStars = items.reduce(
              (sum, { levelNum }) => sum + (levelStars[levelNum] ?? 0),
              0,
            );
            const maxZoneStars = items.length * 3;
            const [minDepth, maxDepth] = zone.depthRangeMeters;

            return (
              <section
                key={zone.zoneNumber}
                data-testid={`zone-section-${zone.zoneNumber}`}
                aria-label={`Zone ${zone.zoneNumber}: ${zone.zoneName}`}
                style={{
                  padding: '0.45rem 0.65rem 0.55rem',
                  borderRadius: '8px',
                  background: 'rgba(8, 26, 52, 0.72)',
                  border: `1px solid ${accent}44`,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '0.35rem',
                    fontSize: '0.76rem',
                  }}
                >
                  <span style={{ fontWeight: 700, color: accent }}>
                    Zone {zone.zoneNumber} · {zone.zoneName}
                    {zone.zoneNumber === 6 ? ' (Megalodon Lair)' : ''}
                  </span>
                  <span style={{ display: 'flex', gap: '0.6rem', opacity: 0.88 }}>
                    <span style={{ color: '#93c5fd' }}>
                      {minDepth}–{maxDepth} m
                    </span>
                    <span style={{ color: '#ffd166', fontWeight: 600 }}>
                      ★ {zoneStars}/{maxZoneStars}
                    </span>
                  </span>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(5, 1fr)',
                    gap: '0.4rem',
                  }}
                >
                  {items.map(({ summary: s, levelNum }) => {
                    const locked = levelNum > highestUnlocked;
                    const earnedStars = levelStars[levelNum] ?? 0;
                    const starTargets = getStarTargetsForLevel(levelNum);
                    const starText =
                      earnedStars > 0
                        ? '★'.repeat(earnedStars) + '☆'.repeat(3 - earnedStars)
                        : locked
                          ? ''
                          : '☆☆☆';

                    return (
                      <button
                        key={s.id}
                        onClick={() => handleTileClick(s, levelNum, locked)}
                        disabled={locked}
                        aria-disabled={locked}
                        title={
                          locked
                            ? `Locked — complete Level ${levelNum - 1} first`
                            : s.name
                        }
                        style={{
                          padding: '0.38rem 0.25rem',
                          opacity: locked ? 0.42 : 1,
                          cursor: locked ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: '0.15rem',
                          minWidth: 0,
                        }}
                      >
                        <span style={{ fontSize: '1.05rem', fontWeight: 'bold' }}>
                          {levelNum}
                          {levelNum === 30 ? ' 👑' : ''}
                        </span>
                        <span
                          style={{
                            fontSize: '0.58rem',
                            opacity: 0.82,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            maxWidth: '100%',
                          }}
                        >
                          {s.name}
                        </span>
                        {starText && (
                          <span
                            data-testid={`level-stars-${levelNum}`}
                            style={{
                              fontSize: '0.68rem',
                              letterSpacing: '0.06em',
                              color: earnedStars > 0 ? '#ffd166' : 'rgba(226, 232, 240, 0.45)',
                              lineHeight: 1,
                            }}
                          >
                            {starText}
                          </span>
                        )}
                        {!locked && (
                          <span
                            data-testid={`level-par-${levelNum}`}
                            style={{
                              fontSize: '0.52rem',
                              color: '#bae6fd',
                              opacity: 0.82,
                              lineHeight: 1,
                            }}
                          >
                            3★ ≤{formatParTime(starTargets.threeStarMaxClearSec)}
                          </span>
                        )}
                        <span
                          style={{
                            fontSize: '0.52rem',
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
              </section>
            );
          })}
        </div>
      )}

      <section
        aria-label="Local High-Score Leaderboard"
        style={{
          maxWidth: '680px',
          width: '100%',
          margin: '0.35rem auto 0',
          padding: '0.65rem 1rem',
          borderRadius: '8px',
          background: 'rgba(12, 36, 72, 0.72)',
          border: '1px solid rgba(58, 122, 255, 0.35)',
        }}
      >
        <h2
          style={{
            fontSize: '0.92rem',
            margin: '0 0 0.4rem 0',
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
                <th style={{ padding: '0.25rem 0.4rem' }}>Clear Time</th>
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
                  <td style={{ padding: '0.3rem 0.4rem' }}>
                    {typeof entry.clearTimeSec === 'number' && entry.clearTimeSec > 0
                      ? formatClearTime(entry.clearTimeSec)
                      : '—'}
                  </td>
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

      <p style={{ fontSize: '0.78rem', opacity: 0.5, marginTop: '0.35rem', marginBottom: 0 }}>
        © 2025 Typing Shark Web Edition
      </p>
    </div>
  );
}
