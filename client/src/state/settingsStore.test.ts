import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SETTINGS_STORAGE_KEY,
  readSettingsFromStorage,
  useSettingsStore,
} from './settingsStore';

describe('settingsStore — Keyboard Assist Mode persistence', () => {
  beforeEach(() => {
    window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
    useSettingsStore.setState({ keyboardAssist: false });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
    useSettingsStore.setState({ keyboardAssist: false });
  });

  it('defaults keyboardAssist to false when storage is empty', () => {
    expect(readSettingsFromStorage()).toEqual({ keyboardAssist: false });
    expect(useSettingsStore.getState().keyboardAssist).toBe(false);
  });

  it('persists setKeyboardAssist and toggleKeyboardAssist to localStorage and hydrates cleanly', () => {
    useSettingsStore.getState().setKeyboardAssist(true);
    expect(useSettingsStore.getState().keyboardAssist).toBe(true);
    expect(
      JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}'),
    ).toEqual({ keyboardAssist: true });

    // Simulate reload hydration
    useSettingsStore.setState({ keyboardAssist: false });
    useSettingsStore.getState().hydrateFromStorage();
    expect(useSettingsStore.getState().keyboardAssist).toBe(true);

    // Toggle back off
    useSettingsStore.getState().toggleKeyboardAssist();
    expect(useSettingsStore.getState().keyboardAssist).toBe(false);
    expect(
      JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}'),
    ).toEqual({ keyboardAssist: false });
  });

  it('falls back safely to defaults on malformed, invalid, or blocked localStorage', () => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, '{not-valid-json');
    expect(readSettingsFromStorage()).toEqual({ keyboardAssist: false });

    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ keyboardAssist: 'yes' }),
    );
    expect(readSettingsFromStorage()).toEqual({ keyboardAssist: false });

    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify([true]));
    expect(readSettingsFromStorage()).toEqual({ keyboardAssist: false });

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(readSettingsFromStorage()).toEqual({ keyboardAssist: false });
  });
});
