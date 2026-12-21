import {
  FINGER_META,
  KEYBOARD_LAYOUT_METRICS,
  type FingerId,
  type FingerPose,
  type FingerVisualState,
  type HandSide,
} from '../../keyboard/keyboardModel';

interface HandOverlaySvgProps {
  fingerPoses: Readonly<Record<FingerId, FingerPose>>;
}

interface FingerAnchor {
  readonly id: FingerId;
  readonly hand: HandSide;
  readonly knuckleX: number;
  readonly knuckleY: number;
  readonly baseHalfWidth: number;
  readonly tipHalfWidth: number;
}

/**
 * Ergonomic knuckle origins anchored seamlessly onto left/right translucent
 * palms in `KEYBOARD_LAYOUT_METRICS` space (`1000 x 268`), aligned with home
 * row `A S D F` + left Space and `J K L ;` + right Space.
 */
const LEFT_HAND_ANCHORS: readonly FingerAnchor[] = [
  { id: 'left-pinky', hand: 'left', knuckleX: 164, knuckleY: 208, baseHalfWidth: 12.5, tipHalfWidth: 10.5 },
  { id: 'left-ring', hand: 'left', knuckleX: 218, knuckleY: 199, baseHalfWidth: 14, tipHalfWidth: 11.5 },
  { id: 'left-middle', hand: 'left', knuckleX: 278, knuckleY: 195, baseHalfWidth: 14.5, tipHalfWidth: 12 },
  { id: 'left-index', hand: 'left', knuckleX: 336, knuckleY: 201, baseHalfWidth: 14.5, tipHalfWidth: 12 },
  { id: 'left-thumb', hand: 'left', knuckleX: 344, knuckleY: 230, baseHalfWidth: 14, tipHalfWidth: 12 },
];

