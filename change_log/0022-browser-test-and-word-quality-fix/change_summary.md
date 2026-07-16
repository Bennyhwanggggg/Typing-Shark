# 0022 — Browser test walkthrough + word-quality fix + launch config

## What changed
Launched the app in-browser and walked the core user journeys against the live
backend, then fixed the real defects that surfaced.

- **`.claude/launch.json`** — saved both dev servers (frontend Vite :5173,
  backend Spring :8080) so they can be started via the preview tooling.
- **Configurable dev proxy** — `client/vite.config.ts` now reads
  `VITE_API_TARGET` (default `http://localhost:8080`) so the frontend can point
  at a backend on a non-standard port when 8080 is occupied.
- **DEV testability hook** — `PhaserGame`/`BossGame` expose the Phaser game on
  `window.__phaserGame` at construction (DEV only) so automated tests can drive
  `game.loop.step()` in headless/background tabs where `requestAnimationFrame`
  is throttled.
- **Word-quality fix (the main defect found).** The XLONG (10–12 char) bucket
  was padded with ~135 **fabricated non-words** (`abysaltrail`, `coralgrower`,
  `sandcastls`, `seamonstered`, `wavecrashing`, …) — the opposite of the
  requested "more variety with real words". Replaced the whole XLONG bucket with
  **200 curated real English words** (`lighthouse`, `helicopter`, `blueprints`,
  `revolution`, …). Lowered the bucket minimum 300→150.
- **Gentler easy curve.** Easy levels now carry **no** xlong words (10–12 char
  words shouldn't hit beginners); xlong slices retuned to 0 / 6 / 10 per tier.

## Files
- `.claude/launch.json` (new), `client/vite.config.ts`,
  `client/src/game/PhaserGame.tsx`, `client/src/game/BossGame.tsx`.
- `server/.../MasterWordList.java` (XLONG list + min), `LevelRepository.java`
  (xlong slices + doc), and tests `LevelRepositoryCursorBoundsTest`,
  `MasterWordListSizeTest`, `LevelRepositoryLongWordsPerLevelTest`.

## Testing / verification
Ran both servers (frontend :5174 → backend :8090 via the new proxy env).
Confirmed in Chrome + live API: menu loads the real 30-level catalog; level 1
plays to a quota win (varied words, piranha single-letters, no `__MISSING`
sprites); Next Level carries score to level 2; the difficulty curve is smooth
(speed 38→122, spawn 0.35→1.17, no tier cliffs); the boss deflection duel drives
HP 12→0 to the CHAMPION screen. Post-fix API: L1 xlong `[]`, L15/L30 xlong are
all real words. Frontend ESLint/tsc/**169 vitest**/build/bundle pass; backend
`checkstyleMain checkstyleTest test` BUILD SUCCESSFUL.

## Follow-ups (unchanged from 0021)
Multi-word hammerhead/tiger enemies, jellyfish bonus waves, shipwreck bonus
round, per-level word themes. GameOver-on-loss is trivial React state covered by
`App.test.tsx` (not re-driven in-browser due to the rAF-freeze automation limit).
