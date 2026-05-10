/**
 * Regression test for the bug where Phaser auto-starts the scene chain
 * (BootScene → PreloadScene → GameScene) at engine boot WITHOUT level data,
 * causing GameScene.init to throw on `data.level.words`.
 *
 * Phaser tries to detect canvas features at module load, which crashes in
 * jsdom — so we mock the entire `phaser` module to a minimal Scene base class.
 */
import { describe, it, expect, vi } from 'vitest';

vi.mock('phaser', () => {
  class FakeScene {
    constructor(_cfg: unknown) {}
  }
  return { default: { Scene: FakeScene }, Scene: FakeScene };
});

// Imports MUST come after vi.mock so the mock applies.
const { GameScene } = await import('./GameScene');
const { BootScene } = await import('./BootScene');

describe('Scene init guards (regression: Phaser auto-start without data)', () => {
  it('GameScene.init() with no data is a no-op (no throw)', () => {
    const scene = new GameScene();
    expect(() => scene.init()).not.toThrow();
    expect(() => scene.init(undefined)).not.toThrow();
    expect(() => scene.init({})).not.toThrow();
  });

  it('GameScene.init() with data.level === undefined is a no-op (no throw)', () => {
    const scene = new GameScene();
    expect(() => scene.init({ level: undefined })).not.toThrow();
  });

  it('BootScene.create() without level data does NOT chain into PreloadScene', () => {
    const boot = new BootScene();
    const startSpy = vi.fn();
    // @ts-expect-error – injecting a partial Phaser.Scenes.ScenePlugin for the test
    boot.scene = { start: startSpy };

    boot.init({});
    boot.create();

    expect(startSpy).not.toHaveBeenCalled();
  });

  it('BootScene.create() WITH level data chains into PreloadScene with the level', () => {
    const boot = new BootScene();
    const startSpy = vi.fn();
    // @ts-expect-error – partial scene plugin injection
    boot.scene = { start: startSpy };

    const level = {
      id: 'level-1',
      name: 'Test',
      durationSeconds: 60,
      spawnRate: 0.8,
      words: ['shark', 'fish'],
    };

    boot.init({ level });
    boot.create();

    expect(startSpy).toHaveBeenCalledWith('PreloadScene', { level });
  });
});
