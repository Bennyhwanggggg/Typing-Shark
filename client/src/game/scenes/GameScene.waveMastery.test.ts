import { describe, it, expect, vi, beforeEach } from 'vitest';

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

const { GameScene } = await import('./GameScene');
const { eventBus } = await import('../eventBus');
const { useMatchStore } = await import('../../state/matchStore');
const { useRunStore, STARS_STORAGE_KEY, LEGACY_RUN_STORAGE_KEY, loadPersistedRunMeta } =
  await import('../../state/runStore');
const { calculateStageMastery } = await import('../systems/ScoringSystem');
const { SpawnSystem } = await import('../systems/SpawnSystem');
const { handAlternationRatio } = await import('../../catalog/wordDifficulty');
const { computeLevelDepthMeters } = await import('../../catalog/waveScripts');
const { CREATURES_ATLAS_KEY } = await import('../rendering/AtlasBuilder');

function attachFakePhaserScene(scene: InstanceType<typeof GameScene>, startNow = 1000) {
  let fakeNow = startNow;
  Object.assign(scene, {
    game: { renderer: { type: 1 } },
    time: {
      get now() {
        return fakeNow;
      },
      paused: false,
      delayedCall: vi.fn(),
    },
    scale: { width: 800, height: 600, on: vi.fn(), off: vi.fn() },
    tweens: {
      add: vi.fn(),
      pauseAll: vi.fn(),
      resumeAll: vi.fn(),
      killTweensOf: vi.fn(),
    },
    anims: { pauseAll: vi.fn(), resumeAll: vi.fn() },
    cameras: { main: { shake: vi.fn() } },
    input: { keyboard: { on: vi.fn(), off: vi.fn() } },
    events: { once: vi.fn() },
    textures: {
      exists: (k: string) => k === CREATURES_ATLAS_KEY,
      addCanvas: vi.fn(),
      get: () => ({ getCanvas: () => document.createElement('canvas'), refresh: vi.fn() }),
    },
    children: { list: [] },
    add: {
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
        fillCircle: vi.fn(),
        fillEllipse: vi.fn(),
        fillTriangle: vi.fn(),
        destroy: vi.fn(),
      }),
      image: (_x: number, _y: number, tex: string, frame?: string) => {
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
          setFlipX: vi.fn(() => img),
          setTint: vi.fn(() => img),
          setTintFill: vi.fn(() => img),
          clearTint: vi.fn(() => img),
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
            img.frame = f;
            return img;
          }),
          destroy: vi.fn(),
        };
        return img;
      },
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
      particles: () => ({
        explode: vi.fn(),
        pause: vi.fn(),
        resume: vi.fn(),
        destroy: vi.fn(),
      }),
      container: (x: number, y: number, children: unknown[] = []) => {
        const list = [...children];
        const c = {
          x,
          y,
          active: true,
          list,
          add: vi.fn((child: unknown) => {
            list.push(child);
            return c;
          }),
          setDepth: vi.fn(() => c),
          setScale: vi.fn(() => c),
          setAlpha: vi.fn(() => c),
          destroy: vi.fn(() => {
            c.active = false;
          }),
        };
        return c;
      },
    },
  });

  return {
    advance(ms: number) {
      fakeNow += ms;
      scene.update(fakeNow, ms);
    },
    getNow() {
      return fakeNow;
    },
  };
}

function sendKey(scene: InstanceType<typeof GameScene>, key: string): void {
  const onKey = (scene as unknown as { onKey: (e: Partial<KeyboardEvent>) => void }).onKey;
  onKey({ key, preventDefault: vi.fn() });
}

function typeWord(scene: InstanceType<typeof GameScene>, word: string): void {
  for (const ch of word) {
    sendKey(scene, ch);
  }
}

