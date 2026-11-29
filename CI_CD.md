# CI/CD Pipeline

> This document describes the GitHub Actions CI/CD setup for **Typing Shark Web Edition** — a 100% static TypeScript frontend deployed directly to **GitHub Pages**.

---

## 1. Overview & Guiding Principles

| Principle | How it is applied |
|---|---|
| **Shift-left** | Lint, type-check, unit tests, production build, and bundle-budget checks run on every PR touching `client/**`. |
| **Fast feedback** | Yarn cache keyed on `client/yarn.lock` keeps CI wall-clock time under ~2–4 minutes; concurrency groups cancel superseded PR runs. |
| **Idempotent & reproducible** | `yarn install --frozen-lockfile` and `client/.nvmrc` pin exact Node and Yarn Classic (`1.22.22`) versions. |
| **Single build artifact** | `yarn build` bundles all 30 deterministic levels in TypeScript with relative asset paths (`base: './'`), eliminating `VITE_OFFLINE_DEMO` divergences. |
| **Least privilege** | Workflows default to `permissions: contents: read`; Pages deployment elevates `pages: write` and `id-token: write` only on the `deploy` job. |

---

## 2. Pipeline Map

```
Developer pushes branch / opens PR
        │
        └─► Frontend CI (.github/workflows/frontend-ci.yml)
              install → lint → tsc → vitest → build → bundle-budget → dist artifact

Merge to main
        │
        ├─► Frontend CI (re-runs on main)
        ├─► Pages Deploy (.github/workflows/deploy-pages.yml)
        │     install → yarn build → bundle-budget → GitHub Pages deploy
        └─► Update Recent Changes (.github/workflows/update-recent-changes.yml)
              regenerates docs/RECENT_CHANGES.md [skip ci]
```

---

## 3. Frontend CI Pipeline

**File:** `.github/workflows/frontend-ci.yml`
**Trigger:** push to `main` or PR touching `client/**` or `.github/workflows/frontend-ci.yml`.

| Step | Command / Action | Purpose |
|---|---|---|
| Checkout | `actions/checkout@v4` | Reproducible source snapshot |
| Node setup | `actions/setup-node@v4` (`client/.nvmrc`) | Pinned Node LTS + cached Yarn packages |
| Corepack | `corepack enable` | Activates `yarn@1.22.22` from `packageManager` |
| Install | `yarn install --frozen-lockfile` | Fails if `yarn.lock` drifted |
| Lint | `yarn lint` | ESLint over `client/src` (`.ts`, `.tsx`) |
| Type-check | `yarn tsc --noEmit` | Full TypeScript verification |
| Unit tests | `yarn test` | Vitest suite (catalog invariants, leaderboard, systems, UI) |
| Build | `yarn build` | Production static bundle in `client/dist` |
| Bundle budget | `node scripts/check-bundle-size.mjs dist` | Enforces `<= 1.6 MB` gzipped max per `.js` chunk |
| Upload artifact | `actions/upload-artifact@v4` | Retains `client/dist` for 14 days |

---

## 4. GitHub Pages Deployment Pipeline

**File:** `.github/workflows/deploy-pages.yml`
**Trigger:** push to `main` (`client/**`, `.github/workflows/deploy-pages.yml`) or manual `workflow_dispatch`.

- Builds the full 30-level game (`yarn build`) with zero environment flags needed (`client/vite.config.ts` defaults `base` to `'./'`).
- Runs `node scripts/check-bundle-size.mjs dist` before publishing.
- Deploys `client/dist` to GitHub Pages via `actions/upload-pages-artifact@v3` and `actions/deploy-pages@v4`.

### Required Repository Settings
1. **Settings → Pages → Source:** `GitHub Actions`.
2. **Branch protection (`main`):** require `Frontend CI / lint-test-build` to pass before merging.

---

## 5. Reproducing CI Locally

```bash
cd client
corepack enable
yarn install --frozen-lockfile
yarn lint
yarn tsc --noEmit
yarn test
yarn build
node scripts/check-bundle-size.mjs dist
yarn test:e2e
```
