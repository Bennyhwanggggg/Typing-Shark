import { useState, useEffect, useRef } from 'react';
import type { Level, LevelSummary } from '../types/dto';
import { getLevel, getLevels } from '../net/api';
import { leaderboardService, type LeaderboardEntry } from '../leaderboard';
import { FALLBACK_LEVEL } from '../game/levels';
import { useRunStore, type ResumeTarget } from '../state/runStore';
import { useAudioStore } from '../state/audioStore';
import { useSettingsStore } from '../state/settingsStore';
import { ZONE_PROFILES, getZoneProfileForLevel } from '../catalog/waveScripts';
import {
  formatClearTime,
  formatParTime,
  getStarTargetsForLevel,
} from '../catalog/starTargets';

interface MenuProps {
  onPlay: (level: Level) => void;
  onResume?: () => void;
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
      fishQuota:
        n <= 10
          ? 5 + (n - 1) * 2
          : n <= 20
            ? 28 + (n - 11) * 2
            : n <= 25
              ? 48 + Math.round((n - 21) * 2.5)
              : 65 + Math.round((n - 26) * 3.25),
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

function describeResumeDestination(
  target: ResumeTarget,
  summaries: readonly LevelSummary[],
): string {
  if (target.kind === 'boss') {
    return 'Final Boss · The Megalodon';
  }
  if (target.kind === 'bonus') {
    return `Zone ${target.zoneNumber} Clam & Pearl Dive`;
  }
  const summary = summaries.find((s, idx) => {
    const n = parseSummaryLevelNumber(s.id, idx);
    return n === target.levelNumber;
  });
  return summary
    ? `Level ${target.levelNumber}/30 · ${summary.name}`
    : `Level ${target.levelNumber}/30`;
}

export function Menu({ onPlay, onResume, onBoss }: MenuProps) {
  const [summaries, setSummaries] = useState<LevelSummary[]>([]);
  const [topRuns, setTopRuns] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const mountedRef = useRef(true);
  const launchingTileRef = useRef(false);

  const highestUnlocked = useRunStore((s) => s.highestUnlocked) ?? 1;
  const levelStars = useRunStore((s) => s.levelStars) ?? {};
  const campaignBestScores = useRunStore((s) => s.campaignBestScores) ?? {};
  const canResume = useRunStore((s) => s.canResume) ?? false;
  const resumeTarget = useRunStore((s) => s.resumeTarget) ?? {
    kind: 'level' as const,
    levelNumber: 1,
  };
  const runScore = useRunStore((s) => s.score) ?? 0;
  const savedLives = useRunStore((s) => s.lives) ?? 3;
  const startRun = useRunStore((s) => s.startRun);
  const setLevelIndex = useRunStore((s) => s.setLevelIndex);
  const resetProgress = useRunStore((s) => s.resetProgress);
  const muted = useAudioStore((s) => s.muted);
  const toggleMute = useAudioStore((s) => s.toggleMute);
  const keyboardAssist = useSettingsStore((s) => s.keyboardAssist);
  const toggleKeyboardAssist = useSettingsStore((s) => s.toggleKeyboardAssist);

  useEffect(() => {
    let active = true;
    mountedRef.current = true;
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
      mountedRef.current = false;
    };
  }, []);

  const handleTileClick = async (
    summary: LevelSummary,
    levelNum: number,
    locked: boolean,
  ) => {
    if (locked || launchingTileRef.current) return;
    launchingTileRef.current = true;
    try {
      setLevelIndex(levelNum);
      let level: Level;
      try {
        level = await getLevel(summary.id);
      } catch {
        level = { ...FALLBACK_LEVEL, id: summary.id, name: summary.name };
      }
      if (!mountedRef.current) return;
      onPlay(level);
    } finally {
      launchingTileRef.current = false;
    }
  };

  const handleResumeClick = async () => {
    if (onResume) {
      onResume();
      return;
    }
    if (resumeTarget.kind === 'level') {
      const n = resumeTarget.levelNumber;
      const summary = summaries.find(
        (s, idx) => parseSummaryLevelNumber(s.id, idx) === n,
      );
      let level: Level;
      try {
        level = await getLevel(`level-${n}`);
      } catch {
        level = {
          ...FALLBACK_LEVEL,
          id: `level-${n}`,
          name: summary?.name ?? `Level ${n}`,
        };
      }
      if (!mountedRef.current) return;
      onPlay(level);
    }
  };

  const handleNewRun = () => {
    setConfirmingReset(false);
    startRun();
  };

