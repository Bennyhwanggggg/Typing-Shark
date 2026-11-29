import { describe, it, expect, vi, afterEach } from 'vitest';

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
      Scale: { Events: { RESIZE: 'resize' } },
      Scenes: { Events: { SHUTDOWN: 'shutdown' } },
    },
    Scene: FakeScene,
  };
});

const { eventBus, extractAudioSfxName } = await import('../eventBus');
const {
  BITE_LUNGE_DURATION_SEC,
  BITE_SNAP_SCALE_X,
  BITE_SNAP_SCALE_Y,
  BITE_STRETCH_SCALE_X,
  BITE_STRETCH_SCALE_Y,
  DIVER_WOUNDED_DURATION_SEC,
  DIVER_WOUNDED_RECOIL_PX,
  DIVER_WOUNDED_TINT,
  ZAP_DEATH_DURATION_SEC,
  ZAP_FINAL_SCALE,
  ZAP_VIBRATE_AMPLITUDE_PX,
  clearCombatFx,
  emitDiverWoundedCue,
  evaluateBiteLungePose,
  evaluateDiverWoundedPose,
  evaluateZapDeathPose,
  getActiveCombatFxCounts,
  playLightningZapDeath,
  stepCombatFx,
} = await import('./CombatFx');
const { GameScene } = await import('../scenes/GameScene');
const { createCreatureEntity } = await import('../creatures/CreatureEntity');
const { CREATURES_ATLAS_KEY } = await import('./AtlasBuilder');

interface FakeRopeRecord {
  frame: string;
  uvCalls: number;
  dirtyCalls: number;
  alpha: number;
}

interface FakeImageRecord {
  tex: string;
  frame?: string;
  tint: number | null;
  tintFill: number | null;
  clearTintCalls: number;
}

