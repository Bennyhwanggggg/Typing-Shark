# Regression Memory — easy-to-reintroduce failure modes

Bugs this repo has already paid for once. Read this before touching the areas
below; each entry says how to *avoid re-introducing it* and how to *verify* you
haven't. When you fix a new class of bug, add an entry here (PRINCIPLES §10).

> Format: **Symptom** → **Root cause** → **Guard** (how to not do it again) →
> **Ref** (the change_log entry + its regression test).

---

## Phaser scene lifecycle & timing

### R1 — Reading `this.time.now` at `create()` time (insta-win / zeroed clocks)
- **Symptom:** replaying a game instantly shows "You Win"; time-based logic
  behaves as if elapsed time is huge or zero.
- **Root cause:** a scene's clock returns `0` until the first `update()` tick,
  but the *engine* wall-clock keeps advancing across scene restarts. Capturing
  `startTime = this.time.now` in `create()` stored `0`, so `now - startTime`
  eventually always exceeded the win threshold.
- **Guard:** never read `this.time.now` in `create()` for a baseline. Use the
  `-1` sentinel pattern — set `startTime = -1` in `create()`, rebase on the
  first `update()` tick. Apply the same pattern to any new cooldown/particle/
  timer feature.
- **Ref:** `change_log/0010-fix-replay-instant-win/` · test
  `client/src/game/scenes/GameScene.replay.test.ts` (asserts the *old* broken
  algorithm would have insta-won).

### R2 — Scene auto-start race (TypeError on game start)
- **Symptom:** starting a level throws `Cannot read properties of undefined`
  in `GameScene.init` because level data is missing.
- **Root cause:** Phaser auto-starts the first scene in the `scene: [...]`
  array at boot, before React calls `scene.start(..., { level })`.
- **Guard:** keep `init()` defensive (return early if `data?.level` is absent);
  in `PhaserGame.tsx` wait for `Phaser.Core.Events.READY`, stop any auto-started
  scenes, then explicitly start `BootScene` with the payload once.
- **Ref:** `change_log/0005-fix-phaser-scene-init-race/` · test
  `client/src/game/scenes/GameScene.init.test.ts`.

### R5 — Phaser `KeyboardManager` intra-frame `queue` replay (duplicate keydowns / false misses)
- **Symptom:** fast (<16.6 ms) key taps, two-key finger rolls, or Playwright
  `page.keyboard.press()` replay the same `keydown` event 2–3 times within one
  frame — causing false misses, combo resets, or double `Backspace` trims.
- **Root cause:** Phaser 3.85+ `KeyboardManager` appends both `keydown` and
  `keyup` events to `this.queue` and fires `MANAGER_PROCESS` immediately on each,
  re-processing every `KeyboardEvent` already in `this.queue` until `postUpdate`
  clears `this.queue` at the end of the animation frame.
- **Guard:** deduplicate incoming `KeyboardEvent` object instances with a
  `WeakSet<object>` at the top of scene `keydown` handlers (`GameScene.onKey`,
  `BossScene.onKey`).
- **Ref:** `change_log/0026-multi-word-prefix-matching/` · E2E
  `client/e2e/multi-word-prefix.e2e.mjs`.

---

## Sprites & textures

### R3 — Variant name ≠ registered texture key (invisible creatures)
- **Symptom:** creatures spawn and move but render blank — Phaser's `__MISSING`
  placeholder — with **no console error**.
- **Root cause:** `spawnEnemy()` passed short variant names (`'great-white'`,
  `'tiger'`, `'jelly'`) instead of the texture keys registered in
  `PreloadScene` (`'shark_great_white'`, `'shark_tiger'`, `'jellyfish'`).
- **Guard:** the set of texture keys registered in `PreloadScene` is the single
  source of truth. Any code that references a sprite key must use a member of
  that set. Logic-only tests won't catch this — inspect a live enemy's
  `visualKey` (must not be `__MISSING`) when changing spawning or preloading.
- **Ref:** `change_log/0016-fix-invisible-creatures/` · test
  `client/src/game/scenes/GameScene.spawn.test.ts` (pins variant→key mapping
  against a `REGISTERED_TEXTURE_KEYS` set).

### R6 — Phaser `Text.setText('')` leaves stale glyph texture in WebGL
- **Symptom:** clearing a word-pill prefix highlight via `typedText.setText('')`
  leaves the previously highlighted green prefix glyph drawn on top of the white
  word in WebGL, even though `typedText.text === ''`.
- **Root cause:** when a Phaser `Text` object's string becomes empty (`''`), its
  offscreen canvas measures `0` width and WebGL skips uploading a zero-sized
  texture, leaving the prior GPU texture quad visible.
- **Guard:** always toggle `textObj.setVisible(str.length > 0)` alongside
  `setText(str)` and treat `width` as `0` when hidden (`CreatureRig.ts`
  `WordPill`, `BossScene.ts`).
