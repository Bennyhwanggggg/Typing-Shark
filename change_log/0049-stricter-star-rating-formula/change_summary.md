# 0049 — Stricter Dual Accuracy + Clear-Time Star Rating Formula

## What changed
Tightened 1–3 Star Mastery across all 30 campaign levels and the Megalodon Final Boss so earning `2★` (`>= 93.0%` accuracy) and `3★` (`>= 97.0%` accuracy) is genuinely gated by both high typing precision and brisk clear times (`26s..67s` for `3★`, `33s..73s` for `2★`, Boss `28s / 36s` with `18.5s` 12-HP floor), calibrated with full on-screen `WordPill` visibility (`<= viewportW - halfPill`) and mortal-diver (`bites < 3`) survival, plus diagnostic star verdicts on `WinScreen`, Boss `Champion`, and `Menu` par badges.

## Why
Previously, `threeStarMinAccuracy` (`95%`) allowed `10–21` typos on mid/late levels, and `computeStarTargetsFromLevel` summed sequential typing work without bounding `maxActive` backpressure — inflating Zones 4–6 `3★` par times to `79s–109s` (`2★` to `105s–143s`) so mid/late time gates were automatic, while under-counting full-`WordPill` viewport entry on Level 1 and folding `clearTimeSec: +Infinity` to `0s`.

## Files / areas affected
- `client/src/catalog/{starTargets,index}.ts` — `THREE_STAR_MIN_ACCURACY = 0.97`, `TWO_STAR_MIN_ACCURACY = 0.93`, `estimateHalfWordPillWidthPx` full-pill entry, convex `getReferenceHumanWpm` backpressure (`26s..67s` / `33s..73s`), Boss `28s / 36s`, `roundAccuracyToTenthsPct` / `formatAccuracyPct`, and `describeStarVerdict`.
- `client/src/game/systems/ScoringSystem.ts` — `0.1%`-aligned accuracy gating (`96.99%` → `"97.0%"` → `Acc ✓`), `>= 97%` Precision Bonus, and `NaN` / `+Infinity` clear-time guards.
- `client/src/{App,ui/WinScreen,ui/Menu}.tsx` — diagnostic `win-star-verdict` / `boss-star-verdict` feedback and `3★ ≤M:SS · ≥97%` menu badges.
- `product_specs/{gameplay/Gameplay_Spec,levels_and_progression/Levels_And_Progression_Spec}.md` — updated `93%` / `97%` and calibrated par-time specs.
- `client/src/**/*.{test,fuzz.test}.{ts,tsx}` & `client/e2e/leveling-waves.e2e.mjs` — 720-run mortal-diver (`bites < 3`) + full-pill on-screen simulations, 3,500-pair monotonicity fuzzing, and WebGL E2E star-quadrant checks.

## Testing / verification
`npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:fuzz`, `npm run build`, `npm run check:bundle`, and `npm run test:e2e` all pass.
