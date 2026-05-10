# Typing Shark Web Edition

[![Backend CI](https://github.com/OWNER/typing-shark-web/actions/workflows/backend-ci.yml/badge.svg)](https://github.com/OWNER/typing-shark-web/actions/workflows/backend-ci.yml)
[![Frontend CI](https://github.com/OWNER/typing-shark-web/actions/workflows/frontend-ci.yml/badge.svg)](https://github.com/OWNER/typing-shark-web/actions/workflows/frontend-ci.yml)
[![Pages Deploy](https://github.com/OWNER/typing-shark-web/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/OWNER/typing-shark-web/actions/workflows/deploy-pages.yml)

> **Note:** Replace `OWNER` in the badge URLs above with your actual GitHub username or organisation once the repo is hosted on GitHub.

See [`CI_CD.md`](./CI_CD.md) for the full CI/CD design and how to use it.

A browser-based typing arcade game inspired by the classic *Typing Shark*. Sea creatures swim toward a diver carrying words on their backs; the player types the words to "harpoon" them before they reach the diver. **PC/laptop browsers only.**

This repository contains:

- **`product_specs/`** — what we are building and why (start with [`Product_Spec.md`](./product_specs/Product_Spec.md)).
- **`architecture/`** — how we are building it (frontend & backend architecture docs).
- **`server/`** — Spring Boot 3.3 (Java 21) backend API + WebSocket service.
- **`client/`** — Vite + React 18 + TypeScript + Phaser 3 browser client.
- **`AGENTS.md`** — single-page guide for AI agents and new contributors.
- **`change_log/`** — chronological record of every non-trivial change (one folder per feature, each with a `change_summary.md` ≤ 300 words). See [`AGENTS.md`](./AGENTS.md) §6.

> **Status:** This is a **bootstrap skeleton**, not the full spec MVP. It runs locally with no Docker / no databases / no auth, and demonstrates the architecture end-to-end with one playable single-player level, a REST endpoint, and a STOMP echo channel. See [What's NOT yet built](#whats-not-yet-built) below.

---

## Repository layout

```
.
├── AGENTS.md
├── README.md                         ← you are here
│
├── product_specs/
│   ├── Product_Spec.md
│   └── levels_and_progression/
│       └── Levels_And_Progression_Spec.md
│
├── architecture/
│   ├── frontend/Frontend_Architecture.md
│   └── backend/Backend_Architecture.md
│
├── server/                           ← Spring Boot backend
│   ├── build.gradle.kts
│   ├── gradlew
│   └── src/main/java/com/typingshark/...
│
├── client/                           ← Vite + React + Phaser frontend
│   ├── package.json
│   ├── vite.config.ts
│   └── src/...
│
└── change_log/                       ← per-feature change summaries (see AGENTS.md §6)
```

---

## Prerequisites

| Tool | Version | Pinned by |
|---|---|---|
| **Java** | 21 LTS (a JDK; the Gradle wrapper handles the Gradle version) | (none — install via your OS / SDKMAN / asdf) |
| **Node.js** | 20 LTS (`20.19.0` or newer; also accepts 22.13+/24+) | [`client/.nvmrc`](./client/.nvmrc) |
| **Yarn** | Classic 1.22.x (`1.22.22` recommended) | `packageManager` field in `client/package.json` (Corepack-aware) |
| **A modern desktop browser** | Latest Chrome / Firefox / Safari / Edge | — |

### Recommended setup using nvm + Corepack

If you use [nvm](https://github.com/nvm-sh/nvm) (or the faster [fnm](https://github.com/Schniz/fnm)), the Node version is picked up automatically from `client/.nvmrc`:

```bash
cd client
nvm install        # installs Node 20.19.0 if missing
nvm use            # switches the current shell to it
corepack enable    # one-time: lets Node activate the pinned Yarn version automatically
```

After this, `yarn` invocations inside `client/` will use exactly the version declared in `package.json`'s `packageManager` field — no global Yarn install required.

### Verify

```bash
java -version       # openjdk 21.x.x
node -v             # v20.19.0 (or newer)
yarn -v             # 1.22.22
```

### Don't have nvm? You don't have to use it.

Any Node 20+ will do. Install Node directly from https://nodejs.org or via your OS package manager, then enable Yarn with either `corepack enable` (built into Node 16+) or `npm i -g yarn`.

---

## Run it locally

You will need **two terminals**: one for the backend, one for the frontend.

### Terminal 1 — backend (Spring Boot)

```bash
cd server
./gradlew bootRun
```

The API listens on `http://localhost:8080`. Wait for the `Started TypingSharkApplication` log line (~10–20 s).

Quick sanity check from another shell:
```bash
curl http://localhost:8080/api/health           # {"status":"UP"}
curl http://localhost:8080/api/levels/level-1   # full level JSON
```

### Terminal 2 — frontend (Vite dev server)

```bash
cd client
yarn install        # first time only (or just `yarn`)
yarn dev
```

Open **http://localhost:5173** in a desktop browser.

The Vite dev server proxies `/api` and `/ws` to `http://localhost:8080`, so the frontend talks to the backend without CORS issues.

### Try it out
1. Click **"Ping server"** — sends a STOMP message to `/app/echo` and shows the server's reply with timestamp. (Proves real-time wiring.)
2. Click **"Play Adventure Level 1"** — loads Level 1 from `/api/levels/level-1`, then drops you into Phaser. Type the words on the falling creatures to harpoon them. You have 3 lives. If a creature reaches the bottom you lose a life. Survive 60 seconds to win.

---

## Run the tests

### Backend
```bash
cd server
./gradlew test
```
Runs JUnit 5 tests including the STOMP-over-WebSocket integration test.

### Frontend
```bash
cd client
yarn test            # one-shot run (vitest)
yarn test:watch      # watch mode while developing
```

### Linting
```bash
cd client
yarn lint            # ESLint over src/
```

---

## Build for production

### Backend
```bash
cd server
./gradlew bootJar
# → server/build/libs/typing-shark-server-0.1.0-SNAPSHOT.jar
java -jar build/libs/typing-shark-server-0.1.0-SNAPSHOT.jar
```

### Frontend
```bash
cd client
yarn build           # → client/dist/
yarn preview         # serve the production build locally on :4173
```

---

## What's implemented

**Backend (`server/`)**
- Spring Boot 3.3.5 on Java 21 with **virtual threads enabled** (`spring.threads.virtual.enabled=true`).
- `GET /api/health` — Actuator-backed health endpoint.
- `GET /api/levels/{id}` — returns Level 1 (`level-1`) seeded in memory; 404 for unknown ids.
- `GET /v3/api-docs` and `/swagger-ui.html` — Springdoc OpenAPI for free.
- **STOMP-over-WebSocket** at `/ws` with the in-memory simple broker on `/topic`.
- Echo controller (`@MessageMapping("/echo") → /topic/echo`) as the canary for real-time wiring.
- Tests: `LevelControllerTest`, `HealthControllerTest`, `EchoControllerIntegrationTest` (real STOMP client over `WebSocketStompClient`).

**Frontend (`client/`)**
- Vite + React 18 + TypeScript shell.
- Phaser 3 game scene mounted via a stable `useEffect` so React never re-renders the canvas.
- Typed React ↔ Phaser event bus (`match:scoreChanged`, `match:livesChanged`, `match:ended`).
- Zustand store for HUD state (score, WPM, accuracy, lives).
- `@stomp/stompjs` client with a `pingEcho()` helper.
- `getLevel()` REST helper with a local fallback level if the API is unreachable.
- "Unsupported device" overlay shown on coarse-pointer devices (mobile/tablet).
- Tests: vitest + jsdom + React Testing Library; covers the store, event bus, network helper, and an `<App />` smoke render.

---

## What's NOT yet built

This bootstrap deliberately defers most of the spec to keep the initial cycle small and runnable. Per the [`Product_Spec.md`](./product_specs/Product_Spec.md) roadmap, the following are **not yet implemented**:

- Persistence (Postgres, Redis) — Level data is in-memory.
- Authentication / OIDC — endpoints are public.
- Online multiplayer modes (1v1 Duel, Battle Royale) — only the STOMP echo scaffold exists.
- Matchmaking, leaderboards, friends, achievements.
- The other 29 levels of single-player Adventure.
- Asset art (creatures are coloured rectangles with text labels — proper sprites need a game artist).
- Localization beyond English.
- TanStack Query / OpenAPI-generated client (using raw `fetch` and hand-rolled DTOs for now).
- CI/CD, Docker images, Kubernetes manifests.
- Service Worker / PWA shell.

See the **Roadmap** section of `Product_Spec.md` for the planned phases (MVP → v2.0).

---

## Troubleshooting

**Frontend can't reach the backend**
- Make sure the backend is up and listening on `:8080` (`curl http://localhost:8080/api/health`).
- Vite proxies `/api` and `/ws` — if you change ports, update [`client/vite.config.ts`](./client/vite.config.ts).

**`./gradlew` permission denied**
- `chmod +x server/gradlew`

**Port already in use**
- Backend: change `server.port` in `server/src/main/resources/application.yaml`.
- Frontend: change `server.port` in `client/vite.config.ts`.

**Tests pass locally but `yarn install` is slow**
- First install pulls Phaser (~5 MB) and React; subsequent installs use Yarn's offline cache.

---

## Further reading

- [`AGENTS.md`](./AGENTS.md) — routing index for the whole repo, conventions for AI agents.
- [`product_specs/Product_Spec.md`](./product_specs/Product_Spec.md) — the product spec.
- [`product_specs/levels_and_progression/Levels_And_Progression_Spec.md`](./product_specs/levels_and_progression/Levels_And_Progression_Spec.md) — detailed level structure.
- [`architecture/frontend/Frontend_Architecture.md`](./architecture/frontend/Frontend_Architecture.md) — frontend architecture and stack rationale.
- [`architecture/backend/Backend_Architecture.md`](./architecture/backend/Backend_Architecture.md) — backend architecture, STOMP, virtual threads, scaling.
- [`change_log/`](./change_log/) — chronological history of every non-trivial change in the repo.
