import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => {
  const makeMockDisplayObj = (extra: Record<string, unknown> = {}) => {
    const obj: Record<string, unknown> = {
      x: 0,
      y: 0,
      width: 40,
      height: 33,
      visible: true,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      text: '',
      setOrigin: vi.fn(() => obj),
      setScale: vi.fn((sx: number, sy?: number) => {
        obj.scaleX = sx;
        obj.scaleY = sy ?? sx;
        return obj;
      }),
      setVisible: vi.fn((v: boolean) => {
        obj.visible = v;
        return obj;
      }),
      setAlpha: vi.fn((a: number) => {
        obj.alpha = a;
        return obj;
      }),
      setDepth: vi.fn(() => obj),
      setBlendMode: vi.fn(() => obj),
      setStrokeStyle: vi.fn(() => obj),
      setFillStyle: vi.fn(() => obj),
      setRounded: vi.fn(() => obj),
      setSize: vi.fn((w: number, h: number) => {
        obj.width = w;
        obj.height = h;
        return obj;
      }),
      setPosition: vi.fn((nx: number, ny: number) => {
        obj.x = nx;
        obj.y = ny;
        return obj;
      }),
      setX: vi.fn((nx: number) => {
        obj.x = nx;
        return obj;
      }),
      setY: vi.fn((ny: number) => {
        obj.y = ny;
        return obj;
      }),
      setText: vi.fn((s: string) => {
        obj.text = s;
        obj.width = s.length * 12.6;
        return obj;
      }),
      setColor: vi.fn(() => obj),
      setTint: vi.fn(() => obj),
      clearTint: vi.fn(() => obj),
      destroy: vi.fn(),
      ...extra,
    };
    return obj;
  };

  class MockScene {
    scale = {
      width: 1280,
      height: 720,
      on: vi.fn(),
      off: vi.fn(),
    };
    textures = {
      exists: vi.fn(() => false),
      addCanvas: vi.fn(),
      get: vi.fn(),
    };
    input = {
      keyboard: {
        on: vi.fn(),
        off: vi.fn(),
      },
    };
    events = {
      once: vi.fn(),
    };
    tweens = {
      add: vi.fn(),
      killTweensOf: vi.fn(),
    };
    add = {
      image: vi.fn((x: number, y: number, key: string) =>
        makeMockDisplayObj({ x, y, texture: { key } }),
      ),
      rectangle: vi.fn((x: number, y: number, w: number, h: number) =>
        makeMockDisplayObj({ x, y, width: w, height: h }),
      ),
      circle: vi.fn((x: number, y: number, r: number) =>
        makeMockDisplayObj({ x, y, width: r * 2, height: r * 2 }),
      ),
      text: vi.fn((x: number, y: number, str: string) =>
        makeMockDisplayObj({ x, y, text: str, width: str.length * 12.6 }),
      ),
      container: vi.fn((x: number, y: number, list: unknown[] = []) =>
        makeMockDisplayObj({
          x,
          y,
          list: [...list],
          add: vi.fn(function (this: { list: unknown[] }, child: unknown) {
            this.list.push(child);
          }),
        }),
      ),
      graphics: vi.fn(() => ({
        clear: vi.fn(),
        fillStyle: vi.fn(),
        lineStyle: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        closePath: vi.fn(),
        fillPath: vi.fn(),
        strokePath: vi.fn(),
        setDepth: vi.fn(),
        setBlendMode: vi.fn(),
        destroy: vi.fn(),
      })),
    };
  }

  return {
    default: {
      Scene: MockScene,
      BlendModes: { ADD: 1 },
      Scenes: { Events: { SHUTDOWN: 'shutdown' } },
      WEBGL: 2,
    },
  };
});

import { eventBus } from '../eventBus';
import {
  ALL_CLAM_TEXTURE_KEYS,
  CLAM_OPEN_ANIM_DURATION_SEC,
  evaluateClamOpenPose,
} from '../rendering/ClamSprites';
import {
  BONUS_CLAM_COUNT,
  CLAM_PEARL_POINTS,
  type BonusStageSummary,
} from '../systems/ClamBonus';
import { BonusScene } from './BonusScene';

describe('ClamSprites — hinged opening pose & registered texture keys', () => {
  it('defines 7 distinct HiDPI clam & pearl texture keys and smooth hinged opening transition', () => {
    expect(new Set(ALL_CLAM_TEXTURE_KEYS).size).toBe(7);

    const start = evaluateClamOpenPose(0);
    expect(start.closedVisible).toBe(true);
    expect(start.openVisible).toBe(false);
    expect(start.pearlScale).toBe(0);

    const mid = evaluateClamOpenPose(CLAM_OPEN_ANIM_DURATION_SEC * 0.55);
    expect(mid.closedVisible).toBe(false);
    expect(mid.openVisible).toBe(true);
    expect(mid.upperLidScaleY).toBeGreaterThan(0.3);
    expect(mid.pearlScale).toBeGreaterThan(0.4);

    const end = evaluateClamOpenPose(CLAM_OPEN_ANIM_DURATION_SEC);
    expect(end.done).toBe(true);
    expect(end.closedVisible).toBe(false);
    expect(end.openVisible).toBe(true);
    expect(end.upperLidScaleY).toBe(1);
    expect(end.pearlScale).toBe(1);
  });
});

