import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { eventBus } from '../game/eventBus';

export const DEFAULT_DIVE_TRANSITION_MS = 1750;

const DEPTH_METERS_BY_LEVEL: readonly number[] = [
  15,   // Lv 1 — Sunlit Shallows
  35,   // Lv 2
  55,   // Lv 3
  78,   // Lv 4
  105,  // Lv 5
  135,  // Lv 6 — Coral Gardens
  170,  // Lv 7
  210,  // Lv 8
  255,  // Lv 9
  305,  // Lv 10
  360,  // Lv 11 — Kelp Forest
  425,  // Lv 12
  495,  // Lv 13
  575,  // Lv 14
  665,  // Lv 15
  770,  // Lv 16 — Twilight Drop-off
  890,  // Lv 17
  1020, // Lv 18
  1170, // Lv 19
  1340, // Lv 20
  1530, // Lv 21 — Midnight Abyss
  1740, // Lv 22
  1970, // Lv 23
  2220, // Lv 24
  2490, // Lv 25
  2780, // Lv 26 — Hadal Trench
  3090, // Lv 27
  3420, // Lv 28
  3770, // Lv 29
  4150, // Lv 30
  4800, // Lv 31 — Hadal Ocean Floor (Final Boss)
];

const ZONE_STOPS: readonly [number, number, number, number][] = [
  [0x38e8ff, 0x0cb4e0, 0x0774ae, 0x064472], // Zone 1: Sunlit Shallows
  [0x15aae8, 0x0880c4, 0x064f8a, 0x052e5a], // Zone 2: Coral Gardens
  [0x0d7fa8, 0x085b86, 0x05385e, 0x041f3c], // Zone 3: Kelp Forest
  [0x0b4886, 0x073062, 0x051c40, 0x030e26], // Zone 4: Twilight Drop-off
  [0x062044, 0x04142e, 0x030b1c, 0x020611], // Zone 5: Midnight Abyss
  [0x030b1b, 0x020713, 0x01040c, 0x010207], // Zone 6: Hadal Trench
];

const ZONE_NAMES: readonly string[] = [
  'Sunlit Shallows',
  'Coral Gardens',
  'Kelp Forest',
  'Twilight Drop-off',
  'Midnight Abyss',
  'Hadal Trench',
];

function lerpHex(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const rA = (a >> 16) & 0xff;
  const gA = (a >> 8) & 0xff;
  const bA = a & 0xff;
  const rB = (b >> 16) & 0xff;
  const gB = (b >> 8) & 0xff;
  const bB = b & 0xff;
  const r = Math.round(rA + (rB - rA) * k);
  const g = Math.round(gA + (gB - gA) * k);
  const bl = Math.round(bA + (bB - bA) * k);
  return (r << 16) | (g << 8) | bl;
}

function toCssHex(hex: number): string {
  return `#${(hex & 0xffffff).toString(16).padStart(6, '0')}`;
}

export function levelToDepthMeters(levelNumber: number): number {
  const idx = Math.max(1, Math.min(DEPTH_METERS_BY_LEVEL.length, Math.round(levelNumber))) - 1;
  return DEPTH_METERS_BY_LEVEL[idx];
}

export function levelToZoneLabel(levelNumber: number, isBossDescent = false): string {
  if (isBossDescent || levelNumber > 30) return 'Hadal Ocean Floor';
  const z = Math.min(6, Math.max(1, Math.ceil(levelNumber / 5))) - 1;
  return ZONE_NAMES[z];
}

export function sampleDiveStopsForLevel(
  levelNumber: number,
): [number, number, number, number] {
  const clampedLv = Math.max(1, Math.min(30, levelNumber));
  const depthProgress = (clampedLv - 1) / 29;
  const continuousZone = depthProgress * 5; // 0..5
  const lo = Math.min(5, Math.floor(continuousZone));
  const hi = Math.min(5, lo + 1);
  const frac = continuousZone - lo;
  const a = ZONE_STOPS[lo];
  const b = ZONE_STOPS[hi];
  return [
    lerpHex(a[0], b[0], frac),
    lerpHex(a[1], b[1], frac),
    lerpHex(a[2], b[2], frac),
    lerpHex(a[3], b[3], frac),
  ];
}

export interface DiveTransitionProps {
  fromLevel: number;
  toLevel: number;
  nextLevelName?: string;
  isBossDescent?: boolean;
  durationMs?: number;
  onComplete: () => void;
}

