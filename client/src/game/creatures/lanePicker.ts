/**
 * 7-Lane Spawn De-Confliction & Piranha School Formation Layout — pure TypeScript.
 *
 * Partitions `[75, viewportH - 75]` into 7 soft horizontal lanes and scores each
 * candidate lane against active creatures near the right spawn edge (`x > viewportW - 260`)
 * so sprites and floating WordPills never spawn stacked on top of one another.
 */

export interface ActiveSpawnOccupant {
  readonly x: number;
  readonly y: number;
  readonly halfHeight?: number;
}

export const LANE_COUNT = 7;
export const LANE_MARGIN_Y = 75;
export const SPAWN_DECONFLICT_WINDOW_PX = 260;

/** Compute the 7 evenly spaced lane center Y coordinates inside `[75, viewportH - 75]`. */
export function computeLaneCenters(viewportH: number): number[] {
  const safeH = Math.max(240, viewportH);
  const top = LANE_MARGIN_Y;
  const bottom = Math.max(top + 60, safeH - LANE_MARGIN_Y);
  const span = bottom - top;
  const centers: number[] = [];
  for (let i = 0; i < LANE_COUNT; i++) {
    centers.push(top + (i / (LANE_COUNT - 1)) * span);
  }
  return centers;
}

/**
 * Pick the clearest spawn Y among the 7 soft lanes relative to active enemies
 * inside `x > viewportW - 260`, applying bounded lane jitter that preserves clearance.
 */
export function pickSpawnY(
  viewportW: number,
  viewportH: number,
  occupants: readonly ActiveSpawnOccupant[],
  rng: () => number = Math.random,
): { y: number; laneIndex: number } {
  const safeW = Math.max(320, viewportW);
  const safeH = Math.max(240, viewportH);
  const top = LANE_MARGIN_Y;
  const bottom = Math.max(top + 60, safeH - LANE_MARGIN_Y);
  const centers = computeLaneCenters(safeH);

  const nearSpawn = occupants.filter((o) => o.x > safeW - SPAWN_DECONFLICT_WINDOW_PX);

  if (nearSpawn.length === 0) {
    const laneIndex = Math.min(LANE_COUNT - 1, Math.floor(rng() * LANE_COUNT));
    const jitter = (rng() * 2 - 1) * 10;
    const y = Math.round(Math.max(top, Math.min(bottom, centers[laneIndex] + jitter)));
    return { y, laneIndex };
  }

  let bestScore = -Infinity;
  const scores: number[] = [];

  for (let i = 0; i < centers.length; i++) {
    const cy = centers[i];
    let minClearance = Infinity;
    for (const occ of nearSpawn) {
      const verticalGap = Math.abs(cy - occ.y) - (occ.halfHeight ?? 22);
      // Horizontal travel already gained from spawnX adds partial relief when all lanes are busy
      const horizontalTravelRelief = Math.max(0, (safeW + 40 - occ.x) * 0.14);
      const score = verticalGap + horizontalTravelRelief;
      if (score < minClearance) {
        minClearance = score;
      }
    }
    scores.push(minClearance);
    if (minClearance > bestScore) {
      bestScore = minClearance;
    }
  }

  // Tie-break randomly among lanes within 3 px of optimal clearance
  const candidateIndices: number[] = [];
  for (let i = 0; i < scores.length; i++) {
    if (scores[i] >= bestScore - 3) {
      candidateIndices.push(i);
    }
  }

  const laneIndex =
    candidateIndices[Math.min(candidateIndices.length - 1, Math.floor(rng() * candidateIndices.length))];
  const baseCenter = centers[laneIndex];

  // Apply small jitter only if it keeps vertical distance from nearest occupant strong
  const rawJitter = (rng() * 2 - 1) * 8;
  const candidateY = Math.max(top, Math.min(bottom, baseCenter + rawJitter));
  const nearestRawDist = Math.min(...nearSpawn.map((o) => Math.abs(candidateY - o.y)));
  const nearestCenterDist = Math.min(...nearSpawn.map((o) => Math.abs(baseCenter - o.y)));
  const finalY = Math.round(nearestRawDist >= nearestCenterDist - 2 ? candidateY : baseCenter);

  return { y: finalY, laneIndex };
}

export interface PiranhaSchoolMemberSlot {
  readonly index: number;
  readonly spawnX: number;
  readonly y: number;
}

/**
 * Build a staggered V-echelon / ribbon school formation for 3–5 piranhas so
 * every fish has distinct `(spawnX, y)` coordinates and readable single-letter pills.
 */
export function buildPiranhaSchoolSlots(
  count: number,
  anchorSpawnX: number,
  centerY: number,
  viewportH: number,
): PiranhaSchoolMemberSlot[] {
  const safeCount = Math.max(1, Math.min(6, Math.floor(count)));
  const safeH = Math.max(240, viewportH);
  const minY = 64;
  const maxY = Math.max(minY + 80, safeH - 64);

  // Clamp school anchor toward interior if needed so +/- V-wings have room without stacking
  const wingReach = safeCount >= 4 ? 52 : 28;
  const clampedAnchorY = Math.max(
    minY + wingReach,
    Math.min(maxY - wingReach, centerY),
  );

  const offsetsY = [0, -28, 28, -54, 54, 0];
  const slots: PiranhaSchoolMemberSlot[] = [];
  for (let i = 0; i < safeCount; i++) {
    const spawnX = Math.round(anchorSpawnX + i * 38);
    const y = Math.round(
      Math.max(minY, Math.min(maxY, clampedAnchorY + offsetsY[i % offsetsY.length])),
    );
    slots.push({ index: i, spawnX, y });
  }
  return slots;
}
