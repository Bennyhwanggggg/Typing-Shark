import { describe, it, expect, vi } from 'vitest';

vi.mock('phaser', () => {
  class FakeScene {
    constructor() {}
  }
  return {
    default: {
      Scene: FakeScene,
      WEBGL: 2,
      CANVAS: 1,
      BlendModes: { ADD: 1 },
    },
    Scene: FakeScene,
  };
});

const { CREATURES_ATLAS_KEY, DIVER_JOINT_SPEC } = await import(
  '../rendering/AtlasBuilder'
);
const {
  DIVER_LEG_KICK_RAD,
  DIVER_SURGE_AMP_PX,
  DIVER_SWIM_HZ,
  DIVER_TORSO_PITCH_RAD,
  REGULATOR_BREATH_INTERVAL_SEC,
  WOUNDED_FLASH_DURATION_SEC,
  WOUNDED_FLASH_TINT,
  WOUNDED_RECOIL_PX,
  createDiver,
} = await import('./Diver');

interface FakeImage {
  frame?: string;
  x: number;
  y: number;
  rotation: number;
  originX: number;
  originY: number;
  scaleX: number;
  tint: number;
  setOrigin: ReturnType<typeof vi.fn>;
  setScale: ReturnType<typeof vi.fn>;
  setTint: ReturnType<typeof vi.fn>;
  setTintFill: ReturnType<typeof vi.fn>;
  clearTint: ReturnType<typeof vi.fn>;
}

function makeFakeDiverScene(hasAtlas = true) {
  const images: FakeImage[] = [];
  let bubbleBursts = 0;

  const scene = {
    textures: {
      exists: (key: string) => hasAtlas && key === CREATURES_ATLAS_KEY,
    },
    add: {
      image: (x: number, y: number, _tex: string, frame?: string) => {
        const img: FakeImage = {
          frame,
          x,
          y,
          rotation: 0,
          originX: 0.5,
          originY: 0.5,
          scaleX: 1,
          tint: 0xffffff,
          setOrigin: vi.fn((ox: number, oy: number) => {
            img.originX = ox;
            img.originY = oy;
            return img;
          }),
          setScale: vi.fn((s: number) => {
            img.scaleX = s;
            return img;
          }),
          setTint: vi.fn((color: number) => {
            img.tint = color;
            return img;
          }),
          setTintFill: vi.fn((color: number) => {
            img.tint = color;
            return img;
          }),
          clearTint: vi.fn(() => {
            img.tint = 0xffffff;
            return img;
          }),
        };
        images.push(img);
        return img;
      },
      container: (x: number, y: number, children: unknown[]) => ({
        x,
        y,
        list: children,
        alpha: 1,
        setDepth: vi.fn(),
        setAlpha: vi.fn(function (this: { alpha: number }, a: number) {
          this.alpha = a;
        }),
        destroy: vi.fn(),
      }),
      particles: () => ({
        explode: vi.fn(() => {
          bubbleBursts++;
        }),
        destroy: vi.fn(),
      }),
    },
    time: { delayedCall: vi.fn() },
    tweens: { killTweensOf: vi.fn() },
  };

  return {
    scene: scene as never,
    images,
    getBubbleBursts: () => bubbleBursts,
  };
}

