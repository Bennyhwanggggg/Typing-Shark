import { create } from 'zustand';

export const SETTINGS_STORAGE_KEY = 'typing_shark_settings_v1';

export interface PersistedUserSettings {
  keyboardAssist: boolean;
}

export interface SettingsState {
  keyboardAssist: boolean;
  setKeyboardAssist: (enabled: boolean) => void;
  toggleKeyboardAssist: () => void;
  hydrateFromStorage: () => void;
}

export function readSettingsFromStorage(): PersistedUserSettings {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const rec = parsed as Record<string, unknown>;
          return {
            keyboardAssist:
              typeof rec.keyboardAssist === 'boolean' ? rec.keyboardAssist : false,
          };
        }
      }
    }
  } catch {
    // Blocked or corrupted localStorage falls back to safe defaults.
  }
  return { keyboardAssist: false };
}

function writeSettingsToStorage(settings: PersistedUserSettings): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    }
  } catch {
    // Ignore storage quota / privacy errors.
  }
}

const initialSettings = readSettingsFromStorage();

export const useSettingsStore = create<SettingsState>((set) => ({
  keyboardAssist: initialSettings.keyboardAssist,

  setKeyboardAssist: (enabled: boolean) =>
    set(() => {
      const next: PersistedUserSettings = { keyboardAssist: Boolean(enabled) };
      writeSettingsToStorage(next);
      return { keyboardAssist: next.keyboardAssist };
    }),

  toggleKeyboardAssist: () =>
    set((state) => {
      const next: PersistedUserSettings = { keyboardAssist: !state.keyboardAssist };
      writeSettingsToStorage(next);
      return { keyboardAssist: next.keyboardAssist };
    }),

  hydrateFromStorage: () => {
    const prefs = readSettingsFromStorage();
    set({ keyboardAssist: prefs.keyboardAssist });
  },
}));
