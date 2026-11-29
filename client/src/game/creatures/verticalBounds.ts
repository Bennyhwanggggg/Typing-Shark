/**
 * Deterministic Playable Vertical Bounds & Smooth Boundary Kinematics — pure TypeScript.
 *
 * Guarantees that every active targetable sea creature (and Boss Level 30 helper /
 * word-torpedo), together with its 21px `WordPill`, multi-word armor pips, and
 * spine-animated body, stays strictly within reachable, HUD-safe vertical water
 * bounds `[minPlayableY, maxPlayableY]` across all viewport sizes, aspect ratios,
 * and campaign levels:
 *   - Neither the creature body nor its `WordPill` / armor pips can ever drift
 *     above the HUD ceiling (`y >= hudSafeTopY`) or off the top/bottom screen edges.
 *   - Pulsatile diagonal drifters (`electric_jellyfish`) smoothly decelerate inside
 *     a soft cushion zone and reverse vertical drift direction (`vy`) at the safe
 *     boundaries instead of flying off-screen or sticking jitterily.
 *   - Sinusoidal / buzz weavers (`hammerhead`, `piranha`) center their wave anchor
 *     inside `[minPlayableY + effAmp, maxPlayableY - effAmp]` so wave offsets never
 *     accumulate unboundedly or flat-clip against boundaries.
 */

export const HUD_SAFE_TOP_Y = 78;
export const BOSS_HUD_SAFE_TOP_Y = 132;
export const DEFAULT_MIN_PLAYABLE_Y = 158;
export const DEFAULT_BOTTOM_MARGIN_Y = 76;
export const BOSS_SEABED_MAX_FRAC = 0.68;
export const SOFT_BOUNDARY_CUSHION_PX = 28;

/** Extra height above `WordPill` top edge when circular multi-word armor pips are rendered. */
export const ARMOR_PIPS_TOP_CLEARANCE_PX = 19;
/** Covers 1.05x primary highlight pop-scale + stroke rounding on 21px WordPills. */
export const PILL_POP_SCALE_MARGIN_PX = 2;

export interface PlayableYBoundsInput {
  readonly viewportH: number;
  readonly bodyHeightPx: number;
  /** Negative Y offset of the `WordPill` center relative to `container.y`. */
  readonly pillOffsetY: number;
  readonly pillHeightPx?: number;
  readonly armorPlateCount?: number;
  readonly bobAmpPx?: number;
  readonly spineFlexPx?: number;
  /** Minimum screen Y allowed for the top edge of the `WordPill` / armor pips. */
  readonly hudSafeTopY?: number;
  /** Minimum lane anchor Y on standard viewports (defaults to `158`). */
  readonly minAnchorFloorY?: number;
  /** Minimum bottom clearance from `viewportH` (defaults to `76`). */
  readonly bottomMarginY?: number;
  /** Optional upper fraction of `viewportH` (e.g. `0.73` above Boss seabed). */
  readonly maxPlayableCeilingFrac?: number;
}

export interface PlayableYBounds {
  readonly minPlayableY: number;
  readonly maxPlayableY: number;
  readonly topVisualExtentPx: number;
  readonly bottomVisualExtentPx: number;
  readonly hudSafeTopY: number;
  readonly bottomSafeFloorY: number;
}

export interface EntityScreenBoundsYInput {
  readonly containerY: number;
  readonly bodyHeightPx: number;
  readonly pillOffsetY: number;
  readonly pillHeightPx?: number;
  readonly armorPlateCount?: number;
  readonly rigViewY?: number;
  readonly pillScale?: number;
}

export interface EntityScreenBoundsY {
  readonly pillTopY: number;
  readonly pillBottomY: number;
  readonly armorPipsTopY: number;
  readonly bodyTopY: number;
  readonly bodyBottomY: number;
  readonly overallTopY: number;
  readonly overallBottomY: number;
}

