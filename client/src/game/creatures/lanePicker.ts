/**
 * Soft-Lane Spawn De-Confliction & Piranha School Formation Layout — pure TypeScript.
 *
 * Partitions `[158, viewportH - 96]` into 6 soft horizontal lanes (keeping Lane 0
 * WordPills and armor pips strictly below the top HUD bar even on 82px-tall
 * Anglerfish and 1024px+ viewports) and enforces `>= 84 px` vertical separation
 * against active creatures near the right spawn edge (`x > viewportW - 320`).
 */

export interface ActiveSpawnOccupant {
  readonly x: number;
  readonly y: number;
  readonly halfHeight?: number;
}

export const LANE_COUNT = 6;
export const LANE_TOP_MARGIN_Y = 158;
export const LANE_MARGIN_Y = 96;
export const MIN_LANE_CLEARANCE_PX = 84;
export const SPAWN_DECONFLICT_WINDOW_PX = 320;

/** Compute the evenly spaced lane center Y coordinates inside `[158, viewportH - 96]`. */
export function computeLaneCenters(viewportH: number): number[] {
  const safeH = Number.isFinite(viewportH)
    ? Math.min(8640, Math.max(320, viewportH))
    : 600;
  const top = LANE_TOP_MARGIN_Y;
  const bottom = Math.max(top + MIN_LANE_CLEARANCE_PX, safeH - LANE_MARGIN_Y);
  const span = bottom - top;
  const centers: number[] = [];
  for (let i = 0; i < LANE_COUNT; i++) {
    centers.push(top + (i / (LANE_COUNT - 1)) * span);
  }
  return centers;
}

function evaluateCandidateY(
  cy: number,
  nearSpawn: readonly ActiveSpawnOccupant[],
  safeW: number,
): { rawMinDist: number; weightedScore: number } {
  let rawMinDist = Infinity;
  let weightedScore = Infinity;

  for (const occ of nearSpawn) {
    const rawDist = Math.abs(cy - occ.y);
    if (rawDist < rawMinDist) {
      rawMinDist = rawDist;
    }
    const verticalGap = rawDist - (occ.halfHeight ?? 36);
    const horizontalTravelRelief = Math.max(0, (safeW + 68 - occ.x) * 0.14);
    const score = verticalGap + horizontalTravelRelief;
    if (score < weightedScore) {
      weightedScore = score;
    }
  }

  return { rawMinDist, weightedScore };
}

/**
 * Pick the clearest spawn Y inside `[158, viewportH - 96]` relative to active enemies
 * in `x > viewportW - 320`, enforcing `minClearance >= 84 px` whenever space exists.
 */
