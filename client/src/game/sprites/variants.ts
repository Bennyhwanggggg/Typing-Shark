/**
 * Variant picker — deterministic visual selection for enemies.
 *
 * Visual variety is intentionally decoupled from the spawn *variant* (which
 * drives word-length affinity + speed, see SpawnSystem). A single spawn variant
 * therefore renders as many different creature shapes across a level, which is
 * what makes the aquarium feel varied instead of "the same three recoloured
 * sharks". All returned keys are registered in PreloadScene (regression R3).
 */
import { SPRITE_KEYS } from './svg';
import type { SpriteKey } from './svg';

/** Word-carrying predators — used for the blue/orange/green shark variants. */
export const SHARK_SHAPES: readonly SpriteKey[] = [
  SPRITE_KEYS.greatWhite,
  SPRITE_KEYS.tiger,
  SPRITE_KEYS.hammerhead,
  SPRITE_KEYS.mako,
  SPRITE_KEYS.swordfish,
  SPRITE_KEYS.eel,
] as const;

/** Slow "drifter" creatures — used for the jelly variant. */
export const DRIFTER_SHAPES: readonly SpriteKey[] = [
  SPRITE_KEYS.jellyfish,
  SPRITE_KEYS.octopus,
  SPRITE_KEYS.pufferfish,
] as const;

/**
 * Legacy fallback used by entity factories when GameScene doesn't override the
 * sprite key.
 * - `type === 'piranha'` → always `'piranha'`
 * - `type === 'shark'`   → cycles the shark-shape pool by `Math.abs(id) % n`
 */
export function pickEnemyVisualKind(id: number, type: 'shark' | 'piranha'): SpriteKey {
  if (type === 'piranha') return SPRITE_KEYS.piranha;
  return SHARK_SHAPES[Math.abs(id) % SHARK_SHAPES.length];
}

export type SpawnVariant = 'blue' | 'orange' | 'green' | 'jelly';

/**
 * Resolve the sprite key for a spawned enemy from its variant + id.
 * Deterministic in `id` so tests and replays are stable. No tint is applied —
 * the sprites carry their own natural colours, which reads sharper than a flat
 * multiply-tint over a detailed sprite.
 */
export function resolveEnemyVisual(variant: SpawnVariant, id: number): { spriteKey: SpriteKey } {
  const i = Math.abs(id);
  if (variant === 'jelly') {
    return { spriteKey: DRIFTER_SHAPES[i % DRIFTER_SHAPES.length] };
  }
  // blue / orange / green all draw from the shark-shape pool but at different
  // offsets so co-spawned variants tend to look different from each other.
  const offset = variant === 'blue' ? 0 : variant === 'orange' ? 2 : 4;
  return { spriteKey: SHARK_SHAPES[(i + offset) % SHARK_SHAPES.length] };
}
