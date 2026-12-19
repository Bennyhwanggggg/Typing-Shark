import {
  FINGER_META,
  type FingerId,
  type FingerVisualState,
  type HandSide,
} from '../../keyboard/keyboardModel';

interface HandGuideSvgProps {
  side: HandSide;
  fingerStates: Readonly<Record<FingerId, FingerVisualState>>;
}

interface FingerGeometry {
  readonly id: FingerId;
  readonly shortName: string;
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
  readonly tipX: number;
  readonly tipY: number;
  readonly angleDeg: number;
  readonly nailRx: number;
  readonly nailRy: number;
}

/**
 * Left hand geometry in viewBox `0 0 180 165`.
 * Right hand mirrors horizontally around x = 90 (`transform="translate(180 0) scale(-1 1)"`).
 */
const LEFT_FINGERS: readonly FingerGeometry[] = [
  {
    id: 'left-pinky',
    shortName: 'P',
    cx: 32,
    cy: 64,
    rx: 9.5,
    ry: 28,
    tipX: 28,
    tipY: 40,
    angleDeg: -10,
    nailRx: 5.5,
    nailRy: 6.5,
  },
  {
    id: 'left-ring',
    shortName: 'R',
    cx: 56,
    cy: 48,
    rx: 10.5,
    ry: 35,
    tipX: 54,
    tipY: 18,
    angleDeg: -4,
    nailRx: 6,
    nailRy: 7.5,
  },
  {
    id: 'left-middle',
    shortName: 'M',
    cx: 83,
    cy: 42,
    rx: 11,
    ry: 38,
    tipX: 83,
    tipY: 9,
    angleDeg: 0,
    nailRx: 6.3,
    nailRy: 7.8,
  },
  {
    id: 'left-index',
    shortName: 'I',
    cx: 110,
    cy: 50,
    rx: 11,
    ry: 35,
    tipX: 112,
    tipY: 20,
    angleDeg: 5,
    nailRx: 6.2,
    nailRy: 7.5,
  },
  {
    id: 'left-thumb',
    shortName: 'T',
    cx: 145,
    cy: 104,
    rx: 11.5,
    ry: 28,
    tipX: 160,
    tipY: 84,
    angleDeg: 38,
    nailRx: 6.5,
    nailRy: 7.2,
  },
];

const RIGHT_ID_MAP: Readonly<Record<FingerId, FingerId>> = {
  'left-pinky': 'right-pinky',
  'left-ring': 'right-ring',
  'left-middle': 'right-middle',
  'left-index': 'right-index',
  'left-thumb': 'right-thumb',
  'right-thumb': 'right-thumb',
  'right-index': 'right-index',
  'right-middle': 'right-middle',
  'right-ring': 'right-ring',
  'right-pinky': 'right-pinky',
};

function resolveFingerColors(
  fingerId: FingerId,
  state: FingerVisualState,
): {
  fill: string;
  stroke: string;
  strokeWidth: number;
  haloColor: string | null;
  nailFill: string;
  opacity: number;
} {
  const zoneColor = FINGER_META[fingerId].color;

  switch (state) {
    case 'pressed-correct':
      return {
        fill: '#34d399',
        stroke: '#ecfdf5',
        strokeWidth: 2.5,
        haloColor: '#34d399',
        nailFill: 'rgba(236, 253, 245, 0.85)',
        opacity: 1,
      };
    case 'pressed-wrong':
      return {
        fill: '#fb7185',
        stroke: '#fff1f2',
        strokeWidth: 2.5,
        haloColor: '#f43f5e',
        nailFill: 'rgba(255, 241, 242, 0.85)',
        opacity: 1,
      };
    case 'pressed-neutral':
      return {
        fill: '#38bdf8',
        stroke: '#f0f9ff',
        strokeWidth: 2.3,
        haloColor: '#38bdf8',
        nailFill: 'rgba(240, 249, 255, 0.8)',
        opacity: 1,
      };
    case 'expected':
      return {
        fill: zoneColor,
        stroke: '#ffffff',
        strokeWidth: 2.4,
        haloColor: zoneColor,
        nailFill: 'rgba(255, 255, 255, 0.78)',
        opacity: 1,
      };
    default:
      return {
        fill: `${zoneColor}2b`,
        stroke: `${zoneColor}aa`,
        strokeWidth: 1.5,
        haloColor: null,
        nailFill: 'rgba(226, 242, 255, 0.16)',
        opacity: 0.92,
      };
  }
}