function buildTestScene(rendererType: 1 | 2 = 2) {
  let fakeNow = 5000;
  const shutdownCallbacks: Array<() => void> = [];
  const ropes: FakeRopeRecord[] = [];
  const images: FakeImageRecord[] = [];
  let bubbleBursts = 0;

  const scene = new GameScene();
  Object.assign(scene, {
    game: { renderer: { type: rendererType } },
    time: {
      get now() {
        return fakeNow;
      },
      paused: false,
      delayedCall: vi.fn(),
    },
    scale: { width: 960, height: 600, on: vi.fn(), off: vi.fn() },
    tweens: {
      add: vi.fn(),
      pauseAll: vi.fn(),
      resumeAll: vi.fn(),
      killTweensOf: vi.fn(),
    },
    anims: { pauseAll: vi.fn(), resumeAll: vi.fn() },
    cameras: { main: { shake: vi.fn() } },
    input: { keyboard: { on: vi.fn(), off: vi.fn() } },
    events: {
      once: vi.fn((_ev: string, cb: () => void) => {
        shutdownCallbacks.push(cb);
      }),
    },
    textures: {
      exists: (k: string) => k === CREATURES_ATLAS_KEY,
      addCanvas: vi.fn(),
      get: () => ({ getCanvas: () => document.createElement('canvas'), refresh: vi.fn() }),
    },
    children: { list: [] },
    add: {
      rope: (
        _x: number,
        _y: number,
        _tex: string,
        frame: string,
        points: Array<{ x: number; y: number }>,
      ) => {
        const rec: FakeRopeRecord = {
          frame,
          uvCalls: 0,
          dirtyCalls: 0,
          alpha: 1,
        };
        ropes.push(rec);
        const ropeObj = {
          points,
          x: 0,
          y: 0,
          rotation: 0,
          setScale: vi.fn(() => ropeObj),
          setFlipX: vi.fn(() => ropeObj),
          setTintFill: vi.fn(() => ropeObj),
          setColors: vi.fn(() => ropeObj),
          setAlpha: vi.fn((a: number) => {
            rec.alpha = a;
            return ropeObj;
          }),
          setFrame: vi.fn((nextFrame: string) => {
            rec.frame = nextFrame;
            return ropeObj;
          }),
          updateUVs: vi.fn(() => {
            rec.uvCalls++;
          }),
          setDirty: vi.fn(() => {
            rec.dirtyCalls++;
            return ropeObj;
          }),
          destroy: vi.fn(),
        };
        return ropeObj;
      },
      image: (_x: number, _y: number, tex: string, frame?: string) => {
        const rec: FakeImageRecord = {
          tex,
          frame,
          tint: null,
          tintFill: null,
          clearTintCalls: 0,
        };
        images.push(rec);
        const img = {
          x: _x,
          y: _y,
          rotation: 0,
          alpha: 1,
          visible: true,
          texture: { key: tex },
          frame,
          setOrigin: vi.fn(() => img),
          setDisplaySize: vi.fn(() => img),
          setDepth: vi.fn(() => img),
          setScale: vi.fn(() => img),
          setRotation: vi.fn(() => img),
          setFlipX: vi.fn(() => img),
          setTint: vi.fn((c: number) => {
            rec.tint = c;
            return img;
          }),
          setTintFill: vi.fn((c: number) => {
            rec.tintFill = c;
            return img;
          }),
          clearTint: vi.fn(() => {
            rec.tint = null;
            rec.tintFill = null;
            rec.clearTintCalls++;
            return img;
          }),
          setBlendMode: vi.fn(() => img),
          setAlpha: vi.fn((a: number) => {
            img.alpha = a;
            return img;
          }),
          setVisible: vi.fn((v: boolean) => {
            img.visible = v;
            return img;
          }),
          setFrame: vi.fn((f: string) => {
            rec.frame = f;
            img.frame = f;
            return img;
          }),
          destroy: vi.fn(),
        };
        return img;
      },
      rectangle: (_x: number, _y: number, w: number, h: number) => ({
        width: w,
        height: h,
        setOrigin() {
          return this;
        },
        setDepth() {
          return this;
        },
        setSize(nw: number, nh: number) {
          this.width = nw;
          this.height = nh;
          return this;
        },
        setFillStyle: vi.fn().mockReturnThis(),
        setStrokeStyle: vi.fn().mockReturnThis(),
        destroy: vi.fn(),
      }),
      graphics: () => ({
        setDepth: vi.fn().mockReturnThis(),
        setBlendMode: vi.fn().mockReturnThis(),
        clear: vi.fn(),
        fillStyle: vi.fn(),
        lineStyle: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        closePath: vi.fn(),
        fillPath: vi.fn(),
        strokePath: vi.fn(),
        fillRect: vi.fn(),
        fillCircle: vi.fn(),
        fillEllipse: vi.fn(),
        fillTriangle: vi.fn(),
        destroy: vi.fn(),
      }),
      circle: (_x: number, _y: number) => {
        const arc = {
          x: _x,
          y: _y,
          alpha: 1,
          visible: true,
          setStrokeStyle: vi.fn(() => arc),
          setDepth: vi.fn(() => arc),
          setBlendMode: vi.fn(() => arc),
          setAlpha: vi.fn((a: number) => {
            arc.alpha = a;
            return arc;
          }),
          setVisible: vi.fn((v: boolean) => {
            arc.visible = v;
            return arc;
          }),
          destroy: vi.fn(),
        };
        return arc;
      },
      text: (_x: number, _y: number, initial: string) => {
        const txt = {
          x: _x,
          y: _y,
          text: initial,
          visible: true,
          alpha: 1,
          width: initial.length * 11,
          setOrigin: vi.fn(() => txt),
          setDepth: vi.fn(() => txt),
          setText: vi.fn((s: string) => {
            txt.text = s;
            txt.width = s.length * 11;
            return txt;
          }),
          setVisible: vi.fn((v: boolean) => {
            txt.visible = v;
            return txt;
          }),
          setAlpha: vi.fn((a: number) => {
            txt.alpha = a;
            return txt;
          }),
          setX: vi.fn((nx: number) => {
            txt.x = nx;
            return txt;
          }),
          setColor: vi.fn(() => txt),
          destroy: vi.fn(),
        };
        return txt;
      },
      particles: (_x: number, _y: number, _tex: string, cfg?: { frame?: unknown }) => ({
        explode: vi.fn(() => {
          const f = cfg?.frame;
          if (f === 'bubble_sm' || Array.isArray(f)) {
            bubbleBursts++;
          }
        }),
        destroy: vi.fn(),
      }),
      container: (x: number, y: number, children: unknown[] = []) => {
        const list = [...children];
        const c = {
          x,
          y,
          scaleX: 1,
          scaleY: 1,
          alpha: 1,
          angle: 0,
          visible: true,
          active: true,
          list,
          add: vi.fn((child: unknown) => {
            list.push(child);
            return c;
          }),
          setDepth: vi.fn(() => c),
          setScale: vi.fn((sx: number, sy?: number) => {
            c.scaleX = sx;
            c.scaleY = sy ?? sx;
            return c;
          }),
          setAlpha: vi.fn((a: number) => {
            c.alpha = a;
            return c;
          }),
          setVisible: vi.fn((v: boolean) => {
            c.visible = v;
            return c;
          }),
          destroy: vi.fn(() => {
            c.active = false;
          }),
        };
        return c;
      },
    },
  });

  return {
    scene,
    ropes,
    images,
    getBubbleBursts: () => bubbleBursts,
    advanceClock(ms: number) {
      fakeNow += ms;
      return fakeNow;
    },
    triggerShutdown() {
      for (const cb of shutdownCallbacks) cb();
    },
  };
}

