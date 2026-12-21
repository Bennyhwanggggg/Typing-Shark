import { useEffect, useMemo, useState } from 'react';
import {
  FINGER_META,
  KEYBOARD_LAYOUT_METRICS,
  KEY_LAYOUT_BY_ID,
  KEY_SPEC_BY_ID,
  QWERTY_ROWS,
  deriveKeyboardAssistState,
  normalizeKeyboardEventToKeyId,
  type KeyId,
  type KeyPressFeedback,
} from '../../keyboard/keyboardModel';
import { useKeyboardAssistStore } from '../../state/keyboardAssistStore';
import { useMatchStore } from '../../state/matchStore';
import { useSettingsStore } from '../../state/settingsStore';
import { HandOverlaySvg } from './HandGuideSvg';

const FEEDBACK_FLASH_MS = 280;

export function KeyboardAssistDock() {
  const cue = useKeyboardAssistStore((s) => s.cue);
  const storeFeedback = useKeyboardAssistStore((s) => s.feedback);
  const paused = useMatchStore((s) => s.paused);
  const zapperPct = useMatchStore((s) => s.zapperPct);
  const setKeyboardAssist = useSettingsStore((s) => s.setKeyboardAssist);

  const [pressedKeys, setPressedKeys] = useState<ReadonlySet<KeyId>>(
    () => new Set<KeyId>(),
  );
  const [expiredFeedbackTs, setExpiredFeedbackTs] = useState<number | null>(
    null,
  );

  // Expire keystroke flash after FEEDBACK_FLASH_MS without delaying the initial render frame
  useEffect(() => {
    if (!storeFeedback) return;
    const ts = storeFeedback.timestamp;
    const timer = window.setTimeout(() => {
      setExpiredFeedbackTs(ts);
    }, FEEDBACK_FLASH_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [storeFeedback]);

  const activeFeedback = useMemo<KeyPressFeedback | null>(
    () =>
      storeFeedback && storeFeedback.timestamp !== expiredFeedbackTs
        ? { keyId: storeFeedback.keyId, outcome: storeFeedback.outcome }
        : null,
    [storeFeedback, expiredFeedbackTs],
  );

  // Track physical keydown / keyup / blur in real time for instant keycap & finger highlighting
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
      const keyId = normalizeKeyboardEventToKeyId(ev.key, ev.code);
      if (!keyId) return;
      setPressedKeys((prev) => {
        if (prev.has(keyId)) return prev;
        const next = new Set(prev);
        next.add(keyId);
        return next;
      });
    };

    const onKeyUp = (ev: KeyboardEvent) => {
      const keyId = normalizeKeyboardEventToKeyId(ev.key, ev.code);
      if (!keyId) return;
      setPressedKeys((prev) => {
        if (!prev.has(keyId)) return prev;
        const next = new Set(prev);
        next.delete(keyId);
        return next;
      });
    };

    const onBlur = () => {
      setPressedKeys((prev) => (prev.size === 0 ? prev : new Set<KeyId>()));
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const zapperReady = zapperPct >= 100;

  const derived = useMemo(
    () =>
      deriveKeyboardAssistState({
        cue,
        pressedKeys,
        feedback: activeFeedback,
        zapperReady,
        paused,
      }),
    [cue, pressedKeys, activeFeedback, zapperReady, paused],
  );

  const expectedFingerColor = derived.expectedFinger
    ? FINGER_META[derived.expectedFinger].color
    : '#38bdf8';

  const typedPart = cue.targetWord
    ? cue.targetWord.slice(0, cue.typedPrefix.length)
    : '';
  const nextChar =
    cue.targetWord && cue.typedPrefix.length < cue.targetWord.length
      ? cue.targetWord.charAt(cue.typedPrefix.length)
      : '';
  const remainPart =
    cue.targetWord && cue.typedPrefix.length + 1 < cue.targetWord.length
      ? cue.targetWord.slice(cue.typedPrefix.length + 1)
      : '';

  return (
    <aside
      className="ka-dock"
      data-testid="keyboard-assist-dock"
      role="region"
      aria-label="Keyboard Assist Mode"
    >
      <div className="ka-dock__header">
        <div className="ka-dock__title-group">
          <span className="ka-dock__badge">⌨ KEYBOARD ASSIST</span>
          {cue.targetWord && (
            <span
              className={`ka-dock__word-cue${cue.mode === 'locked' ? ' is-locked' : ''}`}
              data-testid="ka-target-word"
            >
              <span className="ka-dock__word-mode">
                {cue.mode === 'locked' ? 'Target:' : 'Suggested:'}
              </span>{' '}
              <span className="ka-dock__word-letters">
                <span className="ka-dock__word-typed">{typedPart}</span>
                {nextChar && (
                  <span
                    className="ka-dock__word-next"
                    style={{
                      borderColor: expectedFingerColor,
                      color: '#ffffff',
                      boxShadow: `0 0 8px ${expectedFingerColor}88`,
                    }}
                  >
                    {nextChar}
                  </span>
                )}
                <span className="ka-dock__word-remain">{remainPart}</span>
              </span>
            </span>
          )}
        </div>

        <div
          className={`ka-dock__prompt ka-dock__prompt--${derived.feedbackTone}`}
          data-testid="ka-finger-prompt"
          style={
            derived.expectedFinger && derived.feedbackTone === 'idle'
              ? { borderColor: `${expectedFingerColor}88` }
              : undefined
          }
        >
          {derived.expectedFinger && (
            <span
              className="ka-dock__finger-dot"
              style={{ backgroundColor: expectedFingerColor }}
              aria-hidden="true"
            />
          )}
          <span>{derived.activePromptText}</span>
        </div>

        <div className="ka-dock__controls">
          <span className="ka-dock__legend" aria-hidden="true">
            <span className="ka-legend-chip ka-legend-chip--expected">Next</span>
            <span className="ka-legend-chip ka-legend-chip--correct">Hit</span>
            <span className="ka-legend-chip ka-legend-chip--wrong">Miss</span>
          </span>
          <button
            type="button"
            className="ka-dock__hide-btn"
            data-testid="ka-dock-hide-btn"
            aria-label="Hide Keyboard Assist Mode"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.currentTarget.blur();
              setKeyboardAssist(false);
            }}
          >
            Hide
          </button>
        </div>
      </div>

      <div className="ka-dock__body">
        <div className="ka-keyboard-stage" data-testid="ka-keyboard-stage">
          <div
            className="ka-keyboard"
            data-testid="ka-keyboard"
            aria-label="On-screen QWERTY keyboard"
            style={{
              height: `${(KEYBOARD_LAYOUT_METRICS.keysHeight / KEYBOARD_LAYOUT_METRICS.overlayHeight) * 100}%`,
            }}
          >
            {QWERTY_ROWS.map((row, rowIdx) => {
              const firstRect = KEY_LAYOUT_BY_ID[row[0].id];
              return (
                <div
                  key={rowIdx}
                  className={`ka-row ka-row--${rowIdx}`}
                  data-testid={`ka-row-${rowIdx}`}
                  style={{
                    top: `${(firstRect.y / KEYBOARD_LAYOUT_METRICS.keysHeight) * 100}%`,
                    height: `${(firstRect.height / KEYBOARD_LAYOUT_METRICS.keysHeight) * 100}%`,
                  }}
                >
                  {row.map((spec) => {
                    const rect = KEY_LAYOUT_BY_ID[spec.id];
                    const state = derived.keyStates[spec.id];
                    const fingerMeta = FINGER_META[spec.finger];
                    const isSpaceZapperReady =
                      spec.id === 'space' && zapperReady && !paused;

                    return (
                      <div
                        key={spec.id}
                        data-testid={`ka-key-${spec.id}`}
                        data-key-id={spec.id}
                        data-key-state={state}
                        data-finger={spec.finger}
                        className={`ka-key ka-key--${state}${spec.homeRow ? ' is-home-row' : ''}${
                          spec.homeMarker ? ' is-home-marker' : ''
                        }${isSpaceZapperReady ? ' is-zapper-ready' : ''}`}
                        style={
                          {
                            left: `${(rect.x / KEYBOARD_LAYOUT_METRICS.width) * 100}%`,
                            width: `${(rect.width / KEYBOARD_LAYOUT_METRICS.width) * 100}%`,
                            '--ka-zone-color': fingerMeta.color,
                            '--ka-zone-glow': fingerMeta.glow,
                          } as React.CSSProperties
                        }
                        title={`${KEY_SPEC_BY_ID[spec.id].label} — ${
                          spec.id === 'space' ? 'Thumbs' : fingerMeta.label
                        }`}
                      >
                        {spec.shiftLabel && (
                          <span className="ka-key__shift">{spec.shiftLabel}</span>
                        )}
                        <span className="ka-key__label">
                          {isSpaceZapperReady ? '⚡ SPACE (LASER)' : spec.label}
                        </span>
                        {spec.homeMarker && (
                          <span
                            className="ka-key__homing-bar"
                            data-testid={`ka-home-marker-${spec.id}`}
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          <HandOverlaySvg fingerPoses={derived.fingerPoses} />
        </div>
      </div>
    </aside>
  );
}
