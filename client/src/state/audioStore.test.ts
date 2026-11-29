import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  AUDIO_STORAGE_KEY,
  DEFAULT_MASTER_VOLUME,
  readAudioPrefsFromStorage,
  useAudioStore,
} from './audioStore';

describe('audioStore', () => {
  beforeEach(() => {
    window.localStorage.removeItem(AUDIO_STORAGE_KEY);
    useAudioStore.setState({ muted: false, masterVolume: DEFAULT_MASTER_VOLUME });
  });

  it('defaults to unmuted with DEFAULT_MASTER_VOLUME when storage is empty', () => {
    const prefs = readAudioPrefsFromStorage();
    expect(prefs).toEqual({ muted: false, masterVolume: DEFAULT_MASTER_VOLUME });
    expect(useAudioStore.getState().muted).toBe(false);
    expect(useAudioStore.getState().masterVolume).toBe(DEFAULT_MASTER_VOLUME);
  });

  it('persists muted and masterVolume to localStorage and rehydrates cleanly', () => {
    useAudioStore.getState().toggleMute();
    expect(useAudioStore.getState().muted).toBe(true);

    const stored = JSON.parse(window.localStorage.getItem(AUDIO_STORAGE_KEY) ?? '{}') as {
      muted?: boolean;
      masterVolume?: number;
    };
    expect(stored.muted).toBe(true);

    useAudioStore.getState().setMasterVolume(0.42);
    expect(useAudioStore.getState().masterVolume).toBe(0.42);

    // Simulate fresh reload hydration
    useAudioStore.setState({ muted: false, masterVolume: 1 });
    useAudioStore.getState().hydrateFromStorage();
    expect(useAudioStore.getState().muted).toBe(true);
    expect(useAudioStore.getState().masterVolume).toBe(0.42);
  });

  it('clamps out-of-range masterVolume values and tolerates malformed storage JSON', () => {
    useAudioStore.getState().setMasterVolume(2.5);
    expect(useAudioStore.getState().masterVolume).toBe(1);

    useAudioStore.getState().setMasterVolume(-0.5);
    expect(useAudioStore.getState().masterVolume).toBe(0);

    window.localStorage.setItem(AUDIO_STORAGE_KEY, '{not-valid-json');
    expect(readAudioPrefsFromStorage()).toEqual({
      muted: false,
      masterVolume: DEFAULT_MASTER_VOLUME,
    });

    const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(readAudioPrefsFromStorage()).toEqual({
      muted: false,
      masterVolume: DEFAULT_MASTER_VOLUME,
    });
    getSpy.mockRestore();
  });
});
