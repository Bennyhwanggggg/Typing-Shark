import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { assertFiniteNumber, createSeededRng } from './prng';
import {
  LEGACY_RUN_STORAGE_KEY,
  PROGRESS_STORAGE_KEY,
  STARS_STORAGE_KEY,
  loadPersistedRunMeta,
  useRunStore,
} from '../state/runStore';
import {
  AUDIO_STORAGE_KEY,
  readAudioPrefsFromStorage,
  useAudioStore,
} from '../state/audioStore';
import {
  LEADERBOARD_STORAGE_KEY,
  LocalStorageLeaderboardRepository,
  type StorageLike,
} from '../leaderboard/localStorageLeaderboardRepository';
import { LeaderboardService } from '../leaderboard/leaderboardService';
import { formatClearTime } from '../catalog/starTargets';
import { App } from '../App';

vi.mock('phaser', () => {
  class FakeScene {
    constructor() {}
  }
  class FakeGame {
    isRunning = false;
    events = { once: vi.fn(), off: vi.fn() };
    scene = {
      isActive: vi.fn(() => false),
      isPaused: vi.fn(() => false),
      start: vi.fn(),
      stop: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
    };
    destroy = vi.fn();
  }
  return {
    default: {
      AUTO: 0,
      WEBGL: 2,
      CANVAS: 1,
      Game: FakeGame,
      Scene: FakeScene,
      Core: { Events: { READY: 'ready', DESTROY: 'destroy' } },
      Scale: { RESIZE: 3, CENTER_BOTH: 1, Events: { RESIZE: 'resize' } },
      Scenes: { Events: { SHUTDOWN: 'shutdown' } },
      BlendModes: { ADD: 1 },
    },
    Game: FakeGame,
    Scene: FakeScene,
  };
});

const CORRUPTED_STORAGE_PAYLOADS: readonly string[] = [
  '',
  '   ',
  '{',
  '{not-json',
  '{"unterminated": [1, 2, ',
  '\u0000\uFFFF{"broken":true}',
  'null',
  'true',
  'false',
  '0',
  '-999999',
  '3.14159',
  '"just a string"',
  '[]',
  '[null, true, false, 0, -1, "bad", [], {}]',
  // Out-of-range level IDs, malformed numeric prefixes, prototype keys & hostile star counts
  JSON.stringify({
    '-5': 3,
    '0': 2,
    '1_corrupt': 1,
    '1': 3,
    '2.7': 2,
    '31': 3,
    '9999': 99,
    '3': 0,
    '4': -2,
    '5': 4,
    '6': 1e308,
    '7': '3',
    '8': null,
    __proto__: { polluted: true },
    constructor: 3,
    toString: 2,
  }),
  JSON.stringify({
    state: {
      levelStars: ['not', 'a', 'map'],
      highestUnlocked: -42,
      bestWpm: 9999,
    },
  }),
  JSON.stringify({
    state: {
      levelStars: { '0': 3, '31': 3, '12': 2 },
      highestUnlocked: 99999,
    },
  }),
  JSON.stringify({
    muted: 'yes',
    masterVolume: 1e308,
  }),
  JSON.stringify({
    muted: 123,
    masterVolume: -50,
  }),
  JSON.stringify([
    {
      runId: 'extreme-finite-overflow',
      playerName: '   ',
      score: Number.MAX_VALUE,
      clearTimeSec: Number.MAX_VALUE,
      accuracy: 99.5,
      maxLevel: 9999,
      defeatedBoss: 'truthy',
      date: 'not-a-valid-iso-date',
    },
    {
      runId: 'negative-values',
      playerName: 'A'.repeat(5000),
      score: -50000,
      clearTimeSec: -120,
      accuracy: -4,
      maxLevel: -10,
      defeatedBoss: 0,
      date: '2026-11-30T00:00:00.000Z',
    },
    {
      runId: '',
      score: 500,
      accuracy: 1,
      maxLevel: 2,
      date: '2026-11-30T00:00:00.000Z',
    },
  ]),
];

