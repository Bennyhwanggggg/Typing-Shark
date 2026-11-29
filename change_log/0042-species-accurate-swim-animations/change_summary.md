# 0042 — Species-Accurate Multi-Frame Sprite Sheets & Marine Locomotion

## What changed
Replaced static single-pose sea creature sprites and uniform cetacean (dolphin-style) vertical spine waves with **6-frame procedural 2x HiDPI swim sprite sheets** (`${species}_body_0` .. `${species}_body_5`) and species-accurate **`LocomotionProfile` kinematics** across all sea creatures, legacy sprite keys, and the Level 30 Megalodon Boss.

## Why
In 2D lateral side-profile, displacing all 16 horizontal `Phaser.GameObjects.Rope` slices up-and-down (`dy`) produced mammalian dorsoventral humping across fish and jellyfish. Real elasmobranchs and teleosts flex laterally (producing caudal peduncle/fin foreshortening, near/far tail-lobe shading, gill ventilation, hammerhead cephalofoil yaw, tiger stripe compression, barracuda tail snaps, and piranha pectoral sculling), medusa jellyfish propel via asymmetric systole/diastole radial bell pulses, and abyssal anglerfish hover via pectoral/caudal fin-ray sculling while swaying their esca lure (`Gameplay_Spec.md` §13).

## Files / areas affected
- `client/src/game/rendering/LocomotionProfiles.ts` — `thunniform`, `carangiform`, `barracuda_dart`, `piranha_flutter`, `medusa_jet`, `lophiiform_hover`, `anguilliform`, and `ostraciiform` kinematic profiles, asymmetric medusa systole/diastole frame timing (`38%` / `62%`), radial bell squash/stretch, and non-cetacean slice deformation.
- `client/src/game/rendering/{SpeciesSwimFrames,AtlasBuilder}.ts` — `4096×4096` 2x HiDPI atlas (`ATLAS_PADDING = 8`, per-cell `ctx.clip()`, inset geometry with `0` border/gutter bleed pixels), 6 distinct poses per species, and backwards-compatible `${species}_body` + `${species}` aliases to frame `0`.
- `client/src/game/rendering/CreatureRig.ts` — phase-stepped `_body_0..5` swaps with R7 `rope.updateUVs()` + `rope.setDirty()`, `getBodyHalfHeight()`, X-ray zap swaps, and `310 ms` bite lunges.
- `client/src/game/rendering/{AtlasBuilder,CreatureRig,ZapAndBiteFx}.test.ts`, `client/e2e/{species-swim-locomotion,animation-backdrop,visual-scale-legibility,zap-and-bite-fx}.e2e.mjs`, & `client/scripts/run-e2e.mjs` — pixel non-identity, `0` bleed, non-cetacean kinematics, and live WebGL E2E coverage.

## Testing / verification
`yarn lint`, `yarn tsc --noEmit`, `yarn test`, `yarn build`, `VITE_BASE_PATH=/Typing-Shark/ yarn build`, `check-bundle-size.mjs`, and `yarn test:e2e` (all 14 Playwright WebGL E2E suites) pass.
