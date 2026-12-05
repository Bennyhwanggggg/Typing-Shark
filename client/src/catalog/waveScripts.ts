import type { VariantWeights } from '../types/dto';

export type WaveBeatKind = 'warmup' | 'specialty' | 'swarm' | 'climax';

export type CreatureArchetypeKey =
  | 'reef_shark'
  | 'piranha'
  | 'electric_jellyfish'
  | 'barracuda'
  | 'great_white'
  | 'hammerhead'
  | 'tiger_shark'
  | 'anglerfish';

export interface ZoneProfile {
  zoneNumber: 1 | 2 | 3 | 4 | 5 | 6;
  zoneName: string;
  depthRangeMeters: readonly [number, number];
  unlockedCreatures: readonly CreatureArchetypeKey[];
}

export interface WaveBeat {
  waveIndex: number;
  kind: WaveBeatKind;
  label: string;
  quota: number;
  spawnRateMultiplier: number;
  breatherAfterMs: number;
  /**
   * When set (e.g. `1` on Wave 3 Swarm Burst), waits until active threats drop
   * `<= waitForActiveAtMost` (with a safety anti-stall timeout) before starting
   * the `2.0s` Diver Descent breather into Wave 4.
   */
  waitForActiveAtMost?: number | null;
  /** True when the post-wave breather triggers a visual Diver Descent boost. */
  isDiverDescentAfter?: boolean;
  allowedCreatures: readonly CreatureArchetypeKey[];
  variantWeights: VariantWeights;
  archetypeWeights?: Partial<Record<CreatureArchetypeKey, number>>;
  /** Signature threats queued into this beat (e.g. L4+ Jellyfish battery, Z3+ apex). */
  guaranteedArchetypes?: readonly CreatureArchetypeKey[];
}

export interface WaveScript {
  levelNumber: number;
  zoneNumber: 1 | 2 | 3 | 4 | 5 | 6;
  zoneName: string;
  totalQuota: number;
  waves: readonly WaveBeat[];
}

export const ZONE_PROFILES: readonly ZoneProfile[] = Object.freeze([
  Object.freeze({
    zoneNumber: 1,
    zoneName: 'Surface Shallows',
    depthRangeMeters: Object.freeze([0, 15] as const),
    unlockedCreatures: Object.freeze([
      'reef_shark',
      'piranha',
      'electric_jellyfish',
    ] as const),
  }),
  Object.freeze({
    zoneNumber: 2,
    zoneName: 'Coral Gardens',
    depthRangeMeters: Object.freeze([15, 40] as const),
    unlockedCreatures: Object.freeze([
      'reef_shark',
      'piranha',
      'electric_jellyfish',
      'barracuda',
      'great_white',
    ] as const),
  }),
  Object.freeze({
    zoneNumber: 3,
    zoneName: 'Kelp Forest',
    depthRangeMeters: Object.freeze([40, 80] as const),
    unlockedCreatures: Object.freeze([
      'reef_shark',
      'piranha',
      'electric_jellyfish',
      'barracuda',
      'great_white',
      'hammerhead',
    ] as const),
  }),
  Object.freeze({
    zoneNumber: 4,
    zoneName: 'Twilight Drop-off',
    depthRangeMeters: Object.freeze([80, 200] as const),
    unlockedCreatures: Object.freeze([
      'reef_shark',
      'piranha',
      'electric_jellyfish',
      'barracuda',
      'great_white',
      'hammerhead',
      'tiger_shark',
    ] as const),
  }),
  Object.freeze({
    zoneNumber: 5,
    zoneName: 'Midnight Abyss',
    depthRangeMeters: Object.freeze([200, 1000] as const),
    unlockedCreatures: Object.freeze([
      'reef_shark',
      'piranha',
      'electric_jellyfish',
      'barracuda',
      'great_white',
      'hammerhead',
      'tiger_shark',
      'anglerfish',
    ] as const),
  }),
  Object.freeze({
    zoneNumber: 6,
    zoneName: 'Hadal Trench',
    depthRangeMeters: Object.freeze([1000, 4000] as const),
    unlockedCreatures: Object.freeze([
      'reef_shark',
      'piranha',
      'electric_jellyfish',
      'barracuda',
      'great_white',
      'hammerhead',
      'tiger_shark',
      'anglerfish',
    ] as const),
  }),
]);

const DEFAULT_WAVE_SHARES: readonly [number, number, number, number] = [
  0.22,
  0.28,
  0.20,
  0.30,
];

