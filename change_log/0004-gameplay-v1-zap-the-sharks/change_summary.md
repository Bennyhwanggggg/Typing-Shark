# Change 0004 — Gameplay v1: Zap the Sharks

## What changed

Replaced the stub `GameScene` (top-down falling creatures) with a faithful **Typer-Shark-style** right-to-left gameplay implementation. Sharks carry multi-letter words; piranhas carry a single letter and die in one keystroke. Added the Shark Zapper super, combo multiplier, pause overlay, and a full HUD upgrade.

## Why

Implements the core gameplay loop described in `product_specs/Product_Spec.md` §3 and the new `product_specs/gameplay/Gameplay_Spec.md`. Requested feature: "implement the game play for typing shark".

## Files / areas affected

**New files:**
- `client/src/game/systems/words.ts` — `pickWord` / `pickLetter` helpers
- `client/src/game/systems/SpawnSystem.ts` — timed spawn with difficulty ramp
- `client/src/game/systems/TypingSystem.ts` — lock acquisition, progression, Tab, Backspace
- `client/src/game/systems/ScoringSystem.ts` — score, combo, WPM, accuracy
- `client/src/game/systems/ZapperSystem.ts` — charge / discharge
- `client/src/game/entities/Enemy.ts` — shared interface
- `client/src/game/entities/Shark.ts` — Phaser container factory
- `client/src/game/entities/Piranha.ts` — Phaser container factory
- `client/src/ui/PauseOverlay.tsx` — translucent pause screen
- `product_specs/gameplay/Gameplay_Spec.md` — full gameplay sub-spec
- `change_log/0004-gameplay-v1-zap-the-sharks/change_summary.md` — this file
- Test files: `SpawnSystem.test.ts`, `TypingSystem.test.ts`, `ScoringSystem.test.ts`, `ZapperSystem.test.ts`, `gameplay-integration.test.ts`

**Modified files:**
- `client/src/game/scenes/GameScene.ts` — full rewrite
- `client/src/game/eventBus.ts` — added `match:zapperChanged`, `match:paused`; extended `match:scoreChanged` with `combo`/`multiplier`
- `client/src/state/matchStore.ts` — added `combo`, `multiplier`, `zapperPct`, `paused`, `setZapper`, `setPaused`
- `client/src/game/PhaserGame.tsx` — bridges new events into store
- `client/src/ui/HUD.tsx` — shows Lives (hearts), Zapper bar, Combo badge
- `client/src/App.tsx` — renders `<PauseOverlay/>` in playing state
- `client/src/state/matchStore.test.ts` — extended for new fields
- `product_specs/Product_Spec.md` — §3 callout + Piranha row updated
- `AGENTS.md` — §3 routing table row added

## Testing / verification

`yarn lint`, `npx tsc --noEmit`, `yarn test` (all existing + 28 new unit/integration tests pass), `yarn build` — all green.

## Follow-ups

- Sprite art / animation (currently rectangles + text).
- Hammerhead, toxic, and ghost shark variants.
- Power-ups: Freeze, Lightning, Shield, Ink Cloud (listed in `Product_Spec.md` §3.3).
- Persist high scores to backend.
