/**
 * LocomotionProfiles — species-accurate 2D side-profile marine biomechanics.
 *
 * Eliminates uniform cetacean (dolphin-like) dorsoventral spine humping in 2D
 * lateral view by assigning each marine taxon its authentic locomotion gait:
 *   - `thunniform`: stiff torpedo trunk (`u < 0.72` zero vertical wave) +
 *     keeled caudal peduncle foreshortening (`dx`) & micro lunate tip trim.
 *   - `carangiform`: steady head/pectoral girdle (`u < 0.50`) + posterior
 *     lateral S-flexion foreshortening & subtle heterocercal tail-tip lift.
 *   - `barracuda_dart`: arrow-straight pike fuselage + crisp forked tail snap.
 *   - `piranha_flutter`: rigid rhomboid disc body + high-Hz caudal flutter &
 *     nervous micro-pitch (paired with pectoral sculling sprite frames).
 *   - `medusa_jet`: zero spine; asymmetric systole/diastole radial bell
 *     squash-and-stretch + trailing tentacle drag wave (`u > 0.45`).
 *   - `lophiiform_hover`: motionless globular ambush body + gentle fin-ray
 *     sculling hover & respiratory sway.
 *   - `anguilliform` / `ostraciiform`: legacy moray ribbon-fin & puffer fan.
 */

export const ANIM_FRAME_COUNT = 6;

const TAU = Math.PI * 2;

export type LocomotionMode =
  | 'thunniform'
  | 'carangiform'
  | 'barracuda_dart'
  | 'piranha_flutter'
  | 'medusa_jet'
  | 'lophiiform_hover'
  | 'anguilliform'
  | 'ostraciiform';

export interface LocomotionProfile {
  readonly mode: LocomotionMode;
  readonly minSwimHz: number;
  readonly maxSwimHz: number;
  readonly surgeAmp: number;
  /** `2` = two thrust pulses per bilateral tail cycle; `1` = one jet pulse per bell cycle. */
  readonly surgeHarmonic: 1 | 2;
  /** Normalized nose-to-tail coordinate `u` below which vertical wave `dy` is locked to `0`. */
  readonly anteriorLockU: number;
  /** Maximum vertical projection displacement (logical 1x px) at extreme posterior tip `u = 1`. */
  readonly tailDyMaxPx: number;
  /** Waves along the unlocked posterior segment `(anteriorLockU .. 1]`. */
  readonly posteriorWaves: number;
  /** Horizontal foreshortening amplitude (logical 1x px) across caudal peduncle / tail (`cos 2θ`). */
  readonly peduncleForeshortenPx: number;
  /** Subtle body micro-pitch oscillation (radians) around lateral center. */
  readonly microPitchRad: number;
  /** Radial bell squash/stretch amplitude (non-zero only for `medusa_jet`). */
  readonly bellPulseAmp: number;
}

