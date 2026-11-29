# 0040 — Clam & Pearl Bonus Stage

## What changed
Added the **Clam & Pearl Bonus Stage** — a timed, zero-damage speed-reward bonus level featuring 30 procedural HiDPI clam shells across a 5-terrace ocean seabed, 5–7 shuffled hidden glowing pearls, `TypingSystem` multi-word prefix matching with instant queue reveal, procedural Web Audio SFX (`clam_open` + `pearl_found`), a `BonusSummaryModal`, Menu/Level Select quick-launch buttons, and automatic campaign zone-transition triggers after Levels 5, 10, 15, 20, and 25.

## Why
Gives players a rewarding arcade treasure break between 5-level depth zones (and on demand from the Menu) where faster typing opens more shells and uncovers extra-point iridescent pearls without HP pressure.

## Files / areas affected
- `client/src/game/systems/ClamBonus.ts` & `ClamBonus.test.ts` — pure 30-clam session model, `5..7` fair pearl shuffle, zone-scaled word selection, non-overlapping 5x6 layout, synchronous queued-word reveal, countdown timer, and early `30/30` completion.
- `client/src/game/rendering/ClamSprites.ts` — self-contained 2x HiDPI procedural clam, mother-of-pearl interior, pearl orb, sparkle, and bubble textures + hinged shell-opening pose curve.
- `client/src/game/scenes/BonusScene.ts` & `BonusScene.test.ts` — Phaser 3 seabed bonus scene, R1/R3/R5/R6 guards, hinged shell animations, pearl bursts, and live telemetry.
- `client/src/audio/SoundEngine.ts`, `SoundEngine.clam.test.ts`, `client/src/game/eventBus.ts` — `clam_open` and `pearl_found` Web Audio synthesis respecting Mute.
- `client/src/game/BonusGame.tsx`, `client/src/ui/BonusSummaryModal.tsx`, `client/src/ui/Menu.tsx`, `client/src/App.tsx`, `client/src/state/runStore.ts`, `client/src/types/dto.ts`, `client/src/BonusFlow.test.tsx` — Bonus HUD, summary modal (no WPM UI), run score banking, Menu & campaign integration.
- `client/e2e/clam-bonus-level.e2e.mjs` & `client/scripts/run-e2e.mjs` — headless WebGL Playwright E2E suite.

## Testing / verification
`yarn lint`, `yarn tsc --noEmit`, `yarn test` (46 suites, 345 tests), root + `/Typing-Shark/` `yarn build` + bundle-size budget check, and `yarn test:e2e` (all 11 WebGL E2E suites) passed with 0 errors.

## Follow-ups
None.
