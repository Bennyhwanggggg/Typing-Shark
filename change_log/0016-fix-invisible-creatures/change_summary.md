# 0016 — Fix invisible sea creatures (variant→sprite-key bug)

## What changed
Fixed a P0 visual regression introduced in change 0014: all sharks and jellies were spawning but rendering invisibly (Phaser `__MISSING` texture fallback) because `GameScene.spawnEnemy()` passed short variant names (`'great-white'`, `'tiger'`, `'hammerhead'`, `'jelly'`) instead of the actual texture keys registered in `PreloadScene` (`'shark_great_white'`, `'shark_tiger'`, `'shark_hammerhead'`, `'jellyfish'`).

## Why
Live-Chrome inspection after the user reported "all the shark and sea creature has disappeared" showed enemies were being created (`enemyCount: 2`) and moving across the screen, but each enemy's image had `visualKey: "__MISSING"`. Phaser silently falls back to its missing-texture placeholder when a sprite key is unknown, so there was no console error — just blank space where every shark should have been.

The 4-key mismatch slipped through because:
- `Shark.ts`'s internal `KEY_TO_SIZE` lookup tolerantly defaulted to `'greatWhite'` for unknown keys, so sizing didn't crash.
- The 17-test SpawnSystem suite was logic-only and didn't touch real Phaser textures.
- The Playwright run-flow smoke for change 0013 forced `endMatch(true)` directly and never inspected a live enemy's `visualKey`.

## How
- `client/src/game/scenes/GameScene.ts` — `spawnEnemy()` switch maps each variant to the correct registered key:
  - `blue` → `'shark_great_white'` (was `'great-white'`)
  - `orange` → `'shark_tiger'` (was `'tiger'`)
  - `green` → `'shark_hammerhead'` (was `'hammerhead'`)
  - `jelly` → `'jellyfish'` (was `'jelly'`)
- `client/src/game/scenes/GameScene.spawn.test.ts` (NEW) — 6 regression tests pinning the mapping. Holds a `REGISTERED_TEXTURE_KEYS` set as the single source of truth and asserts every variant's `spriteKey` is a member, with a verbose error message that points future debuggers at PreloadScene + spawnEnemy.

## Files affected
- `client/src/game/scenes/GameScene.ts` (mapping fix + comment block citing this bug)
- `client/src/game/scenes/GameScene.spawn.test.ts` (new regression test file)

## Testing / verification
- `vitest run` → **148/148 pass** (was 142; +6 new regression tests).
- `tsc --noEmit` clean · `eslint` clean.
- **Real-Chrome smoke**: started backend + Vite, played level 1, captured `enemies[].visualKey` from the live scene. Pre-fix: all sharks `__MISSING`. Post-fix: `shark_great_white`, `shark_tiger`, etc. — `missingTexture: false` for all. Screenshot confirms 2 visible blue sharks (`ramp`, `dive`) swimming westward with proper head/tail orientation, tinted blue per the variant mapping.

## Follow-ups
- Worth adding a one-line `console.warn` in `spawnEnemy` when `scene.textures.exists(spriteKey) === false`, so any future key drift fails loudly instead of invisibly.
- The `KEY_TO_SIZE` defaulting in `Shark.ts` masked the bug; consider making it strict (throw on unknown key) once we have a reliable strict-vs-fallback policy.
