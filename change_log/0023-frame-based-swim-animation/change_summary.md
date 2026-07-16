# 0023 — Frame-based swim animation (no more head-wobble)

## What changed
Replaced the single rotating/scaling image (which read as a "wobbling fish
head") with **real frame-by-frame swim animation**. Each creature is now a
procedurally generated sprite sheet of 8 frames played as a looping Phaser
animation, so the whole body undulates like a swimming fish.

- **Generic swimming fish** (`sprites/svg.ts`): a new `fishFrame(opts, phase)`
  draws the body around a **travelling sine wave** — amplitude grows toward the
  tail, the head stays steady, the caudal fin sweeps, and dorsal/pectoral fins
  follow the moving centreline. All shark variants (great white, tiger,
  hammerhead, mako, swordfish, eel) + piranha + the boss are parameterisations
  of it (colours, stripes, hammer head, bill, teeth/eye). Drifters (jellyfish,
  octopus, pufferfish) get matching pulse/sway frames.
- **Frame API**: `SWIM_FRAME_COUNT`, `buildFrames(key)`, `isAnimated`,
  `frameKey`, `animKey`.
- **Loading/anims** (`sprites/loadSprites.ts`): shared helpers load one texture
  per frame and register a looping `${key}_swim` animation; used by both
  `PreloadScene` and `BossScene`.
- **Entities** (`Shark`, `Piranha`): now animated sprites whose **frame-rate
  scales with speed** (faster fish beat their tails faster) with a per-id
  start-frame offset so shoals don't beat in unison. Removed the old
  angle/scale wobble tweens; kept a gentle vertical float. The boss swims in
  place via its own frame anim.

## Files
- `client/src/game/sprites/svg.ts` (rewritten around `fishFrame`),
  `sprites/loadSprites.ts` (new), `sprites/svg.test.ts`.
- `client/src/game/scenes/PreloadScene.ts`, `scenes/BossScene.ts`.
- `client/src/game/entities/Shark.ts`, `entities/Piranha.ts`.

## Testing / verification
Frontend ESLint/tsc/**172 vitest** (svg suite 44, incl. new frame-API tests)
/build/bundle all pass. Live Chrome: enemies render as sprites **playing
`*_swim` (8 frames)** and cycling (e.g. `piranha_swim` f3→f5→f7→f1); a scaled-up
mako compared at frame 0 vs frame 4 shows the back contour and tail visibly
deforming (a body wave, not a rigid rotation). Boss animates in place.

## Follow-ups
Multi-word hammerhead/tiger enemies, jellyfish bonus waves, shipwreck bonus
round, per-level word themes (carried over from 0021/0022).
