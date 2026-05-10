# 04 — Testing Strategy

## Backend (Spring Boot)
- `LevelControllerTest`
  - `GET /api/levels/level-1` → 200, body has `id == level-1`, `words` non-empty, `durationSeconds > 0`
  - `GET /api/levels/does-not-exist` → 404
- `EchoControllerTest`
  - Boot full app on a random port. Connect a STOMP client to `ws://localhost:{port}/ws`. Subscribe `/topic/echo`. Send to `/app/echo` with `{text:"hello"}`. Assert reply contains `text=="hello"` and a server timestamp within 2 seconds.
- Run via: `./gradlew test`

## Frontend (Vitest)
- `matchStore.test.ts` — initial state, `setScore`, `loseLife`, `reset`
- `eventBus.test.ts` — register listener, emit, listener invoked with payload
- `api.test.ts` — mock `fetch` to return `Level` JSON; `getLevel('level-1')` resolves to it; 404 throws

Phaser scene logic is **not** unit-tested (DOM/canvas-heavy, low ROI for MVP); covered by smoke test instead.

## Smoke Test (manual; documented in evidence.md)
1. `cd server && ./gradlew bootRun` (wait for `Started TypingSharkApplication`)
2. `curl -s http://localhost:8080/api/levels/level-1 | head -c 200` — should print JSON
3. `cd client && yarn install && yarn dev`
4. Open `http://localhost:5173` in a browser (manual; in a CI-style run, just verify the dev server starts and responds 200 on `/`)
5. Click "Ping server" → toast/box shows echo with timestamp
6. Click "Play Adventure Level 1" → creatures appear, typing matches words, lives go down, game-over screen shows

If we cannot run a real browser, we substitute step 4–6 with: `curl -s -o /dev/null -w "%{http_code}" http://localhost:5173/` returns 200, and we ensure `yarn build` produces a bundle.

## Linting
- `yarn lint` (frontend ESLint)
- (Backend) `./gradlew check` includes test phase; no Spotless yet for MVP

## Iterate-until-green policy
- Any failing test or lint error must be fixed before moving on. No `@Disabled`, no `// eslint-disable`, no `expect(true)`.
