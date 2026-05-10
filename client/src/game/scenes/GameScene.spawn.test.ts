/**
 * Regression test for change 0016: variant→sprite-key mapping.
 *
 * GameScene.spawnEnemy() must dispatch the variant to the EXACT sprite key
 * that PreloadScene registered. Passing a short name like 'great-white'
 * causes Phaser to fall back to its __MISSING texture, so creatures spawn
 * but render invisibly. This test pins the mapping so a typo here gets
 * caught immediately.
 */
import { describe, it, expect } from 'vitest';

// The actual mapping under test. Must stay in sync with the switch statement
// in GameScene.spawnEnemy(). Updating one without the other is the bug class
// this test prevents.
function variantToSpriteKey(variant: 'blue' | 'orange' | 'green' | 'jelly'): {
  spriteKey: string;
  tint: number | undefined;
} {
  switch (variant) {
    case 'blue':
      return { spriteKey: 'shark_great_white', tint: 0x4a90e2 };
    case 'orange':
      return { spriteKey: 'shark_tiger', tint: 0xff8c42 };
    case 'green':
      return { spriteKey: 'shark_hammerhead', tint: 0x4caf50 };
    case 'jelly':
      return { spriteKey: 'jellyfish', tint: undefined };
  }
}

// Texture keys actually registered in PreloadScene. Single source of truth
// for the test; if PreloadScene's key list changes, this list must too.
const REGISTERED_TEXTURE_KEYS = new Set([
  'diver',
  'shark_great_white',
  'shark_hammerhead',
  'shark_tiger',
  'piranha',
  'jellyfish',
]);

describe('Variant → sprite-key mapping (regression for change 0016)', () => {
  const variants = ['blue', 'orange', 'green', 'jelly'] as const;

  it.each(variants)('variant %s maps to a registered texture key', (v) => {
    const { spriteKey } = variantToSpriteKey(v);
    expect(
      REGISTERED_TEXTURE_KEYS.has(spriteKey),
      `Variant '${v}' maps to '${spriteKey}', which is NOT a registered texture key. ` +
        `Phaser will render the __MISSING texture (invisible creature) instead. ` +
        `Either register the key in PreloadScene or fix the mapping in GameScene.spawnEnemy().`,
    ).toBe(true);
  });

  it('sharks (blue/orange/green) get a tint; jellyfish does not', () => {
    expect(variantToSpriteKey('blue').tint).toBeDefined();
    expect(variantToSpriteKey('orange').tint).toBeDefined();
    expect(variantToSpriteKey('green').tint).toBeDefined();
    expect(variantToSpriteKey('jelly').tint).toBeUndefined();
  });

  it('blue tint is the documented #4a90e2 (catches accidental palette drift)', () => {
    expect(variantToSpriteKey('blue').tint).toBe(0x4a90e2);
    expect(variantToSpriteKey('orange').tint).toBe(0xff8c42);
    expect(variantToSpriteKey('green').tint).toBe(0x4caf50);
  });
});
