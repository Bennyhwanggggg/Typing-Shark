/**
 * Scene-level multi-word prefix highlight tests for GameScene and BossScene.
 * Verifies that typing, narrowing, wrong-letter misses, Backspace widening,
 * Tab clear, enemy diver-collision, newly spawned enemies, and Shark Zapper
 * update word-pill highlights across ALL matching active targets simultaneously.
 */
import { describe, it, expect, vi } from 'vitest';
import type { Enemy } from '../entities/Enemy';
import { eventBus, type AudioSfxName } from '../eventBus';

vi.mock('phaser', () => {
  class FakeScene {
    constructor() {}
  }
  return {
    default: {
      Scene: FakeScene,
      Scale: { Events: { RESIZE: 'resize' } },
      Math: { Between: (a: number, b: number) => Math.floor((a + b) / 2) },
    },
    Scene: FakeScene,
  };
});

vi.mock('../entities/zapFx', () => ({
  playZapDeath: vi.fn(),
  sparkBurst: vi.fn(),
}));

const { GameScene } = await import('./GameScene');
const { BossScene } = await import('./BossScene');

function makeFakeEnemy(id: number, word: string, x: number): Enemy {
  const visual = { x, y: 200, destroy: vi.fn() } as unknown as Enemy['visual'];
  const enemy: Enemy = {
    id,
    word,
    x,
    type: word.length === 1 ? 'piranha' : 'shark',
    speed: 50,
    wigglePeriodMs: 300,
    visual,
    highlightedLength: 0,
    setProgress(len: number) {
      enemy.highlightedLength = len;
    },
    clearHighlight() {
      enemy.highlightedLength = 0;
    },
    stopMotion: vi.fn(),
    destroy: vi.fn(),
  };
  return enemy;
}

function setupGameScene(enemies: Enemy[]) {
  const scene = new GameScene();
  scene.init({
    level: {
      id: 'level-1',
      name: 'Test',
      durationSeconds: 60,
      spawnRate: 0,
      words: ['shark', 'shell', 'shore', 'coral'],
    },
  });
  // Attach minimal Phaser stubs required by input/update/flashScreen
  Object.assign(scene, {
    time: { now: 1000 },
    scale: { width: 800, height: 600 },
    tweens: { add: vi.fn(), pauseAll: vi.fn(), resumeAll: vi.fn() },
    add: {
      rectangle: () => ({
        setOrigin: () => ({ setDepth: () => ({ destroy: vi.fn() }) }),
      }),
    },
    input: { keyboard: { off: vi.fn() } },
  });
  scene.getEnemiesForTest().push(...enemies);
  return scene;
}

function sendKey(scene: object, ev: Partial<KeyboardEvent>): void {
  (scene as { onKey: (e: Partial<KeyboardEvent>) => void }).onKey(ev);
}

function setZapperCharge(scene: object, charge: number): void {
  (scene as { zapperSystem: { charge: number } }).zapperSystem.charge = charge;
}

function key(k: string): Partial<KeyboardEvent> {
  return { key: k, preventDefault: vi.fn() };
}