const RIGHT_HAND_ANCHORS: readonly FingerAnchor[] = [
  { id: 'right-thumb', hand: 'right', knuckleX: 590, knuckleY: 230, baseHalfWidth: 14, tipHalfWidth: 12 },
  { id: 'right-index', hand: 'right', knuckleX: 564, knuckleY: 201, baseHalfWidth: 14.5, tipHalfWidth: 12 },
  { id: 'right-middle', hand: 'right', knuckleX: 623, knuckleY: 195, baseHalfWidth: 14.5, tipHalfWidth: 12 },
  { id: 'right-ring', hand: 'right', knuckleX: 683, knuckleY: 199, baseHalfWidth: 14, tipHalfWidth: 11.5 },
  { id: 'right-pinky', hand: 'right', knuckleX: 737, knuckleY: 208, baseHalfWidth: 12.5, tipHalfWidth: 10.5 },
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Computes a gentle ergonomic palm follow-shift when a finger on that hand
 * reaches far off home row (e.g. Shift, Backspace, or Number row), while
 * keeping fingertip placement locked strictly onto the exact target key center.
 */
function computePalmShift(
  anchors: readonly FingerAnchor[],
  fingerPoses: Readonly<Record<FingerId, FingerPose>>,
): { dx: number; dy: number } {
  let sumDx = 0;
  let sumDy = 0;
  let activeCount = 0;

  for (const anchor of anchors) {
    const pose = fingerPoses[anchor.id];
    if (pose.state !== 'idle' && pose.isReaching) {
      sumDx += pose.tipX - pose.restX;
      sumDy += pose.tipY - pose.restY;
      activeCount++;
    }
  }

  if (activeCount === 0) return { dx: 0, dy: 0 };

  return {
    dx: clamp((sumDx / activeCount) * 0.2, -22, 22),
    dy: clamp((sumDy / activeCount) * 0.12, -10, 4),
  };
}

/**
 * Builds a smooth tapered anatomical finger capsule from `(kx, ky)` to `(tx, ty)`
 * with full semicircular rounded caps at both the fingertip and knuckle base so
 * active fingers join the palm smoothly without flat edges.
 */
function buildFingerPath(
  kx: number,
  ky: number,
  tx: number,
  ty: number,
  baseHalfWidth: number,
  tipHalfWidth: number,
): {
  bodyPath: string;
  creaseLine: { x1: number; y1: number; x2: number; y2: number };
  nailArc: string;
} {
  const rawDx = tx - kx;
  const rawDy = ty - ky;
  const dist = Math.hypot(rawDx, rawDy) || 1;
  const ux = rawDx / dist;
  const uy = rawDy / dist;
  const nx = -uy;
  const ny = ux;

  const bLx = kx + nx * baseHalfWidth;
  const bLy = ky + ny * baseHalfWidth;
  const bRx = kx - nx * baseHalfWidth;
  const bRy = ky - ny * baseHalfWidth;

  const tLx = tx + nx * tipHalfWidth;
  const tLy = ty + ny * tipHalfWidth;
  const tRx = tx - nx * tipHalfWidth;
  const tRy = ty - ny * tipHalfWidth;

  const midFactor = 0.52;
  const midHalf = (baseHalfWidth + tipHalfWidth) * 0.5;
  const mLx = kx + rawDx * midFactor + nx * midHalf;
  const mLy = ky + rawDy * midFactor + ny * midHalf;
  const mRx = kx + rawDx * midFactor - nx * midHalf;
  const mRy = ky + rawDy * midFactor - ny * midHalf;

  const bodyPath = [
    `M ${bLx.toFixed(1)} ${bLy.toFixed(1)}`,
    `Q ${mLx.toFixed(1)} ${mLy.toFixed(1)} ${tLx.toFixed(1)} ${tLy.toFixed(1)}`,
    `A ${tipHalfWidth.toFixed(1)} ${tipHalfWidth.toFixed(1)} 0 1 0 ${tRx.toFixed(1)} ${tRy.toFixed(1)}`,
    `Q ${mRx.toFixed(1)} ${mRy.toFixed(1)} ${bRx.toFixed(1)} ${bRy.toFixed(1)}`,
    `A ${baseHalfWidth.toFixed(1)} ${baseHalfWidth.toFixed(1)} 0 1 0 ${bLx.toFixed(1)} ${bLy.toFixed(1)}`,
    'Z',
  ].join(' ');

  const cX = kx + rawDx * 0.5;
  const cY = ky + rawDy * 0.5;
  const creaseHalf = midHalf * 0.54;
  const creaseLine = {
    x1: cX + nx * creaseHalf,
    y1: cY + ny * creaseHalf,
    x2: cX - nx * creaseHalf,
    y2: cY - ny * creaseHalf,
  };

  const nailR = tipHalfWidth * 0.62;
  const nailBaseX = tx + ux * (tipHalfWidth * 0.24);
  const nailBaseY = ty + uy * (tipHalfWidth * 0.24);
  const nLx = nailBaseX + nx * nailR;
  const nLy = nailBaseY + ny * nailR;
  const nRx = nailBaseX - nx * nailR;
  const nRy = nailBaseY - ny * nailR;
  const nailArc = `M ${nLx.toFixed(1)} ${nLy.toFixed(1)} A ${nailR.toFixed(1)} ${nailR.toFixed(1)} 0 1 0 ${nRx.toFixed(1)} ${nRy.toFixed(1)}`;

  return { bodyPath, creaseLine, nailArc };
}

interface FingerVisualStyle {
  readonly fill: string;
  readonly fillOpacity: number;
  readonly stroke: string;
  readonly strokeOpacity: number;
  readonly strokeWidth: number;
  readonly ringStroke: string;
  readonly haloFill: string | null;
}

function resolveOverlayFingerStyle(
  fingerId: FingerId,
  state: FingerVisualState,
): FingerVisualStyle {
  const zoneColor = FINGER_META[fingerId].color;

  switch (state) {
    case 'pressed-correct':
      return {
        fill: '#34d399',
        fillOpacity: 0.3,
        stroke: '#ecfdf5',
        strokeOpacity: 0.96,
        strokeWidth: 2.6,
        ringStroke: '#a7f3d0',
        haloFill: '#34d399',
      };
    case 'pressed-wrong':
      return {
        fill: '#fb7185',
        fillOpacity: 0.32,
        stroke: '#fff1f2',
        strokeOpacity: 0.96,
        strokeWidth: 2.6,
        ringStroke: '#fda4af',
        haloFill: '#f43f5e',
      };
    case 'pressed-neutral':
      return {
        fill: '#38bdf8',
        fillOpacity: 0.28,
        stroke: '#f0f9ff',
        strokeOpacity: 0.92,
        strokeWidth: 2.4,
        ringStroke: '#bae6fd',
        haloFill: '#38bdf8',
      };
    case 'expected':
      return {
        fill: zoneColor,
        fillOpacity: 0.26,
        stroke: '#ffffff',
        strokeOpacity: 0.94,
        strokeWidth: 2.4,
        ringStroke: '#ffffff',
        haloFill: zoneColor,
      };
    default:
      return {
        fill: zoneColor,
        fillOpacity: 0.13,
        stroke: zoneColor,
        strokeOpacity: 0.58,
        strokeWidth: 1.65,
        ringStroke: zoneColor,
        haloFill: null,
      };
  }
}

export function HandOverlaySvg({ fingerPoses }: HandOverlaySvgProps) {
  const leftShift = computePalmShift(LEFT_HAND_ANCHORS, fingerPoses);
  const rightShift = computePalmShift(RIGHT_HAND_ANCHORS, fingerPoses);

  const renderHand = (
    side: HandSide,
    anchors: readonly FingerAnchor[],
    shift: { dx: number; dy: number },
    palmPath: string,
    knuckleArcPath: string,
    labelX: number,
  ) => {
    // Draw idle fingers first so active reaching fingers always render crisp on top
    const orderedAnchors = [...anchors].sort((a, b) => {
      const aActive = fingerPoses[a.id].state !== 'idle' ? 1 : 0;
      const bActive = fingerPoses[b.id].state !== 'idle' ? 1 : 0;
      return aActive - bActive;
    });

    return (
      <g
        data-testid={`hand-${side}`}
        className={`ka-overlay-hand ka-overlay-hand--${side}`}
        aria-label={`${side === 'left' ? 'Left' : 'Right'} translucent hand guide`}
      >
        {/* Translucent ergonomic palm/wrist silhouette resting with bottom breathing room inside viewBox */}
        <g
          className="ka-overlay-palm"
          transform={`translate(${shift.dx.toFixed(1)} ${shift.dy.toFixed(1)})`}
        >
          <path
            data-testid={`palm-${side}`}
            d={palmPath}
            fill="url(#ka-overlay-palm-grad)"
            stroke="rgba(125, 211, 252, 0.52)"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d={knuckleArcPath}
            fill="none"
            stroke="rgba(186, 230, 253, 0.28)"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <text
            data-testid={`palm-label-${side}`}
            x={labelX}
            y={249.5}
            textAnchor="middle"
            fill="rgba(224, 242, 254, 0.85)"
            fontSize="13"
            fontWeight="800"
            fontFamily="Inter, system-ui, sans-serif"
            letterSpacing="0.1em"
          >
            {side === 'left' ? 'L' : 'R'}
          </text>
        </g>

        {/* 5 individually articulated translucent fingers */}
        {orderedAnchors.map((anchor) => {
          const pose = fingerPoses[anchor.id];
          const isActive = pose.state !== 'idle';
          const style = resolveOverlayFingerStyle(anchor.id, pose.state);
          const kx = anchor.knuckleX + shift.dx;
          const ky = anchor.knuckleY + shift.dy;
          const maskId = `ka-tip-window-${anchor.id}`;

          const { bodyPath, creaseLine, nailArc } = buildFingerPath(
            kx,
            ky,
            pose.tipX,
            pose.tipY,
            anchor.baseHalfWidth,
            anchor.tipHalfWidth,
          );

          return (
            <g
              key={anchor.id}
              data-testid={`finger-${anchor.id}`}
              data-finger-id={anchor.id}
              data-finger-state={pose.state}
              data-target-key={pose.targetKeyId}
              data-reaching={pose.isReaching ? 'true' : 'false'}
              data-tip-x={pose.tipX.toFixed(1)}
              data-tip-y={pose.tipY.toFixed(1)}
              className={`ka-overlay-finger ka-overlay-finger--${pose.state}`}
            >
              {/* Cutout mask on active finger so the keycap glyph inside the fingertip stays 100% razor-sharp */}
              {isActive && (
                <mask id={maskId}>
                  <rect
                    x="0"
                    y="0"
                    width={KEYBOARD_LAYOUT_METRICS.width}
                    height={KEYBOARD_LAYOUT_METRICS.overlayHeight}
                    fill="#ffffff"
                  />
                  <circle cx={pose.tipX} cy={pose.tipY} r={12.5} fill="#000000" />
                </mask>
              )}

              {/* Subtle reach guide trail from home-row rest to reached key */}
              {isActive && pose.isReaching && (
                <line
                  x1={pose.restX}
                  y1={pose.restY}
                  x2={pose.tipX}
                  y2={pose.tipY}
                  stroke={style.haloFill ?? style.stroke}
                  strokeOpacity="0.52"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                  strokeLinecap="round"
                  mask={`url(#${maskId})`}
                />
              )}

              {/* Translucent articulated finger silhouette */}
              <path
                d={bodyPath}
                fill={style.fill}
                fillOpacity={style.fillOpacity}
                stroke={style.stroke}
                strokeOpacity={style.strokeOpacity}
                strokeWidth={style.strokeWidth}
                strokeLinejoin="round"
                mask={isActive ? `url(#${maskId})` : undefined}
              />

              {/* Subtle knuckle joint crease */}
              <line
                x1={creaseLine.x1}
                y1={creaseLine.y1}
                x2={creaseLine.x2}
                y2={creaseLine.y2}
                stroke={isActive ? 'rgba(255, 255, 255, 0.42)' : 'rgba(226, 242, 255, 0.24)'}
                strokeWidth="1.25"
                strokeLinecap="round"
              />

              {/* Subtle leading-edge nail crescent */}
              <path
                d={nailArc}
                fill="none"
                stroke={isActive ? 'rgba(255, 255, 255, 0.72)' : 'rgba(226, 242, 255, 0.34)'}
                strokeWidth={isActive ? '1.7' : '1.2'}
                strokeLinecap="round"
              />

              {/* Outer soft glow halo strictly outside the keycap center */}
              {style.haloFill && (
                <circle
                  cx={pose.tipX}
                  cy={pose.tipY}
                  r={18.5}
                  fill="none"
                  stroke={style.haloFill}
                  strokeOpacity="0.5"
                  strokeWidth="3.2"
                  filter="url(#ka-overlay-glow)"
                />
              )}

              {/* Crisp hollow fingertip reticle centered on target key */}
              <circle
                data-testid={`fingertip-${anchor.id}`}
                cx={pose.tipX}
                cy={pose.tipY}
                r={isActive ? 14.5 : 8.5}
                fill="none"
                stroke={style.ringStroke}
                strokeOpacity={isActive ? 0.94 : 0.48}
                strokeWidth={isActive ? 2.2 : 1.3}
              />
            </g>
          );
        })}
      </g>
    );
  };

  // Sculpted left palm sitting comfortably inside viewBox (y <= 255 -> >= 13 units of bottom margin)
  const leftPalmPath =
    'M 148 212 C 154 196, 214 189, 278 189 C 324 189, 354 199, 361 218 C 366 232, 362 248, 348 255 L 176 255 C 156 249, 143 232, 148 212 Z';
  const leftKnuckleArc = 'M 170 213 Q 252 198 334 208';

  // Sculpted right palm sitting comfortably inside viewBox (y <= 255 -> >= 13 units of bottom margin)
  const rightPalmPath =
    'M 539 218 C 546 199, 576 189, 623 189 C 687 189, 747 196, 753 212 C 758 232, 745 249, 725 255 L 552 255 C 538 248, 534 232, 539 218 Z';
  const rightKnuckleArc = 'M 566 208 Q 648 198 730 213';

  return (
    <svg
      className="ka-hand-overlay"
      data-testid="ka-hand-overlay"
      viewBox={`0 0 ${KEYBOARD_LAYOUT_METRICS.width} ${KEYBOARD_LAYOUT_METRICS.overlayHeight}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Translucent hands overlaid on QWERTY keyboard"
      aria-hidden="false"
    >
      <defs>
        <linearGradient id="ka-overlay-palm-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#0f2f57" stopOpacity="0.34" />
        </linearGradient>
        <filter id="ka-overlay-glow" x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="2.8" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {renderHand('left', LEFT_HAND_ANCHORS, leftShift, leftPalmPath, leftKnuckleArc, 254)}
      {renderHand('right', RIGHT_HAND_ANCHORS, rightShift, rightPalmPath, rightKnuckleArc, 647)}
    </svg>
  );
}
