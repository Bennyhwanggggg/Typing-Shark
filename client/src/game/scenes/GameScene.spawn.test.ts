/**
 * Regression test for change 0016 (variant->sprite-key mapping) +
 * TSG-9 100-spawn zero-WordPill-overlap verification at ~1.5x creature & 21px pill scale.
 */
import { describe, it, expect, vi } from 'vitest';

vi.mock('phaser', () => {
  class FakeScene {
    constructor() {}
  }
  return {
    default: {
      Scene: FakeScene,
      WEBGL: 2,
      CANVAS: 1,
      BlendModes: { ADD: 1 },
      Scale: { Events: { RESIZE: 'resize' } },
      Scenes: { Events: { SHUTDOWN: 'shutdown' } },
    },
    Scene: FakeScene,
  };
});

import { resolveEnemyVisual } from '../sprites/variants';
import { SPRITE_KEYS } from '../sprites/svg';
import { ALL_CREATURE_KEYS, CREATURE_ARCHETYPES } from '../creatures/archetypes';
import { LANE_COUNT, SPAWN_DECONFLICT_WINDOW_PX } from '../creatures/lanePicker';
import {
  WORD_PILL_DEFAULT_FONT_PX,
  WORD_PILL_FIN_CLEARANCE_PX,
} from '../rendering/CreatureRig';

const { pickDeconflictedSpawnY } = await import('./GameScene');

const REGISTERED_TEXTURE_KEYS = new Set<string>(Object.values(SPRITE_KEYS));

describe('Variant → sprite-key mapping (regression for change 0016)', () => {
  const variants = ['blue', 'orange', 'green', 'jelly'] as const;

  it.each(variants)('variant %s resolves only to registered texture keys', (v) => {
    for (let id = 0; id < 30; id++) {
      const { spriteKey } = resolveEnemyVisual(v, id);
      expect(
        REGISTERED_TEXTURE_KEYS.has(spriteKey),
        `Variant '${v}' id ${id} maps to '${spriteKey}', which is NOT a registered ` +
          `texture key. Phaser will render the __MISSING texture (invisible creature). ` +
          `Register it in PreloadScene/SPRITE_KEYS or fix resolveEnemyVisual().`,
      ).toBe(true);
    }
  });

  it('produces visual variety within a single variant (>=3 distinct shapes over 12 ids)', () => {
    const shapes = new Set(
      Array.from({ length: 12 }, (_, id) => resolveEnemyVisual('blue', id).spriteKey),
    );
    expect(shapes.size).toBeGreaterThanOrEqual(3);
  });
});

describe('GameScene.pickDeconflictedSpawnY — 100-spawn zero-WordPill-overlap at 1.5x creature & 21px pill scale', () => {
  it('produces zero overlapping 21px WordPill bounding boxes across 100 mixed-species spawns', () => {
    const viewportW = 1280;
    const viewportH = 720;
    const sampleWords = [
      'reef',
      'coral',
      'barracuda',
      'hammerhead',
      'bioluminesce',
      'leviathan',
      'hydrothermal',
      'abyssal',
    ];

    let seed = 8675309;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    interface SimEnemy {
      x: number;
      visual: { y: number };
      rig: { logicalHeight: number; logicalWidth: number };
      pillWidth: number;
      pillHeight: number;
      pillCenterY: number;
    }

    const active: SimEnemy[] = [];
    const pillHeight = WORD_PILL_DEFAULT_FONT_PX + 12; // 33px

    for (let i = 0; i < 100; i++) {
      // Advance active enemies leftward between spawns so up to 5 coexist in the right spawn zone
      for (const e of active) {
        e.x -= 82;
      }
      while (active.length > 0 && active[0].x < 90) {
        active.shift();
      }

      const archetypeKey = ALL_CREATURE_KEYS[i % ALL_CREATURE_KEYS.length];
      const def = CREATURE_ARCHETYPES[archetypeKey];
      const word = sampleWords[i % sampleWords.length];
      const pillWidth = Math.max(Math.ceil(word.length * 12.6 + 3) + 24, 36);

      const nearBefore = active.filter((e) => e.x > viewportW - SPAWN_DECONFLICT_WINDOW_PX);
      const y = pickDeconflictedSpawnY(viewportH, viewportW, active, rng);
      expect(y).toBeGreaterThanOrEqual(158);
      expect(y).toBeLessThanOrEqual(viewportH - 96);

      const spawnX = viewportW + 68;
      const pillOffset = -Math.round(def.height / 2) - WORD_PILL_FIN_CLEARANCE_PX;
      const pillCenterY = y + pillOffset;

      // Verify Lane 0 WordPills clear even a wrapped 2-row 68px HUD bar (pillTop >= 72px on 82px Anglerfish)
      expect(pillCenterY - pillHeight / 2).toBeGreaterThanOrEqual(72);

      // Verify the newly spawned creature's WordPill never overlaps its own dorsal fin/body
      const pillBottom = pillCenterY + pillHeight / 2;
      const bodyTop = y - def.height / 2;
      expect(pillBottom).toBeLessThan(bodyTop);

      // Verify zero 2D AABB overlap against every active creature's WordPill when lanes aren't oversaturated
      if (nearBefore.length < LANE_COUNT) {
        for (const other of nearBefore) {
          const xOverlap =
            Math.abs(spawnX - other.x) < (pillWidth + other.pillWidth) / 2;
          const yOverlap =
            Math.abs(pillCenterY - other.pillCenterY) <
            (pillHeight + other.pillHeight) / 2;
          expect(
            xOverlap && yOverlap,
            `Spawn #${i} (${archetypeKey} '${word}' at y=${y}, pillY=${pillCenterY}) overlapped existing pill at x=${other.x}, pillY=${other.pillCenterY}`,
          ).toBe(false);
        }
      }

      active.push({
        x: spawnX,
        visual: { y },
        rig: { logicalHeight: def.height, logicalWidth: def.width },
        pillWidth,
        pillHeight,
        pillCenterY,
      });
    }
  });
});