const WAVE_TEMPLATES: ReadonlyArray<{
  kind: WaveBeatKind;
  label: string;
  rateMul: number;
  breatherMs: number;
}> = [
  { kind: 'warmup', label: 'Warm-Up Cruise', rateMul: 0.80, breatherMs: 700 },
  { kind: 'specialty', label: 'Specialty Mix', rateMul: 1.00, breatherMs: 800 },
  { kind: 'swarm', label: 'Swarm Surge', rateMul: 1.15, breatherMs: 2000 },
  { kind: 'climax', label: 'Depth Climax', rateMul: 1.25, breatherMs: 0 },
];

export function getZoneProfileForLevel(levelNumber: number): ZoneProfile {
  const clamped = Math.min(30, Math.max(1, Math.floor(levelNumber)));
  const zoneIdx = Math.floor((clamped - 1) / 5);
  return ZONE_PROFILES[zoneIdx];
}

/**
 * Computes live bathymetric depth in meters for `levelNumber` (`1..30`) and
 * intra-level progress `progress01` (`0..1`), spanning continuously across
 * each zone's `depthRangeMeters` (`0 m` at Level 1 start -> `4000 m` at Level 30 clear).
 */
export function computeLevelDepthMeters(
  levelNumber: number,
  progress01 = 0,
): number {
  const clampedLv = Math.min(30, Math.max(1, Math.floor(levelNumber)));
  const clampedProg = Math.max(0, Math.min(1, progress01));
  const zone = getZoneProfileForLevel(clampedLv);
  const [minD, maxD] = zone.depthRangeMeters;
  const subIdx = (clampedLv - 1) % 5; // 0..4 within zone
  const spanPerLevel = (maxD - minD) / 5;
  const startDepth = minD + subIdx * spanPerLevel;
  return Math.round(startDepth + clampedProg * spanPerLevel);
}

export function getAllowedCreaturesForLevel(
  levelNumber: number,
): readonly CreatureArchetypeKey[] {
  if (levelNumber <= 1) return ['reef_shark'];
  if (levelNumber <= 3) return ['reef_shark', 'piranha'];
  if (levelNumber <= 5) return ['reef_shark', 'piranha', 'electric_jellyfish'];
  if (levelNumber <= 7) {
    return ['reef_shark', 'piranha', 'electric_jellyfish', 'barracuda'];
  }
  if (levelNumber <= 10) {
    return [
      'reef_shark',
      'piranha',
      'electric_jellyfish',
      'barracuda',
      'great_white',
    ];
  }
  if (levelNumber <= 15) {
    return [
      'reef_shark',
      'piranha',
      'electric_jellyfish',
      'barracuda',
      'great_white',
      'hammerhead',
    ];
  }
  if (levelNumber <= 20) {
    return [
      'reef_shark',
      'piranha',
      'electric_jellyfish',
      'barracuda',
      'great_white',
      'hammerhead',
      'tiger_shark',
    ];
  }
  return [
    'reef_shark',
    'piranha',
    'electric_jellyfish',
    'barracuda',
    'great_white',
    'hammerhead',
    'tiger_shark',
    'anglerfish',
  ];
}

function normalizeWeights(w: VariantWeights): VariantWeights {
  const sum = w.blueShark + w.orangeShark + w.greenShark + w.jelly + w.piranha;
  if (sum <= 0) {
    return {
      blueShark: 1,
      orangeShark: 0,
      greenShark: 0,
      jelly: 0,
      piranha: 0,
    };
  }
  const b = Number((w.blueShark / sum).toFixed(4));
  const o = Number((w.orangeShark / sum).toFixed(4));
  const g = Number((w.greenShark / sum).toFixed(4));
  const j = Number((w.jelly / sum).toFixed(4));
  const p = Number(Math.max(0, 1 - (b + o + g + j)).toFixed(4));
  return {
    blueShark: b,
    orangeShark: o,
    greenShark: g,
    jelly: j,
    piranha: p,
  };
}

/**
 * Splits `totalQuota` into non-empty integer wave quotas.
 *
 * - Rejects `totalQuota < 1`.
 * - For tiny quotas (`1..3`), creates `totalQuota` waves of `1` fish each so no
 *   wave ever has `quota === 0`.
 * - For `totalQuota >= 4` (all 30 campaign levels `5..78`), creates 4 beats with
 *   every beat guaranteed `>= 1` fish (`totalQuota = 5` -> `[1, 1, 1, 2]`).
 */