- **Ref:** `change_log/0026-multi-word-prefix-matching/` · E2E
  `client/e2e/multi-word-prefix.e2e.mjs`.

### R7 — `Phaser.GameObjects.Rope.setFrame()` skips UV buffer refresh
- **Symptom:** swapping a `Rope` from `${species}_body` to `${species}_xray`
  during electrocution leaves the normal body texture visible.
- **Root cause:** `Rope.preUpdate` only calls `updateUVs()` when `anims` steps a
  frame; manual `setFrame()` mutates `this.frame` without refreshing `this.uv`.
- **Guard:** always call `rope.updateUVs()` + `rope.setDirty()` immediately
  after `rope.setFrame(...)` (`CreatureRig.setXrayMode`), and launch headless
  Chromium E2E with `--enable-unsafe-swiftshader` so Chrome 137+ exercises the
  real WebGL `Rope` pipeline rather than silently falling back to `CANVAS`.
- **Ref:** `change_log/0028-spine-animation-ocean-backdrop/` · test
  `client/src/game/rendering/CreatureRig.test.ts`,
  `client/e2e/animation-backdrop.e2e.mjs`.

### R8 — Keeping `<PhaserGame>` mounted on `Menu` causes ghost simulation
- **Symptom:** clicking **Quit** mid-level returns to `Menu`, then seconds later
  the screen unexpectedly jumps to `GameOver` and records a phantom run.
- **Root cause:** keeping `<PhaserGame>` mounted while `appState === 'menu'`
  leaves `GameScene.update()` spawning enemies until 3 reach the diver.
- **Guard:** only keep `<PhaserGame>` warm across `playing | win | gameover`
  (`active={appState === 'playing'}` pauses `GameScene` under overlays), unmount
  completely on `menu`, and guard `handleEnd` with `appStateRef.current === 'playing'`.
- **Ref:** `change_log/0028-spine-animation-ocean-backdrop/` · test
  `client/src/game/rendering/CombatFx.and.Backdrop.test.ts`, `client/src/App.test.tsx`.

### R9 — Multi-word plate knockback pushing Word 2 off-screen & hidden queued-plate prefix collisions
- **Symptom:** breaking Plate 1 of a Hammerhead/Tiger Shark near `spawnX` pushes
  its newly revealed `WordPill` past the right canvas edge (`x > viewportW`), or
  a newly spawned enemy receives `"harp"` while a Hammerhead holds
  `["reef", "harpoon"]`.
- **Root cause:** applying unclamped/double knockback near `spawnX`, and building
  `activeWords` from `e.word` (Plate 1 only) instead of `e.remainingWords()`.
- **Guard:** clamp single-impulse plate knockback and rightward `dx` to
  `<= Math.max(prevX, viewportW - 48)` (`clampPlateKnockbackX`), and flatten
  `e.remainingWords()` (`wordsQueue.slice(plateIndex)`) into `activeWords` in
  `GameScene.update()`.
- **Ref:** `change_log/0029-sea-creature-variety-behaviors/` · test
  `client/src/game/creatures/CreatureEntity.and.GameScene.test.ts`,
  `client/e2e/sea-creatures.e2e.mjs`.

### R11 — Unclamped vertical drift / HUD-occluded WordPills (unreachable creatures flying upward)
- **Symptom:** creatures (`electric_jellyfish` in `GameScene`/`BossScene`, top-wing piranha slots, or resized-viewport threats) drift upward behind the top HUD / Segmented Boss HP Bar and disappear off the top of the screen, becoming unreadable and unreachable.
- **Root cause:** `pulseDrift` applied a purely negative `verticalVel` with unclamped `container.y += dy` (`topExitY: -40`), `BossScene` clamped helpers without accounting for the `112px` Boss HP HUD + armor pips, `buildPiranhaSchoolSlots` used a stale `minY = 138`, and `RESIZE` handlers left active creatures un-clamped.
- **Guard:** always route creature/helper/torpedo vertical kinematics through `verticalBounds.ts` (`computePlayableYBounds`, `stepBoundedDriftY`, `stepBoundedWaveY`, `clampPlayableY`) and invoke `clampToViewport` on `Phaser.Scale.Events.RESIZE` so every active creature, `WordPill`, and armor pip stays strictly inside `[minPlayableY, maxPlayableY]`.
- **Ref:** `change_log/0040-creature-vertical-bounds-enforcement/` · test
  `client/src/game/creatures/verticalBounds.test.ts`,
  `client/e2e/creature-vertical-bounds.e2e.mjs`.

