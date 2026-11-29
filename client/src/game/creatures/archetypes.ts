/**
 * Sea Creature Archetypes — pure TypeScript definitions & biomechanical helpers
 * for the 8 distinct sea creatures unlocked progressively across the 6 Depth Zones.
 */

export const ALL_CREATURE_KEYS = [
  'reef_shark',
  'piranha',
  'electric_jellyfish',
  'barracuda',
  'great_white',
  'hammerhead',
  'tiger_shark',
  'anglerfish',
] as const;

export type CreatureArchetypeKey = (typeof ALL_CREATURE_KEYS)[number];

export type WordBucketName = 'short' | 'medium' | 'long' | 'xlong';

export type ArmorPipState = 'broken' | 'active' | 'queued';

export interface JellyfishPulseConfig {
  readonly minMult: number;
  readonly maxMult: number;
  readonly pulseHz: number;
  readonly upwardRatio: number;
  readonly topExitY: number;
  readonly shockSlowMult: number;
  readonly shockDurationMs: number;
  readonly shockRadiusPx: number;
}

export interface StealthLungeConfig {
  readonly sprintMult: number;
  readonly cruiseMult: number;
  readonly outerViewportFraction: number;
}

export interface LaneWeaveConfig {
  readonly ampPx: number;
  readonly hz: number;
}

export interface GhostCloakConfig {
  readonly minAlpha: number;
  readonly cycleSec: number;
  readonly uncloakDiverRadiusPx: number;
}

export interface CreatureArchetypeDef {
  readonly key: CreatureArchetypeKey;
  readonly displayName: string;
  readonly unlockLevel: number;
  readonly unlockZone: 1 | 2 | 3 | 4 | 5 | 6;
  readonly scoringType: 'shark' | 'piranha';
  /** Logical 1x display dimensions (baked at 2x DPR inside AtlasBuilder). */
  readonly width: number;
  readonly height: number;
  readonly baseSpeedMultiplier: number;
  readonly plateCount: 1 | 2 | 3;
  /** Ordered fallback bucket chains for each sequential word plate. */
  readonly plateBuckets: readonly (readonly WordBucketName[])[];
  readonly plateKnockbackPx: number;
  readonly plateStaggerMs: number;
  readonly plateZapperGain: number;
  /** Explicit Shark Zapper % awarded on final kill, or null for default (2 * word.length). */
  readonly killZapperOverride: number | null;
  readonly finalKillScoreMultiplier: number;
  readonly enrageSpeedBoostPerPlate: number;
  /** Spine-rig swim kinematics. */
  readonly swimHz: number;
  readonly swimWaves: number;
  readonly swimAmpPx: number;
  readonly surgeAmplitude: number;
  /** Archetype-specific special mechanics. */
  readonly schoolSizeRange: readonly [number, number] | null;
  readonly schoolClearBonusPts: number;
  readonly pulseDrift: JellyfishPulseConfig | null;
  readonly stealthLunge: StealthLungeConfig | null;
  readonly laneWeave: LaneWeaveConfig | null;
  readonly ghostCloak: GhostCloakConfig | null;
}

