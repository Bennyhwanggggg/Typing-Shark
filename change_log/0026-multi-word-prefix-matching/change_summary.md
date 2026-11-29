# 0026 — Multi-word prefix matching

## What changed
Replaced single-target first-letter locking in `TypingSystem` with dynamic **multi-word prefix matching** across both `GameScene` enemies and `BossScene` torpedoes, plus prefix-substring collision avoidance in `SpawnSystem`.

## Why
Single-target lock forced players to press `Tab` whenever two sea creatures shared a leading letter (e.g. `"shark"` and `"shell"`). Tracking `typedPrefix` against all active targets simultaneously lets every candidate word highlight in real time and disambiguate naturally as subsequent letters are typed (`Product_Spec.md` §3.2, `Gameplay_Spec.md` §3–§4).

## Files / areas affected
- `client/src/game/systems/TypingSystem.ts` — `typedPrefix` + `matchedIds` tracking, simultaneous multi-target matching, proximity tie-breaking on exact full-word completion, wrong-keystroke miss preservation, progressive single-character `Backspace` widening, `Tab` / Zapper `clearPrefix()`, and `onEnemyRemoved` cleanup.
- `client/src/game/systems/SpawnSystem.ts` — `hasPrefixCollision` helper and optional `activeWords` filtering so `"cat"` vs `"catch"` and piranha leading-letter collisions are avoided when safe words exist, while sibling prefixes (`"shark"` / `"shell"`) coexist.
- `client/src/game/entities/{Enemy,Shark,Piranha}.ts` — `highlightedLength` tracking and green border/text highlight on all matching word pills.
- `client/src/game/scenes/{GameScene,BossScene}.ts` — multi-target highlight synchronization across spawns, typing, `Backspace`, `Tab`, diver hits, and Shark Zapper discharge.
- `client/src/game/systems/{TypingSystem,SpawnSystem,gameplay-integration}.test.ts`, `client/src/game/scenes/GameScene.typing.test.ts`, `client/e2e/multi-word-prefix.e2e.mjs`, `client/package.json` — expanded Vitest unit/scene tests and live-canvas Playwright E2E test.
- `product_specs/gameplay/Gameplay_Spec.md`, `product_specs/Product_Spec.md`, `architecture/frontend/Frontend_Architecture.md`, `AGENTS.md` — updated controls and prefix-matching specification.

## Testing / verification
Frontend `yarn lint`, `yarn tsc --noEmit`, `yarn test` (20 files, 186 Vitest tests), `yarn build`, `node scripts/check-bundle-size.mjs dist`, and `yarn test:e2e` (live Chromium + Phaser canvas) all pass; verified visually with screenshots and gameplay video.

## Follow-ups
None.
