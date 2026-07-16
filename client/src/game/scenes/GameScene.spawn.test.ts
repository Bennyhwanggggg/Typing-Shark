/**
 * Regression test for change 0016: variant→sprite-key mapping.
 *
 * GameScene.spawnEnemy() resolves a spawned shark's texture via
 * resolveEnemyVisual(). Every key it returns MUST be one PreloadScene
 * registered, or Phaser falls back to its __MISSING texture and the creature
 * renders invisibly. PreloadScene loads a texture for every key in SPRITE_KEYS
 * (it iterates SPRITE_BUILDERS), so membership in SPRITE_KEYS is the contract.
 */
import { describe, it, expect } from 'vitest';
import { resolveEnemyVisual } from '../sprites/variants';
import { SPRITE_KEYS } from '../sprites/svg';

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
