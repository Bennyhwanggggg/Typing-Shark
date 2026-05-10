# Plan: Initial Build of Typing Shark Web Edition

## Index
- [01-overview.md](./01-overview.md) — Problem statement, MVP scope
- [02-architecture.md](./02-architecture.md) — How stacks fit together for the bootstrap
- [03-implementation-plan.md](./03-implementation-plan.md) — Ordered file-by-file work
- [04-testing.md](./04-testing.md) — Test scenarios and how to verify
- [reviews/](./reviews/) — Review rounds
- [topics/](./topics/) — Deep dives
- [evidence.md](./evidence.md) — Raw test output

## Key Decisions
| Decision | Choice | Rationale |
|---|---|---|
| Scope of "build" | **Bootstrap MVP** of both stacks: runnable services, one playable single-player level, one REST endpoint, one STOMP echo, no DB required to run | Specs describe a 12-month roadmap; "build it" in one shot is unrealistic. We deliver an architecturally-correct skeleton that proves the chosen stack works and is easy to extend |
| Backend persistence | **In-memory** (HashMap) for MVP; H2/Postgres swappable later via Spring profiles | Lets `./gradlew bootRun` work with zero infra |
| Frontend bundler | **Vite** per Frontend_Architecture.md §2 | Required by spec |
| Game engine | **Phaser 3** per spec | Required |
| Real-time | **STOMP over WebSocket** with simple in-memory broker (external broker deferred) | Matches spec; broker-relay deferred until multi-pod deploy |
| Run instructions | **README.md** at repo root with prereqs, run, build, test commands | Explicit user request |
| Folder layout | `client/` for frontend, `server/` for backend (per architecture docs) | Matches Frontend_Architecture.md §4 and Backend_Architecture.md |
