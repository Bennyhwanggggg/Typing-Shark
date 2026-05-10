# 0001 — Initial Bootstrap Build

## What changed
Stood up the first runnable scaffold of both stacks for **Typing Shark Web Edition**:

- `server/` — Spring Boot 3.3.5 on Java 21 with virtual threads. Provides `GET /api/health`, `GET /api/levels/{id}` (in-memory Level 1 seeded with ~40 short English words), STOMP-over-WebSocket at `/ws` with `EchoController` (`@MessageMapping("/echo") → /topic/echo`) as the real-time canary, Springdoc OpenAPI at `/v3/api-docs`.
- `client/` — Vite + React 18 + TypeScript shell with Phaser 3 game canvas. Mounts a stable `<PhaserGame>` via `useEffect`, drives a typed React↔Phaser event bus, Zustand store for HUD state, `@stomp/stompjs` for the echo, `getLevel()` REST helper with a local fallback. Includes an "unsupported device" overlay for coarse-pointer hosts.
- Root `README.md` — prerequisites, run/test/build instructions, troubleshooting, and explicit "what's NOT yet built" caveats versus the full spec.

## Why
The four spec/architecture docs (`product_specs/Product_Spec.md`, sub-spec, `architecture/{frontend,backend}/...`) describe a 12-month roadmap. This change delivers an architecturally-faithful **bootstrap skeleton** that proves the chosen stack works end-to-end and is easy to extend, without trying to ship the full product in one cycle.

## Files / areas affected
- New: `server/**`, `client/**`, root `README.md`, `.gitignore` files
- Planning artifacts: `fl_initial_build/` (preserved as historical reference; future work uses `change_log/`)
- No changes to `product_specs/` or `architecture/` content (only cross-link cleanups)

## Testing / verification
- Backend: `./gradlew test` → `BUILD SUCCESSFUL` (5 tests including a real STOMP `WebSocketStompClient` integration test); `bootRun` + curl smoke confirmed `/api/health`, `/api/levels/level-1` (200), `/api/levels/missing` (404).
- Frontend: vitest suite covers store, event bus, network helper, and a real `<App />` render via React Testing Library; `tsc --noEmit` clean.

## Follow-ups
- Persistence (Postgres/Redis), auth (OIDC), real online modes (Duel, Battle Royale), matchmaking, leaderboards, sprite art, the remaining 29 levels, CI/CD. See `Product_Spec.md` Roadmap.