export function pickSpawnY(
  viewportW: number,
  viewportH: number,
  occupants: readonly ActiveSpawnOccupant[],
  rng: () => number = Math.random,
): { y: number; laneIndex: number } {
  const safeW = Number.isFinite(viewportW)
    ? Math.min(15360, Math.max(320, viewportW))
    : 800;
  const safeH = Number.isFinite(viewportH)
    ? Math.min(8640, Math.max(320, viewportH))
    : 600;
  const top = LANE_TOP_MARGIN_Y;
  const bottom = Math.max(top + MIN_LANE_CLEARANCE_PX, safeH - LANE_MARGIN_Y);
  const centers = computeLaneCenters(safeH);

  const nearSpawn = occupants.filter((o) => o.x > safeW - SPAWN_DECONFLICT_WINDOW_PX);

  if (nearSpawn.length === 0) {
    const laneIndex = Math.min(LANE_COUNT - 1, Math.floor(rng() * LANE_COUNT));
    const jitter = (rng() * 2 - 1) * 8;
    const y = Math.round(Math.max(top, Math.min(bottom, centers[laneIndex] + jitter)));
    return { y, laneIndex };
  }

  const evals = centers.map((cy, index) => ({
    index,
    y: cy,
    ...evaluateCandidateY(cy, nearSpawn, safeW),
  }));

  const clearLanes = evals.filter((e) => e.rawMinDist >= MIN_LANE_CLEARANCE_PX);

  if (clearLanes.length > 0) {
    const bestScore = Math.max(...clearLanes.map((e) => e.weightedScore));
    const topChoices = clearLanes.filter((e) => e.weightedScore >= bestScore - 4);
    const chosen = topChoices[Math.min(topChoices.length - 1, Math.floor(rng() * topChoices.length))];

    const rawJitter = (rng() * 2 - 1) * 6;
    const jitteredY = Math.max(top, Math.min(bottom, chosen.y + rawJitter));
    const jitterMinDist = Math.min(...nearSpawn.map((o) => Math.abs(jitteredY - o.y)));
    const finalY =
      jitterMinDist >= MIN_LANE_CLEARANCE_PX && jitterMinDist >= chosen.rawMinDist - 2
        ? Math.round(jitteredY)
        : Math.round(chosen.y);

    return { y: finalY, laneIndex: chosen.index };
  }

  // Dense interior scan fallback (e.g. compact 600px height or crowded wave) to
  // find any y in [top, bottom] achieving >= 84px clearance or maximum separation.
  let bestFallbackY = centers[0];
  let bestFallbackRaw = -Infinity;
  let bestFallbackScore = -Infinity;

  for (let probeY = top; probeY <= bottom; probeY += 4) {
    const { rawMinDist, weightedScore } = evaluateCandidateY(probeY, nearSpawn, safeW);
    const meetsTarget = rawMinDist >= MIN_LANE_CLEARANCE_PX;
    const prevMetTarget = bestFallbackRaw >= MIN_LANE_CLEARANCE_PX;

    if (
      (meetsTarget && !prevMetTarget) ||
      (meetsTarget && prevMetTarget && weightedScore > bestFallbackScore) ||
      (!meetsTarget && !prevMetTarget && rawMinDist > bestFallbackRaw)
    ) {
      bestFallbackY = probeY;
      bestFallbackRaw = rawMinDist;
      bestFallbackScore = weightedScore;
    }
  }

  let closestLaneIndex = 0;
  let minLaneDiff = Infinity;
  for (let i = 0; i < centers.length; i++) {
    const d = Math.abs(centers[i] - bestFallbackY);
    if (d < minLaneDiff) {
      minLaneDiff = d;
      closestLaneIndex = i;
    }
  }

  return { y: Math.round(bestFallbackY), laneIndex: closestLaneIndex };
}

export interface PiranhaSchoolMemberSlot {
  readonly index: number;
  readonly spawnX: number;
  readonly y: number;
}

/**
 * Build a staggered V-echelon / ribbon school formation for 3–5 scaled piranhas so
 * every fish has distinct `(spawnX, y)` coordinates, clears the HUD bar, and keeps
 * 21px pills non-overlapping inside `[minPlayableY, maxPlayableY]`.
 */
export function buildPiranhaSchoolSlots(
  count: number,
  anchorSpawnX: number,
  centerY: number,
  viewportH: number,
  boundsOverride?: { readonly minY: number; readonly maxY: number },
): PiranhaSchoolMemberSlot[] {
  const safeCount = Number.isFinite(count) ? Math.max(1, Math.min(6, Math.floor(count))) : 3;
  const safeH = Number.isFinite(viewportH)
    ? Math.min(8640, Math.max(320, viewportH))
    : 600;
  const safeSpawnX = Number.isFinite(anchorSpawnX) ? anchorSpawnX : 868;
  const defaultMinY =
    safeH >= 520 ? LANE_TOP_MARGIN_Y : Math.max(108, Math.round(LANE_TOP_MARGIN_Y * (safeH / 520)));
  const defaultMaxY = Math.max(defaultMinY + 64, safeH - LANE_MARGIN_Y);
  const minY = boundsOverride ? boundsOverride.minY : defaultMinY;
  const maxY = boundsOverride
    ? Math.max(minY, boundsOverride.maxY)
    : defaultMaxY;

  const span = Math.max(0, maxY - minY);
  const safeCenterY = Number.isFinite(centerY) ? centerY : (minY + maxY) / 2;
  const wingLevels = safeCount >= 4 ? 2 : 1;
  const stepY = span > 0 ? Math.min(44, Math.max(8, Math.floor(span / (wingLevels * 2)))) : 0;
  const wingReach = stepY * wingLevels;
  const clampedAnchorY = Math.max(
    minY + Math.min(wingReach, span / 2),
    Math.min(maxY - Math.min(wingReach, span / 2), safeCenterY),
  );

  const offsetsY = [0, -stepY, stepY, -stepY * 2, stepY * 2, 0];
  const slots: PiranhaSchoolMemberSlot[] = [];
  for (let i = 0; i < safeCount; i++) {
    const spawnX = Math.round(safeSpawnX + i * 54);
    const y = Math.round(
      Math.max(minY, Math.min(maxY, clampedAnchorY + offsetsY[i % offsetsY.length])),
    );
    slots.push({ index: i, spawnX, y });
  }
  return slots;
}