function sendWord(scene: InstanceType<typeof GameScene>, word: string): void {
  const onKey = (scene as unknown as { onKey: (e: Partial<KeyboardEvent>) => void }).onKey;
  for (const ch of word) {
    onKey({ key: ch, preventDefault: vi.fn() });
  }
}

describe('Zap Skeleton Vibrate-Shrink-Vanish & Creature Bite + Wounded Diver FX', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('swaps WebGL Rope immediately to ${species}_xray (updateUVs + setDirty), vibrates (|dx|,|dy| > 0), shrinks monotonically to 0.05, and vanishes with bubbles', () => {
    const { scene, ropes, getBubbleBursts } = buildTestScene(2);
    scene.init({
      level: {
        id: 'level-1',
        name: 'Shallows',
        durationSeconds: 90,
        spawnRate: 0,
        fishQuota: 10,
        words: ['shark', 'sharp'],
      },
    });
    scene.create();
    scene.update(5000, 16);

    const shark = createCreatureEntity(scene as never, {
      id: 7,
      archetype: 'great_white',
      wordsQueue: ['shark'],
      y: 300,
      baseLevelSpeed: 60,
      spawnX: 520,
    });
    const other = createCreatureEntity(scene as never, {
      id: 8,
      archetype: 'reef_shark',
      wordsQueue: ['sharp'],
      y: 420,
      baseLevelSpeed: 60,
      spawnX: 640,
    });
    scene.getEnemiesForTest().push(shark, other);

    const sharkRope = ropes[0];
    expect(sharkRope.frame).toMatch(/^great_white_body(_[0-5])?$/);
    const uvBefore = sharkRope.uvCalls;
    const dirtyBefore = sharkRope.dirtyCalls;

    // Complete 'shark' -> zapped!
    sendWord(scene, 'shark');

    // 1. Immediately detached from targetable enemies on frame 0
    expect(scene.getEnemiesForTest().map((e) => e.id)).toEqual([8]);
    expect(scene.getActiveCombatFxCountsForTest().zap).toBe(1);

    // 2. Immediately swapped to great_white_xray with R7 updateUVs + setDirty
    expect(shark.rig!.isXrayMode()).toBe(true);
    expect(sharkRope.frame).toBe('great_white_xray');
    expect(sharkRope.uvCalls).toBeGreaterThan(uvBefore);
    expect(sharkRope.dirtyCalls).toBeGreaterThan(dirtyBefore);
    expect(shark.pill!.container.visible).toBe(false);

    // Typing 'shar' afterwards ONLY targets living `other` ('sharp'), never the dying skeleton
    sendWord(scene, 'shar');
    expect(other.highlightedLength).toBe(4);
    expect(shark.highlightedLength).toBe(5); // frozen at pre-death state, untouched

    // 3. Step through the 450 ms zap death: verify |dx| > 0, |dy| > 0, and strictly monotonic shrink!
    const baseX = 520;
    const baseY = 300;
    const scales: number[] = [1.0];
    let sawVibration = false;

    for (let step = 1; step <= 8; step++) {
      stepCombatFx(scene as never, 0.05); // 8 * 50ms = 400ms (< 450ms)
      expect(shark.visual.active).toBe(true);
      expect(shark.rig!.isXrayMode()).toBe(true);
      expect(sharkRope.frame).toBe('great_white_xray');

      const dx = Math.abs(shark.visual.x - baseX);
      const dy = Math.abs(shark.visual.y - baseY);
      expect(dx).toBeGreaterThan(0);
      expect(dy).toBeGreaterThan(0);
      expect(dx).toBeLessThanOrEqual(ZAP_VIBRATE_AMPLITUDE_PX + 0.01);
      expect(dy).toBeLessThanOrEqual(ZAP_VIBRATE_AMPLITUDE_PX + 0.01);
      sawVibration = true;

      const curScale = (shark.visual as unknown as { scaleX: number }).scaleX;
      expect(curScale).toBeLessThan(scales[scales.length - 1]);
      expect(curScale).toBeGreaterThan(ZAP_FINAL_SCALE);
      scales.push(curScale);
    }
    expect(sawVibration).toBe(true);

    // 4. Pause invariance on Escape: stepping scene.update while paused does NOT advance shrink
    const scaleBeforePause = (shark.visual as unknown as { scaleX: number }).scaleX;
    scene.togglePause();
    scene.update(5500, 50);
    expect((shark.visual as unknown as { scaleX: number }).scaleX).toBe(scaleBeforePause);
    scene.togglePause();

    // 5. Final 60ms completes 450ms electrocution -> rising bubble puff + clean destroy()
    const bubblesBeforeVanish = getBubbleBursts();
    stepCombatFx(scene as never, 0.06);
    expect(shark.visual.active).toBe(false);
    expect(getBubbleBursts()).toBeGreaterThan(bubblesBeforeVanish);
    expect(scene.getActiveCombatFxCountsForTest().zap).toBe(0);
  });

  it('cleans up in-flight dying skeletons and biting creatures immediately on scene SHUTDOWN', () => {
    const { scene, triggerShutdown } = buildTestScene(2);
    scene.init({
      level: {
        id: 'level-1',
        name: 'Shallows',
        durationSeconds: 90,
        spawnRate: 0,
        fishQuota: 10,
        words: ['reef'],
      },
    });
    scene.create();
    scene.update(5000, 16);

    const dying = createCreatureEntity(scene as never, {
      id: 11,
      archetype: 'reef_shark',
      wordsQueue: ['reef'],
      y: 260,
      baseLevelSpeed: 60,
      spawnX: 460,
    });
    const onDone = vi.fn();
    playLightningZapDeath(scene as never, dying, { x: 80, y: 300 }, onDone);
    stepCombatFx(scene as never, 0.1);
    expect(dying.visual.active).toBe(true);
    expect(getActiveCombatFxCounts(scene as never).zap).toBe(1);

    triggerShutdown();
    expect(dying.visual.active).toBe(false);
    expect(getActiveCombatFxCounts(scene as never).total).toBe(0);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('detaches biting creature on diver contact, plays 310ms chomp lunge (1.22/0.86 -> 0.94/1.15 -> fade), flashes diver 0xff4444 in 2 pulses with -7px recoil, and emits diver_wounded', () => {
    const { scene, advanceClock, triggerShutdown } = buildTestScene(2);
    scene.init({
      level: {
        id: 'level-1',
        name: 'Shallows',
        durationSeconds: 90,
        spawnRate: 0,
        fishQuota: 10,
        words: ['shark', 'shell', 'coral'],
      },
    });
    scene.create();
    scene.update(5000, 16);

    const biter = createCreatureEntity(scene as never, {
      id: 21,
      archetype: 'reef_shark',
      wordsQueue: ['shark'],
      y: 290,
      baseLevelSpeed: 60,
      spawnX: 112,
    });
    const survivor = createCreatureEntity(scene as never, {
      id: 22,
      archetype: 'reef_shark',
      wordsQueue: ['shell'],
      y: 360,
      baseLevelSpeed: 60,
      spawnX: 420,
    });
    scene.getEnemiesForTest().push(biter, survivor);

    // Player starts typing 'sh' matching both biter ('shark') and survivor ('shell')
    sendWord(scene, 'sh');
    expect(scene.getTypedPrefixForTest()).toBe('sh');

    const audioEvents: string[] = [];
    const onAudio = (payload: Parameters<Parameters<typeof eventBus.on<'audio:sfx'>>[1]>[0]) => {
      audioEvents.push(extractAudioSfxName(payload));
    };
    eventBus.on('audio:sfx', onAudio);

    try {
      // Advance 1 tick so biter crosses x <= 110 (DIVER_X + 30)
      const t1 = advanceClock(40);
      scene.update(t1, 40);

      // 1. Biter is detached from active enemies immediately, lives decremented, 'sh' stays on 'shell'
      expect(scene.getLivesForTest()).toBe(2);
      expect(scene.getEnemiesForTest().map((e) => e.id)).toEqual([22]);
      expect(scene.getTypedPrefixForTest()).toBe('sh');
      expect(survivor.highlightedLength).toBe(2);

      // 2. Biter did NOT vanish instantaneously on frame 0 — chomp lunge FX is active!
      expect(biter.visual.active).toBe(true);
      expect(scene.getActiveCombatFxCountsForTest().bite).toBe(1);
      expect(biter.pill!.container.visible).toBe(false);

      // 3. Subtle wounded audio event emitted once
      expect(audioEvents).toEqual(['diver_wounded']);

      // 4. Diver immediately enters 0xff4444 crimson flash Pulse 1
      const diverRig = scene.getDiverForTest()!.rig;
      expect(diverRig.isWoundedFlashing()).toBe(true);
      expect(diverRig.getActiveTint()).toBe(DIVER_WOUNDED_TINT);

      // Step to ~115ms -> biter peaks open-jaw lunge stretch (~1.22, ~0.86) and diver recoils near -7 px!
      stepCombatFx(scene as never, 0.115);
      diverRig.tick(0.068);
      const stretchScaleX = (biter.visual as unknown as { scaleX: number }).scaleX;
      const stretchScaleY = (biter.visual as unknown as { scaleY: number }).scaleY;
      expect(stretchScaleX).toBeGreaterThan(1.18);
      expect(stretchScaleY).toBeLessThan(0.9);
      expect(diverRig.getRecoilOffsetPx()).toBeCloseTo(-DIVER_WOUNDED_RECOIL_PX, 1);
      expect(diverRig.container.x).toBeCloseTo(80 - DIVER_WOUNDED_RECOIL_PX, 1);

      // Step diver into inter-pulse dip (~165ms total) -> tint clears between Pulse 1 and Pulse 2
      diverRig.tick(0.1);
      expect(diverRig.isWoundedFlashing()).toBe(true);
      expect(diverRig.getActiveTint()).toBeNull();

      // Step biter into jaw-chomp snap (~210ms total -> scaleX ~0.94, scaleY ~1.15) & diver into Pulse 2 (~250ms)
      stepCombatFx(scene as never, 0.095);
      diverRig.tick(0.085);
      const snapScaleX = (biter.visual as unknown as { scaleX: number }).scaleX;
      const snapScaleY = (biter.visual as unknown as { scaleY: number }).scaleY;
      expect(snapScaleX).toBeCloseTo(BITE_SNAP_SCALE_X, 1);
      expect(snapScaleY).toBeCloseTo(BITE_SNAP_SCALE_Y, 1);
      expect(diverRig.getActiveTint()).toBe(DIVER_WOUNDED_TINT);

      // Finish 310ms bite lunge & 380ms diver wounded flash -> biter destroyed, diver restored cleanly
      stepCombatFx(scene as never, 0.12);
      diverRig.tick(0.16);
      expect(biter.visual.active).toBe(false);
      expect(scene.getActiveCombatFxCountsForTest().bite).toBe(0);
      expect(diverRig.isWoundedFlashing()).toBe(false);
      expect(diverRig.getActiveTint()).toBeNull();
      expect(diverRig.container.x).toBe(80);
    } finally {
      eventBus.off('audio:sfx', onAudio);
      triggerShutdown();
      clearCombatFx(scene as never);
    }
  });

  it('validates exact pure curves for zap shrink, bite chomp stretch/snap, and diver 2-pulse flash', () => {
    // Zap monotonic shrink 1.0 -> 0.05
    let prevScale = 1.01;
    for (let ms = 0; ms <= 450; ms += 15) {
      const p = evaluateZapDeathPose(ms / 1000, ZAP_DEATH_DURATION_SEC, 0.4);
      expect(p.scale).toBeLessThan(prevScale);
      prevScale = p.scale;
    }
    expect(prevScale).toBeCloseTo(ZAP_FINAL_SCALE, 5);

    // Bite stretch peak at 0.38 * duration & snap peak at 0.68 * duration
    const stretchPeak = evaluateBiteLungePose(
      BITE_LUNGE_DURATION_SEC * 0.38,
      110,
      300,
      80,
      300,
    );
    expect(stretchPeak.scaleX).toBeCloseTo(BITE_STRETCH_SCALE_X, 4);
    expect(stretchPeak.scaleY).toBeCloseTo(BITE_STRETCH_SCALE_Y, 4);

    const snapPeak = evaluateBiteLungePose(
      BITE_LUNGE_DURATION_SEC * 0.68,
      110,
      300,
      80,
      300,
    );
    expect(snapPeak.scaleX).toBeCloseTo(BITE_SNAP_SCALE_X, 4);
    expect(snapPeak.scaleY).toBeCloseTo(BITE_SNAP_SCALE_Y, 4);

    // Diver wounded 2-pulse profile
    expect(evaluateDiverWoundedPose(0.05).pulseIndex).toBe(1);
    expect(evaluateDiverWoundedPose(0.45 * DIVER_WOUNDED_DURATION_SEC).pulseIndex).toBe(0);
    expect(evaluateDiverWoundedPose(0.7 * DIVER_WOUNDED_DURATION_SEC).pulseIndex).toBe(2);
    expect(evaluateDiverWoundedPose(DIVER_WOUNDED_DURATION_SEC).done).toBe(true);
  });

  it('plays subtle Web Audio hurt thud fallback ONLY when no audio:sfx listener is registered', () => {
    let createdOscillators = 0;
    let peakGainScheduled = 0;

    class MockAudioContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      resume = vi.fn().mockResolvedValue(undefined);
      createOscillator() {
        createdOscillators++;
        return {
          type: 'sine',
          frequency: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        };
      }
      createBiquadFilter() {
        return {
          type: 'lowpass',
          frequency: { setValueAtTime: vi.fn() },
          Q: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
        };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn((v: number) => {
              if (v > peakGainScheduled) peakGainScheduled = v;
            }),
            linearRampToValueAtTime: vi.fn((v: number) => {
              if (v > peakGainScheduled) peakGainScheduled = v;
            }),
            exponentialRampToValueAtTime: vi.fn((v: number) => {
              if (v > peakGainScheduled) peakGainScheduled = v;
            }),
          },
          connect: vi.fn(),
        };
      }
    }

    vi.stubGlobal('AudioContext', MockAudioContext);
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      writable: true,
      value: MockAudioContext,
    });

    // 1. Zero listeners registered -> standalone subtle Web Audio thud fires!
    expect(eventBus.listenerCount('audio:sfx')).toBe(0);
    const resStandalone = emitDiverWoundedCue();
    expect(resStandalone.usedFallback).toBe(true);
    expect(createdOscillators).toBe(1);
    expect(peakGainScheduled).toBeGreaterThan(0);
    expect(peakGainScheduled).toBeLessThanOrEqual(0.12); // subtle, non-scary ceiling

    // 2. Listener (e.g. SoundEngine) registered -> defers cleanly without firing fallback!
    const listener = vi.fn();
    eventBus.on('audio:sfx', listener);
    try {
      const resDeferred = emitDiverWoundedCue();
      expect(resDeferred.usedFallback).toBe(false);
      expect(listener).toHaveBeenCalledWith({ sfx: 'diver_wounded' });
      expect(createdOscillators).toBe(1); // unchanged!
    } finally {
      eventBus.off('audio:sfx', listener);
    }
  });
});
