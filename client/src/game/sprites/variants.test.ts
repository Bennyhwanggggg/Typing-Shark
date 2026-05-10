import { describe, it, expect } from 'vitest';
import { pickEnemyVisualKind } from './variants';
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
    it('returns greatWhite for id 0', () => {
      expect(pickEnemyVisualKind(0, 'shark')).toBe(SPRITE_KEYS.greatWhite);
    });

    it('returns hammerhead for id 1', () => {
      expect(pickEnemyVisualKind(1, 'shark')).toBe(SPRITE_KEYS.hammerhead);
    });

    it('returns tiger for id 2', () => {
      expect(pickEnemyVisualKind(2, 'shark')).toBe(SPRITE_KEYS.tiger);
    });

    it('returns jellyfish for id 3', () => {
      expect(pickEnemyVisualKind(3, 'shark')).toBe(SPRITE_KEYS.jellyfish);
    });

    it('cycles: id 4 returns same as id 0 (greatWhite)', () => {
      expect(pickEnemyVisualKind(4, 'shark')).toBe(pickEnemyVisualKind(0, 'shark'));
    });

    it('cycles: id 8 returns same as id 0 (greatWhite)', () => {
      expect(pickEnemyVisualKind(8, 'shark')).toBe(pickEnemyVisualKind(0, 'shark'));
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
      for (let id = 0; id < 8; id++) {
        const result = pickEnemyVisualKind(id, 'shark');
        expect(validKeys.has(result)).toBe(true);
      }
    });
  });
});