export function HandGuideSvg({ side, fingerStates }: HandGuideSvgProps) {
  const isRight = side === 'right';
  const sideFingerIds: FingerId[] = isRight
    ? ['right-thumb', 'right-index', 'right-middle', 'right-ring', 'right-pinky']
    : ['left-pinky', 'left-ring', 'left-middle', 'left-index', 'left-thumb'];

  const activeFingers = sideFingerIds.filter((id) => fingerStates[id] !== 'idle');
  const activeCaption =
    activeFingers.length > 0
      ? activeFingers.map((id) => FINGER_META[id].shortLabel).join(' + ')
      : isRight
        ? 'Right Hand'
        : 'Left Hand';

  const hasUrgentState = activeFingers.some(
    (id) => fingerStates[id] === 'pressed-wrong',
  );
  const hasCorrectState = activeFingers.some(
    (id) => fingerStates[id] === 'pressed-correct',
  );

  return (
    <div
      className={`ka-hand ka-hand--${side}`}
      data-testid={`hand-${side}`}
      aria-label={`${isRight ? 'Right' : 'Left'} hand finger guide`}
    >
      <svg
        className="ka-hand__svg"
        viewBox="0 0 180 165"
        role="img"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`ka-palm-grad-${side}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0f2f57" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#071931" stopOpacity="0.98" />
          </linearGradient>
          <filter id={`ka-glow-${side}`} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g transform={isRight ? 'translate(180 0) scale(-1 1)' : undefined}>
          {/* Sculpted palm + wrist base */}
          <path
            d="M 24 88 C 22 72, 34 65, 76 64 C 116 64, 130 74, 132 95 C 134 114, 128 134, 115 147 L 112 160 L 42 160 L 38 147 C 27 133, 25 112, 24 88 Z"
            fill={`url(#ka-palm-grad-${side})`}
            stroke="rgba(103, 232, 249, 0.42)"
            strokeWidth="1.8"
          />

          {/* Subtle palm knuckle contour arc */}
          <path
            d="M 35 90 Q 78 78 121 92"
            fill="none"
            stroke="rgba(125, 211, 252, 0.22)"
            strokeWidth="1.4"
            strokeLinecap="round"
          />

          {/* 5 individually highlighted fingers */}
          {LEFT_FINGERS.map((geom) => {
            const actualId = isRight ? RIGHT_ID_MAP[geom.id] : geom.id;
            const state = fingerStates[actualId];
            const colors = resolveFingerColors(actualId, state);
            const isActive = state !== 'idle';

            return (
              <g
                key={actualId}
                data-testid={`finger-${actualId}`}
                data-finger-id={actualId}
                data-finger-state={state}
                className={`ka-finger ka-finger--${state}`}
              >
                {colors.haloColor && (
                  <circle
                    cx={geom.tipX}
                    cy={geom.tipY}
                    r={16}
                    fill={colors.haloColor}
                    fillOpacity="0.28"
                    filter={`url(#ka-glow-${side})`}
                  />
                )}

                <g
                  transform={`rotate(${geom.angleDeg} ${geom.cx} ${geom.cy})`}
                  opacity={colors.opacity}
                >
                  <rect
                    x={geom.cx - geom.rx}
                    y={geom.cy - geom.ry}
                    width={geom.rx * 2}
                    height={geom.ry * 2}
                    rx={geom.rx}
                    ry={geom.rx}
                    fill={colors.fill}
                    stroke={colors.stroke}
                    strokeWidth={colors.strokeWidth}
                    filter={isActive ? `url(#ka-glow-${side})` : undefined}
                  />
                  {/* Fingernail highlight */}
                  <ellipse
                    cx={geom.cx}
                    cy={geom.cy - geom.ry + geom.nailRy + 3}
                    rx={geom.nailRx}
                    ry={geom.nailRy}
                    fill={colors.nailFill}
                  />
                  {/* Joint crease */}
                  <line
                    x1={geom.cx - geom.rx * 0.52}
                    y1={geom.cy}
                    x2={geom.cx + geom.rx * 0.52}
                    y2={geom.cy}
                    stroke="rgba(255, 255, 255, 0.24)"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                </g>

                {isActive && (
                  <circle
                    cx={geom.tipX}
                    cy={geom.tipY}
                    r={5}
                    fill="#ffffff"
                    fillOpacity="0.92"
                  />
                )}
              </g>
            );
          })}
        </g>

        {/* Upright L / R palm badge */}
        <text
          x={isRight ? 102 : 78}
          y={128}
          textAnchor="middle"
          fill="rgba(186, 230, 253, 0.72)"
          fontSize="16"
          fontWeight="800"
          fontFamily="Inter, system-ui, sans-serif"
          letterSpacing="0.08em"
        >
          {isRight ? 'R' : 'L'}
        </text>
      </svg>

      <div
        className={`ka-hand__caption${
          hasUrgentState
            ? ' is-wrong'
            : hasCorrectState
              ? ' is-correct'
              : activeFingers.length > 0
                ? ' is-active'
                : ''
        }`}
        data-testid={`hand-caption-${side}`}
      >
        {activeCaption}
      </div>
    </div>
  );
}