describe('Deterministic Fuzz Suite 3 — Persistence, Corrupted localStorage & Quota/Security Errors', () => {
  beforeEach(() => {
    const mathRng = createSeededRng(0x9a8b7c6d);
    vi.spyOn(Math, 'random').mockImplementation(() => mathRng.nextFloat());
    window.localStorage.clear();
    useRunStore.getState().resetProgress();
    useAudioStore.setState({ muted: false, masterVolume: 0.75 });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('fuzzes 400+ malformed, truncated, wrong-type, and extreme-number payloads across stars, run, audio, and leaderboard storage without throwing or producing NaNs', async () => {
    const rng = createSeededRng(7357911);

    const validLeaderboardJson = JSON.stringify([
      {
        runId: 'valid-1',
        playerName: 'Diver',
        score: 2450,
        clearTimeSec: 88.4,
        accuracy: 0.96,
        maxLevel: 6,
        defeatedBoss: false,
        date: '2026-11-30T01:00:00.000Z',
      },
    ]);
    const truncatedPayloads: string[] = [];
    for (let cut = 1; cut < validLeaderboardJson.length; cut += 5) {
      truncatedPayloads.push(validLeaderboardJson.slice(0, cut));
    }

    const dynamicFuzzPayloads: string[] = [];
    for (let i = 0; i < 350; i++) {
      const mode = rng.nextInt(0, 4);
      if (mode === 0) {
        let s = '';
        const len = rng.nextInt(1, 64);
        for (let c = 0; c < len; c++) {
          s += String.fromCharCode(rng.nextInt(0, 512));
        }
        dynamicFuzzPayloads.push(s);
      } else if (mode === 1) {
        const obj: Record<string, unknown> = {};
        const count = rng.nextInt(1, 10);
        for (let k = 0; k < count; k++) {
          const key = rng.pick([
            String(rng.nextInt(-10, 45)),
            `${rng.nextInt(1, 30)}_bad`,
            '1e2',
            '__proto__',
            'levelStars',
          ]);
          obj[key] = rng.pick([-5, 0, 1, 2, 3, 4, 999, 1e308, '2', null, [], {}]);
        }
        dynamicFuzzPayloads.push(JSON.stringify(obj));
      } else if (mode === 2) {
        dynamicFuzzPayloads.push(
          JSON.stringify({
            state: rng.pick([
              null,
              42,
              [],
              {
                levelStars: rng.pick([null, 'bad', { '1': 3, '0': 5, '31': 2 }]),
                highestUnlocked: rng.pick([-10, 0, 1, 15, 30, 31, 1e308, '5', null]),
              },
            ]),
          }),
        );
      } else if (mode === 3) {
        dynamicFuzzPayloads.push(
          JSON.stringify([
            rng.pick([null, 123, 'str', [], {}]),
            {
              runId: rng.pick(['', '   ', `fuzz-${i}`]),
              playerName: rng.pick([null, 123, '', '  ', 'SharkHunter']),
              score: rng.pick([-500, 0, 1200, 1e308, '1000', null]),
              clearTimeSec: rng.pick([-10, 0, 42.6, 1e308, 'fast', null]),
              accuracy: rng.pick([-2, 0, 0.94, 15, 1e308, 'high']),
              maxLevel: rng.pick([-5, 0, 8, 30, 999, 1e308]),
              defeatedBoss: rng.pick([true, false, 1, 0, 'no', null]),
              date: rng.pick(['', '2026-11-30T00:00:00Z', 'garbage-date', 12345]),
            },
          ]),
        );
      } else {
        dynamicFuzzPayloads.push(
          JSON.stringify({
            muted: rng.pick([true, false, 'true', 1, null, {}]),
            masterVolume: rng.pick([-10, 0, 0.5, 1, 99, 1e308, 'loud', null]),
          }),
        );
      }
    }

    const allPayloads = [
      ...CORRUPTED_STORAGE_PAYLOADS,
      ...truncatedPayloads,
      ...dynamicFuzzPayloads,
    ];
    expect(allPayloads.length).toBeGreaterThanOrEqual(390);

    const repo = new LocalStorageLeaderboardRepository();

    for (const payload of allPayloads) {
      window.localStorage.setItem(PROGRESS_STORAGE_KEY, payload);
      window.localStorage.setItem(STARS_STORAGE_KEY, payload);
      window.localStorage.setItem(LEGACY_RUN_STORAGE_KEY, payload);
      window.localStorage.setItem(AUDIO_STORAGE_KEY, payload);
      window.localStorage.setItem(LEADERBOARD_STORAGE_KEY, payload);

      const meta = loadPersistedRunMeta();
      expect(Number.isInteger(meta.highestUnlocked)).toBe(true);
      expect(meta.highestUnlocked).toBeGreaterThanOrEqual(1);
      expect(meta.highestUnlocked).toBeLessThanOrEqual(30);
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();

      for (const [lvKey, starVal] of Object.entries(meta.levelStars)) {
        const lv = Number(lvKey);
        expect(Number.isInteger(lv)).toBe(true);
        expect(lv).toBeGreaterThanOrEqual(1);
        expect(lv).toBeLessThanOrEqual(30);
        expect([1, 2, 3]).toContain(starVal);
      }

      const audioPrefs = readAudioPrefsFromStorage();
      expect(typeof audioPrefs.muted).toBe('boolean');
      assertFiniteNumber(audioPrefs.masterVolume, 'audioPrefs.masterVolume');
      expect(audioPrefs.masterVolume).toBeGreaterThanOrEqual(0);
      expect(audioPrefs.masterVolume).toBeLessThanOrEqual(1);

      const topRuns = await repo.listTopRuns(10);
      for (const entry of topRuns) {
        expect(entry.runId.length).toBeGreaterThan(0);
        assertFiniteNumber(entry.score, 'entry.score');
        expect(entry.score).toBeGreaterThanOrEqual(0);
        expect(entry.score).toBeLessThanOrEqual(1_000_000_000);
        assertFiniteNumber(entry.accuracy, 'entry.accuracy');
        expect(entry.accuracy).toBeGreaterThanOrEqual(0);
        expect(entry.accuracy).toBeLessThanOrEqual(1);
        expect(entry.maxLevel).toBeGreaterThanOrEqual(1);
        expect(entry.maxLevel).toBeLessThanOrEqual(30);
        if (entry.clearTimeSec !== undefined) {
          assertFiniteNumber(entry.clearTimeSec, 'entry.clearTimeSec');
          const fmt = formatClearTime(entry.clearTimeSec);
          expect(fmt).not.toContain('NaN');
          expect(fmt).not.toContain('Infinity');
        }
      }
    }

    // Regression test: "1_corrupt": 1 must NEVER overwrite valid "1": 3
    window.localStorage.removeItem(PROGRESS_STORAGE_KEY);
    window.localStorage.setItem(
      STARS_STORAGE_KEY,
      JSON.stringify({ '1': 3, '1_corrupt': 1, '2e1': 1 }),
    );
    window.localStorage.removeItem(LEGACY_RUN_STORAGE_KEY);
    expect(loadPersistedRunMeta().levelStars).toEqual({ 1: 3 });
  });

  it('fuzzes hostile NaN / Infinity / negative mutations on runStore and LeaderboardRepository without poisoning state', async () => {
    const store = useRunStore.getState();
    store.startRun();

    const hostileNums = [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      -500,
      0,
      1e308,
    ];

    for (const bad of hostileNums) {
      useRunStore.getState().setLevelIndex(bad);
      expect(useRunStore.getState().levelIndex).toBeGreaterThanOrEqual(1);
      expect(useRunStore.getState().levelIndex).toBeLessThanOrEqual(30);

      useRunStore.getState().recordLevelWin(
        bad,
        bad,
        bad,
        bad,
        bad as 1 | 2 | 3,
      );
      useRunStore.getState().recordBonusScore(bad, bad);

      const s = useRunStore.getState();
      assertFiniteNumber(s.score, 'runStore.score');
      assertFiniteNumber(s.totalClearTimeSec, 'runStore.totalClearTimeSec');
      assertFiniteNumber(s.cumulativeAccuracy(), 'runStore.cumulativeAccuracy');
      expect(s.cumulativeAccuracy()).toBeGreaterThanOrEqual(0);
      expect(s.cumulativeAccuracy()).toBeLessThanOrEqual(1);
      expect([1, 2, 3]).toContain(s.levelStars[s.levelIndex]);
    }

    const repo = new LocalStorageLeaderboardRepository();
    const saved = await repo.recordRun({
      runId: '   ',
      playerName: '   ',
      score: Number.POSITIVE_INFINITY,
      clearTimeSec: Number.NaN,
      accuracy: Number.NaN,
      maxLevel: Number.NaN,
      defeatedBoss: true,
      date: '',
    });
    assertFiniteNumber(saved.score, 'saved.score');
    assertFiniteNumber(saved.accuracy, 'saved.accuracy');
    expect(saved.maxLevel).toBe(1);
    expect(await repo.listTopRuns(Number.NaN)).toHaveLength(1);
  });

  it('survives QuotaExceededError, SecurityError throwing localStorage getter, and renders <App /> cleanly under corrupted storage', async () => {
    const quotaStorage: StorageLike = {
      getItem: () => {
        throw new DOMException('Blocked', 'SecurityError');
      },
      setItem: () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      },
      removeItem: () => {
        throw new DOMException('Blocked', 'SecurityError');
      },
    };
    const service = new LeaderboardService(
      new LocalStorageLeaderboardRepository({ storage: quotaStorage }),
    );
    const recorded = await service.recordRun({
      runId: 'quota-run-1',
      score: 1450,
      clearTimeSec: 28.5,
      accuracy: 0.97,
      maxLevel: 4,
    });
    expect(recorded?.score).toBe(1450);
    const fallbackRuns = await service.getTopRuns(5);
    expect(fallbackRuns).toHaveLength(1);
    expect(fallbackRuns[0].score).toBe(1450);
    await expect(service.clear()).resolves.toBeUndefined();

    window.localStorage.setItem(STARS_STORAGE_KEY, '{corrupted-stars');
    window.localStorage.setItem(LEGACY_RUN_STORAGE_KEY, '{"state":null');
    window.localStorage.setItem(AUDIO_STORAGE_KEY, '[1,2,3');
    window.localStorage.setItem(
      LEADERBOARD_STORAGE_KEY,
      JSON.stringify([
        {
          runId: 'huge-clear-time',
          score: 1e308,
          clearTimeSec: 1e308,
          accuracy: 0.95,
          maxLevel: 99,
          date: 'bad-date',
        },
      ]),
    );

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError', 'QuotaExceededError');
    });

    expect(() => useRunStore.getState().hydrateFromStorage()).not.toThrow();
    expect(() => useAudioStore.getState().hydrateFromStorage()).not.toThrow();
    expect(() => useAudioStore.getState().toggleMute()).not.toThrow();
    expect(() =>
      useRunStore.getState().recordLevelWin(500, 19.2, 45, 46, 3),
    ).not.toThrow();

    const { unmount } = render(<App />);
    expect(
      await screen.findByRole('heading', { name: /Typing Shark Web/i }),
    ).toBeTruthy();
    expect(await screen.findByTitle('Surface Shallows 1')).toBeTruthy();
    unmount();

    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException(
          "Failed to read the 'localStorage' property from 'Window'",
          'SecurityError',
        );
      },
    });
    try {
      expect(() => loadPersistedRunMeta()).not.toThrow();
      expect(() => readAudioPrefsFromStorage()).not.toThrow();
      expect(() => useRunStore.getState().resetStars()).not.toThrow();
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, 'localStorage', originalDescriptor);
      }
    }
  });
});
