# 0046 — Rebalance Zones 3–5 difficulty curve for smoother mid-campaign progression

## What changed
Eased the mid-campaign difficulty curve across **Zones 3, 4, and 5** (Levels 11–25: *Kelp Forest*, *Twilight Drop-off*, and *Midnight Abyss*) across all six difficulty levers while keeping Zones 1–2 (`Levels 1–10`), mandatory Zone-End Clam & Pearl Bonus stages (`[5, 10, 15, 20, 25, 30]`), and the Zone 6 *Hadal Trench* + Megalodon Boss finale climatic. Recalibrated `starTargets.ts` with a gentler convex mid-game reference WPM curve (`getReferenceHumanWpm`).

## Why
Zones 3–5 previously stacked linear speed/spawn-rate increases (`104 → 178 px/s`, `0.92 → 1.58 /s`, `maxActive` up to `8`, `fishQuota` up to `63`) on top of newly unlocked 2-plate Hammerheads, 3-plate Tiger Sharks, Ghost-Lure Anglerfish, and heavy `T3`/`XLONG` word pools, creating a steep wall out of Zone 2 and leaving Zone 5 nearly indistinguishable from Zone 6. Shaping Zones 3–5 along a gentler convex ramp (`baseSpeed: 101 → 160 px/s`, `spawnRate: 0.89 → 1.42 /s`, `maxActive: 5 → 7`, `fishQuota: 28 → 58`, broader `4–8` char `T1/T2` breathing-room pools, wider `850–1050 ms` wave breathers, and moderated multi-plate/cloaked species weights) smooths progression while preserving strict `Zone 1 < Zone 2 < Zone 3 < Zone 4 < Zone 5 < Zone 6` invariants.

## Files / areas affected
- **Catalog, Waves & Par Times:** `client/src/catalog/{levelRepository,waveScripts,starTargets,index}.ts`, `client/src/game/systems/SpawnSystem.ts`, `client/src/ui/Menu.tsx`.
- **Tests, Fuzzers & Specs:** `client/src/catalog/{catalog,levelRepository,waveScripts,starTargets}.test.ts`, `client/src/net/api.test.ts`, `client/src/fuzz/simulationBoundsAndClock.fuzz.test.ts`, `client/e2e/{leveling-waves,boss-intro-helpers,user-journeys-and-fuzz}.e2e.mjs`, `product_specs/levels_and_progression/Levels_And_Progression_Spec.md`, `product_specs/gameplay/Gameplay_Spec.md`.

## Testing / verification
`npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:fuzz`, `npm run build`, `npm run check:bundle`, and `npm run test:e2e` pass cleanly.

## Follow-ups
- None.
