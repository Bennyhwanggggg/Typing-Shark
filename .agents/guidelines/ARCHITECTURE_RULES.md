# Architecture Rules (mechanically-mindable invariants)

The layering and boundary rules a change must not break. These are the
enforceable subset of the full architecture docs — read the detail in
[`architecture/frontend/Frontend_Architecture.md`](../../architecture/frontend/Frontend_Architecture.md)
and
[`architecture/backend/Backend_Architecture.md`](../../architecture/backend/Backend_Architecture.md)
(section numbers cited below), but keep *these* rules in your head.

## Frontend (`client/`)

**Stack:** TypeScript + React 18 + **Phaser 3** (game canvas) + Vite; Zustand
stores; STOMP.js networking. See Frontend_Architecture §2–§4.

**Layer responsibilities & dependency direction** (§3.1, §4):
```
types/ (dto)  →  net/ (api, ws)  →  state/ (stores)  →  ui/ (React)   [DOM/menus/HUD]
                                                     ↘  game/ (Phaser) [canvas]
```
- `types/` depends on nothing project-local. Everything may depend on `types/`.
- **React and Phaser do not call each other directly.** They communicate only
  through the bridge: the **event bus** (`game/eventBus.ts`) and Zustand stores
  (`state/`). See §7 (React ↔ Phaser Bridge). Do not reach into Phaser scene
  internals from React, or mutate React state from inside a scene except via the
  bus/store.
- Game logic lives in `game/systems/` (e.g. `ScoringSystem`, `SpawnSystem`,
  `TypingSystem`, `ZapperSystem`) and `game/scenes/`. Keep systems
  pure/testable where possible — the unit tests mock Phaser.
- Sprites/assets: procedural SVG generation lives in `game/sprites/`; texture
  keys are **registered in `PreloadScene`** and must match exactly what scenes
  reference (see REGRESSION_MEMORY — the `__MISSING` texture bug).

**Non-negotiables**
- No new package manager: Yarn Classic only (PRINCIPLES §7, VERIFICATION).
- No mobile/touch code paths (out of scope, AGENTS.md §5).
- Respect the input-latency and bundle-size budgets (§5.2, §8); the bundle-size
  CI guard is a hard gate.

## Backend (`server/`)

**Stack:** Java 21 + Spring Boot (Gradle Kotlin DSL build). Modular monolith
now, microservices later. See Backend_Architecture §2, §3.1.

**Dependency direction** (classic Spring layering):
```
model/DTO  →  repository (data source)  →  service  →  controller / @MessageMapping
```
- Controllers and STOMP message handlers are thin; business logic lives in
  services; the data source lives behind a repository. No controller reaching
  into a repository past the service, no circular module deps.
- **Current state (important):** the backend has *no database yet* — there are
  no JPA/PostgreSQL/Redis/RabbitMQ dependencies in `server/build.gradle.kts`
  (only web, websocket, validation, actuator, springdoc). The level/word system
  (`com.typingshark.catalog.*`) is an **in-memory, deterministic** data source:
  `LevelRepository` builds all 30 levels from `MasterWordList` via seeded
  shuffles at startup. It is a "repository" in the layering sense, not a JPA
  one. The Postgres/Redis data model in Backend_Architecture §7 is the *target*,
  not what exists today — don't assume those services are wired.
- Preserve determinism (same input → identical levels) and the fail-fast
  validators in `MasterWordList` — there are regression tests pinning both
  (see [`REGRESSION_MEMORY.md`](REGRESSION_MEMORY.md) R4).

## Cross-stack contracts (keep in sync — AGENTS.md §4.2)

- **DTOs:** backend response/DTO shapes ↔ frontend `client/src/types/dto.ts`.
  The backend OpenAPI spec is the source of truth for generated clients; never
  hand-edit generated clients.
- **STOMP destinations:** backend `@MessageMapping` paths ↔ frontend
  subscriptions in `client/src/net/`. See Backend_Architecture §4.3.
- If you change one side of a contract, change the other **in the same PR** and
  verify both stacks (VERIFICATION → "Contract checks").

## When a rule must change

These invariants are meant to be stable. If a change genuinely requires
breaking one, that's an architectural decision: update the relevant
`architecture/` doc, note the trade-off in the `change_log/NNNN-.../` entry
(a `decisions.md` is the place for why-not-X), and call it out in review.
