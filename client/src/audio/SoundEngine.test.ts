import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  SoundEngine,
  AMBIENCE_CURRENT_MAX_GAIN,
  AMBIENCE_BUBBLE_MAX_GAIN,
  computeTypingPitchHz,
  getBossPhaseProfile,
} from './SoundEngine';
import { eventBus } from '../game/eventBus';
import {
  AUDIO_STORAGE_KEY,
  DEFAULT_MASTER_VOLUME,
  useAudioStore,
} from '../state/audioStore';

interface RecordedParamOp {
  kind: 'set' | 'linear' | 'exp' | 'cancel';
  value: number;
  time: number;
}

class MockAudioParam {
  public value = 1;
  public ops: RecordedParamOp[] = [];

  setValueAtTime = vi.fn((v: number, t: number) => {
    this.value = v;
    this.ops.push({ kind: 'set', value: v, time: t });
    return this;
  });

  linearRampToValueAtTime = vi.fn((v: number, t: number) => {
    this.value = v;
    this.ops.push({ kind: 'linear', value: v, time: t });
    return this;
  });

  exponentialRampToValueAtTime = vi.fn((v: number, t: number) => {
    // Match real Web Audio API spec: exponential ramp <= 0 throws RangeError.
    if (v <= 0) {
      throw new RangeError(`exponentialRampToValueAtTime requires value > 0, got ${v}`);
    }
    this.value = v;
    this.ops.push({ kind: 'exp', value: v, time: t });
    return this;
  });

  cancelScheduledValues = vi.fn((t: number) => {
    this.ops.push({ kind: 'cancel', value: this.value, time: t });
    return this;
  });

  maxScheduledValue(): number {
    if (this.ops.length === 0) return this.value;
    return Math.max(...this.ops.map((o) => o.value));
  }
}

class MockGainNode {
  public gain = new MockAudioParam();
  public connectedTo: unknown[] = [];
  connect = vi.fn((dest: unknown) => {
    this.connectedTo.push(dest);
    return dest;
  });
  disconnect = vi.fn();
}

class MockOscillatorNode {
  public type: OscillatorType = 'sine';
  public frequency = new MockAudioParam();
  public detune = new MockAudioParam();
  public startedAt: number | null = null;
  public stoppedAt: number | null = null;
  public onended: (() => void) | null = null;

  connect = vi.fn((dest: unknown) => dest);
  disconnect = vi.fn();
  start = vi.fn((when = 0) => {
    this.startedAt = when;
  });
  stop = vi.fn((when = 0) => {
    this.stoppedAt = when;
    this.onended?.();
  });
}

class MockBiquadFilterNode {
  public type: BiquadFilterType = 'lowpass';
  public frequency = new MockAudioParam();
  public Q = new MockAudioParam();

  connect = vi.fn((dest: unknown) => dest);
  disconnect = vi.fn();
}

class MockBufferSourceNode {
  public buffer: unknown = null;
  public loop = false;
  public playbackRate = new MockAudioParam();
  public startedAt: number | null = null;
  public stoppedAt: number | null = null;
  public onended: (() => void) | null = null;

  connect = vi.fn((dest: unknown) => dest);
  disconnect = vi.fn();
  start = vi.fn((when = 0) => {
    this.startedAt = when;
  });
  stop = vi.fn((when = 0) => {
    this.stoppedAt = when;
    this.onended?.();
  });
}

function createMockAudioContext(initialState: AudioContextState = 'suspended') {
  const oscillators: MockOscillatorNode[] = [];
  const gains: MockGainNode[] = [];
  const filters: MockBiquadFilterNode[] = [];
  const bufferSources: MockBufferSourceNode[] = [];

  const mock = {
    state: initialState as AudioContextState,
    currentTime: 1.0,
    sampleRate: 44100,
    destination: { kind: 'destination' },
    oscillators,
    gains,
    filters,
    bufferSources,
    resume: vi.fn(async () => {
      mock.state = 'running';
    }),
    close: vi.fn(async () => {
      mock.state = 'closed';
    }),
    createGain: vi.fn(() => {
      const node = new MockGainNode();
      gains.push(node);
      return node;
    }),
    createOscillator: vi.fn(() => {
      const node = new MockOscillatorNode();
      oscillators.push(node);
      return node;
    }),
    createBiquadFilter: vi.fn(() => {
      const node = new MockBiquadFilterNode();
      filters.push(node);
      return node;
    }),
    createBuffer: vi.fn((_channels: number, length: number, sampleRate: number) => {
      const channel = new Float32Array(length);
      return {
        length,
        sampleRate,
        numberOfChannels: 1,
        duration: length / sampleRate,
        getChannelData: () => channel,
      };
    }),
    createBufferSource: vi.fn(() => {
      const node = new MockBufferSourceNode();
      bufferSources.push(node);
      return node;
    }),
  };

  return mock;
}