const BUBBLE_COLUMNS = [
  { left: '14%', size: 8, delay: '0s', dur: '1.05s' },
  { left: '24%', size: 12, delay: '0.18s', dur: '1.25s' },
  { left: '37%', size: 7, delay: '0.32s', dur: '0.95s' },
  { left: '47%', size: 14, delay: '0.08s', dur: '1.15s' },
  { left: '53%', size: 10, delay: '0.26s', dur: '1.0s' },
  { left: '64%', size: 9, delay: '0.14s', dur: '1.2s' },
  { left: '76%', size: 13, delay: '0.38s', dur: '1.1s' },
  { left: '86%', size: 8, delay: '0.22s', dur: '0.98s' },
];

const STREAM_LINES = [
  { left: '10%', height: 84, delay: '0s', dur: '0.72s' },
  { left: '21%', height: 110, delay: '0.15s', dur: '0.84s' },
  { left: '33%', height: 72, delay: '0.28s', dur: '0.68s' },
  { left: '68%', height: 96, delay: '0.11s', dur: '0.78s' },
  { left: '79%', height: 120, delay: '0.24s', dur: '0.86s' },
  { left: '90%', height: 78, delay: '0.06s', dur: '0.74s' },
];

export function DiveTransition({
  fromLevel,
  toLevel,
  nextLevelName,
  isBossDescent = false,
  durationMs = DEFAULT_DIVE_TRANSITION_MS,
  onComplete,
}: DiveTransitionProps) {
  const [progress, setProgress] = useState(0);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const finishOnce = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  }, []);

  useEffect(() => {
    // Emit strongly-typed dive_deeper SFX cue on the React<->Phaser eventBus bridge
    eventBus.emit('audio:sfx', { sfx: 'dive_deeper' });

    const safeDuration = Math.max(120, durationMs);
    const stepMs = 50;
    let elapsed = 0;

    const tickId = window.setInterval(() => {
      elapsed = Math.min(safeDuration, elapsed + stepMs);
      setProgress(elapsed / safeDuration);
    }, stepMs);

    const doneId = window.setTimeout(() => {
      setProgress(1);
      finishOnce();
    }, safeDuration);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        finishOnce();
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });

    return () => {
      window.clearInterval(tickId);
      window.clearTimeout(doneId);
      window.removeEventListener('keydown', onKeyDown, { capture: true });
    };
  }, [durationMs, finishOnce]);

  const fromMeters = levelToDepthMeters(fromLevel);
  const toMeters = levelToDepthMeters(isBossDescent ? 31 : toLevel);
  const eased = 1 - Math.pow(1 - progress, 2);
  const currentMeters = Math.round(fromMeters + (toMeters - fromMeters) * eased);

  const fromStops = useMemo(() => sampleDiveStopsForLevel(fromLevel), [fromLevel]);
  const toStops = useMemo(
    () => sampleDiveStopsForLevel(isBossDescent ? 30 : toLevel),
    [isBossDescent, toLevel],
  );

  const activeStops = [
    toCssHex(lerpHex(fromStops[0], toStops[0], eased)),
    toCssHex(lerpHex(fromStops[1], toStops[1], eased)),
    toCssHex(lerpHex(fromStops[2], toStops[2], eased)),
    toCssHex(lerpHex(fromStops[3], toStops[3], eased)),
  ];

  const isDeep = (isBossDescent ? 30 : toLevel) >= 16;
  const zoneLabel = levelToZoneLabel(toLevel, isBossDescent);
  const headline = isBossDescent
    ? 'DESCENDING TO THE OCEAN FLOOR...'
    : 'DIVING DEEPER...';

  const bgGradient = `linear-gradient(180deg, ${activeStops[0]} 0%, ${activeStops[1]} 34%, ${activeStops[2]} 72%, ${activeStops[3]} 100%)`;

  return (
    <div
      className="dive-transition"
      role="dialog"
      aria-label={headline}
      data-testid="dive-transition"
      onClick={finishOnce}
      style={{ background: bgGradient }}
    >
      {/* Upward-rushing water current depth streaks */}
      <div className="dive-transition__streams" aria-hidden="true">
        {STREAM_LINES.map((line, idx) => (
          <span
            key={idx}
            className="dive-transition__streak"
            style={{
              left: line.left,
              height: `${line.height}px`,
              animationDelay: line.delay,
              animationDuration: line.dur,
            }}
          />
        ))}
        {BUBBLE_COLUMNS.map((b, idx) => (
          <span
            key={idx}
            className={`dive-transition__bubble${isDeep ? ' dive-transition__bubble--bio' : ''}`}
            style={{
              left: b.left,
              width: `${b.size}px`,
              height: `${b.size}px`,
              animationDelay: b.delay,
              animationDuration: b.dur,
            }}
          />
        ))}
      </div>

      {/* Boss descent emerging Hadal seabed silhouette & thermal magma glow */}
      {isBossDescent && (
        <div
          className="dive-transition__seabed-preview"
          aria-hidden="true"
          style={{ opacity: 0.3 + eased * 0.7 }}
        />
      )}

      {/* Center stage: downward-swimming scuba diver rig + depth gauge */}
      <div className="dive-transition__content">
        <div className="dive-transition__eyebrow">
          {isBossDescent
            ? 'FINAL DEPTH — HADAL TRENCH SEABED'
            : `LEVEL ${fromLevel} → LEVEL ${toLevel} · ${zoneLabel.toUpperCase()}`}
        </div>

        <h1 className="dive-transition__title">{headline}</h1>

        {nextLevelName && !isBossDescent && (
          <p className="dive-transition__subtitle">{nextLevelName}</p>
        )}
        {isBossDescent && (
          <p className="dive-transition__subtitle">
            Ancient hydrothermal vents &amp; colossal seismic readings detected below
          </p>
        )}

        {/* Articulated downward-diving scuba diver SVG rig */}
        <div className="dive-transition__diver-stage" aria-hidden="true">
          <svg
            className="dive-transition__diver-svg"
            viewBox="0 0 140 190"
            width="132"
            height="180"
          >
            <defs>
              <linearGradient id="diveTorchBeam" x1="0.5" y1="0" x2="0.5" y2="1">
                <stop offset="0%" stopColor="#7ef9ff" stopOpacity={isDeep ? '0.48' : '0.26'} />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="diveWetsuit" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="55%" stopColor="#0284c7" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
            </defs>

            {/* Downward dive-torch cone illuminating deeper water */}
            <polygon points="62,126 78,126 112,188 28,188" fill="url(#diveTorchBeam)" />

            {/* Rising regulator bubbles above tank */}
            <circle className="dive-svg-bubble dive-svg-bubble--1" cx="56" cy="48" r="4.5" />
            <circle className="dive-svg-bubble dive-svg-bubble--2" cx="63" cy="30" r="3.2" />
            <circle className="dive-svg-bubble dive-svg-bubble--3" cx="52" cy="14" r="5.2" />

            {/* Scissor-kicking twin fins at top (propelling diver downward) */}
            <g className="dive-svg-fin dive-svg-fin--left">
              <path
                d="M62,54 C54,34 46,18 48,10 C54,10 61,26 66,52 Z"
                fill="#38bdf8"
                stroke="#bae6fd"
                strokeWidth="1"
              />
            </g>
            <g className="dive-svg-fin dive-svg-fin--right">
              <path
                d="M78,54 C86,34 94,18 92,10 C86,10 79,26 74,52 Z"
                fill="#0284c7"
                stroke="#7dd3fc"
                strokeWidth="1"
              />
            </g>

            {/* Scuba cylinder on diver's back */}
            <rect x="48" y="66" width="13" height="34" rx="5" fill="#cbd5e1" />
            <rect x="48" y="90" width="13" height="5" fill="#facc15" />

            {/* Streamlined wetsuit torso angled straight down */}
            <path
              d="M61,50 C70,48 79,50 81,64 L83,104 C82,115 58,115 57,104 L59,64 Z"
              fill="url(#diveWetsuit)"
            />
            <path
              d="M69,56 L70,104"
              stroke="#7ef9ff"
              strokeWidth="2.2"
              strokeLinecap="round"
            />

            {/* Diver hood + glowing cyan mask looking down */}
            <circle cx="70" cy="115" r="11" fill="#0f172a" />
            <rect
              x="61"
              y="114"
              width="18"
              height="9"
              rx="4"
              fill="#38bdf8"
              stroke="#facc15"
              strokeWidth="1.5"
            />

            {/* Extended harpoon / dive light pointing downward */}
            <line
              x1="78"
              y1="98"
              x2="78"
              y2="136"
              stroke="#e2e8f0"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <polygon points="78,144 73,134 83,134" fill="#7ef9ff" />
          </svg>
        </div>

        {/* Bathymetric depth readout */}
        <div className="dive-transition__gauge">
          <div className="dive-transition__live-depth" data-testid="dive-live-depth">
            {currentMeters}m
          </div>
          <div className="dive-transition__range" data-testid="dive-depth-range">
            DEPTH: {fromMeters}m -&gt; {toMeters}m
          </div>
          <div className="dive-transition__bar" aria-hidden="true">
            <div
              className="dive-transition__bar-fill"
              style={{ transform: `scaleX(${Math.max(0.05, progress)})` }}
            />
          </div>
        </div>

        <button
          type="button"
          className="dive-transition__skip"
          onClick={(e) => {
            e.stopPropagation();
            finishOnce();
          }}
        >
          Skip Dive (Space / Enter)
        </button>
      </div>
    </div>
  );
}
