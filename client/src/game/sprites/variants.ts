/**
 * Variant picker — deterministic visual kind selection for enemies.
 */
import { SPRITE_KEYS } from './svg';
import type { SpriteKey } from './svg';

const SHARK_VARIANTS = [
  SPRITE_KEYS.greatWhite,
  SPRITE_KEYS.hammerhead,
  SPRITE_KEYS.tiger,
  SPRITE_KEYS.jellyfish,
] as const;

/**
 * Returns the sprite key to use for a given enemy.
 * - `type === 'piranha'` → always `'piranha'`
 * - `type === 'shark'`   → cycles [greatWhite, hammerhead, tiger, jellyfish] by `Math.abs(id) % 4`
 */
export function pickEnemyVisualKind(id: number, type: 'shark' | 'piranha'): SpriteKey {
  if (type === 'piranha') return SPRITE_KEYS.piranha;
  return SHARK_VARIANTS[Math.abs(id) % SHARK_VARIANTS.length];
}