export const LOCOMOTION_PROFILES: Record<LocomotionMode, LocomotionProfile> = {
  thunniform: {
    mode: 'thunniform',
    minSwimHz: 1.35,
    maxSwimHz: 3.6,
    surgeAmp: 0.14,
    surgeHarmonic: 2,
    anteriorLockU: 0.72,
    tailDyMaxPx: 0.95,
    posteriorWaves: 0.45,
    peduncleForeshortenPx: 2.6,
    microPitchRad: 0.008,
    bellPulseAmp: 0,
  },
  carangiform: {
    mode: 'carangiform',
    minSwimHz: 1.4,
    maxSwimHz: 3.8,
    surgeAmp: 0.14,
    surgeHarmonic: 2,
    anteriorLockU: 0.50,
    tailDyMaxPx: 1.35,
    posteriorWaves: 0.65,
    peduncleForeshortenPx: 2.3,
    microPitchRad: 0.011,
    bellPulseAmp: 0,
  },
  barracuda_dart: {
    mode: 'barracuda_dart',
    minSwimHz: 2.0,
    maxSwimHz: 4.5,
    surgeAmp: 0.16,
    surgeHarmonic: 2,
    anteriorLockU: 0.78,
    tailDyMaxPx: 0.7,
    posteriorWaves: 0.4,
    peduncleForeshortenPx: 2.4,
    microPitchRad: 0.006,
    bellPulseAmp: 0,
  },
  piranha_flutter: {
    mode: 'piranha_flutter',
    minSwimHz: 3.4,
    maxSwimHz: 4.9,
    surgeAmp: 0.12,
    surgeHarmonic: 2,
    anteriorLockU: 0.80,
    tailDyMaxPx: 0.65,
    posteriorWaves: 0.5,
    peduncleForeshortenPx: 1.1,
    microPitchRad: 0.024,
    bellPulseAmp: 0,
  },
  medusa_jet: {
    mode: 'medusa_jet',
    minSwimHz: 0.95,
    maxSwimHz: 2.1,
    surgeAmp: 0.19,
    surgeHarmonic: 1,
    anteriorLockU: 0.45,
    tailDyMaxPx: 3.6,
    posteriorWaves: 1.15,
    peduncleForeshortenPx: 1.4,
    microPitchRad: 0.016,
    bellPulseAmp: 0.095,
  },
  lophiiform_hover: {
    mode: 'lophiiform_hover',
    minSwimHz: 0.9,
    maxSwimHz: 2.0,
    surgeAmp: 0.08,
    surgeHarmonic: 2,
    anteriorLockU: 0.74,
    tailDyMaxPx: 1.0,
    posteriorWaves: 0.5,
    peduncleForeshortenPx: 1.2,
    microPitchRad: 0.015,
    bellPulseAmp: 0,
  },
  anguilliform: {
    mode: 'anguilliform',
    minSwimHz: 1.5,
    maxSwimHz: 3.6,
    surgeAmp: 0.09,
    surgeHarmonic: 2,
    anteriorLockU: 0.22,
    tailDyMaxPx: 2.4,
    posteriorWaves: 1.25,
    peduncleForeshortenPx: 1.8,
    microPitchRad: 0.012,
    bellPulseAmp: 0,
  },
  ostraciiform: {
    mode: 'ostraciiform',
    minSwimHz: 2.4,
    maxSwimHz: 4.4,
    surgeAmp: 0.08,
    surgeHarmonic: 2,
    anteriorLockU: 0.82,
    tailDyMaxPx: 0.6,
    posteriorWaves: 0.4,
    peduncleForeshortenPx: 0.9,
    microPitchRad: 0.018,
    bellPulseAmp: 0,
  },
};

const SPECIES_MODE_MAP: Record<string, LocomotionMode> = {
  great_white: 'thunniform',
  shark_great_white: 'thunniform',
  hammerhead: 'thunniform',
  shark_hammerhead: 'thunniform',
  boss_shark: 'thunniform',
  shark_mako: 'thunniform',
  swordfish: 'thunniform',
  reef_shark: 'carangiform',
  tiger_shark: 'carangiform',
  shark_tiger: 'carangiform',
  barracuda: 'barracuda_dart',
  piranha: 'piranha_flutter',
  electric_jellyfish: 'medusa_jet',
  jellyfish: 'medusa_jet',
  octopus: 'medusa_jet',
  anglerfish: 'lophiiform_hover',
  moray_eel: 'anguilliform',
  pufferfish: 'ostraciiform',
  diver: 'carangiform',
};

export function resolveLocomotionMode(speciesKey: string, fallbackKind?: string): LocomotionMode {
  const direct = SPECIES_MODE_MAP[speciesKey];
  if (direct) return direct;
  if (fallbackKind === 'hammerhead' || fallbackKind === 'boss' || fallbackKind === 'swordfish') {
    return 'thunniform';
  }
  if (fallbackKind === 'barracuda') return 'barracuda_dart';
  if (fallbackKind === 'piranha') return 'piranha_flutter';
  if (fallbackKind === 'jellyfish' || fallbackKind === 'octopus') return 'medusa_jet';
  if (fallbackKind === 'anglerfish') return 'lophiiform_hover';
  if (fallbackKind === 'eel') return 'anguilliform';
  if (fallbackKind === 'pufferfish') return 'ostraciiform';
  return 'carangiform';
}

export function getLocomotionProfile(speciesKey: string, fallbackKind?: string): LocomotionProfile {
  return LOCOMOTION_PROFILES[resolveLocomotionMode(speciesKey, fallbackKind)];
}