describe('SoundEngine — procedural Web Audio synthesis & Boss Music', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.removeItem(AUDIO_STORAGE_KEY);
    useAudioStore.setState({ muted: false, masterVolume: DEFAULT_MASTER_VOLUME });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('unlocks suspended AudioContext automatically on user pointerdown / keydown gesture', async () => {
    const mockCtx = createMockAudioContext('suspended');
    const engine = new SoundEngine({
      contextFactory: () => mockCtx as unknown as AudioContext,
      autoInstallUnlockListeners: true,
    });

    expect(engine.getDiagnostics().contextState).toBe('uninitialized');

    window.dispatchEvent(new Event('pointerdown'));
    await Promise.resolve();

    expect(mockCtx.resume).toHaveBeenCalledTimes(1);
    expect(engine.getDiagnostics().contextState).toBe('running');

    // Also resumes if browser suspends context again before a keydown
    mockCtx.state = 'suspended';
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    await Promise.resolve();
    expect(mockCtx.resume).toHaveBeenCalledTimes(2);

    engine.dispose();
  });

  it('enforces ultra-subtle underwater ambience gain ceiling and pauses/stops cleanly', () => {
    const mockCtx = createMockAudioContext('running');
    const engine = new SoundEngine({
      contextFactory: () => mockCtx as unknown as AudioContext,
      autoInstallUnlockListeners: false,
    });

    expect(AMBIENCE_CURRENT_MAX_GAIN).toBeLessThanOrEqual(0.05);
    expect(AMBIENCE_BUBBLE_MAX_GAIN).toBeLessThanOrEqual(0.04);

    engine.startAmbience();
    expect(engine.getDiagnostics().ambienceActive).toBe(true);
    expect(mockCtx.bufferSources.length).toBe(1);
    expect(mockCtx.bufferSources[0].loop).toBe(true);

    // Master buses: gains[0]=master, gains[1]=ambienceGate, gains[2]=sfxBus, gains[3]=musicGate,
    // gains[4]=lfoGain, gains[5]=bedGain
    const bedGain = mockCtx.gains[5];
    expect(bedGain.gain.maxScheduledValue()).toBeLessThanOrEqual(AMBIENCE_CURRENT_MAX_GAIN);

    // Advance timer to fire organic bubble percolations and check droplet gain ceiling
    const oscBeforeBubbles = mockCtx.oscillators.length;
    vi.advanceTimersByTime(3000);
    expect(mockCtx.oscillators.length).toBeGreaterThan(oscBeforeBubbles);

    // Pausing silences ambienceGate immediately and halts new bubble scheduling
    const countAtPause = engine.getDiagnostics().scheduledNodeCount;
    engine.setPaused(true);
    expect(engine.getDiagnostics().paused).toBe(true);
    expect(mockCtx.gains[1].gain.value).toBe(0);
    vi.advanceTimersByTime(5000);
    expect(engine.getDiagnostics().scheduledNodeCount).toBe(countAtPause);

    // Resuming restores ambienceGate and restarts bubble percolation
    engine.setPaused(false);
    expect(mockCtx.gains[1].gain.value).toBe(1);
    vi.advanceTimersByTime(3000);
    expect(engine.getDiagnostics().scheduledNodeCount).toBeGreaterThan(countAtPause);

    // Diver descent wave transition plays filtered whoosh + rising scuba bubbles
    const beforeDescent = engine.getDiagnostics().scheduledNodeCount;
    engine.playWaveDescent();
    expect(engine.getDiagnostics().scheduledNodeCount).toBeGreaterThanOrEqual(beforeDescent + 6);

    // Stopping ambience tears down looping source cleanly
    engine.stopAmbience();
    expect(engine.getDiagnostics().ambienceActive).toBe(false);
    expect(mockCtx.bufferSources[0].stoppedAt).not.toBeNull();

    engine.dispose();
  });

  it('produces strictly ascending typing match pitches across 1..12 chars plus distinct miss & backspace SFX', () => {
    const mockCtx = createMockAudioContext('running');
    const engine = new SoundEngine({
      contextFactory: () => mockCtx as unknown as AudioContext,
      autoInstallUnlockListeners: false,
    });

    const pitches: number[] = [];
    for (let len = 1; len <= 12; len++) {
      pitches.push(engine.playKeyMatch(len));
    }
    for (let i = 1; i < pitches.length; i++) {
      expect(pitches[i]).toBeGreaterThan(pitches[i - 1]);
    }
    // Stays below 750 Hz even at length 16 to prevent ear fatigue
    expect(computeTypingPitchHz(16)).toBeLessThan(800);

    const oscAfterMatches = mockCtx.oscillators.length;
    engine.playKeyMiss();
    expect(mockCtx.oscillators.length).toBe(oscAfterMatches + 2);
    // Miss buzz sits in low muted register (< 200 Hz)
    const missPrimary = mockCtx.oscillators[oscAfterMatches];
    expect(missPrimary.frequency.maxScheduledValue()).toBeLessThan(200);

    const oscBeforeBackspace = mockCtx.oscillators.length;
    engine.playBackspace();
    expect(mockCtx.oscillators.length).toBe(oscBeforeBackspace + 1);
    expect(engine.getDiagnostics().lastEvent).toBe('sfx:backspace');

    engine.dispose();
  });

  it('triggers distinct Web Audio synthesis graphs for zap, armor-break, zapper, school, jellyfish, chomp, win, champion, and gameover', () => {
    const mockCtx = createMockAudioContext('running');
    const engine = new SoundEngine({
      contextFactory: () => mockCtx as unknown as AudioContext,
      autoInstallUnlockListeners: false,
    });

    const triggers: Array<{ name: string; invoke: () => void }> = [
      { name: 'sfx:wordZap', invoke: () => engine.playWordCompleteZap() },
      { name: 'sfx:armorBreak', invoke: () => engine.playArmorBreak() },
      { name: 'sfx:zapperDischarge', invoke: () => engine.playZapperDischarge() },
      { name: 'sfx:schoolCleared', invoke: () => engine.playSchoolCleared() },
      { name: 'sfx:jellyfishZap', invoke: () => engine.playJellyfishZap() },
      { name: 'sfx:diverWounded', invoke: () => engine.playDiverWounded() },
      { name: 'sfx:diverHit', invoke: () => engine.playDiverHit() },
      { name: 'sfx:diveDeeper', invoke: () => engine.playDiveDeeper() },
      { name: 'sfx:bossIntro', invoke: () => engine.playBossIntro() },
      { name: 'sfx:levelWin', invoke: () => engine.playLevelWin() },
      { name: 'sfx:championFanfare', invoke: () => engine.playLevelWin({ champion: true }) },
      { name: 'sfx:gameOver', invoke: () => engine.playGameOver() },
      { name: 'sfx:torpedoLaunch', invoke: () => engine.playTorpedoLaunch() },
      { name: 'sfx:torpedoDeflect', invoke: () => engine.playTorpedoDeflect() },
      { name: 'sfx:bossImpact', invoke: () => engine.playBossImpact() },
    ];

    for (const item of triggers) {
      const before = engine.getDiagnostics().scheduledNodeCount;
      item.invoke();
      const diag = engine.getDiagnostics();
      expect(diag.lastEvent).toBe(item.name);
      expect(diag.scheduledNodeCount).toBeGreaterThan(before);
    }

    expect(mockCtx.createOscillator).toHaveBeenCalled();
    expect(mockCtx.createBiquadFilter).toHaveBeenCalled();
    expect(mockCtx.createGain).toHaveBeenCalled();

    engine.dispose();
  });

  it('escalates Boss Battle Music tempo & filter intensity across HP > 8, 5..8, and <= 4, and stops cleanly on Pause/Quit/Victory', () => {
    const mockCtx = createMockAudioContext('running');
    const engine = new SoundEngine({
      contextFactory: () => mockCtx as unknown as AudioContext,
      autoInstallUnlockListeners: false,
    });

    // Starting boss music replaces underwater ambience automatically
    engine.startAmbience();
    expect(engine.getDiagnostics().ambienceActive).toBe(true);

    engine.startBossMusic(12);
    expect(engine.getDiagnostics().ambienceActive).toBe(false);
    expect(engine.getDiagnostics().bossMusicActive).toBe(true);

    const p1 = getBossPhaseProfile(12);
    const p2 = getBossPhaseProfile(7);
    const p3 = getBossPhaseProfile(4);
    expect([p1.phase, p2.phase, p3.phase]).toEqual([1, 2, 3]);
    expect(p2.bpm).toBeGreaterThan(p1.bpm);
    expect(p3.bpm).toBeGreaterThan(p2.bpm);
    expect(p2.bassCutoffHz).toBeGreaterThan(p1.bassCutoffHz);
    expect(p3.bassCutoffHz).toBeGreaterThan(p2.bassCutoffHz);
    expect(p2.leadCutoffHz).toBeGreaterThan(p1.leadCutoffHz);
    expect(p3.leadCutoffHz).toBeGreaterThan(p2.leadCutoffHz);

    // Step sequencer schedules nodes in Phase 1 (HP 12)
    vi.advanceTimersByTime(500);
    const phase1Count = engine.getDiagnostics().scheduledNodeCount;
    expect(phase1Count).toBeGreaterThan(2);
    expect(engine.getDiagnostics().bossPhase).toBe(1);

    // Drop HP into Phase 2 (HP 6 -> 50%)
    engine.setBossHpPct(50);
    expect(engine.getDiagnostics().bossPhase).toBe(2);
    expect(engine.getDiagnostics().bossBpm).toBe(p2.bpm);
    vi.advanceTimersByTime(500);
    const phase2Count = engine.getDiagnostics().scheduledNodeCount;
    expect(phase2Count).toBeGreaterThan(phase1Count);

    // Drop HP into Phase 3 (HP 3 -> 25%)
    engine.setBossHp(3);
    expect(engine.getDiagnostics().bossPhase).toBe(3);
    expect(engine.getDiagnostics().bossBpm).toBe(p3.bpm);
    vi.advanceTimersByTime(500);
    const phase3Count = engine.getDiagnostics().scheduledNodeCount;
    expect(phase3Count).toBeGreaterThan(phase2Count);

    // Pause halts step scheduling immediately
    engine.setPaused(true);
    const pausedCount = engine.getDiagnostics().scheduledNodeCount;
    vi.advanceTimersByTime(1000);
    expect(engine.getDiagnostics().scheduledNodeCount).toBe(pausedCount);
    engine.setPaused(false);

    // Quit / Menu / Victory stops Boss Music cleanly with zero trailing steps
    engine.stopAllLoops();
    expect(engine.getDiagnostics().bossMusicActive).toBe(false);
    const stoppedCount = engine.getDiagnostics().scheduledNodeCount;
    vi.advanceTimersByTime(2000);
    expect(engine.getDiagnostics().scheduledNodeCount).toBe(stoppedCount);

    engine.dispose();
  });

  it('persists muted state and silences masterGain instantaneously when muted', () => {
    const mockCtx = createMockAudioContext('running');
    const engine = new SoundEngine({
      contextFactory: () => mockCtx as unknown as AudioContext,
      autoInstallUnlockListeners: false,
    });

    engine.startAmbience();
    const masterGain = mockCtx.gains[0];
    expect(masterGain.gain.value).toBeCloseTo(DEFAULT_MASTER_VOLUME, 4);

    // Toggle mute -> immediate 0 gain + persisted in localStorage
    engine.toggleMute();
    expect(engine.isMuted()).toBe(true);
    expect(masterGain.gain.value).toBe(0);
    expect(JSON.parse(window.localStorage.getItem(AUDIO_STORAGE_KEY) ?? '{}').muted).toBe(true);

    // Muted one-shot SFX do not allocate extra oscillators
    const countWhileMuted = engine.getDiagnostics().scheduledNodeCount;
    engine.playKeyMatch(3);
    engine.playWordCompleteZap();
    expect(engine.getDiagnostics().scheduledNodeCount).toBe(countWhileMuted);

    // Unmute -> restores masterGain immediately
    engine.toggleMute();
    expect(engine.isMuted()).toBe(false);
    expect(masterGain.gain.value).toBeCloseTo(DEFAULT_MASTER_VOLUME, 4);

    engine.dispose();
  });

  it('falls back safely as a no-op when AudioContext is undefined (jsdom)', () => {
    const engine = new SoundEngine({
      contextFactory: () => null,
      autoInstallUnlockListeners: false,
    });

    expect(engine.unlock()).toBe(false);
    expect(() => {
      engine.startAmbience();
      engine.playKeyMatch(1);
      engine.playKeyMiss();
      engine.playBackspace();
      engine.playWordCompleteZap();
      engine.playArmorBreak();
      engine.playZapperDischarge();
      engine.playSchoolCleared();
      engine.playJellyfishZap();
      engine.playDiverHit();
      engine.playWaveDescent();
      engine.playLevelWin({ champion: true });
      engine.playGameOver();
      engine.startBossMusic(12);
      engine.setBossHp(4);
      engine.playTorpedoLaunch();
      engine.playTorpedoDeflect();
      engine.playBossImpact();
      engine.setPaused(true);
      engine.stopAllLoops();
    }).not.toThrow();

    expect(engine.getDiagnostics().available).toBe(false);
    expect(engine.getDiagnostics().contextState).toBe('unavailable');
    engine.dispose();
  });

  it('routes eventBus audio:sfx (diver_wounded, dive_deeper, boss_intro, key_match) and keeps diver_wounded subtle', () => {
    const mockCtx = createMockAudioContext('running');
    const engine = new SoundEngine({
      contextFactory: () => mockCtx as unknown as AudioContext,
      autoInstallUnlockListeners: false,
    });
    engine.bindEventBus(eventBus);
    engine.unlock();

    const gainsBeforeWounded = mockCtx.gains.length;
    eventBus.emit('audio:sfx', { sfx: 'diver_wounded' });
    expect(engine.getDiagnostics().lastEvent).toBe('sfx:diverWounded');
    const woundedGains = mockCtx.gains.slice(gainsBeforeWounded);
    expect(woundedGains.length).toBeGreaterThan(0);
    // Non-scary, subtle wounded cue: every individual envelope gain <= 0.12
    for (const g of woundedGains) {
      expect(g.gain.maxScheduledValue()).toBeLessThanOrEqual(0.12);
    }

    eventBus.emit('audio:sfx', { sfx: 'dive_deeper' });
    expect(engine.getDiagnostics().lastEvent).toBe('sfx:diveDeeper');

    eventBus.emit('audio:sfx', { sfx: 'boss_intro' });
    expect(engine.getDiagnostics().lastEvent).toBe('sfx:bossIntro');

    eventBus.emit('audio:sfx', { sfx: 'key_match', typedLength: 4 });
    expect(engine.getDiagnostics().lastEvent).toBe('sfx:keyMatch:4');

    engine.startBossMusic(12);
    eventBus.emit('boss:hpChanged', { hpPct: 25 });
    expect(engine.getDiagnostics().bossPhase).toBe(3);

    eventBus.emit('match:paused', { paused: true });
    expect(engine.getDiagnostics().paused).toBe(true);
    eventBus.emit('match:paused', { paused: false });
    expect(engine.getDiagnostics().paused).toBe(false);

    engine.dispose();
  });

  it('updates masterGain.gain.value synchronously on Mute and Unmute before the next Web Audio render quantum', () => {
    const mockCtx = createMockAudioContext('running');
    const engine = new SoundEngine({
      contextFactory: () => mockCtx as unknown as AudioContext,
      autoInstallUnlockListeners: false,
    });
    engine.unlock();

    // Simulate Chromium Web Audio where setValueAtTime schedules on the audio thread
    // without mutating main-thread GainNode.gain.value until the next 128-sample quantum.
    const masterParam = mockCtx.gains[0].gain;
    masterParam.setValueAtTime = vi.fn((v: number, t: number) => {
      masterParam.ops.push({ kind: 'set', value: v, time: t });
      return masterParam;
    });

    engine.setMuted(true);
    expect(engine.getDiagnostics().masterGainValue).toBe(0);

    engine.setMuted(false);
    expect(engine.getDiagnostics().masterGainValue).toBeCloseTo(DEFAULT_MASTER_VOLUME, 4);

    engine.dispose();
  });
});
