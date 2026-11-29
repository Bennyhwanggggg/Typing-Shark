import { useAudioStore } from '../state/audioStore';
import { eventBus, type AudioSfxName } from '../game/eventBus';

/**
 * Ceiling for the continuous underwater current bed gain.
 * Kept intentionally ultra-low (<= 0.04) so background ambience feels warm and
 * immersive without ever masking typing pings or causing ear fatigue.
 */
export const AMBIENCE_CURRENT_MAX_GAIN = 0.032;
export const AMBIENCE_BUBBLE_MAX_GAIN = 0.028;

export type BossMusicPhase = 1 | 2 | 3;

export interface BossPhaseProfile {
  phase: BossMusicPhase;
  bpm: number;
  stepMs: number;
  bassCutoffHz: number;
  leadCutoffHz: number;
}

export interface AudioDiagnostics {
  available: boolean;
  contextState: 'uninitialized' | AudioContextState | 'unavailable';
  muted: boolean;
  masterVolume: number;
  masterGainValue: number;
  paused: boolean;
  ambienceActive: boolean;
  bossMusicActive: boolean;
  bossHp: number;
  bossPhase: BossMusicPhase;
  bossBpm: number;
  bossBassCutoffHz: number;
  bossLeadCutoffHz: number;
  scheduledNodeCount: number;
  lastEvent: string | null;
  recentEvents: string[];
}

export type AudioContextFactory = () => AudioContext | null;

const BOSS_MAX_HP = 12;

export function getBossPhaseProfile(hp: number): BossPhaseProfile {
  if (hp > 8) {
    return {
      phase: 1,
      bpm: 128,
      stepMs: (60_000 / 128) / 4,
      bassCutoffHz: 420,
      leadCutoffHz: 1350,
    };
  }
  if (hp >= 5) {
    return {
      phase: 2,
      bpm: 140,
      stepMs: (60_000 / 140) / 4,
      bassCutoffHz: 580,
      leadCutoffHz: 1850,
    };
  }
  return {
    phase: 3,
    bpm: 154,
    stepMs: (60_000 / 154) / 4,
    bassCutoffHz: 780,
    leadCutoffHz: 2500,
  };
}

/**
 * Compute ascending sonar-mechanical keystroke pitch (Hz) for 1-based `typedLength`.
 * Rises smoothly along an 18-step-per-octave curve from 440 Hz and caps gently
 * so long 12-letter abyssal words feel rewarding without piercing high frequencies.
 */
export function computeTypingPitchHz(typedLength: number): number {
  const clampedStep = Math.max(0, Math.min(15, Math.floor(typedLength) - 1));
  return Number((440 * Math.pow(2, clampedStep / 18)).toFixed(2));
}