export interface BoundedDriftStepInput {
  readonly currentY: number;
  readonly dtSec: number;
  readonly speedMagnitudePxPerSec: number;
  readonly driftDirection: -1 | 1;
  readonly bounds: Pick<PlayableYBounds, 'minPlayableY' | 'maxPlayableY'>;
  readonly cushionPx?: number;
}

export interface BoundedDriftStepResult {
  readonly nextY: number;
  readonly effectiveVy: number;
  readonly nextDriftDirection: -1 | 1;
  readonly bounced: boolean;
}

export interface BoundedWaveStepInput {
  readonly anchorY: number;
  readonly currentY: number;
  readonly dtSec: number;
  readonly elapsedSec: number;
  readonly wavePhaseRad: number;
  readonly waveAmpPx: number;
  readonly bounds: Pick<PlayableYBounds, 'minPlayableY' | 'maxPlayableY'>;
}

export interface BoundedWaveStepResult {
  readonly clampedAnchorY: number;
  readonly nextY: number;
  readonly effectiveVy: number;
}

/** Clamp `y` strictly into `[bounds.minPlayableY, bounds.maxPlayableY]`. */
export function clampPlayableY(
  y: number,
  bounds: Pick<PlayableYBounds, 'minPlayableY' | 'maxPlayableY'>,
): number {
  if (!Number.isFinite(y)) {
    return bounds.minPlayableY;
  }
  return Math.max(bounds.minPlayableY, Math.min(bounds.maxPlayableY, y));
}

/**
 * Computes deterministic, HUD-safe and screen-safe `[minPlayableY, maxPlayableY]`
 * bounds for a creature's root `container.y` given its exact body, `WordPill`,
 * and multi-word armor pip geometry.
 */
export function computePlayableYBounds(input: PlayableYBoundsInput): PlayableYBounds {
  const safeViewportH = Math.max(
    180,
    Number.isFinite(input.viewportH) && input.viewportH > 0 ? input.viewportH : 600,
  );
  const bodyH = Math.max(8, input.bodyHeightPx);
  const pillH = Math.max(16, input.pillHeightPx ?? 33);
  const plates = Math.max(1, Math.floor(input.armorPlateCount ?? 1));
  const bobAmp = Math.max(0, input.bobAmpPx ?? 3);
  const spineFlex = Math.max(0, input.spineFlexPx ?? 6);

  const pillHalfH = pillH / 2;
  const pipExtra = plates > 1 ? ARMOR_PIPS_TOP_CLEARANCE_PX : 0;
  const pillTopAboveAnchor =
    Math.max(0, -input.pillOffsetY) + pillHalfH + pipExtra + PILL_POP_SCALE_MARGIN_PX;
  const bodyTopAboveAnchor = bodyH / 2 + bobAmp + spineFlex;
  const topVisualExtentPx = Math.ceil(Math.max(pillTopAboveAnchor, bodyTopAboveAnchor));
  const bottomVisualExtentPx = Math.ceil(bodyH / 2 + bobAmp + spineFlex);

  const requestedHudTop = input.hudSafeTopY ?? HUD_SAFE_TOP_Y;
  const effectiveHudSafeTop =
    safeViewportH >= 520
      ? requestedHudTop
      : Math.max(36, Math.round(requestedHudTop * (safeViewportH / 520)));

  const baseAnchorFloor = input.minAnchorFloorY ?? DEFAULT_MIN_PLAYABLE_Y;
  const effectiveAnchorFloor =
    safeViewportH >= 520 ? baseAnchorFloor : effectiveHudSafeTop + topVisualExtentPx;

  const preferredMinY = Math.max(
    effectiveAnchorFloor,
    effectiveHudSafeTop + topVisualExtentPx,
  );

  const requestedBottomMargin = input.bottomMarginY ?? DEFAULT_BOTTOM_MARGIN_Y;
  const effectiveBottomMargin = Math.max(requestedBottomMargin, bottomVisualExtentPx + 12);
  const bottomByMargin = safeViewportH - effectiveBottomMargin;
  const preferredMaxY =
    input.maxPlayableCeilingFrac !== undefined
      ? Math.min(bottomByMargin, Math.round(safeViewportH * input.maxPlayableCeilingFrac))
      : bottomByMargin;

  // Hard physical screen edges so even extreme compressed viewports never clip off-canvas
  const hardScreenMinY = topVisualExtentPx + 4;
  const hardScreenMaxY = Math.max(hardScreenMinY, safeViewportH - bottomVisualExtentPx - 4);

  let minPlayableY: number;
  let maxPlayableY: number;

  if (preferredMinY <= preferredMaxY) {
    minPlayableY = Math.max(hardScreenMinY, preferredMinY);
    maxPlayableY = Math.max(minPlayableY, Math.min(hardScreenMaxY, preferredMaxY));
  } else {
    const midY = Math.round((hardScreenMinY + hardScreenMaxY) / 2);
    minPlayableY = Math.min(Math.max(hardScreenMinY, preferredMinY), midY);
    maxPlayableY = Math.max(
      minPlayableY,
      Math.min(hardScreenMaxY, Math.max(preferredMaxY, midY)),
    );
  }

  return {
    minPlayableY,
    maxPlayableY,
    topVisualExtentPx,
    bottomVisualExtentPx,
    hudSafeTopY: effectiveHudSafeTop,
    bottomSafeFloorY: Math.min(safeViewportH, maxPlayableY + bottomVisualExtentPx),
  };
}

