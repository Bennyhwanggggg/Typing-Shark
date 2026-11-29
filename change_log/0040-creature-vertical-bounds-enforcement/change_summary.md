# 0040 — Deterministic Creature Vertical Bounds Enforcement

## What changed
Eliminated off-screen upward creature drift and HUD/seabed overlap by introducing pure, deterministic vertical playable bounds kinematics (`client/src/game/creatures/verticalBounds.ts`) enforced across all 8 sea creature archetypes in `GameScene`, all Phase 1–3 helper creatures and word-torpedoes in `BossScene`, piranha school formations, legacy entity factories, and live viewport resizes.

## Why
`electric_jellyfish` previously integrated an unclamped negative vertical velocity (`container.y += dy` down to `y < -40`), causing creatures and their `21px` `WordPill`s to fly upward behind the HUD and disappear off-screen where players could neither read nor type them. Additional boundary gaps existed in `BossScene` (below the `~112px` Segmented Boss HP Bar), `buildPiranhaSchoolSlots` (`minY = 138` vs `158`), Euler-integrated piranha buzz drift, and window `RESIZE` handlers (`Gameplay_Spec.md` §2).

## Files / areas affected
- `client/src/game/creatures/verticalBounds.ts` — `computePlayableYBounds`, `stepBoundedDriftY` (smooth cushion deceleration + `vy` reversal), `stepBoundedWaveY`, `computeEntityScreenBoundsY`, and `sanitizeTypeableWord`.
- `client/src/game/creatures/{CreatureEntity,archetypes,lanePicker}.ts` & `client/src/game/entities/{Enemy,Shark,Piranha}.ts` — bounded vertical motion, exact finite-difference `effectiveVy` pitch coupling, `158px` school slot alignment, and `clampToViewport`.
- `client/src/game/scenes/{GameScene,BossScene}.ts` — `RESIZE` clamping, Boss HP HUD (`>= 132px`) & Hadal seabed (`<= 0.68 * viewportH`) bounds, and dynamic right-pill knockback margin on Boss helpers.
- `client/src/game/creatures/verticalBounds.test.ts` & `client/e2e/creature-vertical-bounds.e2e.mjs` — multi-thousand-frame Vitest simulations across 8 viewports + real-canvas WebGL E2E suite.
- `product_specs/gameplay/Gameplay_Spec.md` & `.agents/guidelines/REGRESSION_MEMORY.md` (`R11`).

## Testing / verification
`yarn lint`, `yarn tsc --noEmit`, `yarn test` (43 suites, 330 tests), `yarn build`, `VITE_BASE_PATH=/Typing-Shark/ yarn build`, `check-bundle-size.mjs`, and `yarn test:e2e` (all 12 Playwright WebGL suites) pass green.

## Follow-ups
None.