describe('GameScene — multi-word prefix highlight synchronization', () => {
  it('highlights all matching enemies simultaneously, narrows, widens on Backspace, and clears on completion', () => {
    const e1 = makeFakeEnemy(1, 'shark', 260);
    const e2 = makeFakeEnemy(2, 'shell', 180);
    const e3 = makeFakeEnemy(3, 'swim', 320);
    const e4 = makeFakeEnemy(4, 'coral', 220);
    const scene = setupGameScene([e1, e2, e3, e4]);

    sendKey(scene, key('s'));
    expect(scene.getTypedPrefixForTest()).toBe('s');
    expect([e1.highlightedLength, e2.highlightedLength, e3.highlightedLength, e4.highlightedLength]).toEqual([
      1, 1, 1, 0,
    ]);

    // 'h' narrows to 'shark' and 'shell'; 'swim' clears back to 0
    sendKey(scene, key('h'));
    expect(scene.getTypedPrefixForTest()).toBe('sh');
    expect([e1.highlightedLength, e2.highlightedLength, e3.highlightedLength, e4.highlightedLength]).toEqual([
      2, 2, 0, 0,
    ]);

    // Wrong key 'z' records miss and preserves highlights
    sendKey(scene, key('z'));
    expect(scene.getTypedPrefixForTest()).toBe('sh');
    expect([e1.highlightedLength, e2.highlightedLength]).toEqual([2, 2]);

    // 'a' narrows to 'shark'; 'shell' clears to 0
    sendKey(scene, key('a'));
    expect(scene.getTypedPrefixForTest()).toBe('sha');
    expect([e1.highlightedLength, e2.highlightedLength]).toEqual([3, 0]);

    // Backspace widens back to 'sh' so both 'shark' and 'shell' highlight 2 chars
    sendKey(scene, key('Backspace'));
    expect(scene.getTypedPrefixForTest()).toBe('sh');
    expect([e1.highlightedLength, e2.highlightedLength]).toEqual([2, 2]);

    // Complete 'shell' -> removed from active enemies, 'shark' clears back to 0
    sendKey(scene, key('e'));
    sendKey(scene, key('l'));
    sendKey(scene, key('l'));
    expect(scene.getTypedPrefixForTest()).toBe('');
    expect(scene.getEnemiesForTest().map((e) => e.id)).toEqual([1, 3, 4]);
    expect(e1.highlightedLength).toBe(0);
  });

  it('Tab clears entire typedPrefix and prevents default focus navigation', () => {
    const e1 = makeFakeEnemy(1, 'shark', 260);
    const e2 = makeFakeEnemy(2, 'shell', 180);
    const scene = setupGameScene([e1, e2]);

    sendKey(scene, key('s'));
    sendKey(scene, key('h'));
    expect([e1.highlightedLength, e2.highlightedLength]).toEqual([2, 2]);

    const tabEv = key('Tab');
    sendKey(scene, tabEv);
    expect(tabEv.preventDefault).toHaveBeenCalled();
    expect(scene.getTypedPrefixForTest()).toBe('');
    expect([e1.highlightedLength, e2.highlightedLength]).toEqual([0, 0]);
  });

  it('keeps typedPrefix when one matching enemy hits diver while another remains, then clears when last match hits diver', () => {
    const e1 = makeFakeEnemy(1, 'shark', 105); // will reach diver (x <= 110)
    const e2 = makeFakeEnemy(2, 'shell', 300);
    const e3 = makeFakeEnemy(3, 'coral', 400);
    const scene = setupGameScene([e1, e2, e3]);

    sendKey(scene, key('s'));
    sendKey(scene, key('h'));
    expect(scene.getTypedPrefixForTest()).toBe('sh');

    // Tick 1: e1 hits diver; e2 ('shell') still matches 'sh'
    scene.update(1000, 16);
    expect(scene.getTypedPrefixForTest()).toBe('sh');
    expect(e2.highlightedLength).toBe(2);

    // Move e2 into diver collision range; tick 2 clears prefix since only 'coral' remains
    e2.visual.x = 100;
    scene.update(1016, 16);
    expect(scene.getTypedPrefixForTest()).toBe('');
    expect(e3.highlightedLength).toBe(0);
  });

  it('preserves full energy on an empty screen and suppresses Space browser actions', () => {
    const scene = setupGameScene([]);
    setZapperCharge(scene, 100);
    const space = key(' ');
    sendKey(scene, space);
    expect(space.preventDefault).toHaveBeenCalled();
    expect(scene.getZapperChargeForTest()).toBe(100);
  });

  it('ignores held Space and Enter, pauses on Enter, and preserves energy while paused', () => {
    const scene = setupGameScene([makeFakeEnemy(1, 'shark', 240)]);
    setZapperCharge(scene, 100);
    sendKey(scene, { ...key(' '), repeat: true });
    expect(scene.getZapperChargeForTest()).toBe(100);
    sendKey(scene, key('Enter'));
    expect(scene.isPausedForTest()).toBe(true);
    sendKey(scene, { ...key('Enter'), repeat: true });
    expect(scene.isPausedForTest()).toBe(true);
    sendKey(scene, key(' '));
    expect(scene.getZapperChargeForTest()).toBe(100);
    sendKey(scene, key('Enter'));
    sendKey(scene, key(' '));
    expect(scene.getZapperChargeForTest()).toBe(0);
    expect(scene.getEnemiesForTest()).toHaveLength(0);
  });

  it('Shark Zapper discharge at 100% clears typedPrefix and zaps all enemies', () => {
    const e1 = makeFakeEnemy(1, 'shark', 240);
    const e2 = makeFakeEnemy(2, 'shell', 300);
    const scene = setupGameScene([e1, e2]);

    sendKey(scene, key('s'));
    sendKey(scene, key('h'));
    expect(scene.getTypedPrefixForTest()).toBe('sh');

    setZapperCharge(scene, 100);
    sendKey(scene, key(' '));

    expect(scene.getTypedPrefixForTest()).toBe('');
    expect(scene.getEnemiesForTest()).toHaveLength(0);
  });

  it('emits armor_break, jellyfish_zap, and school_cleared audio:sfx cues across specialty creatures', () => {
    const emitted: AudioSfxName[] = [];
    const onSfx = (p: { sfx: AudioSfxName }) => emitted.push(p.sfx);
    eventBus.on('audio:sfx', onSfx);

    try {
      // 1. Multi-word Hammerhead: plate 1 -> armor_break, plate 2 -> word_zap
      let plateBroken = false;
      const hammerhead = makeFakeEnemy(10, 'reef', 300);
      hammerhead.archetype = 'hammerhead';
      hammerhead.onPlateCompleted = () => {
        if (!plateBroken) {
          plateBroken = true;
          hammerhead.word = 'kelp';
          return {
            destroyed: false,
            newWord: 'kelp',
            knockbackAppliedPx: 32,
            zapperGainPct: 4,
            scoreMultiplier: 1,
          };
        }
        return {
          destroyed: true,
          newWord: '',
          knockbackAppliedPx: 0,
          zapperGainPct: 8,
          scoreMultiplier: 1.5,
        };
      };

      // 2. Electric Jellyfish -> jellyfish_zap
      const jelly = makeFakeEnemy(11, 'glow', 340);
      jelly.archetype = 'electric_jellyfish';
      jelly.onPlateCompleted = () => ({
        destroyed: true,
        newWord: '',
        knockbackAppliedPx: 0,
        zapperGainPct: 12,
        scoreMultiplier: 1.2,
      });

      // 3. Piranha school (2 members) -> school_cleared on final member
      const pA = makeFakeEnemy(12, 'a', 260);
      pA.archetype = 'piranha';
      pA.schoolId = 77;
      pA.onPlateCompleted = () => ({
        destroyed: true,
        newWord: '',
        knockbackAppliedPx: 0,
        zapperGainPct: 2,
        scoreMultiplier: 1,
      });
      const pB = makeFakeEnemy(13, 'b', 280);
      pB.archetype = 'piranha';
      pB.schoolId = 77;
      pB.onPlateCompleted = () => ({
        destroyed: true,
        newWord: '',
        knockbackAppliedPx: 0,
        zapperGainPct: 2,
        scoreMultiplier: 1,
      });

      const scene = setupGameScene([hammerhead, jelly, pA, pB]);
      (scene as unknown as { schoolTracker: { registerSchool: (id: number, n: number) => void } })
        .schoolTracker.registerSchool(77, 2);

      for (const ch of 'reef') sendKey(scene, key(ch));
      expect(emitted).toContain('armor_break');

      for (const ch of 'kelp') sendKey(scene, key(ch));
      expect(emitted).toContain('word_zap');

      for (const ch of 'glow') sendKey(scene, key(ch));
      expect(emitted).toContain('jellyfish_zap');

      sendKey(scene, key('a'));
      expect(emitted).not.toContain('school_cleared');
      sendKey(scene, key('b'));
      expect(emitted).toContain('school_cleared');

      // 4. Zapper clearing a piranha school also emits school_cleared
      emitted.length = 0;
      const zP = makeFakeEnemy(14, 'c', 250);
      zP.archetype = 'piranha';
      zP.schoolId = 88;
      scene.getEnemiesForTest().push(zP);
      (scene as unknown as { schoolTracker: { registerSchool: (id: number, n: number) => void } })
        .schoolTracker.registerSchool(88, 1);
      setZapperCharge(scene, 100);
      sendKey(scene, key(' '));
      expect(emitted).toContain('zapper_discharge');
      expect(emitted).toContain('school_cleared');
    } finally {
      eventBus.off('audio:sfx', onSfx);
    }
  });
});

