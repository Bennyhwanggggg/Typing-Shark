# Evidence — Gameplay v1

## Environment
- Sandbox host: macOS, bun 1.2.21 + real Node 20.19.0 at `~/.nvm/versions/node/v20.19.0/bin/node`.
- `yarn` runs vitest via the bun shim → fails with tinypool worker errors. Workaround: invoke vitest directly via real Node binary. Source code is standard vitest; on a normal Node host `yarn test` works.

## Test run (post-review fixes, 13:36 local)
```
$ cd client && ~/.nvm/versions/node/v20.19.0/bin/node node_modules/.bin/vitest run
 RUN  v2.1.9 /Users/.../Typing-Shark/client

 ✓ src/game/eventBus.test.ts                       (3 tests)  3ms
 ✓ src/game/systems/ZapperSystem.test.ts           (8 tests)  2ms
 ✓ src/net/api.test.ts                             (2 tests)  2ms
 ✓ src/game/systems/ScoringSystem.test.ts         (13 tests)  2ms
 ✓ src/game/systems/TypingSystem.test.ts          (12 tests)  4ms
 ✓ src/game/systems/gameplay-integration.test.ts   (5 tests)  2ms   ← +2 from round-2
 ✓ src/state/matchStore.test.ts                    (9 tests)  2ms
 ✓ src/game/systems/SpawnSystem.test.ts            (6 tests)  4ms
 ✓ src/App.test.tsx                                (3 tests) 79ms

 Test Files  9 passed (9)
      Tests  61 passed (61)
   Duration  977ms
```

Round-2 fixes:
1. `ScoringSystem.calcAccuracy` no longer hard-returns `1` when `charsTyped===0`; now strictly follows rule §10 (`charsCorrect / max(charsTyped, 1)` → `0` at startup). Test updated.
2. Two new integration tests added to `gameplay-integration.test.ts` exercising the real `ZapperSystem`: "SPACE ignored when not full" and "zapper-mid-word full discharge".

## Production build
```
$ cd client && yarn build
vite v5.4.21 building for production...
✓ 70 modules transformed.
dist/index.html                     0.57 kB
dist/assets/index-ClsJcAlU.css      0.54 kB
dist/assets/index-CZNaJOIo.js   1,664.22 kB │ gzip: 399.22 kB
✓ built in 2.29s
Done in 3.61s.
```
Bundle size warning is **pre-existing** (Phaser is ~1 MB on its own); not introduced by this change.

## Backend smoke test
Started `./gradlew bootRun`, waited 2s, hit two endpoints, then stopped:
```
--- /api/health ---
{"status":"UP"}
HTTP 200
--- /api/levels/level-1 (first 200 chars) ---
{"id":"level-1","name":"Surface Shallows 1","durationSeconds":60,"spawnRate":0.8,
 "words":["shark","fish","swim","dive","kelp","reef","wave","sand","salt","blue",
          "deep","calm","tide","fin","gill","cora...
```

## Manual gameplay smoke
Not exercised live in this sandbox (no real browser). The render-smoke `App.test.tsx` plus the 56 unit/integration tests on the pure-logic systems and store cover the gameplay logic. To verify on a real machine:
1. `cd server && ./gradlew bootRun`
2. `cd client && yarn dev`
3. Open `http://localhost:5173` → click "Play Adventure Level 1".
4. Sharks (blue rectangles + word) and piranhas (orange + single letter) should swim right→left toward the diver on the left.
5. Type the first letter of a shark to lock it (typed prefix turns green).
6. Finish typing → enemy zapped, score increases, zapper bar fills.
7. Backspace cancels lock; Tab cycles same-first-letter targets.
8. SPACE when zapper full clears all visible enemies.
9. 3 lives total; lose 1 each time an enemy reaches the diver.
10. Esc toggles a translucent "Paused" overlay.
11. Survive 60s → win; lose all lives → game over.

## Files added/modified (per agent summary, verified on disk)
- New `client/src/game/systems/{words,SpawnSystem,TypingSystem,ScoringSystem,ZapperSystem}.ts` + 5 `*.test.ts`
- New `client/src/game/entities/{Enemy,Shark,Piranha}.ts` (Creature.ts retained from earlier, unused now)
- Rewrote `client/src/game/scenes/GameScene.ts`
- Extended `client/src/game/eventBus.ts`, `client/src/state/matchStore.ts`
- Updated `client/src/game/PhaserGame.tsx`, `client/src/ui/HUD.tsx`, `client/src/App.tsx`
- New `client/src/ui/PauseOverlay.tsx`
- New `product_specs/gameplay/Gameplay_Spec.md`
- Updated `product_specs/Product_Spec.md` (§3 callout + §3.2 piranha row)
- Updated `AGENTS.md` (§3 routing table row)
- New `change_log/0004-gameplay-v1-zap-the-sharks/change_summary.md`
