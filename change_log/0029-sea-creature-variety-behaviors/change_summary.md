# 0029 — Sea Creature Variety & Distinct Depth-Zone Behaviors

## What changed
Implemented 8 distinct mechanical and visual sea creature archetypes progressively unlocked across the 6 Depth Zones (`Reef Shark`, `Piranha School`, `Electric Jellyfish`, `Barracuda`, `Great White Shark`, `Hammerhead Shark`, `Tiger Shark`, and `Deep-Sea Anglerfish`), backed by 7-lane spawn de-confliction and multi-word armor plates.

## Why
Replaces cosmetic-only single-word shark cycling with classic *Typer Shark!* tactical variety: coordinated single-key piranha packs, Zapper-charging jellyfish drifters, stealth-lunging barracudas, 2-word and 3-word armored sharks, and abyssal bioluminescent cloak-and-lure predators (`Gameplay_Spec.md` §2).

## Files / areas affected
- `client/src/game/creatures/archetypes.ts` — 8 archetype definitions, depth-zone unlock gating, armor pip formatting, viewport-clamped knockback, Barracuda sprint/cruise, Jellyfish pulse, Tiger enrage, and Anglerfish cloak math.
- `client/src/game/creatures/CreatureEntity.ts` — unified spine-rigged entity with multi-word armor transitions, Anglerfish `ADD` lantern lure, and non-lethal Jellyfish top exit (`y < -40`).
- `client/src/game/creatures/lanePicker.ts` & `schoolTracker.ts` — 7-lane `pickSpawnY` clearance scoring, V-echelon school slots, and taint-guarded `+25` `"SCHOOL CLEARED! +25"` bonus.
- `client/src/game/systems/{SpawnSystem,ZapperSystem,ScoringSystem}.ts` & `client/src/game/scenes/GameScene.ts` — depth-gated spawning, queued-plate `remainingWords()` prefix-collision guard, Jellyfish `+12%` Zapper + `0.5s` nearby shock-slow, and removal of dead `entities/Creature.ts`.
- `client/src/game/creatures/*.test.ts` & `client/e2e/sea-creatures.e2e.mjs` — unit, integration, and real-canvas WebGL E2E coverage.

## Testing / verification
`yarn lint`, `yarn tsc --noEmit`, `yarn test` (28 suites, 254 tests), `yarn build`, `VITE_BASE_PATH=/Typing-Shark/ yarn build`, `check-bundle-size.mjs` (426.6 KB gz), and `yarn test:e2e` (all 4 Playwright suites) green, plus WebGL PNG screenshots and H.264 `.mp4` walkthrough verified.

## Follow-ups
- PR 4 (`waveScripts.ts` & `wordDifficulty.ts`) can leverage `Level.archetypeWeights` for scripted 4-beat wave climaxes.