export const CREATURE_ARCHETYPES: Readonly<Record<CreatureArchetypeKey, CreatureArchetypeDef>> = {
  reef_shark: {
    key: 'reef_shark',
    displayName: 'Reef Shark',
    unlockLevel: 1,
    unlockZone: 1,
    scoringType: 'shark',
    width: 136,
    height: 54,
    baseSpeedMultiplier: 1.0,
    plateCount: 1,
    plateBuckets: [['short', 'medium', 'long', 'xlong']],
    plateKnockbackPx: 0,
    plateStaggerMs: 0,
    plateZapperGain: 0,
    killZapperOverride: null,
    finalKillScoreMultiplier: 1.0,
    enrageSpeedBoostPerPlate: 0,
    swimHz: 1.85,
    swimWaves: 0.85,
    swimAmpPx: 8.2,
    surgeAmplitude: 0.1,
    schoolSizeRange: null,
    schoolClearBonusPts: 0,
    pulseDrift: null,
    stealthLunge: null,
    laneWeave: null,
    ghostCloak: null,
  },

  piranha: {
    key: 'piranha',
    displayName: 'Piranha',
    unlockLevel: 2,
    unlockZone: 1,
    scoringType: 'piranha',
    width: 52,
    height: 32,
    baseSpeedMultiplier: 1.45,
    plateCount: 1,
    plateBuckets: [[]],
    plateKnockbackPx: 0,
    plateStaggerMs: 0,
    plateZapperGain: 0,
    killZapperOverride: null,
    finalKillScoreMultiplier: 1.0,
    enrageSpeedBoostPerPlate: 0,
    swimHz: 3.8,
    swimWaves: 1.1,
    swimAmpPx: 4.8,
    surgeAmplitude: 0.06,
    schoolSizeRange: [3, 5],
    schoolClearBonusPts: 25,
    pulseDrift: null,
    stealthLunge: null,
    laneWeave: null,
    ghostCloak: null,
  },

  electric_jellyfish: {
    key: 'electric_jellyfish',
    displayName: 'Electric Jellyfish',
    unlockLevel: 4,
    unlockZone: 1,
    scoringType: 'shark',
    width: 66,
    height: 78,
    baseSpeedMultiplier: 0.88,
    plateCount: 1,
    plateBuckets: [['short', 'medium', 'long', 'xlong']],
    plateKnockbackPx: 0,
    plateStaggerMs: 0,
    plateZapperGain: 0,
    killZapperOverride: 12,
    finalKillScoreMultiplier: 1.0,
    enrageSpeedBoostPerPlate: 0,
    swimHz: 1.15,
    swimWaves: 0.65,
    swimAmpPx: 6.4,
    surgeAmplitude: 0,
    schoolSizeRange: null,
    schoolClearBonusPts: 0,
    pulseDrift: {
      minMult: 0.45,
      maxMult: 1.3,
      pulseHz: 1.15,
      upwardRatio: 0.48,
      topExitY: -40,
      shockSlowMult: 0.45,
      shockDurationMs: 500,
      shockRadiusPx: 320,
    },
    stealthLunge: null,
    laneWeave: null,
    ghostCloak: null,
  },

  barracuda: {
    key: 'barracuda',
    displayName: 'Barracuda',
    unlockLevel: 6,
    unlockZone: 2,
    scoringType: 'shark',
    width: 170,
    height: 42,
    baseSpeedMultiplier: 1.1,
    plateCount: 1,
    plateBuckets: [['medium', 'short', 'long', 'xlong']],
    plateKnockbackPx: 0,
    plateStaggerMs: 0,
    plateZapperGain: 0,
    killZapperOverride: null,
    finalKillScoreMultiplier: 1.0,
    enrageSpeedBoostPerPlate: 0,
    swimHz: 2.6,
    swimWaves: 0.95,
    swimAmpPx: 6.8,
    surgeAmplitude: 0.08,
    schoolSizeRange: null,
    schoolClearBonusPts: 0,
    pulseDrift: null,
    stealthLunge: {
      sprintMult: 1.65,
      cruiseMult: 1.1,
      outerViewportFraction: 0.35,
    },
    laneWeave: null,
    ghostCloak: null,
  },

  great_white: {
    key: 'great_white',
    displayName: 'Great White Shark',
    unlockLevel: 8,
    unlockZone: 2,
    scoringType: 'shark',
    width: 170,
    height: 70,
    baseSpeedMultiplier: 1.05,
    plateCount: 1,
    plateBuckets: [['long', 'xlong', 'medium', 'short']],
    plateKnockbackPx: 0,
    plateStaggerMs: 0,
    plateZapperGain: 0,
    killZapperOverride: null,
    finalKillScoreMultiplier: 1.0,
    enrageSpeedBoostPerPlate: 0,
    swimHz: 1.55,
    swimWaves: 0.8,
    swimAmpPx: 10.2,
    surgeAmplitude: 0.15,
    schoolSizeRange: null,
    schoolClearBonusPts: 0,
    pulseDrift: null,
    stealthLunge: null,
    laneWeave: null,
    ghostCloak: null,
  },

  hammerhead: {
    key: 'hammerhead',
    displayName: 'Hammerhead Shark',
    unlockLevel: 11,
    unlockZone: 3,
    scoringType: 'shark',
    width: 162,
    height: 68,
    baseSpeedMultiplier: 0.9,
    plateCount: 2,
    plateBuckets: [
      ['short', 'medium', 'long', 'xlong'],
      ['medium', 'long', 'short', 'xlong'],
    ],
    plateKnockbackPx: 35,
    plateStaggerMs: 300,
    plateZapperGain: 4,
    killZapperOverride: null,
    finalKillScoreMultiplier: 1.0,
    enrageSpeedBoostPerPlate: 0,
    swimHz: 1.65,
    swimWaves: 0.9,
    swimAmpPx: 9.4,
    surgeAmplitude: 0.1,
    schoolSizeRange: null,
    schoolClearBonusPts: 0,
    pulseDrift: null,
    stealthLunge: null,
    laneWeave: {
      ampPx: 18,
      hz: 0.55,
    },
    ghostCloak: null,
  },

  tiger_shark: {
    key: 'tiger_shark',
    displayName: 'Tiger Shark',
    unlockLevel: 16,
    unlockZone: 4,
    scoringType: 'shark',
    width: 186,
    height: 76,
    baseSpeedMultiplier: 0.78,
    plateCount: 3,
    plateBuckets: [
      ['medium', 'short', 'long', 'xlong'],
      ['long', 'medium', 'xlong', 'short'],
      ['xlong', 'long', 'medium', 'short'],
    ],
    plateKnockbackPx: 30,
    plateStaggerMs: 300,
    plateZapperGain: 4,
    killZapperOverride: 12,
    finalKillScoreMultiplier: 1.5,
    enrageSpeedBoostPerPlate: 0.08,
    swimHz: 1.35,
    swimWaves: 0.78,
    swimAmpPx: 10.8,
    surgeAmplitude: 0.11,
    schoolSizeRange: null,
    schoolClearBonusPts: 0,
    pulseDrift: null,
    stealthLunge: null,
    laneWeave: null,
    ghostCloak: null,
  },

  anglerfish: {
    key: 'anglerfish',
    displayName: 'Deep-Sea Anglerfish',
    unlockLevel: 21,
    unlockZone: 5,
    scoringType: 'shark',
    width: 144,
    height: 82,
    baseSpeedMultiplier: 0.72,
    plateCount: 1,
    plateBuckets: [['xlong', 'long', 'medium', 'short']],
    plateKnockbackPx: 0,
    plateStaggerMs: 0,
    plateZapperGain: 0,
    killZapperOverride: null,
    finalKillScoreMultiplier: 1.0,
    enrageSpeedBoostPerPlate: 0,
    swimHz: 1.25,
    swimWaves: 0.72,
    swimAmpPx: 7.2,
    surgeAmplitude: 0.07,
    schoolSizeRange: null,
    schoolClearBonusPts: 0,
    pulseDrift: null,
    stealthLunge: null,
    laneWeave: null,
    ghostCloak: {
      minAlpha: 0.3,
      cycleSec: 2.6,
      uncloakDiverRadiusPx: 280,
    },
  },
};

