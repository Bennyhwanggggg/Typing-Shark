# Typing Shark Web Edition

[![Frontend CI](https://github.com/Bennyhwanggggg/Typing-Shark/actions/workflows/frontend-ci.yml/badge.svg)](https://github.com/Bennyhwanggggg/Typing-Shark/actions/workflows/frontend-ci.yml)
[![Pages Deploy](https://github.com/Bennyhwanggggg/Typing-Shark/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/Bennyhwanggggg/Typing-Shark/actions/workflows/deploy-pages.yml)

A browser-based typing arcade game inspired by the classic *Typing Shark*. Sea creatures swim toward a scuba diver carrying words on their backs; type the words to harpoon or zap them before they reach the diver. **Desktop/laptop browsers only.**

> **Full Local Developer Guide:** See **[`DEVELOPMENT.md`](./DEVELOPMENT.md)** for the complete component-by-component setup (`FE`, `BE` / local persistence & catalog adapters, procedural WebGL/Web Audio pipeline, GitHub Pages subpath preview, E2E suites, and troubleshooting).

---

## Architecture & What's Inside (100% Full Functionality Locally)

- **Frontend (`FE` — `client/`)** — Static TypeScript 5 + React 18 + Vite 5 + **Phaser 3** WebGL (`2x` HiDPI `Rope` spine rigs) + Zustand + zero-asset procedural Web Audio (`SoundEngine`).
- **Backend (`BE`) & Persistence Layer (`client/src/catalog/`, `client/src/leaderboard/`, `client/src/state/`)** — **Zero separate backend process, database, Docker container, or `.env` keys required.** 100% of game features run in-browser via an in-memory deterministic catalog (`api.ts`) and async `localStorage` repository adapters (`LocalStorageLeaderboardRepository` storing Top-10 runs by `runId`, plus star mastery & audio stores), with clean async interfaces ready for Phase 2 **Cloudflare Workers + D1 + Durable Objects** (the early prototype Java `server/` backend is retired).
- **Deterministic 30-Level, 6-Zone Campaign (`client/src/catalog/`)** — 2,301 curated unique English words (`SHORT`, `MEDIUM`, `LONG`, `XLONG`) partitioned deterministically with strict cross-level word uniqueness across **6 Depth Zones** (5 levels per zone: *Zone 1 · Surface Shallows* 1–5, *Zone 2 · Coral Gardens* 6–10, *Zone 3 · Kelp Forest* 11–15, *Zone 4 · Twilight Drop-off* 16–20, *Zone 5 · Midnight Abyss* 21–25, *Zone 6 · Hadal Trench* 26–30), featuring **mandatory Zone-End 24-Clam Single-Letter (`a–z`) Pearl Bonus stages** after Levels 5, 10, 15, 20, 25, and 30, Clear-Time + Precision **1–3 Star Mastery**, and a **Megalodon Final Boss** word-torpedo deflection duel.
- **Specs, Developer Guide & Harness (`DEVELOPMENT.md`, `product_specs/`, `architecture/`, `AGENTS.md`, `CI_CD.md`)** — Full product design, local development guide, deployment plan, CI/CD pipeline, and agent engineering harness (`.agents/`).

---

## Prerequisites

| Tool | Version | Pinned by |
|---|---|---|
| **Node.js** | 20 LTS (`20.19.0+`; also supports `22.13+` / `24+`) | [`.nvmrc`](./.nvmrc) & [`client/.nvmrc`](./client/.nvmrc) |
| **Yarn Classic** | `1.22.22` *(auto-bootstrapped on first run — no `sudo corepack enable` required)* | `packageManager` in [`package.json`](./package.json) & [`client/package.json`](./client/package.json) |
| **Desktop browser** | Latest Chrome, Firefox, Safari, or Edge | — |

---

## Quick Start (One Command from Repo Root)

Clone the repository and run a single command from the repository root to launch the full game with all 30 levels, bonus stages, boss fight, audio, and local leaderboard persistence:

```bash
# Optional if you use nvm or fnm:
nvm use

# Auto-installs client/ dependencies via Yarn 1 (--frozen-lockfile) on first run and starts Vite:
npm start
```

Equivalent one-command aliases from the repo root: `npm run dev`, `yarn start`, or `yarn dev` (`scripts/run-client.mjs` resolves `yarn`, `corepack yarn` with `COREPACK_ENABLE_DOWNLOAD_PROMPT=0`, or `npx --yes yarn@1.22.22` on Node 25+ where Corepack is unbundled, without creating `package-lock.json` or mutating `client/yarn.lock`).

Open **http://localhost:5173** in a desktop browser and select Level **1 (`Surface Shallows 1`)** in **Zone 1 · Surface Shallows** to dive in (or click **`⚡ Boss (dev)`** in dev mode to jump straight to the Megalodon Boss). For component-by-component details and troubleshooting, see **[`DEVELOPMENT.md`](./DEVELOPMENT.md)**.

### Controls

- **`a–z`**: Dynamically prefix-match **all** matching creatures on screen simultaneously (completing an exact word — including 1-letter piranhas and zone-end bonus clams — harpoons/opens the closest matching target immediately).
- **`Backspace`**: Remove the last typed character, progressively widening the active candidate set.
- **`Tab`**: Clear the entire active typed prefix immediately.
- **`Space`** (or click the charged energy meter): Fire the full-screen **Shark Zapper** when charged to `100%`.
- **`Enter`**: Pause / resume gameplay.
- **`🔊 Sound On` / `🔇 Muted` button**: Toggle procedural underwater ambience, typing/zap SFX, and Megalodon boss music in the Menu or HUD.

---

## Verification & Production Build

From the **repository root** (auto-bootstraps `client/` if needed):

```bash
npm run lint                              # ESLint over client/src (.ts, .tsx)
npm run typecheck                         # TypeScript type-check (tsc --noEmit)
npm run test:unit                         # Vitest unit test suites (excludes src/fuzz)
npm run test:fuzz                         # Deterministic seeded Vitest fuzz & property suites
npm test                                  # Full Vitest suite (unit + fuzz)
npm run build                             # Production static bundle -> client/dist/
npm run check:bundle                      # <= 1.6 MB gzipped JS chunk guard
npx --prefix client playwright install --with-deps chromium   # One-time browser setup for E2E
npm run test:e2e                          # All 15 headless WebGL Playwright E2E & journey suites
npm run preview                           # Preview static production build on :4173
```

Or directly inside **`client/`** (canonical CI sequence):

```bash
cd client
corepack enable                           # Or prefix commands with `corepack yarn ...`
yarn install --frozen-lockfile
yarn lint
yarn tsc --noEmit
yarn test
yarn test:fuzz
yarn build
node scripts/check-bundle-size.mjs dist
npx playwright install --with-deps chromium   # First time only
yarn test:e2e
yarn preview
```

---

## Deployment

- **Phase 1 (Live):** Automatically built and deployed as a static site to **GitHub Pages** on pushes to `main` via [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml) (also deployable out of the box to Vercel via [`client/vercel.json`](./client/vercel.json) or Cloudflare Pages).
- **Phase 2 (Planned):** Serverless global leaderboards via **Cloudflare Workers + D1** and real-time multiplayer typing races via **Cloudflare Durable Objects** over CORS — see [`architecture/deployment/Deployment_Plan.md`](./architecture/deployment/Deployment_Plan.md).

---

## Further Reading

- **[`DEVELOPMENT.md`](./DEVELOPMENT.md)** — complete local developer setup (`FE`, `BE`/persistence, preview, E2E, troubleshooting).
- [`AGENTS.md`](./AGENTS.md) — repository map and contributor conventions.
- [`product_specs/Product_Spec.md`](./product_specs/Product_Spec.md) — product vision and gameplay specs.
- [`architecture/frontend/Frontend_Architecture.md`](./architecture/frontend/Frontend_Architecture.md) — static TypeScript client architecture.
- [`architecture/backend/Backend_Architecture.md`](./architecture/backend/Backend_Architecture.md) — retired Spring Boot context + Phase 2 Cloudflare Workers/D1/DO target.
- [`architecture/deployment/Deployment_Plan.md`](./architecture/deployment/Deployment_Plan.md) — GitHub Pages hosting + Phase 2 Cloudflare architecture.
- [`CI_CD.md`](./CI_CD.md) — GitHub Actions CI/CD pipeline details.
- [`change_log/`](./change_log/) — chronological history of repository changes.