/**
 * Maps continuous `swimPhase` (radians) onto sprite-sheet frame `0 .. frameCount - 1`.
 * `medusa_jet` uses asymmetric biological timing: rapid muscular systole across the
 * first `38%` of the cycle (frames `0..2`) and slower elastic diastole across the
 * remaining `62%` (frames `3..5`).
 */
export function computeSwimFrameIndex(
  swimPhase: number,
  mode: LocomotionMode,
  frameCount = ANIM_FRAME_COUNT,
): number {
  if (!Number.isFinite(swimPhase) || frameCount <= 1) return 0;
  const p = (((swimPhase % TAU) + TAU) % TAU) / TAU;
  if (mode === 'medusa_jet' && frameCount === 6) {
    const systoleFrac = 0.38;
    if (p < systoleFrac) {
      return Math.min(2, Math.floor((p / systoleFrac) * 3));
    }
    return 3 + Math.min(2, Math.floor(((p - systoleFrac) / (1 - systoleFrac)) * 3));
  }
  return Math.floor(p * frameCount) % frameCount;
}

/**
 * Computes species-accurate 2D side-profile slice deformation `(dx, dy)` in logical 1x px.
 * Anterior trunks (`u <= profile.anteriorLockU`) stay free of cetacean vertical waves (`dy = 0`
 * unless hit recoil or turn curvature is active), while posterior peduncles foreshorten (`dx`)
 * and trailing fin tips / jellyfish tentacles articulate smoothly.
 */
export function computeLocomotionSliceOffset(
  u: number,
  swimPhase: number,
  profile: LocomotionProfile,
  recoilAmp = 0,
  turnCurvature = 0,
): { dx: number; dy: number } {
  const clampedU = Math.max(0, Math.min(1, u));
  const span = Math.max(0.05, 1 - profile.anteriorLockU);
  const rawRamp = Math.max(0, (clampedU - profile.anteriorLockU) / span);
  const smoothRamp = rawRamp * rawRamp;

  const waveArg = swimPhase - TAU * profile.posteriorWaves * rawRamp;
  const posteriorDy = profile.tailDyMaxPx * smoothRamp * Math.sin(waveArg);
  const recoilDy = recoilAmp * Math.sin(Math.PI * clampedU);
  const turnDy = turnCurvature * clampedU * clampedU;

  // Lateral tail sweep foreshortens horizontal projection twice per bilateral cycle (cos 2*phase)
  const foreshortenPulse =
    profile.surgeHarmonic === 1
      ? 0.5 - 0.5 * Math.cos(swimPhase - 0.85 * rawRamp)
      : 0.5 - 0.5 * Math.cos(2 * swimPhase - 1.1 * rawRamp);
  const dx = -profile.peduncleForeshortenPx * Math.pow(rawRamp, 1.35) * foreshortenPulse;

  return {
    dx,
    dy: posteriorDy + recoilDy + turnDy,
  };
}

/**
 * Asymmetric radial bell squash-and-stretch multipliers for `medusa_jet`:
 * during muscular systole (`p ~ 0.22`) the bell narrows radially (`scaleYMult < 1`)
 * and elongates axially (`scaleXMult > 1`); during diastole (`p ~ 0.68`) the umbrella
 * flares wide (`scaleYMult > 1`) and shortens (`scaleXMult < 1`).
 */
export function computeMedusaBellScale(
  swimPhase: number,
  profile: LocomotionProfile,
): { scaleXMult: number; scaleYMult: number } {
  if (profile.bellPulseAmp <= 0 || !Number.isFinite(swimPhase)) {
    return { scaleXMult: 1, scaleYMult: 1 };
  }
  const p = (((swimPhase % TAU) + TAU) % TAU) / TAU;
  // Positive during systole squeeze (peak near p = 0.22), negative during diastole flare (p = 0.68)
  const jetJetty =
    p < 0.38
      ? Math.sin((p / 0.38) * Math.PI)
      : -0.82 * Math.sin(((p - 0.38) / 0.62) * Math.PI);
  const amp = profile.bellPulseAmp;
  return {
    scaleXMult: 1 + amp * 1.05 * jetJetty,
    scaleYMult: 1 - amp * 1.15 * jetJetty,
  };
}
