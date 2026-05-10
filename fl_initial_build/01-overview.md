# 01 — Overview

## User Request
> "Build the front and backend according to the spec. At the end, create a README.md with overview and instructions on how to run each component."

## Interpretation
The spec set describes a 12-month product. A literal "build" is impossible in one workflow. We deliver a **runnable, architecturally-faithful MVP skeleton** of both stacks that:
- Runs locally with one command per stack (no Docker required, no external services)
- Demonstrates the key architecture choices: Phaser 3 in a React shell, Spring Boot 3 with STOMP-over-WebSocket and virtual threads
- Implements *one* end-to-end vertical slice the user can play in a browser: a single-player "Adventure Level 1" with creatures, typing, scoring
- Implements one REST endpoint (`GET /api/levels/{id}`) and one STOMP echo flow proving the wiring
- Has a small but real test suite on each side (Vitest unit + Spring `@WebMvcTest`)

## Out of scope for this workflow
- Database integration (Postgres/Redis/RabbitMQ) — deferred; in-memory only
- OIDC / Auth0 — public stub endpoints only
- Online multiplayer modes (Duel, BR) — STOMP scaffold only
- Achievements, friends, shop, season pass, etc.
- CI / Docker / K8s manifests
- Localization beyond English
- Sprite art — rectangles + text labels only (proper assets need a game artist)

## Definition of Done
- `cd server && ./gradlew bootRun` starts the API on `:8080`
- `cd client && yarn dev` starts Vite on `:5173`
- Browser at `http://localhost:5173` shows a menu, "Play Adventure Level 1" works, creatures fall, typing harpoons them, score & lives update, win/lose state shown
- `yarn test` and `./gradlew test` both pass
- Root `README.md` documents prereqs, run, build, test