function defaultAudioContextFactory(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (typeof Ctor !== 'function') return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

function safeExpValue(v: number): number {
  return Math.max(0.0001, v);
}

// Minor-key frequencies (Hz) around D minor for the Megalodon encounter
const D2 = 73.42;
const F2 = 87.31;
const G2 = 98.0;
const AB2 = 103.83;
const A2 = 110.0;
const BB2 = 116.54;
const C3 = 130.81;

const D4 = 293.66;
const E4 = 329.63;
const F4 = 349.23;
const G4 = 392.0;
const AB4 = 415.3;
const A4 = 440.0;
const BB4 = 466.16;
const C5 = 523.25;
const D5 = 587.33;

const BOSS_BASS_PATTERNS: Record<BossMusicPhase, readonly number[]> = {
  1: [D2, D2, 0, D2, F2, 0, G2, 0, D2, D2, 0, A2, BB2, A2, G2, F2],
  2: [D2, D2, D2, 0, F2, F2, G2, A2, D2, D2, C3, A2, BB2, A2, G2, F2],
  3: [D2, D2, F2, D2, AB2, G2, F2, D2, BB2, A2, AB2, F2, G2, F2, C3, A2],
};

const BOSS_LEAD_PATTERNS: Record<BossMusicPhase, readonly number[]> = {
  1: [D4, 0, F4, 0, A4, 0, G4, 0, BB4, 0, A4, 0, F4, 0, E4, 0],
  2: [D4, F4, A4, F4, BB4, A4, G4, F4, D5, A4, BB4, A4, G4, F4, E4, A4],
  3: [D5, A4, F4, AB4, A4, BB4, C5, D5, BB4, A4, AB4, F4, E4, F4, A4, C5],
};

export class SoundEngine {
  private readonly contextFactory: AudioContextFactory;
  private ctx: AudioContext | null = null;
  private contextUnavailable = false;

  private masterGain: GainNode | null = null;
  private ambienceGate: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicGate: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Underwater ambience state
  private ambienceActive = false;
  private currentSource: AudioBufferSourceNode | null = null;
  private currentGain: GainNode | null = null;
  private currentLfo: OscillatorNode | null = null;
  private bubbleTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
  private bubbleRngState = 0x51f15e;

  // Boss music sequencer state
  private bossMusicActive = false;
  private bossHp = BOSS_MAX_HP;
  private bossStepIndex = 0;
  private bossTimer: ReturnType<typeof globalThis.setTimeout> | null = null;

  private paused = false;
  private muted: boolean;
  private masterVolume: number;
  private unsubscribeStore: (() => void) | null = null;
  private unbindBus: (() => void) | null = null;
  private unlockListenersInstalled = false;
  private onUserGestureBound: (() => void) | null = null;

  // Diagnostics / verification counters
  private scheduledNodeCount = 0;
  private lastEvent: string | null = null;
  private recentEvents: string[] = [];

  constructor(options?: {
    contextFactory?: AudioContextFactory;
    autoInstallUnlockListeners?: boolean;
    bindDefaultEventBus?: boolean;
  }) {
    this.contextFactory = options?.contextFactory ?? defaultAudioContextFactory;
    const initial = useAudioStore.getState();
    this.muted = initial.muted;
    this.masterVolume = initial.masterVolume;

    this.unsubscribeStore = useAudioStore.subscribe((state) => {
      const prevMuted = this.muted;
      this.muted = state.muted;
      this.masterVolume = state.masterVolume;
      this.applyMasterGainImmediate();

      // If unmuted while a background loop is logically active & unpaused, ensure
      // its audio graph exists and its timer is running.
      if (prevMuted && !this.muted && !this.paused) {
        if (this.ambienceActive) {
          this.ensureAmbienceGraph();
          this.scheduleNextBubble();
        } else if (this.bossMusicActive) {
          this.ensureContext();
          this.scheduleNextBossStep(0);
        }
      }
    });

    if (options?.autoInstallUnlockListeners !== false) {
      this.installUnlockListeners();
    }
    if (options?.bindDefaultEventBus) {
      this.bindEventBus(eventBus);
    }
  }

  public bindEventBus(bus: typeof eventBus): void {
    this.unbindBus?.();
    const onSfx = (payload: { sfx: AudioSfxName; typedLength?: number }) => {
      this.handleSfxEvent(payload.sfx, payload.typedLength);
    };
    const onPaused = (payload: { paused: boolean }) => {
      this.setPaused(payload.paused);
    };
    const onBossHp = (payload: { hpPct: number }) => {
      this.setBossHpPct(payload.hpPct);
    };

    bus.on('audio:sfx', onSfx);
    bus.on('match:paused', onPaused);
    bus.on('boss:hpChanged', onBossHp);

    this.unbindBus = () => {
      bus.off('audio:sfx', onSfx);
      bus.off('match:paused', onPaused);
      bus.off('boss:hpChanged', onBossHp);
    };
  }

  public handleSfxEvent(sfx: AudioSfxName, typedLength?: number): void {
    switch (sfx) {
      case 'key_match':
        this.playKeyMatch(typedLength ?? 1);
        break;
      case 'key_miss':
        this.playKeyMiss();
        break;
      case 'backspace':
        this.playBackspace();
        break;
      case 'word_zap':
        this.playWordCompleteZap();
        break;
      case 'armor_break':
        this.playArmorBreak();
        break;
      case 'zapper_discharge':
        this.playZapperDischarge();
        break;
      case 'school_cleared':
        this.playSchoolCleared();
        break;
      case 'jellyfish_zap':
        this.playJellyfishZap();
        break;
      case 'clam_open':
        this.playClamOpen();
        break;
      case 'pearl_found':
        this.playPearlFound();
        break;
      case 'diver_wounded':
        this.playDiverWounded();
        break;
      case 'diver_hit':
        this.playDiverHit();
        break;
      case 'dive_deeper':
        this.playDiveDeeper();
        break;
      case 'wave_descent':
        this.playWaveDescent();
        break;
      case 'boss_intro':
        this.playBossIntro();
        break;
      case 'torpedo_launch':
        this.playTorpedoLaunch();
        break;
      case 'torpedo_deflect':
        this.playTorpedoDeflect();
        break;
      case 'boss_impact':
        this.playBossImpact();
        break;
      case 'level_win':
        this.playLevelWin();
        break;
      case 'champion':
        this.playLevelWin({ champion: true });
        break;
      case 'game_over':
        this.playGameOver();
        break;
    }
  }

  // ── Lifecycle & Browser Gesture Unlock ──────────────────────────────────────

  public installUnlockListeners(): void {
    if (this.unlockListenersInstalled || typeof window === 'undefined') return;
    this.unlockListenersInstalled = true;
    this.onUserGestureBound = () => {
      this.unlock();
    };
    window.addEventListener('pointerdown', this.onUserGestureBound, { passive: true, capture: true });
    window.addEventListener('keydown', this.onUserGestureBound, { passive: true, capture: true });
  }

  public removeUnlockListeners(): void {
    if (!this.unlockListenersInstalled || typeof window === 'undefined' || !this.onUserGestureBound) {
      return;
    }
    window.removeEventListener('pointerdown', this.onUserGestureBound, true);
    window.removeEventListener('keydown', this.onUserGestureBound, true);
    this.unlockListenersInstalled = false;
    this.onUserGestureBound = null;
  }

  /**
   * Initialize and/or resume the underlying Web Audio context on user gesture.
   * Safe no-op when `AudioContext` is absent (e.g. `jsdom`).
   */
  public unlock(): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      void Promise.resolve(ctx.resume()).catch(() => {
        // Ignore browser autoplay rejections prior to valid gesture.
      });
    }
    return true;
  }

  private ensureContext(): AudioContext | null {
    if (this.contextUnavailable) return null;
    if (this.ctx && this.ctx.state !== 'closed') {
      if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        void Promise.resolve(this.ctx.resume()).catch(() => {});
      }
      return this.ctx;
    }

    const created = this.contextFactory();
    if (!created) {
      this.contextUnavailable = true;
      return null;
    }

    this.ctx = created;
    this.masterGain = created.createGain();
    this.ambienceGate = created.createGain();
    this.sfxBus = created.createGain();
    this.musicGate = created.createGain();

    const now = created.currentTime;
    const effectiveMaster = this.muted ? 0 : this.masterVolume;
    this.masterGain.gain.value = effectiveMaster;
    this.masterGain.gain.setValueAtTime(effectiveMaster, now);
    this.ambienceGate.gain.setValueAtTime(this.paused ? 0 : 1, now);
    this.sfxBus.gain.setValueAtTime(0.85, now);
    this.musicGate.gain.setValueAtTime(this.paused ? 0 : 0.55, now);

    this.ambienceGate.connect(this.masterGain);
    this.sfxBus.connect(this.masterGain);
    this.musicGate.connect(this.masterGain);
    this.masterGain.connect(created.destination);

    this.noiseBuffer = this.buildDeterministicNoiseBuffer(created);

    if (created.state === 'suspended' && typeof created.resume === 'function') {
      void Promise.resolve(created.resume()).catch(() => {});
    }
    return created;
  }

  private buildDeterministicNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.floor(sampleRate * 1.5);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // Seeded Pink-warmed noise (Paul Kellet 3-pole approximation) for smooth water texture
    let seed = 0x9e3779b9;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const white = (seed / 0xffffffff) * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.22));
    }
    return buffer;
  }

  private nextRand(): number {
    this.bubbleRngState = (this.bubbleRngState * 1664525 + 1013904223) >>> 0;
    return this.bubbleRngState / 0xffffffff;
  }

  private recordEvent(name: string): void {
    this.lastEvent = name;
    this.recentEvents.push(name);
    if (this.recentEvents.length > 24) {
      this.recentEvents.shift();
    }
  }

  private applyMasterGainImmediate(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.muted ? 0 : this.masterVolume;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.value = target;
    this.masterGain.gain.setValueAtTime(target, now);
  }

  public setMuted(muted: boolean): void {
    useAudioStore.getState().setMuted(muted);
  }

  public toggleMute(): void {
    useAudioStore.getState().toggleMute();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  // ── Pause & Loop Control ────────────────────────────────────────────────────

  public setPaused(paused: boolean): void {
    const nextPaused = Boolean(paused);
    if (this.paused === nextPaused) return;
    this.paused = nextPaused;
    this.recordEvent(nextPaused ? 'paused' : 'resumed');

    if (this.ctx && this.ambienceGate && this.musicGate) {
      const now = this.ctx.currentTime;
      this.ambienceGate.gain.cancelScheduledValues(now);
      this.musicGate.gain.cancelScheduledValues(now);
      this.ambienceGate.gain.setValueAtTime(nextPaused ? 0 : 1, now);
      this.musicGate.gain.setValueAtTime(nextPaused ? 0 : 0.55, now);
    }

    if (nextPaused) {
      this.clearBubbleTimer();
      this.clearBossTimer();
    } else {
      if (this.ambienceActive && !this.muted) {
        this.ensureAmbienceGraph();
        this.scheduleNextBubble();
      }
      if (this.bossMusicActive && !this.muted) {
        this.scheduleNextBossStep(0);
      }
    }
  }

  public stopAllLoops(): void {
    this.stopAmbience();
    this.stopBossMusic();
    this.paused = false;
    if (this.ctx && this.ambienceGate && this.musicGate) {
      const now = this.ctx.currentTime;
      this.ambienceGate.gain.cancelScheduledValues(now);
      this.ambienceGate.gain.setValueAtTime(1, now);
      this.musicGate.gain.cancelScheduledValues(now);
      this.musicGate.gain.setValueAtTime(0.55, now);
    }
  }

  // ── 1. Subtle Underwater Background Bubble & Current Ambience ───────────────

  public startAmbience(): void {
    this.stopBossMusic();
    this.paused = false;
    this.ambienceActive = true;
    this.recordEvent('ambience:start');

    if (this.ctx && this.ambienceGate) {
      const now = this.ctx.currentTime;
      this.ambienceGate.gain.cancelScheduledValues(now);
      this.ambienceGate.gain.setValueAtTime(1, now);
    }

    if (!this.muted) {
      this.ensureAmbienceGraph();
      this.scheduleNextBubble();
    }
  }

  private ensureAmbienceGraph(): void {
    if (this.currentSource) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.ambienceGate || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(175, now);
    lowpass.Q.setValueAtTime(0.85, now);

    // Gentle oceanic swell modulation on filter cutoff when AudioParam connect is supported
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.14, now);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(32, now);
    lfo.connect(lfoGain);
    try {
      lfoGain.connect(lowpass.frequency);
    } catch {
      // Fallback for minimal mock AudioParams that only accept AudioNode targets
    }

    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.0001, now);
    bedGain.gain.linearRampToValueAtTime(AMBIENCE_CURRENT_MAX_GAIN, now + 0.35);

    src.connect(lowpass);
    lowpass.connect(bedGain);
    bedGain.connect(this.ambienceGate);

    src.start(now);
    lfo.start(now);
    this.scheduledNodeCount += 2;

    this.currentSource = src;
    this.currentGain = bedGain;
    this.currentLfo = lfo;
  }

  private clearBubbleTimer(): void {
    if (this.bubbleTimer !== null) {
      globalThis.clearTimeout(this.bubbleTimer);
      this.bubbleTimer = null;
    }
  }

  private scheduleNextBubble(): void {
    this.clearBubbleTimer();
    if (!this.ambienceActive || this.paused || this.muted) return;
    const delayMs = Math.round(1350 + this.nextRand() * 1450);
    this.bubbleTimer = globalThis.setTimeout(() => {
      this.bubbleTimer = null;
      if (!this.ambienceActive || this.paused || this.muted) return;
      this.triggerAmbientBubbleCluster();
      this.scheduleNextBubble();
    }, delayMs);
  }

  public triggerAmbientBubbleCluster(): void {
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.ambienceGate) return;

    const now = ctx.currentTime;
    const count = 1 + Math.floor(this.nextRand() * 2.4); // 1 to 3 soft droplets
    for (let i = 0; i < count; i++) {
      const offset = i * (0.07 + this.nextRand() * 0.06);
      const startFreq = 320 + this.nextRand() * 280;
      const endFreq = startFreq * (1.55 + this.nextRand() * 0.3);
      const dur = 0.055 + this.nextRand() * 0.035;
      const peak = Math.min(AMBIENCE_BUBBLE_MAX_GAIN, 0.014 + this.nextRand() * 0.012);
      this.spawnBubbleDroplet(ctx, this.ambienceGate, now + offset, startFreq, endFreq, dur, peak);
    }
    this.recordEvent('ambience:bubble');
  }

  private spawnBubbleDroplet(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    startFreq: number,
    endFreq: number,
    durationSec: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(safeExpValue(startFreq), startTime);
    osc.frequency.exponentialRampToValueAtTime(safeExpValue(endFreq), startTime + durationSec);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + durationSec * 0.22);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.01);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    this.scheduledNodeCount += 1;
  }

  /**
   * Livelier scuba-bubble stream + warm water current whoosh played during the
   * 2.0 s Diver Descent wave transitions.
   */
  public playWaveDescent(): void {
    this.recordEvent('sfx:waveDescent');
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    // Soft filtered water-column whoosh
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.4, now);
    filter.frequency.setValueAtTime(170, now);
    filter.frequency.exponentialRampToValueAtTime(480, now + 0.65);
    filter.frequency.exponentialRampToValueAtTime(190, now + 1.45);

    const whooshGain = ctx.createGain();
    whooshGain.gain.setValueAtTime(0.0001, now);
    whooshGain.gain.linearRampToValueAtTime(0.065, now + 0.35);
    whooshGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

    src.connect(filter);
    filter.connect(whooshGain);
    whooshGain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 1.48);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      whooshGain.disconnect();
    };
    this.scheduledNodeCount += 1;

    // Staggered rising scuba bubbles across the descent
    const baseFreqs = [300, 370, 430, 350, 480, 540];
    for (let i = 0; i < baseFreqs.length; i++) {
      const t = now + 0.08 + i * 0.18;
      const f0 = baseFreqs[i];
      this.spawnBubbleDroplet(ctx, this.sfxBus, t, f0, f0 * 1.75, 0.075, 0.036);
    }
  }

  public stopAmbience(): void {
    this.ambienceActive = false;
    this.clearBubbleTimer();
    const src = this.currentSource;
    const lfo = this.currentLfo;
    const gain = this.currentGain;
    this.currentSource = null;
    this.currentLfo = null;
    this.currentGain = null;

    if (this.ctx && gain) {
      const now = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(0, now);
    }
    try {
      src?.stop();
      src?.disconnect();
    } catch {
      // Already stopped
    }
    try {
      lfo?.stop();
      lfo?.disconnect();
    } catch {
      // Already stopped
    }
    gain?.disconnect();
  }

  // ── 2. Tactile Typing & Miss SFX ────────────────────────────────────────────

  /**
   * Crisp sonar-mechanical key click/ping with gentle ascending pitch progression
   * as `typedLength` advances (`1..N`) through a word.
   */
  public playKeyMatch(typedLength: number = 1): number {
    const pitchHz = computeTypingPitchHz(typedLength);
    this.recordEvent(`sfx:keyMatch:${typedLength}`);
    if (this.muted || this.paused) return pitchHz;

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return pitchHz;

    const now = ctx.currentTime;

    // Primary warm sonar-marimba ping
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(safeExpValue(pitchHz * 0.96), now);
    osc.frequency.exponentialRampToValueAtTime(safeExpValue(pitchHz), now + 0.008);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.105, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);

    // Subtle mechanical key-cap overtone through a warm low-pass filter
    const clickOsc = ctx.createOscillator();
    const clickFilter = ctx.createBiquadFilter();
    const clickGain = ctx.createGain();
    clickOsc.type = 'sine';
    clickOsc.frequency.setValueAtTime(safeExpValue(pitchHz * 2), now);
    clickFilter.type = 'lowpass';
    clickFilter.frequency.setValueAtTime(1900, now);

    clickGain.gain.setValueAtTime(0.0001, now);
    clickGain.gain.linearRampToValueAtTime(0.03, now + 0.002);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    clickOsc.connect(clickFilter);
    clickFilter.connect(clickGain);
    clickGain.connect(this.sfxBus);

    osc.start(now);
    osc.stop(now + 0.056);
    clickOsc.start(now);
    clickOsc.stop(now + 0.02);

    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    clickOsc.onended = () => {
      clickOsc.disconnect();
      clickFilter.disconnect();
      clickGain.disconnect();
    };
    this.scheduledNodeCount += 2;
    return pitchHz;
  }

  /**
   * Short, muted low buzz/thud so wrong keystrokes register immediately by ear.
   */
  public playKeyMiss(): void {
    this.recordEvent('sfx:keyMiss');
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const subOsc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(138, now);
    osc.frequency.exponentialRampToValueAtTime(86, now + 0.09);

    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(98, now);
    subOsc.frequency.exponentialRampToValueAtTime(64, now + 0.09);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, now);
    filter.Q.setValueAtTime(1.2, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.135, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

    osc.connect(filter);
    subOsc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);

    osc.start(now);
    osc.stop(now + 0.1);
    subOsc.start(now);
    subOsc.stop(now + 0.1);
    osc.onended = () => {
      osc.disconnect();
      subOsc.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    this.scheduledNodeCount += 2;
  }

  /**
   * Soft subtle water-tap tick on `Backspace` or `Tab` prefix clear.
   */
  public playBackspace(): void {
    this.recordEvent('sfx:backspace');
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(330, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.032);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.034);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.038);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    this.scheduledNodeCount += 1;
  }

  // ── 3. Zap, Armor-Break & Combat SFX ────────────────────────────────────────

  /**
   * Word complete / harpoon zap kill:
   * electric harpoon zip + crisp underwater zap crackle + bubble pop.
   */
  public playWordCompleteZap(): void {
    this.recordEvent('sfx:wordZap');
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    // 1. Electric harpoon zip
    const zipOsc = ctx.createOscillator();
    const zipFilter = ctx.createBiquadFilter();
    const zipGain = ctx.createGain();
    zipOsc.type = 'sawtooth';
    zipOsc.frequency.setValueAtTime(310, now);
    zipOsc.frequency.exponentialRampToValueAtTime(1180, now + 0.055);
    zipOsc.frequency.exponentialRampToValueAtTime(640, now + 0.11);

    zipFilter.type = 'bandpass';
    zipFilter.frequency.setValueAtTime(1250, now);
    zipFilter.Q.setValueAtTime(1.6, now);

    zipGain.gain.setValueAtTime(0.0001, now);
    zipGain.gain.linearRampToValueAtTime(0.145, now + 0.008);
    zipGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.115);

    zipOsc.connect(zipFilter);
    zipFilter.connect(zipGain);
    zipGain.connect(this.sfxBus);
    zipOsc.start(now);
    zipOsc.stop(now + 0.12);
    zipOsc.onended = () => {
      zipOsc.disconnect();
      zipFilter.disconnect();
      zipGain.disconnect();
    };
    this.scheduledNodeCount += 1;

    // 2. Underwater zap crackle (band-passed noise burst)
    this.spawnNoiseBurst(ctx, this.sfxBus, now, 0.075, 'bandpass', 1850, 2.2, 0.09);

    // 3. Satisfying aquatic bubble pop
    this.spawnBubbleDroplet(ctx, this.sfxBus, now + 0.042, 460, 960, 0.058, 0.095);
  }

  /**
   * Multi-word armor plate break (Hammerhead / Tiger Shark):
   * metallic/electric shield-crack spark distinct from final harpoon kill.
   */
  public playArmorBreak(): void {
    this.recordEvent('sfx:armorBreak');
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    const clangA = ctx.createOscillator();
    const clangB = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    clangA.type = 'square';
    clangA.frequency.setValueAtTime(640, now);
    clangA.frequency.exponentialRampToValueAtTime(415, now + 0.095);

    clangB.type = 'triangle';
    clangB.frequency.setValueAtTime(965, now);
    clangB.frequency.exponentialRampToValueAtTime(620, now + 0.095);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450, now);
    filter.Q.setValueAtTime(3.2, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);

    clangA.connect(filter);
    clangB.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);

    clangA.start(now);
    clangA.stop(now + 0.105);
    clangB.start(now);
    clangB.stop(now + 0.105);
    clangA.onended = () => {
      clangA.disconnect();
      clangB.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    this.scheduledNodeCount += 2;

    this.spawnNoiseBurst(ctx, this.sfxBus, now, 0.055, 'highpass', 2100, 1.5, 0.08);
  }

  /**
   * Full-screen Shark Zapper (`Space` at 100%):
   * high-voltage capacitor discharge + thunderous underwater shockwave.
   */
  public playZapperDischarge(): void {
    this.recordEvent('sfx:zapperDischarge');
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    // 1. High-voltage capacitor discharge sweep
    const arcOsc = ctx.createOscillator();
    const arcFilter = ctx.createBiquadFilter();
    const arcGain = ctx.createGain();
    arcOsc.type = 'sawtooth';
    arcOsc.frequency.setValueAtTime(1480, now);
    arcOsc.frequency.exponentialRampToValueAtTime(165, now + 0.3);

    arcFilter.type = 'lowpass';
    arcFilter.frequency.setValueAtTime(2800, now);
    arcFilter.frequency.exponentialRampToValueAtTime(420, now + 0.32);

    arcGain.gain.setValueAtTime(0.0001, now);
    arcGain.gain.linearRampToValueAtTime(0.18, now + 0.012);
    arcGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.33);

    arcOsc.connect(arcFilter);
    arcFilter.connect(arcGain);
    arcGain.connect(this.sfxBus);
    arcOsc.start(now);
    arcOsc.stop(now + 0.34);

    // 2. Thunderous deep-water sub shockwave
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(98, now);
    subOsc.frequency.exponentialRampToValueAtTime(34, now + 0.48);

    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.24, now + 0.018);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);

    subOsc.connect(subGain);
    subGain.connect(this.sfxBus);
    subOsc.start(now);
    subOsc.stop(now + 0.52);

    // 3. Electric shimmer triad flash
    const shimmerOsc = ctx.createOscillator();
    const shimmerGain = ctx.createGain();
    shimmerOsc.type = 'triangle';
    shimmerOsc.frequency.setValueAtTime(880, now);
    shimmerOsc.frequency.exponentialRampToValueAtTime(1320, now + 0.14);
    shimmerGain.gain.setValueAtTime(0.0001, now);
    shimmerGain.gain.linearRampToValueAtTime(0.085, now + 0.01);
    shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    shimmerOsc.connect(shimmerGain);
    shimmerGain.connect(this.sfxBus);
    shimmerOsc.start(now);
    shimmerOsc.stop(now + 0.18);

    arcOsc.onended = () => {
      arcOsc.disconnect();
      arcFilter.disconnect();
      arcGain.disconnect();
    };
    subOsc.onended = () => {
      subOsc.disconnect();
      subGain.disconnect();
    };
    shimmerOsc.onended = () => {
      shimmerOsc.disconnect();
      shimmerGain.disconnect();
    };
    this.scheduledNodeCount += 3;

    // 4. Shockwave crackle wash
    this.spawnNoiseBurst(ctx, this.sfxBus, now, 0.35, 'bandpass', 1100, 1.1, 0.14);
  }

  /**
   * Piranha `"SCHOOL CLEARED! +25"`: bright ascending 3-note aquatic chime.
   */
  public playSchoolCleared(): void {
    this.recordEvent('sfx:schoolCleared');
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 -> E5 -> G5
    notes.forEach((freq, idx) => {
      this.spawnChimeNote(ctx, this.sfxBus!, now + idx * 0.068, freq, 0.19, 0.12);
    });
  }

  /**
   * Electric Jellyfish zap: sparkling electric charge-up chime.
   */
  public playJellyfishZap(): void {
    this.recordEvent('sfx:jellyfishZap');
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    const notes = [587.33, 783.99, 1046.5, 1318.51]; // D5 -> G5 -> C6 -> E6
    notes.forEach((freq, idx) => {
      this.spawnChimeNote(ctx, this.sfxBus!, now + idx * 0.04, freq, 0.15, 0.105);
    });
    this.spawnNoiseBurst(ctx, this.sfxBus, now, 0.09, 'bandpass', 2400, 2.5, 0.06);
  }

  /**
   * Clam shell hinge pop: crisp organic calcium-shell click + warm water pop + rising bubbles.
   */
  public playClamOpen(): void {
    this.recordEvent('sfx:clamOpen');
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    // 1. Hollow shell-hinge pop
    const popOsc = ctx.createOscillator();
    const popGain = ctx.createGain();
    popOsc.type = 'triangle';
    popOsc.frequency.setValueAtTime(235, now);
    popOsc.frequency.exponentialRampToValueAtTime(445, now + 0.052);

    popGain.gain.setValueAtTime(0.0001, now);
    popGain.gain.linearRampToValueAtTime(0.13, now + 0.006);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);

    popOsc.connect(popGain);
    popGain.connect(this.sfxBus);
    popOsc.start(now);
    popOsc.stop(now + 0.074);
    popOsc.onended = () => {
      popOsc.disconnect();
      popGain.disconnect();
    };
    this.scheduledNodeCount += 1;

    // 2. Subtle shell-lip release click + 2 buoyant bubble droplets
    this.spawnNoiseBurst(ctx, this.sfxBus, now, 0.038, 'bandpass', 1320, 2.1, 0.065);
    this.spawnBubbleDroplet(ctx, this.sfxBus, now + 0.022, 390, 710, 0.055, 0.062);
    this.spawnBubbleDroplet(ctx, this.sfxBus, now + 0.056, 480, 860, 0.05, 0.048);
  }

  /**
   * Radiant pearl discovery: shimmering iridescent Lydian treasure chime arpeggio + sparkle.
   */
  public playPearlFound(): void {
    this.recordEvent('sfx:pearlFound');
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    // Luminous F-Lydian shimmer: F5 -> A5 -> C6 -> E6 -> G6
    const notes = [698.46, 880.0, 1046.5, 1318.51, 1567.98];
    notes.forEach((freq, idx) => {
      const dur = idx === notes.length - 1 ? 0.34 : 0.19;
      this.spawnChimeNote(ctx, this.sfxBus!, now + idx * 0.052, freq, dur, 0.115);
    });
    // High pearlescent starlight overtone
    this.spawnChimeNote(ctx, this.sfxBus, now + 0.22, 2093.0, 0.28, 0.06);
    this.spawnBubbleDroplet(ctx, this.sfxBus, now + 0.08, 560, 1020, 0.065, 0.05);
  }

  /**
   * Subtle, non-scary, non-dramatic underwater wounded thud + soft bubble splash
   * played when the diver loses a life. Warm and low-pass cushioned so it signals
   * life loss clearly without startling the player during typing.
   */
  public playDiverWounded(): void {
    this.recordEvent('sfx:diverWounded');
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    // 1. Warm muffled underwater thud (pure sine, gentle gain)
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(118, now);
    thudOsc.frequency.exponentialRampToValueAtTime(58, now + 0.16);

    thudGain.gain.setValueAtTime(0.0001, now);
    thudGain.gain.linearRampToValueAtTime(0.105, now + 0.01);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

    thudOsc.connect(thudGain);
    thudGain.connect(this.sfxBus);
    thudOsc.start(now);
    thudOsc.stop(now + 0.18);
    thudOsc.onended = () => {
      thudOsc.disconnect();
      thudGain.disconnect();
    };
    this.scheduledNodeCount += 1;

    // 2. Soft low-pass water ripple splash + two gentle rising bubble droplets
    this.spawnNoiseBurst(ctx, this.sfxBus, now + 0.015, 0.15, 'lowpass', 460, 0.85, 0.06);
    this.spawnBubbleDroplet(ctx, this.sfxBus, now + 0.04, 320, 540, 0.065, 0.032);
    this.spawnBubbleDroplet(ctx, this.sfxBus, now + 0.1, 390, 660, 0.06, 0.028);
  }

  /**
   * Gentle downward rushing water & scuba bubbles cue for the post-level
   * "Diving Deeper" transition screen.
   */
  public playDiveDeeper(): void {
    this.recordEvent('sfx:diveDeeper');
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    // Downward-sweeping warm ocean current rush
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.3, now);
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(165, now + 1.05);

    const rushGain = ctx.createGain();
    rushGain.gain.setValueAtTime(0.0001, now);
    rushGain.gain.linearRampToValueAtTime(0.072, now + 0.22);
    rushGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);

    src.connect(filter);
    filter.connect(rushGain);
    rushGain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 1.12);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      rushGain.disconnect();
    };

    // Subtle descending depth-sub glide
    const glideOsc = ctx.createOscillator();
    const glideGain = ctx.createGain();
    glideOsc.type = 'sine';
    glideOsc.frequency.setValueAtTime(168, now);
    glideOsc.frequency.exponentialRampToValueAtTime(82, now + 0.95);
    glideGain.gain.setValueAtTime(0.0001, now);
    glideGain.gain.linearRampToValueAtTime(0.055, now + 0.15);
    glideGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.98);
    glideOsc.connect(glideGain);
    glideGain.connect(this.sfxBus);
    glideOsc.start(now);
    glideOsc.stop(now + 1.0);
    glideOsc.onended = () => {
      glideOsc.disconnect();
      glideGain.disconnect();
    };
    this.scheduledNodeCount += 2;

    // Trailing scuba bubbles rising past the descending diver
    const bubbleStarts = [310, 380, 440, 360, 510];
    bubbleStarts.forEach((f0, idx) => {
      this.spawnBubbleDroplet(ctx, this.sfxBus!, now + 0.06 + idx * 0.16, f0, f0 * 1.7, 0.07, 0.032);
    });
  }

  /**
   * Deep underwater sub-bass swell/rumble for the giant Megalodon boss intro animation.
   */
  public playBossIntro(): void {
    this.recordEvent('sfx:bossIntro');
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    const subOsc = ctx.createOscillator();
    const fifthOsc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const swellGain = ctx.createGain();

    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(68, now);
    subOsc.frequency.exponentialRampToValueAtTime(42, now + 1.15);

    fifthOsc.type = 'triangle';
    fifthOsc.frequency.setValueAtTime(102, now);
    fifthOsc.frequency.exponentialRampToValueAtTime(63, now + 1.15);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + 1.15);

    swellGain.gain.setValueAtTime(0.0001, now);
    swellGain.gain.linearRampToValueAtTime(0.16, now + 0.35);
    swellGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);

    subOsc.connect(filter);
    fifthOsc.connect(filter);
    filter.connect(swellGain);
    swellGain.connect(this.sfxBus);

    subOsc.start(now);
    subOsc.stop(now + 1.22);
    fifthOsc.start(now);
    fifthOsc.stop(now + 1.22);
    subOsc.onended = () => {
      subOsc.disconnect();
      fifthOsc.disconnect();
      filter.disconnect();
      swellGain.disconnect();
    };
    this.scheduledNodeCount += 2;

    // Deep trench hydrophone cavern rumble
    this.spawnNoiseBurst(ctx, this.sfxBus, now, 1.1, 'lowpass', 180, 0.9, 0.085);
  }

  /**
   * Diver hit / chomp: crunch + low warning thump + splash.
   */
  public playDiverHit(): void {
    this.recordEvent('sfx:diverHit');
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    // 1. Gritty jaw bite crunch
    const biteOsc = ctx.createOscillator();
    const biteFilter = ctx.createBiquadFilter();
    const biteGain = ctx.createGain();
    biteOsc.type = 'sawtooth';
    biteOsc.frequency.setValueAtTime(195, now);
    biteOsc.frequency.exponentialRampToValueAtTime(68, now + 0.115);

    biteFilter.type = 'lowpass';
    biteFilter.frequency.setValueAtTime(680, now);

    biteGain.gain.setValueAtTime(0.0001, now);
    biteGain.gain.linearRampToValueAtTime(0.17, now + 0.006);
    biteGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    biteOsc.connect(biteFilter);
    biteFilter.connect(biteGain);
    biteGain.connect(this.sfxBus);
    biteOsc.start(now);
    biteOsc.stop(now + 0.125);

    // 2. Low warning heart-thump
    const thumpOsc = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thumpOsc.type = 'sine';
    thumpOsc.frequency.setValueAtTime(112, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(42, now + 0.25);

    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.linearRampToValueAtTime(0.22, now + 0.012);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

    thumpOsc.connect(thumpGain);
    thumpGain.connect(this.sfxBus);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.27);

    biteOsc.onended = () => {
      biteOsc.disconnect();
      biteFilter.disconnect();
      biteGain.disconnect();
    };
    thumpOsc.onended = () => {
      thumpOsc.disconnect();
      thumpGain.disconnect();
    };
    this.scheduledNodeCount += 2;

    // 3. Crunch snap + water splash wash
    this.spawnNoiseBurst(ctx, this.sfxBus, now, 0.085, 'bandpass', 720, 1.6, 0.15);
    this.spawnNoiseBurst(ctx, this.sfxBus, now + 0.05, 0.22, 'lowpass', 580, 0.9, 0.1);
  }

  /**
   * Level Win / Star Mastery & Champion Fanfare:
   * crisp uplifting triumphant aquatic chord arpeggio (or grand fanfare on Champion).
   */
  public playLevelWin(options?: { champion?: boolean }): void {
    const isChampion = Boolean(options?.champion);
    this.recordEvent(isChampion ? 'sfx:championFanfare' : 'sfx:levelWin');
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    if (isChampion) {
      // Grand heroic fanfare: G4 -> C5 -> E5 -> G5 -> C6 + warm triad sustain
      const fanfare = [
        { freq: 392.0, at: 0.0, dur: 0.16 },
        { freq: 523.25, at: 0.12, dur: 0.16 },
        { freq: 659.25, at: 0.24, dur: 0.18 },
        { freq: 783.99, at: 0.36, dur: 0.24 },
        { freq: 1046.5, at: 0.52, dur: 0.55 },
      ];
      for (const note of fanfare) {
        this.spawnWarmBrassNote(ctx, this.sfxBus, now + note.at, note.freq, note.dur, 0.13);
      }
      // Sustained C-major chord pad underneath final note
      this.spawnChimeNote(ctx, this.sfxBus, now + 0.52, 523.25, 0.6, 0.11);
      this.spawnChimeNote(ctx, this.sfxBus, now + 0.52, 659.25, 0.6, 0.1);
      return;
    }

    // Uplifting aquatic C-major-9 arpeggio (C5 - E5 - G5 - B5 - D6)
    const arpeggio = [523.25, 659.25, 783.99, 987.77, 1174.66];
    arpeggio.forEach((freq, idx) => {
      const dur = idx === arpeggio.length - 1 ? 0.38 : 0.2;
      this.spawnChimeNote(ctx, this.sfxBus!, now + idx * 0.075, freq, dur, 0.12);
    });
  }

  /**
   * Dramatic descending deep-sea brass/synth sting on Game Over.
   */
  public playGameOver(): void {
    this.recordEvent('sfx:gameOver');
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    const notes = [
      { freq: 392.0, at: 0.0, dur: 0.2 },     // G4
      { freq: 349.23, at: 0.17, dur: 0.2 },   // F4
      { freq: 311.13, at: 0.34, dur: 0.22 },  // Eb4
      { freq: 261.63, at: 0.52, dur: 0.52 },  // C4
    ];
    for (const n of notes) {
      this.spawnWarmBrassNote(ctx, this.sfxBus, now + n.at, n.freq, n.dur, 0.13);
    }
    // Deep abyssal C2 sub-sting on the final chord
    this.spawnWarmBrassNote(ctx, this.sfxBus, now + 0.52, 130.81, 0.56, 0.14);
  }

  // ── 4. Boss Battle Music (`BossScene` — Megalodon Duel) + Torpedo SFX ──────

  public startBossMusic(initialHp: number = BOSS_MAX_HP): void {
    this.stopAmbience();
    this.clearBossTimer();
    this.paused = false;
    this.bossHp = Math.max(0, Math.min(BOSS_MAX_HP, initialHp));
    this.bossStepIndex = 0;
    this.bossMusicActive = true;
    this.recordEvent('bossMusic:start');

    if (this.ctx && this.musicGate) {
      const now = this.ctx.currentTime;
      this.musicGate.gain.cancelScheduledValues(now);
      this.musicGate.gain.setValueAtTime(0.55, now);
    }

    if (!this.muted) {
      this.ensureContext();
      this.scheduleNextBossStep(0);
    }
  }

  public setBossHp(hp: number): void {
    this.bossHp = Math.max(0, Math.min(BOSS_MAX_HP, Math.round(hp)));
  }

  public setBossHpPct(hpPct: number): void {
    const clampedPct = Math.max(0, Math.min(100, hpPct));
    this.bossHp = Math.round((clampedPct / 100) * BOSS_MAX_HP);
  }

  public stopBossMusic(): void {
    if (this.bossMusicActive) {
      this.recordEvent('bossMusic:stop');
    }
    this.bossMusicActive = false;
    this.clearBossTimer();
    if (this.ctx && this.musicGate) {
      const now = this.ctx.currentTime;
      this.musicGate.gain.cancelScheduledValues(now);
      this.musicGate.gain.setValueAtTime(0, now);
    }
  }

  private clearBossTimer(): void {
    if (this.bossTimer !== null) {
      globalThis.clearTimeout(this.bossTimer);
      this.bossTimer = null;
    }
  }

  private scheduleNextBossStep(delayMs: number): void {
    this.clearBossTimer();
    if (!this.bossMusicActive || this.paused || this.muted) return;
    this.bossTimer = globalThis.setTimeout(() => {
      this.bossTimer = null;
      if (!this.bossMusicActive || this.paused || this.muted) return;
      const profile = this.triggerBossMusicStep();
      this.scheduleNextBossStep(profile.stepMs);
    }, delayMs);
  }

  /**
   * Executes one 16th-note step of the procedural Megalodon battle loop and
   * returns the active phase profile (`bpm`, `bassCutoffHz`, `leadCutoffHz`).
   */
  public triggerBossMusicStep(): BossPhaseProfile {
    const profile = getBossPhaseProfile(this.bossHp);
    const step = this.bossStepIndex % 16;
    this.bossStepIndex = (this.bossStepIndex + 1) % 16;

    if (this.muted || this.paused) return profile;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGate) return profile;

    const now = ctx.currentTime;
    const stepSec = profile.stepMs / 1000;

    // 1. Driving minor-key bass pulse
    const bassFreq = BOSS_BASS_PATTERNS[profile.phase][step];
    if (bassFreq > 0) {
      const bassOsc = ctx.createOscillator();
      const bassFilter = ctx.createBiquadFilter();
      const bassGain = ctx.createGain();
      bassOsc.type = 'sawtooth';
      bassOsc.frequency.setValueAtTime(bassFreq, now);

      bassFilter.type = 'lowpass';
      bassFilter.frequency.setValueAtTime(profile.bassCutoffHz, now);
      bassFilter.frequency.exponentialRampToValueAtTime(
        safeExpValue(profile.bassCutoffHz * 0.45),
        now + stepSec * 0.9,
      );
      bassFilter.Q.setValueAtTime(2.0, now);

      bassGain.gain.setValueAtTime(0.0001, now);
      bassGain.gain.linearRampToValueAtTime(0.16, now + 0.006);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, now + stepSec * 0.92);

      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(this.musicGate);
      bassOsc.start(now);
      bassOsc.stop(now + stepSec * 0.95);
      bassOsc.onended = () => {
        bassOsc.disconnect();
        bassFilter.disconnect();
        bassGain.disconnect();
      };
      this.scheduledNodeCount += 1;
    }

    // 2. Crisp rhythmic underwater percussion (kick on quarters + syncopation, hats/snare)
    const isKick =
      step % 4 === 0 || (profile.phase >= 2 && step === 14) || (profile.phase === 3 && step === 10);
    if (isKick) {
      const kickOsc = ctx.createOscillator();
      const kickGain = ctx.createGain();
      kickOsc.type = 'sine';
      kickOsc.frequency.setValueAtTime(118, now);
      kickOsc.frequency.exponentialRampToValueAtTime(42, now + 0.085);
      kickGain.gain.setValueAtTime(0.0001, now);
      kickGain.gain.linearRampToValueAtTime(0.2, now + 0.004);
      kickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      kickOsc.connect(kickGain);
      kickGain.connect(this.musicGate);
      kickOsc.start(now);
      kickOsc.stop(now + 0.095);
      kickOsc.onended = () => {
        kickOsc.disconnect();
        kickGain.disconnect();
      };
      this.scheduledNodeCount += 1;
    }

    if (step === 4 || step === 12) {
      // Crisp underwater snare snap
      this.spawnNoiseBurst(ctx, this.musicGate, now, 0.065, 'bandpass', 1450, 1.4, 0.095);
    } else if (step % 2 === 1) {
      // Subtle hi-hat tick
      this.spawnNoiseBurst(ctx, this.musicGate, now, 0.028, 'highpass', 3600, 1.0, 0.035);
    }

    // 3. Tense arpeggiated synth lead
    const leadFreq = BOSS_LEAD_PATTERNS[profile.phase][step];
    if (leadFreq > 0) {
      const leadOsc = ctx.createOscillator();
      const leadFilter = ctx.createBiquadFilter();
      const leadGain = ctx.createGain();
      leadOsc.type = 'triangle';
      leadOsc.frequency.setValueAtTime(leadFreq, now);

      leadFilter.type = 'lowpass';
      leadFilter.frequency.setValueAtTime(profile.leadCutoffHz, now);
      leadFilter.Q.setValueAtTime(1.5, now);

      const peak = profile.phase === 3 ? 0.088 : profile.phase === 2 ? 0.078 : 0.068;
      leadGain.gain.setValueAtTime(0.0001, now);
      leadGain.gain.linearRampToValueAtTime(peak, now + 0.005);
      leadGain.gain.exponentialRampToValueAtTime(0.0001, now + stepSec * 0.85);

      leadOsc.connect(leadFilter);
      leadFilter.connect(leadGain);
      leadGain.connect(this.musicGate);
      leadOsc.start(now);
      leadOsc.stop(now + stepSec * 0.88);
      leadOsc.onended = () => {
        leadOsc.disconnect();
        leadFilter.disconnect();
        leadGain.disconnect();
      };
      this.scheduledNodeCount += 1;
    }

    return profile;
  }

  /**
   * Pressurized underwater torpedo launch whoosh when Megalodon fires a word-torpedo.
   */
  public playTorpedoLaunch(): void {
    this.recordEvent('sfx:torpedoLaunch');
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(66, now + 0.12);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.095, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.135);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    this.scheduledNodeCount += 1;

    this.spawnNoiseBurst(ctx, this.sfxBus, now, 0.11, 'bandpass', 380, 1.5, 0.075);
  }

  /**
   * Torpedo deflection lock + reverse propulsion zip + impact thud against Megalodon.
   */
  public playTorpedoDeflect(): void {
    this.recordEvent('sfx:torpedoDeflect');
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    // Reverse sonar-propulsion zip
    const zipOsc = ctx.createOscillator();
    const zipGain = ctx.createGain();
    zipOsc.type = 'triangle';
    zipOsc.frequency.setValueAtTime(380, now);
    zipOsc.frequency.exponentialRampToValueAtTime(980, now + 0.09);

    zipGain.gain.setValueAtTime(0.0001, now);
    zipGain.gain.linearRampToValueAtTime(0.13, now + 0.006);
    zipGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);

    zipOsc.connect(zipGain);
    zipGain.connect(this.sfxBus);
    zipOsc.start(now);
    zipOsc.stop(now + 0.105);
    zipOsc.onended = () => {
      zipOsc.disconnect();
      zipGain.disconnect();
    };
    this.scheduledNodeCount += 1;
  }

  /**
   * Heavy underwater impact detonation when a deflected torpedo strikes Megalodon.
   */
  public playBossImpact(): void {
    this.recordEvent('sfx:bossImpact');
    if (this.muted || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    const impactOsc = ctx.createOscillator();
    const impactGain = ctx.createGain();
    impactOsc.type = 'sine';
    impactOsc.frequency.setValueAtTime(145, now);
    impactOsc.frequency.exponentialRampToValueAtTime(46, now + 0.2);

    impactGain.gain.setValueAtTime(0.0001, now);
    impactGain.gain.linearRampToValueAtTime(0.19, now + 0.008);
    impactGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);

    impactOsc.connect(impactGain);
    impactGain.connect(this.sfxBus);
    impactOsc.start(now);
    impactOsc.stop(now + 0.22);
    impactOsc.onended = () => {
      impactOsc.disconnect();
      impactGain.disconnect();
    };
    this.scheduledNodeCount += 1;

    this.spawnNoiseBurst(ctx, this.sfxBus, now, 0.12, 'bandpass', 950, 1.3, 0.11);
  }

  // ── Shared Synthesis Primitives ─────────────────────────────────────────────

  private spawnChimeNote(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    freqHz: number,
    durationSec: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(safeExpValue(freqHz), startTime);

    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(safeExpValue(freqHz * 2), startTime);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.28, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    harmonic.connect(harmGain);
    harmGain.connect(gain);
    gain.connect(dest);

    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.01);
    harmonic.start(startTime);
    harmonic.stop(startTime + durationSec + 0.01);
    osc.onended = () => {
      osc.disconnect();
      harmonic.disconnect();
      harmGain.disconnect();
      gain.disconnect();
    };
    this.scheduledNodeCount += 2;
  }

  private spawnWarmBrassNote(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    freqHz: number,
    durationSec: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(safeExpValue(freqHz), startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(safeExpValue(Math.min(2200, freqHz * 3.4)), startTime);
    filter.frequency.exponentialRampToValueAtTime(
      safeExpValue(Math.max(220, freqHz * 1.4)),
      startTime + durationSec,
    );

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.015);
    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    this.scheduledNodeCount += 1;
  }

  private spawnNoiseBurst(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    durationSec: number,
    filterType: BiquadFilterType,
    cutoffHz: number,
    q: number,
    peakGain: number,
  ): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(safeExpValue(cutoffHz), startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    src.start(startTime);
    src.stop(startTime + durationSec + 0.01);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    this.scheduledNodeCount += 1;
  }

  // ── Diagnostics & Teardown ──────────────────────────────────────────────────

  public getDiagnostics(): AudioDiagnostics {
    const profile = getBossPhaseProfile(this.bossHp);
    return {
      available: !this.contextUnavailable,
      contextState: this.contextUnavailable
        ? 'unavailable'
        : this.ctx
          ? this.ctx.state
          : 'uninitialized',
      muted: this.muted,
      masterVolume: this.masterVolume,
      masterGainValue: this.masterGain ? this.masterGain.gain.value : this.muted ? 0 : this.masterVolume,
      paused: this.paused,
      ambienceActive: this.ambienceActive,
      bossMusicActive: this.bossMusicActive,
      bossHp: this.bossHp,
      bossPhase: profile.phase,
      bossBpm: profile.bpm,
      bossBassCutoffHz: profile.bassCutoffHz,
      bossLeadCutoffHz: profile.leadCutoffHz,
      scheduledNodeCount: this.scheduledNodeCount,
      lastEvent: this.lastEvent,
      recentEvents: [...this.recentEvents],
    };
  }

  public dispose(): void {
    this.stopAllLoops();
    this.removeUnlockListeners();
    this.unbindBus?.();
    this.unbindBus = null;
    this.unsubscribeStore?.();
    this.unsubscribeStore = null;
    if (this.ctx && this.ctx.state !== 'closed' && typeof this.ctx.close === 'function') {
      void Promise.resolve(this.ctx.close()).catch(() => {});
    }
    this.ctx = null;
    this.masterGain = null;
    this.ambienceGate = null;
    this.sfxBus = null;
    this.musicGate = null;
    this.noiseBuffer = null;
  }
}

export const soundEngine = new SoundEngine({ bindDefaultEventBus: true });

if (typeof window !== 'undefined') {
  (window as unknown as { __typingSharkAudio?: SoundEngine }).__typingSharkAudio = soundEngine;
}