export function splitQuotaAcrossWaves(
  totalQuota: number,
  shares: readonly number[] = DEFAULT_WAVE_SHARES,
): number[] {
  if (!Number.isInteger(totalQuota) || totalQuota < 1) {
    throw new Error(`Invalid fishQuota ${totalQuota}: expected integer >= 1`);
  }

  const waveCount = Math.min(shares.length, totalQuota);
  if (waveCount < shares.length) {
    return Array.from({ length: waveCount }, () => 1);
  }

  const shareSum = shares.reduce((a, b) => a + b, 0);
  const ideals = shares.map((s) => (totalQuota * s) / shareSum);
  const counts = ideals.map((ideal) => Math.max(1, Math.floor(ideal)));

  let diff = totalQuota - counts.reduce((a, b) => a + b, 0);

  if (diff > 0) {
    const order = ideals
      .map((ideal, idx) => ({ idx, rem: ideal - counts[idx] }))
      .sort((a, b) => b.rem - a.rem || b.idx - a.idx);
    for (let i = 0; i < diff; i++) {
      counts[order[i % order.length].idx] += 1;
    }
  } else if (diff < 0) {
    while (diff < 0) {
      const candidates = ideals
        .map((ideal, idx) => ({ idx, rem: ideal - counts[idx] }))
        .filter((item) => counts[item.idx] > 1)
        .sort((a, b) => a.rem - b.rem || a.idx - b.idx);
      if (candidates.length === 0) break;
      counts[candidates[0].idx] -= 1;
      diff += 1;
    }
  }

  return counts;
}

function shapeBeatWeights(
  base: VariantWeights,
  kind: WaveBeatKind,
  levelNumber: number,
): VariantWeights {
  if (levelNumber === 1) {
    // Level 1 warm-up: strictly multi-letter short-word sharks (no 1-key piranhas or jelly).
    return normalizeWeights({
      blueShark: 0.85,
      greenShark: 0.15,
      orangeShark: 0,
      jelly: 0,
      piranha: 0,
    });
  }

  if (kind === 'warmup') {
    return normalizeWeights({
      blueShark: base.blueShark * 1.4,
      greenShark: base.greenShark * 1.1,
      orangeShark: base.orangeShark * 0.65,
      jelly: base.jelly * 0.5,
      piranha: base.piranha * 0.5,
    });
  }

  if (kind === 'specialty') {
    return normalizeWeights({
      blueShark: base.blueShark * 0.9,
      greenShark: base.greenShark * 1.2,
      orangeShark: base.orangeShark * 1.0,
      jelly: base.jelly * 1.6,
      piranha: base.piranha * 0.8,
    });
  }

  if (kind === 'swarm') {
    return normalizeWeights({
      blueShark: base.blueShark * 0.85,
      greenShark: base.greenShark * 1.1,
      orangeShark: base.orangeShark * 0.75,
      jelly: base.jelly * 0.6,
      piranha: base.piranha * 2.2,
    });
  }

  // climax
  return normalizeWeights({
    blueShark: base.blueShark * 0.6,
    greenShark: base.greenShark * 1.0,
    orangeShark: base.orangeShark * 1.55,
    jelly: base.jelly * 1.1,
    piranha: base.piranha * 0.75,
  });
}

