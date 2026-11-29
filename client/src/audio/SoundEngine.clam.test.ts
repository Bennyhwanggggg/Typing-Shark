import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SoundEngine } from './SoundEngine';
import { eventBus } from '../game/eventBus';
import {
  AUDIO_STORAGE_KEY,
  DEFAULT_MASTER_VOLUME,
  useAudioStore,
} from '../state/audioStore';

function createMockAudioContext() {
  let oscCount = 0;
  const makeParam = () => ({
    value: 1,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn((v: number) => {
      if (v <= 0) throw new RangeError('exp ramp <= 0');
    }),
    cancelScheduledValues: vi.fn(),
  });

  const ctx = {
    state: 'running' as AudioContextState,
    currentTime: 2.5,
    sampleRate: 44100,
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    close: vi.fn(() => Promise.resolve()),
    createGain: vi.fn(() => ({
      gain: makeParam(),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createOscillator: vi.fn(() => {
      oscCount++;
      const node = {
        type: 'sine',
        frequency: makeParam(),
        detune: makeParam(),
        onended: null as (() => void) | null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(() => node.onended?.()),
      };
      return node;
    }),
    createBiquadFilter: vi.fn(() => ({
      type: 'lowpass',
      frequency: makeParam(),
      Q: makeParam(),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createBuffer: vi.fn((_ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
    })),
    createBufferSource: vi.fn(() => {
      const src = {
        buffer: null,
        loop: false,
        onended: null as (() => void) | null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(() => src.onended?.()),
      };
      return src;
    }),
    getOscCount: () => oscCount,
  };
  return ctx;
}

describe('SoundEngine — clam_open & pearl_found procedural SFX', () => {
  let engine: SoundEngine;
  let mockCtx: ReturnType<typeof createMockAudioContext>;

  beforeEach(() => {
    window.localStorage.removeItem(AUDIO_STORAGE_KEY);
    useAudioStore.setState({ muted: false, masterVolume: DEFAULT_MASTER_VOLUME });
    mockCtx = createMockAudioContext();
    engine = new SoundEngine({
      contextFactory: () => mockCtx as unknown as AudioContext,
      autoInstallUnlockListeners: false,
      bindDefaultEventBus: false,
    });
    engine.bindEventBus(eventBus);
  });

  afterEach(() => {
    engine.dispose();
  });

  it('synthesizes clam_open and shimmering pearl_found SFX over eventBus when unmuted', () => {
    eventBus.emit('audio:sfx', 'clam_open');
    const afterClam = engine.getDiagnostics();
    expect(afterClam.lastEvent).toBe('sfx:clamOpen');
    expect(afterClam.scheduledNodeCount).toBeGreaterThanOrEqual(4);

    const beforePearlNodes = afterClam.scheduledNodeCount;
    eventBus.emit('audio:sfx', 'pearl_found');
    const afterPearl = engine.getDiagnostics();
    expect(afterPearl.lastEvent).toBe('sfx:pearlFound');
    expect(afterPearl.scheduledNodeCount).toBeGreaterThan(beforePearlNodes + 8);
  });

  it('respects Mute strictly — zero Web Audio oscillators scheduled for clam_open or pearl_found when muted', () => {
    engine.setMuted(true);
    const oscBefore = mockCtx.getOscCount();

    eventBus.emit('audio:sfx', 'clam_open');
    eventBus.emit('audio:sfx', 'pearl_found');

    expect(mockCtx.getOscCount()).toBe(oscBefore);
    expect(engine.getDiagnostics().recentEvents).toContain('sfx:clamOpen');
    expect(engine.getDiagnostics().recentEvents).toContain('sfx:pearlFound');
  });
});