describe('Diver — Connected Hip/Ankle Ball-Socket Rig & Natural Scuba Swim', () => {
  it('maintains strictly positive concentric socket overlap (zero limb gap) across all swim phases and recoils', () => {
    const { scene, images } = makeFakeDiverScene(true);
    const diver = createDiver(scene, 80, 360);

    expect(diver.rig.hasArticulatedParts).toBe(true);
    expect(images.map((i) => i.frame)).toEqual([
      'diver_fin_back',
      'diver_leg_back',
      'diver_fin',
      'diver_leg_front',
      'diver_torso',
      'diver_speargun',
    ]);

    // Step through 2 full scuba kick cycles while firing harpoon & wounded recoils
    for (let step = 0; step < 140; step++) {
      if (step === 25) diver.rig.triggerSpearRecoil();
      if (step === 70) diver.playWoundedFlash();
      diver.tick(0.02);

      const joints = diver.rig.getJointOverlapDiagnostics();
      expect(joints).toHaveLength(5);

      for (const joint of joints) {
        expect(
          joint.gapPx,
          `Expected 0px gap on '${joint.name}' at step ${step}, got ${joint.gapPx}`,
        ).toBe(0);
        expect(
          joint.radialOverlapPx,
          `Expected generous socket overlap (>= 8.5px) on '${joint.name}'`,
        ).toBeGreaterThanOrEqual(8.5);
      }

      // Hip front and both ankles are exact concentric 0-slip pivots
      const hipFront = joints.find((j) => j.name === 'hipFront')!;
      const ankleFront = joints.find((j) => j.name === 'ankleFront')!;
      const ankleBack = joints.find((j) => j.name === 'ankleBack')!;
      expect(hipFront.centerDistancePx).toBeLessThan(1e-9);
      expect(ankleFront.centerDistancePx).toBeLessThan(1e-9);
      expect(ankleBack.centerDistancePx).toBeLessThan(1e-9);
      expect(hipFront.radialOverlapPx).toBeCloseTo(
        DIVER_JOINT_SPEC.torso.hipSocketRadius + DIVER_JOINT_SPEC.leg.hipBallRadius,
        5,
      );
    }
  });

  it('swims at a calm natural scuba cadence (0.8 <= hz <= 1.15) with exact phase progression', () => {
    const { scene } = makeFakeDiverScene(true);
    const diver = createDiver(scene, 80, 300);

    const hz = diver.rig.getSwimHz();
    expect(hz).toBe(DIVER_SWIM_HZ);
    expect(hz).toBeGreaterThanOrEqual(0.8);
    expect(hz).toBeLessThanOrEqual(1.15);

    // Advance exactly 1.0 second in 20 ms ticks (50 steps) -> phase = 2 * pi * hz
    for (let i = 0; i < 50; i++) {
      diver.tick(0.02);
    }
    expect(diver.rig.getKickPhase()).toBeCloseTo(Math.PI * 2 * hz, 5);
  });

  it('couples S-wave torso pitch, 180-deg out-of-phase scissor kicks, and 2*kickPhase forward surge instead of elevator bobbing', () => {
    const { scene } = makeFakeDiverScene(true);
    const diver = createDiver(scene, 80, 300);

    const xs: number[] = [];
    const ys: number[] = [];
    const pitches: number[] = [];
    const kickSurges: number[] = [];
    let surgeSignFlips = 0;
    let prevSurgeSign = 0;

    // Sample across exactly one full kick period (1 / DIVER_SWIM_HZ seconds)
    const steps = 60;
    const stepDt = 1 / (DIVER_SWIM_HZ * steps);
    for (let i = 0; i < steps; i++) {
      diver.tick(stepDt);
      xs.push(diver.rig.getWorldSwimX());
      ys.push(diver.container.y);
      pitches.push(diver.rig.getTorsoPitchRad());

      const surge = diver.rig.getKickSurgeX();
      kickSurges.push(surge);
      const sign = surge >= 0 ? 1 : -1;
      if (prevSurgeSign !== 0 && sign !== prevSurgeSign) {
        surgeSignFlips++;
      }
      prevSurgeSign = sign;

      // Verify exact 180-degree scissor opposition around torso pitch + trim
      const angles = diver.rig.getLegAnglesRad();
      const midLeg = (angles.front + angles.back) * 0.5;
      const halfScissor = Math.abs(angles.front - midLeg);
      expect(halfScissor).toBeLessThanOrEqual(DIVER_LEG_KICK_RAD + 1e-6);
      expect(angles.front - midLeg).toBeCloseTo(-(angles.back - midLeg), 6);
    }

    const xSpan = Math.max(...xs) - Math.min(...xs);
    const ySpan = Math.max(...ys) - Math.min(...ys);
    const pitchSpan = Math.max(...pitches) - Math.min(...pitches);
    const surgeSpan = Math.max(...kickSurges) - Math.min(...kickSurges);

    // Horizontal surge spans ~2 * 3px = 6px and flips 4 times per full cycle (2*kickPhase harmonic!)
    expect(surgeSpan).toBeCloseTo(DIVER_SURGE_AMP_PX * 2, 1);
    expect(surgeSignFlips).toBeGreaterThanOrEqual(3);
    expect(xSpan).toBeGreaterThan(4.5);

    // Gentle diagonal Y drift (never stiff high-amplitude vertical elevator bouncing)
    expect(ySpan).toBeGreaterThan(0.8);
    expect(ySpan).toBeLessThan(7.0);

    // S-wave torso pitch spans ~2 * 5.5 deg (~0.19 rad)
    expect(pitchSpan).toBeGreaterThan(DIVER_TORSO_PITCH_RAD * 1.6);
  });

  it('playWoundedFlash() pulses 0xff4444 red twice over 380ms with -7px recoil easing cleanly back to rest', () => {
    for (const hasAtlas of [true, false]) {
      const { scene, images } = makeFakeDiverScene(hasAtlas);
      const diver = createDiver(scene, 80, 300);

      diver.playWoundedFlash();

      // Immediate wounded state on frame 0
      expect(diver.rig.isWoundedFlashing()).toBe(true);
      expect(diver.rig.getActiveTint()).toBe(WOUNDED_FLASH_TINT);
      for (const img of images) {
        expect(img.tint).toBe(WOUNDED_FLASH_TINT);
      }

      // Step through the 380ms window at ~60fps (17ms) increments and inspect 2 pulses + -7px peak recoil
      const tintHistory: Array<number | null> = [diver.rig.getActiveTint()];
      let peakRecoilMag = 0;

      for (let i = 0; i < 24; i++) {
        diver.tick(0.017);
        tintHistory.push(diver.rig.getActiveTint());
        peakRecoilMag = Math.max(peakRecoilMag, diver.rig.getWoundedRecoilPx());
      }

      // Count rising/active red pulse segments (expect 2 distinct red pulses)
      let redSegments = 0;
      let prevOn = false;
      for (const t of tintHistory) {
        const isOn = t === WOUNDED_FLASH_TINT;
        if (isOn && !prevOn) redSegments++;
        prevOn = isOn;
      }
      expect(redSegments).toBe(2);
      expect(peakRecoilMag).toBeCloseTo(WOUNDED_RECOIL_PX, 1);

      // Cleanly reset after >= 380ms
      expect(diver.rig.isWoundedFlashing()).toBe(false);
      expect(diver.rig.getActiveTint()).toBeNull();
      expect(diver.rig.getRecoilOffsetPx()).toBe(0);
      expect(diver.container.x).toBe(80);
      expect(WOUNDED_FLASH_DURATION_SEC).toBeCloseTo(0.38, 5);
      for (const img of images) {
        expect(img.tint).toBe(0xffffff);
      }
    }
  });

  it('clamps hitching frame deltas to <= 50ms and freezes all phases/bubbles while paused', () => {
    const { scene: sA } = makeFakeDiverScene(true);
    const { scene: sB, getBubbleBursts } = makeFakeDiverScene(true);
    const diverHitch = createDiver(sA, 80, 300);
    const diverCapped = createDiver(sB, 80, 300);

    // 500ms synthetic tab hitch must clamp identically to a single 50ms step
    diverHitch.tick(0.5);
    diverCapped.tick(0.05);
    expect(diverHitch.rig.getKickPhase()).toBeCloseTo(diverCapped.rig.getKickPhase(), 8);
    expect(diverHitch.container.x).toBeCloseTo(diverCapped.container.x, 8);
    expect(diverHitch.container.y).toBeCloseTo(diverCapped.container.y, 8);

    // Non-positive / NaN deltas are strict no-ops
    const snapPhase = diverCapped.rig.getKickPhase();
    diverCapped.tick(0);
    diverCapped.tick(-0.25);
    diverCapped.tick(Number.NaN);
    expect(diverCapped.rig.getKickPhase()).toBe(snapPhase);

    // Pause invariance: zero phase drift and zero bubble emissions while paused
    const burstsBeforePause = getBubbleBursts();
    const xAtPause = diverCapped.container.x;
    const yAtPause = diverCapped.container.y;
    diverCapped.rig.setPaused(true);
    for (let i = 0; i < 60; i++) {
      diverCapped.tick(0.05);
    }
    expect(diverCapped.rig.getKickPhase()).toBe(snapPhase);
    expect(diverCapped.container.x).toBe(xAtPause);
    expect(diverCapped.container.y).toBe(yAtPause);
    expect(getBubbleBursts()).toBe(burstsBeforePause);

    // Resume and verify staggered regulator bubble stream emits on breath cadence
    diverCapped.rig.setPaused(false);
    const totalSteps = Math.ceil(REGULATOR_BREATH_INTERVAL_SEC / 0.04) + 10;
    for (let i = 0; i < totalSteps; i++) {
      diverCapped.tick(0.04);
    }
    expect(getBubbleBursts()).toBeGreaterThanOrEqual(3);
  });
});