describe('BossScene — multi-word torpedo prefix matching', () => {
  it('highlights multiple matching torpedoes simultaneously and deflects on completion', () => {
    const bossScene = new BossScene();
    Object.assign(bossScene, {
      time: { now: 1000 },
      scale: { width: 800, height: 600 },
      boss: { x: 700, y: 300 },
      tweens: { add: vi.fn() },
      add: {
        rectangle: () => ({
          setOrigin: () => ({ setDepth: () => ({ destroy: vi.fn() }) }),
        }),
      },
      input: { keyboard: { off: vi.fn() } },
    });

    function makeTorpedo(id: number, word: string, x: number) {
      let typedStr = '';
      let remainStr = word;
      let typedVis = false;
      let remainVis = true;
      return {
        id,
        word,
        x,
        speed: 60,
        highlightedLength: 0,
        container: { x, y: 200, destroy: vi.fn() },
        typed: {
          get text() { return typedStr; },
          get visible() { return typedVis; },
          setText: (s: string) => { typedStr = s; },
          setVisible: (v: boolean) => { typedVis = v; },
          setColor: vi.fn(),
        },
        remain: {
          get text() { return remainStr; },
          get visible() { return remainVis; },
          setText: (s: string) => { remainStr = s; },
          setVisible: (v: boolean) => { remainVis = v; },
        },
        bg: { setStrokeStyle: vi.fn() },
      };
    }

    const p1 = makeTorpedo(1, 'shark', 300);
    const p2 = makeTorpedo(2, 'shoal', 220);
    const p3 = makeTorpedo(3, 'coral', 400);
    bossScene.getProjectilesForTest().push(
      p1 as never,
      p2 as never,
      p3 as never,
    );

    sendKey(bossScene, key('s'));
    sendKey(bossScene, key('h'));
    expect(bossScene.getTypedPrefixForTest()).toBe('sh');
    expect([p1.highlightedLength, p2.highlightedLength, p3.highlightedLength]).toEqual([2, 2, 0]);
    expect([p1.typed.text, p2.typed.text]).toEqual(['sh', 'sh']);

    // Complete 'shoal' -> deflected, 'shark' highlight resets to 0
    sendKey(bossScene, key('o'));
    expect([p1.highlightedLength, p2.highlightedLength]).toEqual([0, 3]);
    sendKey(bossScene, key('a'));
    sendKey(bossScene, key('l'));

    expect(bossScene.getTypedPrefixForTest()).toBe('');
    expect(bossScene.getProjectilesForTest().map((p) => p.id)).toEqual([1, 3]);
    expect(p1.highlightedLength).toBe(0);
  });
});
