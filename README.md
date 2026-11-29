# Typing Shark Web Edition

[![Frontend CI](https://github.com/Bennyhwanggggg/Typing-Shark/actions/workflows/frontend-ci.yml/badge.svg)](https://github.com/Bennyhwanggggg/Typing-Shark/actions/workflows/frontend-ci.yml)
[![Pages Deploy](https://github.com/Bennyhwanggggg/Typing-Shark/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/Bennyhwanggggg/Typing-Shark/actions/workflows/deploy-pages.yml)

A browser-based typing arcade game inspired by the classic *Typing Shark*. Sea creatures swim toward a scuba diver carrying words on their backs; type the words to harpoon or zap them before they reach the diver. **Desktop/laptop browsers only.**

---

## What's Inside

- **100% Static TypeScript SPA (`client/`)** — Vite 5 + React 18 + TypeScript 5 + **Phaser 3** + Zustand. Zero backend server required to run locally or on **GitHub Pages**.
- **Deterministic 30-Level Campaign (`client/src/catalog/`)** — 2,301 curated unique English words (`SHORT`, `MEDIUM`, `LONG`, `XLONG`) partitioned deterministically across 30 levels (*Surface Shallows* 1–10, *Reef Run* 11–20, *Twilight Trench* 21–30) with strict cross-level word uniqueness, culminating in a **Megalodon Final Boss** deflection duel.
- **High-Score Leaderboard (`client/src/leaderboard/`)** — Persists top local runs (`score`, `clearTimeSec`, `accuracy`, `maxLevel`, `date`) in `localStorage` (backwards-compatible with pre-existing saved entries) behind an async `LeaderboardRepository` interface ready for Phase 2 **Cloudflare Workers + D1** global leaderboards and **Cloudflare Durable Objects** multiplayer races.
- **Specs & Architecture (`product_specs/`, `architecture/`, `AGENTS.md`, `CI_CD.md`)** — Full product design, deployment plan, CI/CD pipeline, and agent engineering harness (`.agents/`).

---

## Prerequisites

| Tool | Version | Pinned by |
|---|---|---|
| **Node.js** | 20 LTS (`20.19.0+`; also supports `22.13+` / `24+`) | [`client/.nvmrc`](./client/.nvmrc) |
| **Yarn** | Classic `1.22.x` (`1.22.22`) | `packageManager` in [`client/package.json`](./client/package.json) |
| **Desktop browser** | Latest Chrome, Firefox, Safari, or Edge | — |

---

## Quick Start (Single Terminal)

```bash
cd client
corepack enable      # one-time: activates Yarn 1.22.22
yarn install
yarn dev
```

Open **http://localhost:5173** in a desktop browser and select **Surface Shallows 1** to dive in:
- **`a–z`**: Lock onto and type enemy words (1-letter piranhas clear immediately).
- **`Backspace`**: Cancel current word lock.
- **`Tab`**: Cycle targets sharing the same leading letter.
- **`Space`**: Fire the **Shark Zapper** when charged to `100%`.
- **`Escape`**: Pause / resume gameplay.

---

## Verification & Production Build

```bash
cd client
yarn lint                                 # ESLint
yarn tsc --noEmit                         # TypeScript type-check
yarn test                                 # Vitest unit test suite
yarn build                                # Production static bundle -> client/dist/
node scripts/check-bundle-size.mjs dist   # <= 1.6 MB gzipped JS chunk guard
yarn test:e2e                             # Headless Chromium E2E against built dist/
yarn preview                              # Preview static production build on :4173
```

---

## Deployment

- **Phase 1 (Live):** Automatically built and deployed as a static site to **GitHub Pages** on pushes to `main` via [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml) (also deployable out of the box to Vercel via [`client/vercel.json`](./client/vercel.json) or Cloudflare Pages).
- **Phase 2 (Planned):** Serverless global leaderboards via **Cloudflare Workers + D1** and real-time multiplayer typing races via **Cloudflare Durable Objects** over CORS — see [`architecture/deployment/Deployment_Plan.md`](./architecture/deployment/Deployment_Plan.md).

---

## Further Reading

- [`AGENTS.md`](./AGENTS.md) — repository map and contributor conventions.
- [`product_specs/Product_Spec.md`](./product_specs/Product_Spec.md) — product vision and gameplay specs.
- [`architecture/frontend/Frontend_Architecture.md`](./architecture/frontend/Frontend_Architecture.md) — static TypeScript client architecture.
- [`architecture/deployment/Deployment_Plan.md`](./architecture/deployment/Deployment_Plan.md) — GitHub Pages hosting + Phase 2 Cloudflare architecture.
- [`CI_CD.md`](./CI_CD.md) — GitHub Actions CI/CD pipeline details.
- [`change_log/`](./change_log/) — chronological history of repository changes.