/** Parse 1-indexed level number (1..30) from level ID like "level-12". */
export function parseLevelNumber(levelId?: string): number {
  if (!levelId) return 1;
  const match = /(\d+)/.exec(levelId);
  if (!match) return 1;
  const parsed = Number.parseInt(match[1], 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return parsed;
}

/** Map level number (1..30) to one of the 6 bathymetric Depth Zones (5 levels each). */
export function depthZoneForLevel(levelNum: number): 1 | 2 | 3 | 4 | 5 | 6 {
  if (levelNum <= 5) return 1;
  if (levelNum <= 10) return 2;
  if (levelNum <= 15) return 3;
  if (levelNum <= 20) return 4;
  if (levelNum <= 25) return 5;
  return 6;
}

/** Return all creature archetype keys unlocked at or before `levelNum`. */
export function unlockedArchetypesForLevel(levelNum: number): CreatureArchetypeKey[] {
  const safeLevel = Math.max(1, Math.floor(levelNum));
  return ALL_CREATURE_KEYS.filter((key) => CREATURE_ARCHETYPES[key].unlockLevel <= safeLevel);
}

/** Return structured pip states (`broken`, `active`, `queued`) for multi-word armor. */
export function getArmorPipStates(plateCount: number, plateIndex: number): ArmorPipState[] {
  if (plateCount <= 1) return [];
  const states: ArmorPipState[] = [];
  for (let i = 0; i < plateCount; i++) {
    if (i < plateIndex) {
      states.push('broken');
    } else if (i === plateIndex) {
      states.push('active');
    } else {
      states.push('queued');
    }
  }
  return states;
}

/** Format multi-word armor pips (`● ○` -> `✓ ●`, `● ○ ○` -> `✓ ● ○` -> `✓ ✓ ●`). */
export function formatArmorPips(plateCount: number, plateIndex: number): string {
  const states = getArmorPipStates(plateCount, plateIndex);
  if (states.length === 0) return '';
  return states
    .map((s) => (s === 'broken' ? '✓' : s === 'active' ? '●' : '○'))
    .join(' ');
}

export const MIN_RIGHT_PILL_MARGIN_PX = 76;

/**
 * Computes the dynamic right-edge viewport safety margin so even wide 21px
 * multi-word `WordPill`s (`pillHalfWidth + 16`) never clip past `viewportW`.
 */
export function computeRightPillMarginPx(pillWidthPx = 0): number {
  const pillHalfWidth = Math.ceil(Math.max(0, pillWidthPx) / 2);
  return Math.max(MIN_RIGHT_PILL_MARGIN_PX, pillHalfWidth + 16);
}

/**
 * Clamp single-impulse plate-break knockback so a multi-word creature's newly
 * revealed WordPill never gets pushed or left clipped past the right edge of the viewport
 * (`<= safeWidth - Math.max(76, pillHalfWidth + 16)`), even when a short Plate 1 ('reef')
 * breaks near the right edge (`viewportW - 80..50`) and reveals a wide XLONG Plate 2.
 */
export function clampPlateKnockbackX(
  prevX: number,
  knockbackPx: number,
  viewportW: number,
  pillWidthPx = 0,
): number {
  const safeWidth = Math.max(240, viewportW);
  const rightMarginPx = computeRightPillMarginPx(pillWidthPx);
  const clampCeiling = safeWidth - rightMarginPx;
  return Math.min(prevX + Math.max(0, knockbackPx), clampCeiling);
}

/**
 * Barracuda Stealth Ambush velocity curve:
 * sprints in at `1.65x` across the outer 35% of the viewport (`x > 0.65 * viewportW`),
 * then settles smoothly into `1.10x` cruise across a 24 px transition band.
 */
export function computeBarracudaSpeed(
  x: number,
  viewportW: number,
  cfg: StealthLungeConfig = CREATURE_ARCHETYPES.barracuda.stealthLunge!,
): { speedMultiplier: number; sprinting: boolean } {
  const safeW = Math.max(320, viewportW);
  const sprintBoundaryX = safeW * (1 - cfg.outerViewportFraction);
  if (x >= sprintBoundaryX) {
    return { speedMultiplier: cfg.sprintMult, sprinting: true };
  }
  const transitionBandPx = 24;
  if (x <= sprintBoundaryX - transitionBandPx) {
    return { speedMultiplier: cfg.cruiseMult, sprinting: false };
  }
  const t = (sprintBoundaryX - x) / transitionBandPx;
  const smooth = t * t * (3 - 2 * t);
  const speedMultiplier = cfg.sprintMult + (cfg.cruiseMult - cfg.sprintMult) * smooth;
  return { speedMultiplier, sprinting: false };
}

/**
 * Electric Jellyfish pulsatile jet drift (`0.45x..1.30x` horizontal pulse + upward jet).
 */
export function computeJellyfishPulse(
  phaseRad: number,
  cfg: JellyfishPulseConfig = CREATURE_ARCHETYPES.electric_jellyfish.pulseDrift!,
): { horizontalMultiplier: number; upwardSpeedFactor: number; bellContract: number } {
  const jet = 0.5 + 0.5 * Math.sin(phaseRad);
  const horizontalMultiplier = cfg.minMult + (cfg.maxMult - cfg.minMult) * jet;
  const upwardSpeedFactor = cfg.upwardRatio * (0.55 + 0.75 * jet);
  return {
    horizontalMultiplier,
    upwardSpeedFactor,
    bellContract: jet,
  };
}

/** Tiger Shark `+8%` enrage speed multiplier per broken armor plate. */
export function computeTigerEnrageMultiplier(
  brokenPlates: number,
  boostPerPlate = CREATURE_ARCHETYPES.tiger_shark.enrageSpeedBoostPerPlate,
): number {
  return 1 + Math.max(0, brokenPlates) * boostPerPlate;
}

/**
 * Deep-Sea Anglerfish Ghost-Lure Cloak:
 * Breathes down to `0.30` alpha on a `2.6s` cosine cycle while the lantern lure
 * stays vivid, snapping instantly to `1.0` alpha whenever prefix-matched or
 * within `280 px` of the diver.
 */
export function computeAnglerCloakState(
  params: {
    elapsedSec: number;
    highlightedLength: number;
    x: number;
    diverX: number;
  },
  cfg: GhostCloakConfig = CREATURE_ARCHETYPES.anglerfish.ghostCloak!,
): { bodyAlpha: number; lureAlpha: number; cloaked: boolean } {
  const isPrefixMatched = params.highlightedLength > 0;
  const isNearDiver = params.x - params.diverX <= cfg.uncloakDiverRadiusPx;

  if (isPrefixMatched || isNearDiver) {
    return { bodyAlpha: 1.0, lureAlpha: 1.0, cloaked: false };
  }

  const phase = (2 * Math.PI * Math.max(0, params.elapsedSec)) / cfg.cycleSec;
  const wave = 0.5 + 0.5 * Math.cos(phase);
  const bodyAlpha = cfg.minAlpha + (1.0 - cfg.minAlpha) * wave;
  const lureAlpha = 0.88 + 0.12 * (1 - wave);
  return {
    bodyAlpha,
    lureAlpha,
    cloaked: bodyAlpha < 0.95,
  };
}