/**
 * Evaluates exact world-space vertical bounding edges of a creature's body,
 * `WordPill`, and optional multi-word armor pips for bounds verification.
 */
export function computeEntityScreenBoundsY(
  input: EntityScreenBoundsYInput,
): EntityScreenBoundsY {
  const pillH = input.pillHeightPx ?? 33;
  const scale = input.pillScale ?? 1;
  const plates = input.armorPlateCount ?? 1;
  const pillCenterY = input.containerY + input.pillOffsetY;
  const halfPillH = (pillH * scale) / 2;
  const pillTopY = pillCenterY - halfPillH;
  const pillBottomY = pillCenterY + halfPillH;

  const pipCenterRel = -(Math.round(pillH / 2) + 11) * scale;
  const pipOuterRadius = 7.5 * scale;
  const armorPipsTopY =
    plates > 1 ? pillCenterY + pipCenterRel - pipOuterRadius : pillTopY;

  const bodyCenterY = input.containerY + (input.rigViewY ?? 0);
  const halfBodyH = input.bodyHeightPx / 2;
  const bodyTopY = bodyCenterY - halfBodyH;
  const bodyBottomY = bodyCenterY + halfBodyH;

  return {
    pillTopY,
    pillBottomY,
    armorPipsTopY,
    bodyTopY,
    bodyBottomY,
    overallTopY: Math.min(armorPipsTopY, pillTopY, bodyTopY),
    overallBottomY: Math.max(pillBottomY, bodyBottomY),
  };
}

/**
 * Advances a vertical drifter (`electric_jellyfish`) inside `[minPlayableY, maxPlayableY]`
 * with smooth cushion deceleration and natural direction reversal at both boundaries,
 * eliminating off-screen upward escape and boundary jitter.
 */