### R12 — Pre-`READY` unmount races & WebGL 16-context exhaustion across rapid mount/unmount cycles
- **Symptom:** rapid `Start -> Quit -> Start` mode switching (`16+` cycles) or React `<StrictMode>` double-mounts fire post-unmount scene `create()` / `'boss_intro'` audio, or trigger Chromium's 16-WebGL-context eviction (`webglcontextlost`).
- **Root cause:** Phaser's `TextureManager` boots asynchronously before emitting `READY`, `game.destroy(true)` defers `runDestroy()` until the next RAF step, and calling `WEBGL_lose_context.loseContext()` synchronously inside `DESTROY` runs before `WebGLRenderer.destroy()` detaches `webglcontextlost` from the still-connected `<canvas>`.
- **Guard:** tear down `Phaser.Game` instances via `destroyPhaserGameCleanly` (`client/src/game/phaserLifecycle.ts`), clear pending scene boot queues if `!scene.isBooted`, guard `READY`/`eventBus` callbacks with `disposed`, and defer `loseContext()` onto a microtask after `runDestroy()` detaches the canvas.
- **Ref:** `change_log/0044-fuzz-testing-and-user-journeys/` · tests
  `client/src/fuzz/simulationBoundsAndClock.fuzz.test.ts`,
  `client/e2e/user-journeys-and-fuzz.e2e.mjs`.

### R13 — IEEE-754 `NaN` / `1e308` persistence & clock guards, mid-frame overtake lock, and modifier-key false misses
- **Symptom:** corrupted `localStorage` (`1e308` clear times, `"1_corrupt"` star keys, or `SecurityError` throwing `localStorage` getters), `NaN` frame deltas (`NaN <= 0 === false`), `Ctrl`/`Alt`/`Meta` browser shortcuts, or fast creatures overtaking slower creatures mid-word cause `Infinity:NaN.NaN` strings, startup throws, false misses, or stale `'primary'` highlights.
- **Guard:** check `!Number.isFinite(x)` before numeric comparisons, bound `formatClearTime`/`LeaderboardEntry` values, wrap `localStorage` property lookups inside `try/catch`, ignore `ctrlKey || altKey || metaKey` in scene `keydown` handlers, and call `typingSystem.syncTargets(...)` during `update()` when `typedPrefix.length > 0`.
- **Ref:** `change_log/0044-fuzz-testing-and-user-journeys/` · tests
  `client/src/fuzz/typingAndInput.fuzz.test.ts`,
  `client/src/fuzz/persistenceAndStorage.fuzz.test.tsx`.

---

## Levels & word catalog (`client/src/catalog/`)

### R4 — Breaking level determinism or cross-level word uniqueness
- **Symptom:** the same level yields different words on different builds; words
  repeat across levels; a level has too few long words.
- **Root cause:** the level system relies on seeded shuffles (`SHUFFLE_SEED = 8675309`)
  + a single cursor-advance partition over `MasterWordList`. Naive per-level
  slicing or a non-deterministic RNG source breaks the guarantees.
- **Guard:** keep `LevelRepository` (`client/src/catalog/levelRepository.ts`)
  deterministic (same seed → identical levels) and keep the `MasterWordList`
  (`client/src/catalog/masterWordList.ts`) fail-fast validators (bucket sizes,
  length ranges, no cross-bucket dupes). Don't shrink the master list below the
  minimum that the strict-uniqueness math requires. Keep the catalog unit tests
  (`client/src/catalog/*.test.ts`) green.
- **Ref:** `change_log/0017-strict-unique-and-longer-words/`,
  `change_log/0015-levels-v2-backend-word-catalog/`,
  `change_log/0027-static-typescript-catalog-and-leaderboard/`.

---

## Verification blind spots (meta)

### R10 — GitHub Actions `ubuntu-latest` (Ubuntu 26.04) rejects `playwright@1.59.1` browser/OS-deps install
- **Symptom:** `npx playwright install --with-deps chromium` fails in CI with
  `ERROR: Playwright does not support chromium on ubuntu26.04-x64`.
- **Root cause:** GitHub Actions rolled `ubuntu-latest` to Ubuntu 26.04, which
  predates the distro mapping in `playwright@1.59.1`.
- **Guard:** pin `runs-on: ubuntu-24.04` in `.github/workflows/frontend-ci.yml`
  and `.github/workflows/deploy-pages.yml` until Playwright is upgraded to a
  release with native `ubuntu26.04` support.
- **Ref:** `change_log/0039-github-pages-automatic-cicd/` · E2E
  `client/e2e/github-pages-preview.e2e.mjs`.

- **Logic-only tests can pass while the game is visually broken** (R3). For any
  gameplay/sprite/level/speed/visual change, add real-canvas evidence — see
  [`VERIFICATION.md`](VERIFICATION.md) → "Proving gameplay actually works".
- **A smoke test that forces the end-state** (e.g. calling `endMatch(true)`
  directly) can miss mid-flow rendering bugs. Drive the real flow far enough to
  observe the thing you changed.