function buildBeatArchetypeWeights(
  allowed: readonly CreatureArchetypeKey[],
  vw: VariantWeights,
  kind: WaveBeatKind,
  levelNumber = 30,
): Partial<Record<CreatureArchetypeKey, number>> {
  const map: Partial<Record<CreatureArchetypeKey, number>> = {};
  for (const key of allowed) {
    switch (key) {
      case 'reef_shark':
        map.reef_shark = kind === 'warmup' ? vw.blueShark * 1.45 : vw.blueShark;
        break;
      case 'piranha':
        map.piranha =
          kind === 'swarm'
            ? vw.piranha * 2.4
            : kind === 'warmup'
              ? vw.piranha * 0.4
              : vw.piranha * 0.85;
        break;
      case 'electric_jellyfish':
        map.electric_jellyfish =
          kind === 'specialty' ? vw.jelly * 1.85 : vw.jelly * 0.85;
        break;
      case 'barracuda':
        map.barracuda =
          kind === 'swarm' || kind === 'specialty'
            ? vw.greenShark * 1.1
            : vw.greenShark * 0.65;
        break;
      case 'great_white':
        map.great_white =
          kind === 'warmup' || kind === 'climax'
            ? vw.orangeShark * 0.85 + vw.greenShark * 0.25
            : vw.orangeShark * 0.55 + vw.greenShark * 0.2;
        break;
      case 'hammerhead': {
        const rawHammer =
          kind === 'specialty' || kind === 'climax'
            ? vw.greenShark * 0.65 + vw.orangeShark * 0.45
            : vw.greenShark * 0.35 + vw.orangeShark * 0.2;
        const hammerZoneScale =
          levelNumber <= 15
            ? kind === 'warmup'
              ? 0.35
              : 0.58
            : levelNumber <= 20
              ? kind === 'warmup'
                ? 0.45
                : 0.72
              : levelNumber <= 25
                ? kind === 'warmup'
                  ? 0.6
                  : 0.85
                : 1.0;
        map.hammerhead = rawHammer * hammerZoneScale;
        break;
      }
      case 'tiger_shark': {
        if (levelNumber <= 20) {
          map.tiger_shark =
            kind === 'warmup'
              ? 0
              : kind === 'swarm'
                ? vw.orangeShark * 0.14
                : kind === 'specialty'
                  ? vw.orangeShark * 0.28
                  : vw.orangeShark * 0.72;
        } else if (levelNumber <= 25) {
          map.tiger_shark =
            kind === 'warmup'
              ? vw.orangeShark * 0.12
              : kind === 'climax'
                ? vw.orangeShark * 0.88
                : vw.orangeShark * 0.28;
        } else {
          map.tiger_shark =
            kind === 'climax' ? vw.orangeShark * 1.1 : vw.orangeShark * 0.45;
        }
        break;
      }
      case 'anglerfish': {
        const rawAngler =
          kind === 'climax' || kind === 'specialty'
            ? vw.orangeShark * 0.65 + vw.jelly * 0.65
            : vw.orangeShark * 0.3 + vw.jelly * 0.3;
        const anglerZoneScale =
          levelNumber <= 25 ? (kind === 'warmup' ? 0.45 : 0.7) : 1.0;
        map.anglerfish = rawAngler * anglerZoneScale;
        break;
      }
    }
  }
  return map;
}

function buildGuaranteedArchetypes(
  kind: WaveBeatKind,
  quota: number,
  levelNumber: number,
  allowed: readonly CreatureArchetypeKey[],
  vw: VariantWeights,
): CreatureArchetypeKey[] {
  if (levelNumber <= 1 || quota <= 0) return [];
  const has = (k: CreatureArchetypeKey) => allowed.includes(k);

  if (
    kind === 'specialty' &&
    levelNumber >= 4 &&
    vw.jelly > 0 &&
    has('electric_jellyfish')
  ) {
    return ['electric_jellyfish'];
  }

  if (kind === 'swarm' && levelNumber >= 2) {
    if (
      levelNumber >= 6 &&
      levelNumber % 2 === 0 &&
      vw.greenShark > 0 &&
      has('barracuda') &&
      quota >= 2
    ) {
      return ['barracuda', 'barracuda'];
    }
    if (vw.piranha > 0 && has('piranha')) {
      return ['piranha'];
    }
  }

  if (kind === 'climax') {
    const climaxAnchors: CreatureArchetypeKey[] = [];
    if (
      levelNumber >= 24 &&
      vw.orangeShark > 0 &&
      has('tiger_shark') &&
      has('anglerfish')
    ) {
      climaxAnchors.push('tiger_shark');
      if (quota >= 2) climaxAnchors.push('anglerfish');
    } else if (
      levelNumber >= 21 &&
      (vw.orangeShark > 0 || vw.jelly > 0) &&
      has('anglerfish')
    ) {
      climaxAnchors.push('anglerfish');
    } else if (levelNumber >= 16 && vw.orangeShark > 0 && has('tiger_shark')) {
      climaxAnchors.push('tiger_shark');
    } else if (
      levelNumber >= 11 &&
      (vw.greenShark > 0 || vw.orangeShark > 0) &&
      has('hammerhead')
    ) {
      climaxAnchors.push('hammerhead');
    } else if (levelNumber >= 8 && vw.orangeShark > 0 && has('great_white')) {
      climaxAnchors.push('great_white');
    } else if (levelNumber >= 6 && vw.greenShark > 0 && has('barracuda')) {
      climaxAnchors.push('barracuda');
    }
    return climaxAnchors.slice(0, quota);
  }

  return [];
}