describe('BonusScene — 24 single-letter clams, R5 keydown dedup, 0 empty pts & pearl popups', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens empty clams with 0 pts and NO +pts popup, and opens pearl clams with +150 PEARL! popup & SFX', () => {
    const sfxEvents: string[] = [];
    const onSfx = (p: { sfx: string }) => sfxEvents.push(p.sfx);
    eventBus.on('audio:sfx', onSfx);

    try {
      const scene = new BonusScene();
      scene.init({ zoneNumber: 2, seed: 2026 });
      scene.create();

      const snap0 = scene.getBonusSnapshotForTest();
      expect(snap0.totalClams).toBe(BONUS_CLAM_COUNT);
      expect(snap0.totalPearls).toBeGreaterThanOrEqual(5);
      expect(snap0.totalPearls).toBeLessThanOrEqual(7);
      expect(snap0.clams.filter((c) => c.pillVisible)).toHaveLength(BONUS_CLAM_COUNT);
      expect(new Set(snap0.clams.map((c) => c.word)).size).toBe(BONUS_CLAM_COUNT);
      for (const c of snap0.clams) {
        expect(c.word).toMatch(/^[a-z]$/);
      }

      // 1. Open an empty clam in one keystroke (replaying exact KeyboardEvent twice for R5 check)
      const emptyTarget = snap0.clams.find((c) => c.status === 'active' && !c.hasPearl)!;
      const emptyEv = { key: emptyTarget.word } as KeyboardEvent;
      scene.onKey(emptyEv);
      scene.onKey(emptyEv);

      const snapAfterEmpty = scene.getBonusSnapshotForTest();
      expect(snapAfterEmpty.clamsOpened).toBe(1);
      expect(snapAfterEmpty.pearlsFound).toBe(0);
      expect(snapAfterEmpty.shellPoints).toBe(0);
      expect(snapAfterEmpty.totalBonusPoints).toBe(0);
      expect(snapAfterEmpty.activePopups).toEqual([]);
      expect(sfxEvents).toEqual(['clam_open']);

      // 2. Open a pearl clam in one keystroke -> +150 pts + "+150 PEARL!" popup + pearl_found SFX
      const pearlTarget = snapAfterEmpty.clams.find(
        (c) => c.status === 'active' && c.hasPearl,
      )!;
      const pearlEv = { key: pearlTarget.word } as KeyboardEvent;
      scene.onKey(pearlEv);
      scene.onKey(pearlEv);

      const snapAfterPearl = scene.getBonusSnapshotForTest();
      expect(snapAfterPearl.clamsOpened).toBe(2);
      expect(snapAfterPearl.pearlsFound).toBe(1);
      expect(snapAfterPearl.shellPoints).toBe(0);
      expect(snapAfterPearl.pearlBonusPoints).toBe(CLAM_PEARL_POINTS);
      expect(snapAfterPearl.totalBonusPoints).toBe(CLAM_PEARL_POINTS);
      expect(snapAfterPearl.activePopups).toEqual([`+${CLAM_PEARL_POINTS} PEARL!`]);
      expect(sfxEvents).toEqual(['clam_open', 'clam_open', 'pearl_found']);
    } finally {
      eventBus.off('audio:sfx', onSfx);
    }
  });

  it('halts timer on Escape pause and dispatches bonus:ended on timer expiry', () => {
    let endedSummary: BonusStageSummary | null = null;
    const onEnded = (s: BonusStageSummary) => {
      endedSummary = s;
    };
    eventBus.on('bonus:ended', onEnded);

    try {
      const scene = new BonusScene();
      scene.init({ zoneNumber: 1, seed: 88, durationSec: 5 });
      scene.create();

      scene.onKey({ key: 'Escape', preventDefault: vi.fn() } as unknown as KeyboardEvent);
      expect(scene.getBonusSnapshotForTest().paused).toBe(true);
      scene.update(100, 50);
      scene.update(150, 50);
      expect(scene.getBonusSnapshotForTest().remainingSec).toBe(5);

      scene.onKey({ key: 'Escape', preventDefault: vi.fn() } as unknown as KeyboardEvent);
      expect(scene.getBonusSnapshotForTest().paused).toBe(false);

      for (let frame = 0; frame < 130; frame++) {
        scene.update(200 + frame * 50, 50);
      }

      expect(endedSummary).not.toBeNull();
      expect(endedSummary!.endReason).toBe('timeout');
      expect(endedSummary!.remainingSec).toBe(0);
    } finally {
      eventBus.off('bonus:ended', onEnded);
    }
  });
});
