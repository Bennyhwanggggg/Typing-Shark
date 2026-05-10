# Plan Review — Round 1

## Reviewer: reviewer-agent

## Decisions

| Item | Reviewer flag | Action |
|---|---|---|
| EchoControllerTest flakiness | BLOCKER | Keep STOMP integration test but with `WebSocketStompClient`, `BlockingQueue`, 5s timeout; if it proves flaky in this run, downgrade to a `@SpringBootTest` context-loads + a unit test of the controller method directly |
| Vite `/ws` proxy correctness | BLOCKER | Use `target: 'http://localhost:8080'` + `ws: true` (NOT `ws://...`); document explicitly in `vite.config.ts` |
| Hand-rolled DTOs vs OpenAPI | BLOCKER (drift risk) | Acknowledge in README; for bootstrap, hand-rolled DTOs are pragmatic. Add Springdoc OpenAPI dep + `/v3/api-docs` so client generation is *possible* later (nice-to-have promoted) |
| "Bootstrap skeleton" vs "spec MVP" | CLARIFICATION | Update Definition of Done wording in 01-overview.md and README to make this crystal clear |
| Single-player coupling to backend | CLARIFICATION | Add a local fallback level in `client/src/game/levels.ts` if API call fails; documented in README |
| Mobile/tablet gate | CLARIFICATION | Add a tiny `useEffect` UA/viewport check that shows an "unsupported device" overlay for `pointer:coarse` |
| TanStack Query missing | CLARIFICATION | Documented as deferred in README "What's not yet built" section |
| `/api/health` endpoint | NICE-TO-HAVE → ACCEPT | Cheap, useful for smoke test |
| `.gitignore` files | NICE-TO-HAVE → ACCEPT | Add at root, `client/`, `server/` |
| Springdoc OpenAPI | NICE-TO-HAVE → ACCEPT | Adds `/v3/api-docs` and Swagger UI for free |
| Frontend render smoke test | NICE-TO-HAVE → ACCEPT | Add `App.test.tsx` using React Testing Library |
| Root convenience script | NICE-TO-HAVE → DEFER | README clearly documents two-terminal flow; a justfile is overkill |
| Accessibility hooks | NICE-TO-HAVE → PARTIAL | Use semantic `<button>`, ensure focus visible via default browser styles; full a11y deferred |

## Updated plan additions
- Backend gets `health` controller (`GET /api/health` → `{status:"UP"}`).
- Backend `build.gradle.kts` adds `springdoc-openapi-starter-webmvc-ui:2.6.0`.
- Frontend Vite proxy uses `http://localhost:8080` target with `ws:true`.
- Frontend gets `client/src/game/levels.ts` fallback level.
- Frontend gets `client/src/App.test.tsx` render smoke test.
- Frontend gets a tiny "unsupported device" overlay for coarse pointer / narrow viewport.
- Three `.gitignore` files added.

No further blockers. Approved to proceed.
