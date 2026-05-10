# Plan: Gameplay v1 — Sharks Swim Across, Type to Zap

## Index
- [01-overview.md](./01-overview.md)
- [02-architecture.md](./02-architecture.md)
- [03-implementation-plan.md](./03-implementation-plan.md)
- [04-testing.md](./04-testing.md)
- [topics/](./topics/) — Reference notes (e.g., word-targeting algorithm)
- [reviews/](./reviews/)
- [evidence.md](./evidence.md)

## Key Decisions
| Decision | Choice | Rationale |
|---|---|---|
| Movement direction | **Right → Left** (toward diver on left edge) | Matches original Typer Shark |
| Enemy types in v1 | Shark (whole word) + Piranha (single letter, faster) | Two-tier challenge per the original |
| Diver / "End line" | Diver sprite (rectangle for now) at x ≈ 80; if any enemy reaches the diver's x → 1 life lost | Authentic feel |
| Word locking | First-letter lock; one active enemy at a time; Backspace cancels lock; **Tab** switches to a different enemy that also starts with current letter | Standard Typer Shark mechanic |
| Highlighting | Typed prefix in green, untyped tail in white, on a darker pill background | Readability |
| Power-up: Shark Zapper | Charges as you correctly type letters; full at 100; press SPACE to clear all visible enemies | Authentic |
| Lives & game-over | 3 lives; lose 1 each time an enemy reaches diver; at 0 → game over | Same as MVP |
| Scoring | +10 × word.length per shark, +5 per piranha, combo multiplier x1→x4 for 5/10/20 consecutive perfect kills | Adds replayability |
| Win condition | Survive `level.durationSeconds` (60s for level-1) | Same as MVP |
| Where the code lives | All under `client/src/game/` (existing folder); replace stub in `scenes/GameScene.ts`, add `entities/`, `systems/` modules | Matches Frontend_Architecture.md §4 |
| Tests | Pure-logic systems unit-tested with vitest (`SpawnSystem`, `TypingSystem`, `ScoringSystem`); Phaser scene wiring covered by smoke render | Phaser-DOM tests are flaky / low ROI |
| Sub-spec doc | New file `product_specs/gameplay/Gameplay_Spec.md` for the user-facing design; main `Product_Spec.md` references it | Keeps spec set extensible |
| Change log entry | `change_log/0004-gameplay-v1-zap-the-sharks/` | Per the AGENTS.md §6 convention |