export function stepBoundedDriftY(input: BoundedDriftStepInput): BoundedDriftStepResult {
  const { bounds, driftDirection } = input;
  const startY = clampPlayableY(input.currentY, bounds);
  const span = bounds.maxPlayableY - bounds.minPlayableY;

  if (input.dtSec <= 0 || !Number.isFinite(input.dtSec) || span <= 0.5) {
    return {
      nextY: startY,
      effectiveVy: 0,
      nextDriftDirection: driftDirection,
      bounced: false,
    };
  }

  const speedMag = Math.max(0, input.speedMagnitudePxPerSec);
  const cushion = Math.min(input.cushionPx ?? SOFT_BOUNDARY_CUSHION_PX, span * 0.4);
  const distToWall =
    driftDirection < 0
      ? startY - bounds.minPlayableY
      : bounds.maxPlayableY - startY;

  // Already at the boundary facing outward -> smoothly reverse inward immediately
  if (distToWall <= 0.5) {
    const reversedDir: -1 | 1 = driftDirection < 0 ? 1 : -1;
    const stepInward = reversedDir * speedMag * 0.28 * input.dtSec;
    const nextY = clampPlayableY(startY + stepInward, bounds);
    return {
      nextY,
      effectiveVy: (nextY - startY) / input.dtSec,
      nextDriftDirection: reversedDir,
      bounced: true,
    };
  }

  let damping = 1.0;
  if (cushion > 0 && distToWall < cushion) {
    const u = Math.max(0, Math.min(1, distToWall / cushion));
    const smooth = u * u * (3 - 2 * u);
    damping = 0.22 + 0.78 * smooth;
  }

  const proposedY = startY + driftDirection * speedMag * damping * input.dtSec;

  if (driftDirection < 0 && proposedY <= bounds.minPlayableY + 0.5) {
    const nextY = bounds.minPlayableY;
    return {
      nextY,
      effectiveVy: (nextY - startY) / input.dtSec,
      nextDriftDirection: 1,
      bounced: true,
    };
  }

  if (driftDirection > 0 && proposedY >= bounds.maxPlayableY - 0.5) {
    const nextY = bounds.maxPlayableY;
    return {
      nextY,
      effectiveVy: (nextY - startY) / input.dtSec,
      nextDriftDirection: -1,
      bounced: true,
    };
  }

  const nextY = clampPlayableY(proposedY, bounds);
  return {
    nextY,
    effectiveVy: (nextY - startY) / input.dtSec,
    nextDriftDirection: driftDirection,
    bounced: false,
  };
}

/**
 * Evaluates a bounded sinusoidal wave (`hammerhead` S-weave or `piranha` school buzz)
 * around a safe interior anchor inside `[minPlayableY + effAmp, maxPlayableY - effAmp]`,
 * ensuring zero unbounded `vy` drift, zero frame-0 snap, and zero boundary sticking.
 */
export function stepBoundedWaveY(input: BoundedWaveStepInput): BoundedWaveStepResult {
  const { bounds } = input;
  const prevY = clampPlayableY(input.currentY, bounds);
  const span = Math.max(0, bounds.maxPlayableY - bounds.minPlayableY);
  const effectiveAmp = Math.min(Math.max(0, input.waveAmpPx), span * 0.45);

  const minCenterY = bounds.minPlayableY + effectiveAmp;
  const maxCenterY = Math.max(minCenterY, bounds.maxPlayableY - effectiveAmp);
  const clampedAnchorY = Math.max(minCenterY, Math.min(maxCenterY, input.anchorY));

  if (input.dtSec <= 0 || !Number.isFinite(input.dtSec) || effectiveAmp <= 0) {
    return {
      clampedAnchorY,
      nextY: clampedAnchorY,
      effectiveVy: 0,
    };
  }

  // Smooth 180 ms ramp-in from exact spawn anchor eliminates frame-1 phase jumps
  const onsetEnvelope = Math.min(1, Math.max(0, input.elapsedSec / 0.18));
  const rawY = clampedAnchorY + effectiveAmp * onsetEnvelope * Math.sin(input.wavePhaseRad);
  const nextY = clampPlayableY(rawY, bounds);
  const effectiveVy = (nextY - prevY) / input.dtSec;

  return {
    clampedAnchorY,
    nextY,
    effectiveVy,
  };
}

/**
 * Sanitizes any candidate word so active creatures are always 100% typeable via
 * `[a-z]` keyboard input in `TypingSystem`.
 */
export function sanitizeTypeableWord(raw: string | undefined, fallback = 'shark'): string {
  const cleaned = (raw ?? '').trim().toLowerCase().replace(/[^a-z]/g, '');
  return cleaned.length > 0 ? cleaned : fallback;
}