  const handleConfirmReset = () => {
    setConfirmingReset(false);
    resetProgress?.();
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
  const hasBestScores = Object.keys(campaignBestScores).length > 0;
  const hasSavedProgress =
    canResume || highestUnlocked > 1 || totalEarnedStars > 0 || hasBestScores;
  const clampedSavedLives = Math.min(3, Math.max(1, Math.round(savedLives || 3)));
  const savedHearts = '❤'.repeat(clampedSavedLives);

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
        <button
          type="button"
          data-testid="new-run-btn"
          onClick={handleNewRun}
          style={{ background: '#1a7acc', fontWeight: 'bold' }}
        >
          New Run
        </button>
        {hasSavedProgress && !confirmingReset && (
          <button
            type="button"
            data-testid="reset-progress-btn"
            onClick={() => setConfirmingReset(true)}
            style={{
              background: 'rgba(127, 29, 29, 0.55)',
              borderColor: 'rgba(248, 113, 113, 0.45)',
              fontSize: '0.82rem',
            }}
          >
            Reset Progress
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
        <button
          type="button"
          className={`assist-toggle-btn${keyboardAssist ? ' is-active' : ''}`}
          data-testid="menu-keyboard-assist-toggle"
          aria-label={
            keyboardAssist
              ? 'Disable Keyboard Assist Mode'
              : 'Enable Keyboard Assist Mode'
          }
          aria-pressed={keyboardAssist}
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.currentTarget.blur();
            toggleKeyboardAssist();
          }}
        >
          ⌨ Keyboard Assist: {keyboardAssist ? 'ON' : 'OFF'}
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

      {confirmingReset && (
        <div
          role="region"
          aria-label="Confirm progress reset"
          data-testid="reset-progress-confirm"
          style={{
            display: 'flex',
            gap: '0.6rem',
            alignItems: 'center',
            justifyContent: 'center',
            flexWrap: 'wrap',
            maxWidth: '680px',
            width: '100%',
            margin: '0 auto 0.15rem',
            padding: '0.5rem 0.85rem',
            borderRadius: '8px',
            background: 'rgba(69, 10, 10, 0.82)',
            border: '1px solid rgba(248, 113, 113, 0.55)',
            fontSize: '0.82rem',
          }}
        >
          <span style={{ color: '#fecaca', fontWeight: 600 }}>
            Erase all unlocked levels, stars &amp; saved run?
          </span>
          <button
            type="button"
            data-testid="confirm-reset-progress-btn"
            onClick={handleConfirmReset}
            style={{
              background: '#dc2626',
              borderColor: '#fca5a5',
              fontWeight: 'bold',
              fontSize: '0.8rem',
              padding: '0.3rem 0.7rem',
            }}
          >
            Confirm Reset
          </button>
          <button
            type="button"
            data-testid="cancel-reset-progress-btn"
            onClick={() => setConfirmingReset(false)}
            style={{
              background: 'rgba(30, 41, 59, 0.9)',
              fontSize: '0.8rem',
              padding: '0.3rem 0.7rem',
            }}
          >
            Cancel
          </button>
        </div>
      )}

      {canResume && (
        <section
          aria-label="Saved Campaign Run"
          data-testid="resume-run-banner"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.85rem',
            flexWrap: 'wrap',
            maxWidth: '680px',
            width: '100%',
            margin: '0 auto 0.15rem',
            padding: '0.6rem 0.9rem',
            borderRadius: '8px',
            background:
              'linear-gradient(90deg, rgba(6, 78, 59, 0.78) 0%, rgba(12, 52, 86, 0.84) 100%)',
            border: '1px solid rgba(52, 211, 153, 0.55)',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.35)',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              gap: '0.18rem',
              textAlign: 'left',
            }}
          >
            <span
              data-testid="resume-run-destination"
              style={{
                fontSize: '0.86rem',
                fontWeight: 700,
                color: '#6ee7b7',
              }}
            >
              Saved Run · {describeResumeDestination(resumeTarget, summaries)}
            </span>
            <span
              data-testid="resume-run-stats"
              style={{
                fontSize: '0.76rem',
                color: '#e2e8f0',
                opacity: 0.92,
              }}
            >
              Run Score: <strong>{runScore}</strong>
              {resumeTarget.kind !== 'bonus' && (
                <>
                  {' '}
                  · Lives:{' '}
                  <strong aria-label={`Saved lives: ${clampedSavedLives}`}>
                    {savedHearts} ({clampedSavedLives}/3)
                  </strong>
                </>
              )}
              {' '}· Unlocked: <strong>Lv {highestUnlocked}/30</strong>
            </span>
          </div>

          <button
            type="button"
            data-testid="resume-run-btn"
            onClick={handleResumeClick}
            style={{
              background: '#059669',
              borderColor: '#6ee7b7',
              color: '#ffffff',
              fontWeight: 800,
              padding: '0.45rem 1rem',
            }}
          >
            ▶ Resume Run
          </button>
        </section>
      )}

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
                    const bestScore = campaignBestScores[levelNum] ?? 0;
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
                              fontSize: '0.54rem',
                              color: '#bae6fd',
                              opacity: 0.88,
                              lineHeight: 1,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            3★ ≤{formatParTime(starTargets.threeStarMaxClearSec)} · ≥
                            {Math.round(starTargets.threeStarMinAccuracy * 100)}%
                          </span>
                        )}
                        {bestScore > 0 && (
                          <span
                            data-testid={`level-best-${levelNum}`}
                            style={{
                              fontSize: '0.5rem',
                              color: '#fde68a',
                              opacity: 0.88,
                              lineHeight: 1,
                            }}
                          >
                            Best {bestScore}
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
