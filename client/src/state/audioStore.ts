import { create } from 'zustand';

export const AUDIO_STORAGE_KEY = 'typing_shark_audio_v1';
export const DEFAULT_MASTER_VOLUME = 0.75;

export interface PersistedAudioPrefs {
  muted: boolean;
  masterVolume: number;
}

export interface AudioState {
  muted: boolean;
  masterVolume: number;
  setMuted: (muted: boolean) => void;
  toggleMute: () => void;
  setMasterVolume: (volume: number) => void;
  hydrateFromStorage: () => void;
}

function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return DEFAULT_MASTER_VOLUME;
  return Math.min(1, Math.max(0, volume));
}

export function readAudioPrefsFromStorage(): PersistedAudioPrefs {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(AUDIO_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const rec = parsed as Record<string, unknown>;
          return {
            muted: typeof rec.muted === 'boolean' ? rec.muted : false,
            masterVolume:
              typeof rec.masterVolume === 'number'
                ? clampVolume(rec.masterVolume)
                : DEFAULT_MASTER_VOLUME,
          };
        }
      }
    }
  } catch {
    // Blocked or unavailable localStorage falls back to defaults.
  }
  return { muted: false, masterVolume: DEFAULT_MASTER_VOLUME };
}

function writeAudioPrefsToStorage(prefs: PersistedAudioPrefs): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(prefs));
    }
  } catch {
    // Ignore storage quota / privacy errors.
  }
}

const initialPrefs = readAudioPrefsFromStorage();

export const useAudioStore = create<AudioState>((set) => ({
  muted: initialPrefs.muted,
  masterVolume: initialPrefs.masterVolume,

  setMuted: (muted: boolean) =>
    set((state) => {
      const next = { muted: Boolean(muted), masterVolume: state.masterVolume };
      writeAudioPrefsToStorage(next);
      return { muted: next.muted };
    }),

  toggleMute: () =>
    set((state) => {
      const next = { muted: !state.muted, masterVolume: state.masterVolume };
      writeAudioPrefsToStorage(next);
      return { muted: next.muted };
    }),

  setMasterVolume: (volume: number) =>
    set((state) => {
      const clamped = clampVolume(volume);
      writeAudioPrefsToStorage({ muted: state.muted, masterVolume: clamped });
      return { masterVolume: clamped };
    }),

  hydrateFromStorage: () => {
    const prefs = readAudioPrefsFromStorage();
    set({ muted: prefs.muted, masterVolume: prefs.masterVolume });
  },
}));
