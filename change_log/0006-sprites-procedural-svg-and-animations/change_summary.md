# 0006 — Procedural SVG Sprites & Tween Animations

## What changed
Replaced all coloured-rectangle placeholders in the Phaser canvas with procedurally-generated SVG sprites and tween animations for the diver and all sea-creature enemy types. No binary art assets are committed; every sprite is built at runtime as an inline SVG → data URL → Phaser texture.

## Why
The user requested visible character and creature sprites with the typed word riding on them, replacing the rectangles shipped in change 0004. Tracked against `product_specs/gameplay/Gameplay_Spec.md §13 Visuals` (added this cycle).

## Files / areas affected
- **New:** `client/src/game/sprites/svg.ts` — six SVG builder functions (`diverSvg`, `sharkGreatWhiteSvg`, `sharkHammerheadSvg`, `sharkTigerSvg`, `piranhaSvg`, `jellyfishSvg`), `SPRITE_KEYS`, `SPRITE_SIZES` constants.
- **New:** `client/src/game/sprites/variants.ts` — `pickEnemyVisualKind(id, type)` deterministic picker.
- **New:** `client/src/game/entities/Diver.ts` — `createDiver` factory with idle bob tween.
- **New:** `client/src/game/sprites/svg.test.ts` — vitest unit tests for all builders and constants.
- **New:** `client/src/game/sprites/variants.test.ts` — vitest unit tests for variant picker.
- **Rewritten:** `client/src/game/entities/Shark.ts` — SVG Image + word-pill Container + three named tween handles (`wiggle`, `bob`, `pillCounterBob`).
- **Rewritten:** `client/src/game/entities/Piranha.ts` — same contract as Shark.
- **Modified:** `client/src/game/entities/Enemy.ts` — added `destroy()` to interface.
- **Modified:** `client/src/game/scenes/PreloadScene.ts` — added `preload()` using `this.load.image(key, dataUrl)` for each sprite (resolves blocker B1: canonical async loader path, race-free).
- **Modified:** `client/src/game/scenes/GameScene.ts` — uses `createDiver`; `removeEnemy` calls `enemy.destroy()`; `togglePause` adds `tweens.pauseAll/resumeAll` (resolves C2); DEV smoke hook (`window.__phaserGame`); removed old rect/label diver fields.
- **Modified:** `product_specs/gameplay/Gameplay_Spec.md` — new §13 Visuals section.
- **Modified:** `AGENTS.md` — §3 routing table row for §13 Visuals (per round-1 NH3).

## Blocker / clarification resolutions
- **B1 (loader sync):** `this.load.image` in `preload()` → `this.scene.start('GameScene')` in `create()`.
- **B2 (tween cleanup):** `destroy()` stops three named handles, then `killTweensOf` belt-and-braces, then `container.destroy(true)`.
- **C1 (word pill counter-bob):** `pillCounterBob` tween runs on `wordContainer` with opposite y phase, same duration/ease as outer bob — word reads steadily.
- **C2 (pause):** `tweens.pauseAll()` / `tweens.resumeAll()` in `togglePause`.
- **C3 (variant picker):** renamed to `pickEnemyVisualKind(id, type)`.

## Testing / verification
`yarn lint` clean; `tsc --noEmit` clean; `yarn test` — 85/85 tests pass (65 existing + 20 new); `yarn build` exits 0.

## Follow-ups
Background parallax, hit-flash/death animations, boss sprites, sound effects (all deferred per §H of implementation plan).
