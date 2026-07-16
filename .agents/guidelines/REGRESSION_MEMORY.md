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

---

## Levels & word catalog (backend `com.typingshark.catalog`)

### R4 — Breaking level determinism or cross-level word uniqueness
- **Symptom:** the same level yields different words on different builds; words
  repeat across levels; a level has too few long words.
- **Root cause:** the level system relies on seeded shuffles + a single
  cursor-advance partition over `MasterWordList`. Naive per-level slicing or a
  non-deterministic source breaks the guarantees.
- **Guard:** keep `LevelRepository` deterministic (same input → identical
  levels) and keep the `MasterWordList` fail-fast validators (bucket sizes,
  length ranges, no cross-bucket dupes). Don't shrink the master list below the
  minimum that the strict-uniqueness math requires. The existing tests
  (`LevelRepositoryCrossLevelUniquenessTest`, `…DeterminismTest`,
  `…CursorBoundsTest`, `MasterWordListSizeTest`) must stay green.
- **Ref:** `change_log/0017-strict-unique-and-longer-words/`,
  `change_log/0015-levels-v2-backend-word-catalog/`.

---

## Verification blind spots (meta)

- **Logic-only tests can pass while the game is visually broken** (R3). For any
  gameplay/sprite/level/speed/visual change, add real-canvas evidence — see
  [`VERIFICATION.md`](VERIFICATION.md) → "Proving gameplay actually works".
- **A smoke test that forces the end-state** (e.g. calling `endMatch(true)`
  directly) can miss mid-flow rendering bugs. Drive the real flow far enough to
  observe the thing you changed.