describe('PR 4 — 4-Beat WaveDirector, Zero-Softlock Win Rule & 1–3 Star Mastery', () => {
  beforeEach(() => {
    useMatchStore.getState().reset();
    useRunStore.getState().resetStars();
    useRunStore.getState().startRun();
    localStorage.removeItem(STARS_STORAGE_KEY);
    localStorage.removeItem(LEGACY_RUN_STORAGE_KEY);
  });

  it('closes the passive durationSeconds AFK auto-win loophole when waves or threats remain', () => {
    const endedEvents: Array<{ won: boolean; score: number }> = [];
    const onEnded = (p: { won: boolean; score: number }) => endedEvents.push(p);
    eventBus.on('match:ended', onEnded);

    try {
      const scene = new GameScene();
      scene.init({
        level: {
          id: 'level-1',
          name: 'Surface Shallows 1',
          durationSeconds: 10, // short 10s duration
          spawnRate: 0.4,
          fishQuota: 5,
          baseSpeed: 2, // slow enough that 0 fish hit diver in 25s
          maxActive: 2,
          words: ['sea', 'fin', 'oar', 'bay', 'ray'],
        },
      });
      const h = attachFakePhaserScene(scene, 1000);
      scene.create();
      h.advance(16);

      // Step 25 seconds (> 2.5x durationSeconds = 10s) with ZERO typing!
      for (let i = 0; i < 500; i++) {
        h.advance(50);
      }

      // Must NOT auto-win passively from elapsed time!
      expect(endedEvents).toHaveLength(0);
      expect(scene.getEnemiesForTest().length).toBeGreaterThan(0);
    } finally {
      eventBus.off('match:ended', onEnded);
    }
  });

  it('drains waves cleanly with ZERO soft-lock across ALL 4 removal paths + Hammerhead plates + Piranha Schools (exact N/N)', () => {
    const endedEvents: Array<{
      won: boolean;
      score: number;
      livesRemaining?: number;
      mastery?: { stars: number; totalScore: number; combatScore: number };
    }> = [];
    const onEnded = (p: (typeof endedEvents)[number]) => endedEvents.push(p);
    eventBus.on('match:ended', onEnded);

    try {
      const scene = new GameScene();
      scene.init({
        level: {
          id: 'level-11',
          name: 'Kelp Gauntlet',
          durationSeconds: 120,
          spawnRate: 2.0,
          fishQuota: 4, // 4 wave beats: [1, 1, 1, 1]
          baseSpeed: 60,
          maxActive: 6,
          words: ['reef', 'kelp', 'tide', 'coral', 'brine', 'harpoon', 'current'],
          wordsByLength: {
            short: ['reef', 'kelp', 'tide'],
            medium: ['coral', 'brine'],
            long: ['harpoon', 'current'],
          },
        },
      });
      const h = attachFakePhaserScene(scene, 2000);

      // Override the 4 beats deterministically to exercise:
      // Wave 1: 2-word Hammerhead (Path 1: intermediate break must NOT double-count, final plate kills)
      // Wave 2: Electric Jellyfish (Path 3: non-lethal top exit y < -40)
      // Wave 3: Piranha School (3–5 fish -> dynamic totalThreats, wiped by Path 2: Shark Zapper + 2.0s Diver Descent)
      // Wave 4: Reef Shark (Path 4: Diver collision with lives > 0 drains final threat & wins cleanly!)
      const customBeats = [
        {
          waveIndex: 1,
          kind: 'warmup' as const,
          label: 'Warm-Up Cruise',
          quota: 1,
          spawnRateMultiplier: 1.0,
          breatherAfterMs: 200,
          archetypeWeights: { hammerhead: 1 },
        },
        {
          waveIndex: 2,
          kind: 'specialty' as const,
          label: 'Specialty Mix',
          quota: 1,
          spawnRateMultiplier: 1.0,
          breatherAfterMs: 200,
          archetypeWeights: { electric_jellyfish: 1 },
        },
        {
          waveIndex: 3,
          kind: 'swarm' as const,
          label: 'Swarm Surge',
          quota: 1,
          spawnRateMultiplier: 1.0,
          breatherAfterMs: 2000,
          waitForActiveAtMost: 1,
          isDiverDescentAfter: true,
          archetypeWeights: { piranha: 1 },
        },
        {
          waveIndex: 4,
          kind: 'climax' as const,
          label: 'Depth Climax',
          quota: 1,
          spawnRateMultiplier: 1.0,
          breatherAfterMs: 0,
          archetypeWeights: { reef_shark: 1 },
        },
      ];
      (scene as unknown as { spawnSystem: InstanceType<typeof SpawnSystem> }).spawnSystem =
        new SpawnSystem({
          wordsByLength: {
            short: ['reef', 'kelp', 'tide'],
            medium: ['coral', 'brine'],
            long: ['harpoon', 'current'],
          },
          variantWeights: {
            blueShark: 0.2,
            orangeShark: 0.2,
            greenShark: 0.2,
            jelly: 0.2,
            piranha: 0.2,
          },
          baseSpawnRate: 2.0,
          fishQuota: 4,
          maxActive: 6,
          levelNumber: 11,
          waveBeats: customBeats,
        });

      scene.create();
      h.advance(16);

      // ── Wave 1: Spawn Hammerhead (2 plates) ──
      for (let i = 0; i < 20 && scene.getEnemiesForTest().length === 0; i++) {
        h.advance(50);
      }
      expect(scene.getEnemiesForTest()).toHaveLength(1);
      const hammer = scene.getEnemiesForTest()[0];
      expect(hammer.archetype).toBe('hammerhead');
      expect(hammer.wordsQueue).toHaveLength(2);

      // Break Plate 1 -> threatsCleared MUST stay 0!
      typeWord(scene, hammer.wordsQueue![0]);
      expect(scene.getWaveStatusForTest().threatsCleared).toBe(0);
      expect(useMatchStore.getState().threatsCleared).toBe(0);

      // Break Plate 2 -> Path 1 final-plate kill -> threatsCleared === 1!
      typeWord(scene, hammer.wordsQueue![1]);
      expect(scene.getWaveStatusForTest().threatsCleared).toBe(1);

      // ── Wave 2: Spawn Electric Jellyfish, verify bounded vertical reversal, & zap cleanly ──
      for (let i = 0; i < 30 && scene.getEnemiesForTest().length === 0; i++) {
        h.advance(50);
      }
      expect(scene.getEnemiesForTest()).toHaveLength(1);
      const jelly = scene.getEnemiesForTest()[0];
      expect(jelly.archetype).toBe('electric_jellyfish');
      const jellyBounds = jelly.getPlayableYBounds!();
      // Push near top boundary and step entity ticks directly so Wave 2's 200ms breather hasn't yet launched Wave 3
      jelly.visual.y = jellyBounds.minPlayableY;
      for (let step = 0; step < 30; step++) {
        jelly.tick!(0.05);
        expect(jelly.visual.y).toBeGreaterThanOrEqual(jellyBounds.minPlayableY);
        expect(jelly.visual.y).toBeLessThanOrEqual(jellyBounds.maxPlayableY);
      }
      expect(jelly.exitedTopNonLethally?.()).toBe(false);
      typeWord(scene, jelly.word);
      expect(scene.getEnemiesForTest()).toHaveLength(0);
      expect(scene.getLivesForTest()).toBe(3);
      expect(scene.getWaveStatusForTest().threatsCleared).toBe(2);

      // ── Wave 3: Spawn Piranha School (3–5 fish) -> verify dynamic totalThreats + Shark Zapper (Path 2) ──
      for (let i = 0; i < 30 && scene.getEnemiesForTest().length === 0; i++) {
        h.advance(50);
      }
      const schoolSize = scene.getEnemiesForTest().length;
      expect(schoolSize).toBeGreaterThanOrEqual(3);
      expect(schoolSize).toBeLessThanOrEqual(5);
      const expectedDynamicTotal = 4 + (schoolSize - 1);
      expect(useMatchStore.getState().totalThreats).toBe(expectedDynamicTotal);

      // Wipe school with Shark Zapper (Path 2)
      (scene as unknown as { zapperSystem: { charge: number } }).zapperSystem.charge = 100;
      sendKey(scene, ' ');
      expect(scene.getEnemiesForTest()).toHaveLength(0);
      expect(scene.getWaveStatusForTest().threatsCleared).toBe(2 + schoolSize);

      // Next tick enters 2.0s Diver Descent breather!
      h.advance(50);
      expect(scene.getWaveStatusForTest().inDiverDescent).toBe(true);
      expect(scene.getBackdropForTest()?.isDescending()).toBe(true);
      expect(scene.getLastWaveBannerForTest()).toContain('DIVER DESCENT');
      expect(useMatchStore.getState().descending).toBe(true);

      // Verify Escape pause halts BOTH breather timer and backdrop descent timer!
      const breatherBeforePause = scene.getWaveStatusForTest().breatherRemainingMs;
      const backdropDescentBeforePause =
        scene.getBackdropForTest()!.getDescentBoostRemainingSec();
      sendKey(scene, 'Escape');
      expect(scene.isPausedForTest()).toBe(true);
      h.advance(500);
      expect(scene.getWaveStatusForTest().breatherRemainingMs).toBe(breatherBeforePause);
      expect(scene.getBackdropForTest()!.getDescentBoostRemainingSec()).toBe(
        backdropDescentBeforePause,
      );
      sendKey(scene, 'Escape');
      expect(scene.isPausedForTest()).toBe(false);

      // Complete 2.0s Diver Descent breather and spawn Wave 4 Reef Shark
      for (let i = 0; i < 60 && scene.getEnemiesForTest().length === 0; i++) {
        h.advance(50);
      }
      expect(scene.getWaveStatusForTest().waveIndex).toBe(4);
      expect(scene.getEnemiesForTest()).toHaveLength(1);
      const climaxShark = scene.getEnemiesForTest()[0];

      // Path 4: Let final Reef Shark collide with diver while lives === 3 (> 1) ->
      // lives becomes 2 (> 0), threatsCleared hits exact N/N, and level wins without soft-locking!
      climaxShark.visual.x = 95;
      climaxShark.x = 95;
      h.advance(16);

      expect(endedEvents).toHaveLength(1);
      expect(endedEvents[0].won).toBe(true);
      expect(endedEvents[0].livesRemaining).toBe(2);
      expect(useMatchStore.getState().threatsCleared).toBe(expectedDynamicTotal);
      expect(useMatchStore.getState().totalThreats).toBe(expectedDynamicTotal);
      expect(endedEvents[0].score).toBe(endedEvents[0].mastery!.totalScore);
    } finally {
      eventBus.off('match:ended', onEnded);
    }
  });

  it('prioritizes high hand-alternation words for Barracuda sprints and wraps multi-plate pools safely', () => {
    // 'whale' ('w' L, 'h' R, 'a' L, 'l' R, 'e' L) -> 4/4 = 1.0 hand alternation!
    // 'crabs' ('c' L, 'r' L, 'a' L, 'b' L, 's' L) -> 0/4 = 0.0 hand alternation!
    expect(handAlternationRatio('whale')).toBe(1.0);
    expect(handAlternationRatio('crabs')).toBe(0);

    const barracudaSys = new SpawnSystem({
      wordsByLength: {
        short: [],
        medium: ['crabs', 'whale', 'dress', 'craft'],
        long: [],
      },
      variantWeights: { blueShark: 0, orangeShark: 0, greenShark: 1, jelly: 0, piranha: 0 },
      baseSpawnRate: 2.0,
      fishQuota: 10,
      maxActive: 4,
      levelNumber: 6,
      archetypeWeights: { barracuda: 1 },
    });
    barracudaSys.reset();
    const [first] = barracudaSys.tick(1000, 0);
    expect(first.archetype).toBe('barracuda');
    expect(first.word).toBe('whale');

    // Verify 3-plate Tiger Shark spawns never exhaust a tiny 3-word pool across 20 consecutive spawns
    const tigerSys = new SpawnSystem({
      wordsByLength: {
        short: ['reef'],
        medium: ['coral'],
        long: ['harpoon'],
        xlong: [],
      },
      variantWeights: { blueShark: 0, orangeShark: 1, greenShark: 0, jelly: 0, piranha: 0 },
      baseSpawnRate: 2.0,
      fishQuota: 20,
      maxActive: 10,
      levelNumber: 16,
      archetypeWeights: { tiger_shark: 1 },
    });
    tigerSys.reset();
    for (let i = 0; i < 20; i++) {
      const [tiger] = tigerSys.tick(1000, 0);
      expect(tiger.archetype).toBe('tiger_shark');
      expect(tiger.wordsQueue).toHaveLength(3);
      expect(tiger.wordsQueue.every((w) => w.length >= 4)).toBe(true);
    }
  });

  it('computes monotonic bathymetric depth across all 6 zones (0m -> 4000m) and accurate Clear-Time + Precision 1–3 Star Mastery + persistence', () => {
    expect(computeLevelDepthMeters(1, 0)).toBe(0);
    expect(computeLevelDepthMeters(5, 1)).toBe(15);
    expect(computeLevelDepthMeters(10, 1)).toBe(40);
    expect(computeLevelDepthMeters(15, 1)).toBe(80);
    expect(computeLevelDepthMeters(20, 1)).toBe(200);
    expect(computeLevelDepthMeters(25, 1)).toBe(1000);
    expect(computeLevelDepthMeters(30, 1)).toBe(4000);

    // 3★ Flawless (+600 accuracy + Time Bonus when <= 3★ par clear time)
    const m3 = calculateStageMastery({
      combatScore: 200,
      clearTimeSec: 18.0,
      accuracy: 1.0,
      charsTyped: 20,
      livesRemaining: 3,
      levelNumber: 1, // Zone 1, 3★ par <= 23s, 2★ par <= 34s
    });
    expect(m3.stars).toBe(3);
    expect(m3.accuracyBonus).toBe(600);
    expect(m3.timeBonus).toBeGreaterThanOrEqual(250);
    expect(m3.totalScore).toBe(200 + 600 + m3.timeBonus);

    // 2★ when clear time is between 3★ and 2★ par with >=95% accuracy (+250 precision bonus)
    const m2 = calculateStageMastery({
      combatScore: 200,
      clearTimeSec: 28.0,
      accuracy: 0.96,
      charsTyped: 25,
      livesRemaining: 2,
      levelNumber: 1,
    });
    expect(m2.stars).toBe(2);
    expect(m2.accuracyBonus).toBe(250);
    expect(m2.timeBonus).toBeGreaterThanOrEqual(100);

    // 1★ when accuracy is below 90% even with a fast clear time (accuracy gating!)
    const m1 = calculateStageMastery({
      combatScore: 200,
      clearTimeSec: 17.5,
      accuracy: 0.82,
      charsTyped: 25,
      livesRemaining: 3,
      levelNumber: 1,
    });
    expect(m1.stars).toBe(1);
    expect(m1.accuracyBonus).toBe(0);

    // Backward-compatible localStorage loading & upgrade-only star persistence
    localStorage.setItem(
      LEGACY_RUN_STORAGE_KEY,
      JSON.stringify({
        state: { levelStars: { '1': 2, '99': 5 }, highestUnlocked: 6, bestWpm: 64.2 },
        version: 0,
      }),
    );
    const meta = loadPersistedRunMeta();
    expect(meta.levelStars).toEqual({ 1: 2 });
    expect(meta.highestUnlocked).toBe(6);

    useRunStore.getState().setLevelIndex(1);
    useRunStore.getState().recordLevelWin(400, 18.2, 20, 20, 3);
    expect(useRunStore.getState().levelStars[1]).toBe(3);

    // Replaying with 1★ must NOT downgrade earned 3★, and startRun() preserves levelStars
    useRunStore.getState().recordLevelWin(200, 42.0, 15, 20, 1);
    expect(useRunStore.getState().levelStars[1]).toBe(3);
    useRunStore.getState().startRun();
    expect(useRunStore.getState().levelStars[1]).toBe(3);
  });

  it('does NOT inflate clearTimeSec when browser tab hides and Phaser time.now jumps ahead by +15s', () => {
    const scoreEvents: Array<{ clearTimeSec: number }> = [];
    const onScore = (p: { clearTimeSec: number }) => scoreEvents.push(p);
    eventBus.on('match:scoreChanged', onScore);

    try {
      const scene = new GameScene();
      scene.init({
        level: {
          id: 'level-1',
          name: 'Surface Shallows 1',
          durationSeconds: 60,
          spawnRate: 0.46,
          fishQuota: 5,
          baseSpeed: 54,
          maxActive: 2,
          words: ['sea', 'fin', 'oar', 'bay', 'ray'],
        },
      });
      let fakeNow = 1000;
      attachFakePhaserScene(scene, 1000);
      Object.defineProperty(scene.time, 'now', {
        get: () => fakeNow,
      });
      scene.create();

      // Advance 1.0s of active play (20 frames * 50ms)
      for (let i = 0; i < 20; i++) {
        fakeNow += 50;
        scene.update(fakeNow, 50);
      }

      // Simulate user hiding browser tab for 15.0 seconds without pressing Escape:
      // RAF freezes during hidden interval, then resumes with time.now jumping +15,016ms!
      fakeNow += 15_016;
      scene.update(fakeNow, 15_016);

      // Step 3 * 50ms more (reaching next 100ms throttled scoreChanged boundary at 1.20s)
      fakeNow += 50;
      scene.update(fakeNow, 50);
      fakeNow += 50;
      scene.update(fakeNow, 50);
      fakeNow += 50;
      scene.update(fakeNow, 50);

      const latest = scoreEvents[scoreEvents.length - 1];
      expect(latest).toBeDefined();
      // 20*50ms + clamped 50ms + 3*50ms = 1.20s emitted on 100ms boundary, NEVER ~16.2s!
      expect(latest.clearTimeSec).toBeCloseTo(1.20, 2);
      expect(latest.clearTimeSec).toBeLessThan(2.0);
    } finally {
      eventBus.off('match:scoreChanged', onScore);
    }
  });
});
