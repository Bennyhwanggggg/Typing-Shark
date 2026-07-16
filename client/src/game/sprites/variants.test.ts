import { describe, it, expect } from 'vitest';
import {
  pickEnemyVisualKind,
  resolveEnemyVisual,
  SHARK_SHAPES,
  DRIFTER_SHAPES,
} from './variants';
import { SPRITE_KEYS } from './svg';

describe('pickEnemyVisualKind', () => {
  describe('piranha type', () => {
    it('always returns piranha key regardless of id', () => {
      for (const id of [0, 1, 2, 3, 7, 99, -5]) {
        expect(pickEnemyVisualKind(id, 'piranha')).toBe(SPRITE_KEYS.piranha);
      }
    });
  });

  describe('shark type', () => {
    it('cycles the shark-shape pool by |id| % pool size', () => {
      expect(pickEnemyVisualKind(0, 'shark')).toBe(SHARK_SHAPES[0]);
      expect(pickEnemyVisualKind(1, 'shark')).toBe(SHARK_SHAPES[1]);
      expect(pickEnemyVisualKind(SHARK_SHAPES.length, 'shark')).toBe(SHARK_SHAPES[0]);
    });

    it('handles negative ids via Math.abs', () => {
      expect(pickEnemyVisualKind(-1, 'shark')).toBe(pickEnemyVisualKind(1, 'shark'));
      expect(pickEnemyVisualKind(-3, 'shark')).toBe(pickEnemyVisualKind(3, 'shark'));
    });

    it('ids 0..7 cover at least 3 distinct variants', () => {
      const variants = new Set(
        Array.from({ length: 8 }, (_, i) => pickEnemyVisualKind(i, 'shark')),
      );
      expect(variants.size).toBeGreaterThanOrEqual(3);
    });

    it('all returned values are valid SPRITE_KEYS values', () => {
      const validKeys = new Set(Object.values(SPRITE_KEYS));
      for (let id = 0; id < 12; id++) {
        expect(validKeys.has(pickEnemyVisualKind(id, 'shark'))).toBe(true);
      }
    });
  });
});

// Regression for change 0016: every resolved sprite key must be a texture key
// registered in PreloadScene, or Phaser renders __MISSING (invisible enemy).
// PreloadScene loads every key in SPRITE_KEYS, so membership there is the check.
const REGISTERED = new Set<string>(Object.values(SPRITE_KEYS));

describe('resolveEnemyVisual', () => {
  const sharkVariants = ['blue', 'orange', 'green'] as const;

  it('every variant/id resolves to a registered texture key', () => {
    for (const v of [...sharkVariants, 'jelly'] as const) {
      for (let id = 0; id < 30; id++) {
        const { spriteKey } = resolveEnemyVisual(v, id);
        expect(
          REGISTERED.has(spriteKey),
          `Variant '${v}' id ${id} → '${spriteKey}' is NOT a registered texture key`,
        ).toBe(true);
      }
    }
  });

  it('shark variants draw from the shark-shape pool', () => {
    const pool = new Set<string>(SHARK_SHAPES);
    for (const v of sharkVariants) {
      for (let id = 0; id < 12; id++) {
        expect(pool.has(resolveEnemyVisual(v, id).spriteKey)).toBe(true);
      }
    }
  });

  it('jelly variant draws from the drifter pool', () => {
    const pool = new Set<string>(DRIFTER_SHAPES);
    for (let id = 0; id < 12; id++) {
      expect(pool.has(resolveEnemyVisual('jelly', id).spriteKey)).toBe(true);
    }
  });

  it('is deterministic in id', () => {
    expect(resolveEnemyVisual('blue', 5)).toEqual(resolveEnemyVisual('blue', 5));
  });
});