function resolveWaveRateMultiplier(
  levelNumber: number,
  idx: number,
  fallbackMul: number,
): number {
  if (levelNumber === 1) {
    return [0.92, 1.0, 1.06, 1.25][idx] ?? fallbackMul;
  }
  if (levelNumber >= 11 && levelNumber <= 15) {
    return [0.75, 0.92, 1.06, 1.15][idx] ?? fallbackMul;
  }
  if (levelNumber >= 16 && levelNumber <= 20) {
    return [0.76, 0.94, 1.08, 1.17][idx] ?? fallbackMul;
  }
  if (levelNumber >= 21 && levelNumber <= 25) {
    return [0.78, 0.97, 1.11, 1.20][idx] ?? fallbackMul;
  }
  return fallbackMul;
}

function resolveInterWaveBreatherMs(
  levelNumber: number,
  idx: number,
  isLast: boolean,
  isSwarmToClimax: boolean,
  fallbackBreatherMs: number,
): number {
  if (isLast) return 0;
  if (isSwarmToClimax) return 2000;
  if (levelNumber <= 3) return Math.round(fallbackBreatherMs * 0.75);
  if (levelNumber >= 11 && levelNumber <= 15) {
    return idx === 0 ? 950 : 1050;
  }
  if (levelNumber >= 16 && levelNumber <= 20) {
    return idx === 0 ? 900 : 1000;
  }
  if (levelNumber >= 21 && levelNumber <= 25) {
    return idx === 0 ? 850 : 950;
  }
  return fallbackBreatherMs;
}

/**
 * Builds a deterministic 4-beat `WaveScript` for `levelNumber` (`1..30`) and
 * `fishQuota`, guaranteeing zero empty waves and exact quota conservation.
 */
export function buildWaveScript(
  levelNumber: number,
  fishQuota: number,
  baseWeights: VariantWeights = {
    blueShark: 0.4,
    orangeShark: 0.2,
    greenShark: 0.2,
    jelly: 0.1,
    piranha: 0.1,
  },
): WaveScript {
  const zone = getZoneProfileForLevel(levelNumber);
  const allowed = getAllowedCreaturesForLevel(levelNumber);
  const quotas = splitQuotaAcrossWaves(fishQuota);

  const waves: WaveBeat[] = quotas.map((quota, idx) => {
    const tpl = WAVE_TEMPLATES[Math.min(idx, WAVE_TEMPLATES.length - 1)];
    const isLast = idx === quotas.length - 1;
    const isSwarmToClimax = tpl.kind === 'swarm' && !isLast;
    const rateMul = resolveWaveRateMultiplier(levelNumber, idx, tpl.rateMul);
    const breatherAfterMs = resolveInterWaveBreatherMs(
      levelNumber,
      idx,
      isLast,
      isSwarmToClimax,
      tpl.breatherMs,
    );

    const beatVariantWeights = shapeBeatWeights(baseWeights, tpl.kind, levelNumber);
    const beatArchetypeWeights = buildBeatArchetypeWeights(
      allowed,
      beatVariantWeights,
      tpl.kind,
      levelNumber,
    );
    const guaranteed = buildGuaranteedArchetypes(
      tpl.kind,
      quota,
      levelNumber,
      allowed,
      beatVariantWeights,
    );

    const waitForActiveAtMost = isLast
      ? null
      : isSwarmToClimax
        ? quota === 1
          ? 0
          : 1
        : quota === 1
          ? 0
          : null;

    return Object.freeze({
      waveIndex: idx + 1,
      kind: tpl.kind,
      label: tpl.label,
      quota,
      spawnRateMultiplier: rateMul,
      breatherAfterMs,
      waitForActiveAtMost,
      isDiverDescentAfter: isSwarmToClimax,
      allowedCreatures: Object.freeze([...allowed]),
      variantWeights: Object.freeze(beatVariantWeights),
      archetypeWeights: Object.freeze(beatArchetypeWeights),
      guaranteedArchetypes: Object.freeze(guaranteed),
    });
  });

  return Object.freeze({
    levelNumber,
    zoneNumber: zone.zoneNumber,
    zoneName: zone.zoneName,
    totalQuota: fishQuota,
    waves: Object.freeze(waves),
  });
}
