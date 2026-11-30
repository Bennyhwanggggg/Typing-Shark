# 0043 — Mandatory Zone-End Single-Character Clam & Pearl Bonus Rules

## What changed
Updated the **Clam & Pearl Bonus Stage** to be a mandatory automatic campaign stage at the end of all 6 depth zones (`Levels 5, 10, 15, 20, 25, 30`), replaced full-word clam prompts with `24` (`4×6`) distinct single-character (`a`–`z`) badges, and updated scoring so empty clams award strictly `0` points (with zero `+pts` popups) while only pearl clams award `+150` points.

## Why
Aligns the bonus stage with classic *Typer Shark* seabed bonus pacing: players advance into the bonus stage automatically at each zone boundary (including Zone 6 `Level 30` before descending to the Megalodon Final Boss) without standalone menu farming or skip prompts, open any clam unambiguously in a single keystroke, and earn bonus points strictly from hidden pearls.

## Files / areas affected
- `client/src/game/systems/ClamBonus.ts` & `ClamBonus.test.ts` — `24` (`4×6`) clams with unique single-letter `[a-z]` prompts (`pickBonusLetters`), `shouldTriggerBonusAfterLevel` across `[5, 10, 15, 20, 25, 30]`, `getBonusContinuationForLevel` (`next_level` vs `final_boss`), `CLAM_SHELL_POINTS = 0`, and pearl-only `+150` scoring.
- `client/src/game/scenes/BonusScene.ts` & `BonusScene.test.ts` — 4-terrace seabed layout, crisp `21px` single-character `WordPill` badges, suppression of `+pts` popups on empty clams, and DEV-guarded test hook.
- `client/src/App.tsx`, `client/src/ui/Menu.tsx`, `client/src/ui/BonusSummaryModal.tsx`, `client/src/game/BonusGame.tsx`, `client/src/types/dto.ts` — removed standalone `Bonus Stage` menu button and replay/skip controls; wired Zone 6 (`Level 30`) bonus continuation into the Final Boss descent.
- `client/src/{BonusFlow,App}.test.tsx`, `client/src/ui/Menu.test.tsx`, `client/e2e/{clam-bonus,diving-progression,static-catalog}.e2e.mjs`, `client/scripts/run-e2e.mjs`, `product_specs/levels_and_progression/Levels_And_Progression_Spec.md`.

## Testing / verification
`yarn lint`, `yarn tsc --noEmit`, `yarn test` (48 suites, 356 tests), root + `/Typing-Shark/` `yarn build` + `check-bundle-size.mjs`, and `yarn test:e2e` (all 14 WebGL suites) passed with 0 errors.

## Follow-ups
None.
