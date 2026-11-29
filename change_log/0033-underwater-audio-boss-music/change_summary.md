# 0033 — Procedural Web Audio Sound Effects, Underwater Ambience, and Boss Battle Music

## What changed
Implemented a zero-dependency procedural Web Audio synthesis engine (`client/src/audio/SoundEngine.ts`) and persistent `localStorage` audio store (`client/src/state/audioStore.ts`), wired via `eventBus` (`'audio:sfx'`, `'match:paused'`, `'boss:hpChanged'`) and `App.tsx` with focus-safe `🔊 Sound On` / `🔇 Muted` toggles on `Menu` and `HUD`.

## Why
Gameplay previously ran completely silent. Synthesizing all audio procedurally via the Web Audio API delivers responsive underwater immersion, tactile typing feedback, and tense Megalodon boss music with `0 KB` of external MP3/WAV asset bloat and safe no-op fallback in `jsdom`.

## Files / areas affected
- **Procedural Audio Engine & Store:** `client/src/audio/SoundEngine.ts`, `client/src/audio/index.ts`, `client/src/state/audioStore.ts`.
  - Ultra-subtle low-pass deep-water current bed (`<= 0.032` gain ceiling) + organic bubble percolations in `'playing'` mode (pauses on `Escape` and stops cleanly on `Menu` / `WinScreen` / `GameOver`).
  - Ascending sonar-marimba keystroke match pings, low muted miss buzz, `Backspace` water-tap tick, harpoon zap kill, multi-word armor-break spark, Shark Zapper discharge shockwave, piranha school-cleared chime, jellyfish zap sparkle, subtle non-scary `playDiverWounded`, `playDiveDeeper` transition rush, `playBossIntro` sub-bass swell, level win / Champion fanfare, and Game Over brass sting.
  - 3-phase Megalodon Boss Battle loop (`128` -> `140` -> `154` BPM across `HP > 8`, `5..8`, `<= 4`) + torpedo launch/deflect/impact SFX.
- **Scene & UI Integration:** `client/src/game/eventBus.ts`, `client/src/game/scenes/GameScene.ts`, `client/src/game/scenes/BossScene.ts`, `client/src/game/BossGame.tsx`, `client/src/App.tsx`, `client/src/ui/Menu.tsx`, `client/src/ui/HUD.tsx`, `client/src/styles.css`.
- **Tests & Docs:** `client/src/audio/SoundEngine.test.ts`, `client/src/state/audioStore.test.ts`, `client/src/ui/HUD.test.tsx`, `client/src/ui/Menu.test.tsx`, `client/e2e/audio-system.e2e.mjs`, `client/e2e/static-catalog.e2e.mjs`, `client/package.json`, `architecture/frontend/Frontend_Architecture.md`, `.agents/guidelines/ARCHITECTURE_RULES.md`.

## Testing / verification
`yarn lint`, `yarn tsc --noEmit`, `yarn test`, `yarn build`, `VITE_BASE_PATH=/Typing-Shark/ yarn build`, `check-bundle-size.mjs`, and `yarn test:e2e` (all Playwright E2E suites) pass.
