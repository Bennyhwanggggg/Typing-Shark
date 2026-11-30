# CI/CD Pipeline

> This document describes the GitHub Actions CI/CD setup for **Typing Shark Web Edition** — a 100% static TypeScript frontend deployed automatically to **GitHub Pages** (`https://bennyhwanggggg.github.io/Typing-Shark/`).

---

## 1. Overview & Guiding Principles

| Principle | How it is applied |
|---|---|
| **Shift-left** | Lint, type-check, Vitest unit tests, root + `/Typing-Shark/` production builds, bundle-budget checks, and headless Playwright WebGL E2E suites run on every PR targeting `main` and every push to `main`. |
| **Fast & deterministic** | Yarn cache (`client/yarn.lock`), Playwright Chromium cache (`~/.cache/ms-playwright`), and bounded-concurrency E2E execution (`client/scripts/run-e2e.mjs`) keep full CI runtime fast and reproducible. |
| **Idempotent & reproducible** | `yarn install --frozen-lockfile` and `client/.nvmrc` pin exact Node and Yarn Classic (`1.22.22`) versions. |
| **Subpath-safe SPA bundle** | Production Pages deploys build with `VITE_BASE_PATH=/Typing-Shark/ yarn build` and emit `index.html`, `404.html` (SPA deep-link fallback), and `.nojekyll` via `client/vite.config.ts`. |
| **Gated non-cancelling CD** | `deploy-pages.yml` deploys only after `verify-and-build` passes, uses `concurrency: { group: pages, cancel-in-progress: false }` so `[skip ci]` digest commits from `update-recent-changes.yml` never cancel an in-flight Pages deployment, and scopes `pages: write` + `id-token: write` strictly to the `deploy` job. |

---

## 2. Pipeline Map

```
Developer pushes branch / opens PR targeting main
        │
        └─► Frontend CI (.github/workflows/frontend-ci.yml)
              install → lint → tsc → vitest → root build + budget
              → /Typing-Shark/ build + budget → Playwright WebGL E2E → dist artifact

Merge / push to main (or manual workflow_dispatch)
        │
        ├─► Frontend CI (re-runs on main)
        ├─► Pages Deploy (.github/workflows/deploy-pages.yml) [cancel-in-progress: false]
        │     verify-and-build (lint → tsc → vitest → /Typing-Shark/ build → budget → E2E → upload-pages-artifact@v3)
        │           └─► deploy (configure-pages@v5 → deploy-pages@v4)
        └─► Update Recent Changes (.github/workflows/update-recent-changes.yml)
              regenerates docs/RECENT_CHANGES.md [skip ci] (skipped by CI/CD guards; never cancels Pages)
```

---

## 3. Frontend CI Pipeline

**File:** `.github/workflows/frontend-ci.yml`
**Trigger:** `push` to `main`, `pull_request` targeting `main`, or `workflow_dispatch`.

| Step | Command / Action | Purpose |
|---|---|---|
| Checkout | `actions/checkout@v4` | Reproducible source snapshot |
| Node setup | `actions/setup-node@v4` (`client/.nvmrc`) | Pinned Node LTS + cached Yarn packages |
| Corepack | `corepack enable` | Activates `yarn@1.22.22` from `packageManager` |
| Install | `yarn install --frozen-lockfile` | Fails if `yarn.lock` drifted |
| Lint | `yarn lint` | ESLint over `client/src` (`.ts`, `.tsx`) |
| Type-check | `yarn tsc --noEmit` | Full TypeScript verification |
| Unit tests | `yarn test` | Vitest suite (catalog invariants, leaderboard, systems, UI) |
| Deterministic fuzz suites | `yarn test:fuzz` | Seeded Vitest fuzz & property suites (`client/src/fuzz/`: typing/input, simulation/bounds/clock, `localStorage` corruption & quota/SecurityError) |
| Root build + budget | `yarn build && node scripts/check-bundle-size.mjs dist` | Verifies portable `./` build and `<= 1.6 MB` gzipped chunk cap |
| Pages build + budget | `VITE_BASE_PATH=/Typing-Shark/ yarn build && node scripts/check-bundle-size.mjs dist` | Verifies `/Typing-Shark/` subpath bundle, `404.html`, and `.nojekyll` |
| Playwright WebGL E2E & User Journeys | `npx playwright install --with-deps chromium && yarn test:e2e` | Runs all 15 headless WebGL E2E suites including `/Typing-Shark/` preview, 6 full user journeys, and browser chaos-monkey fuzzing (`user-journeys-and-fuzz.e2e.mjs`) |
| Upload artifact | `actions/upload-artifact@v4` | Retains `client/dist` for 14 days |

---

## 4. GitHub Pages Deployment Pipeline

**File:** `.github/workflows/deploy-pages.yml`
**Trigger:** `push` to `main` or manual `workflow_dispatch`.

- **Job 1 (`verify-and-build`):** Runs `lint`, `tsc --noEmit`, `yarn test`, `yarn test:fuzz`, `VITE_BASE_PATH=/Typing-Shark/ yarn build`, `check-bundle-size.mjs dist`, and `yarn test:e2e`, then archives `client/dist` via `actions/upload-pages-artifact@v3`.
- **Job 2 (`deploy`, `needs: verify-and-build`):** Runs `actions/configure-pages@v5` and `actions/deploy-pages@v4` against the `github-pages` environment.
- **Interaction with `update-recent-changes.yml`:** Automated `chore(docs): regenerate recent-changes digest [skip ci]` commits are ignored by both `[skip ci]` and job `if:` guards, and `cancel-in-progress: false` ensures an active Pages deployment is never aborted.

### Required Repository Settings
1. **Settings → Pages → Build and deployment → Source:** `GitHub Actions` (note: on GitHub Free personal accounts, the repository visibility must be Public to enable GitHub Pages; GitHub Pro supports private Pages).
2. **Branch protection (`main`):** require `Frontend CI / lint-test-build` to pass before merging.

---

## 5. Reproducing CI Locally

From `client/` (matching `.github/workflows/frontend-ci.yml`, or via the root `npm run <script>` wrappers in `package.json`):

```bash
cd client
corepack enable
yarn install --frozen-lockfile
yarn lint
yarn tsc --noEmit
yarn test
yarn test:fuzz
yarn build
node scripts/check-bundle-size.mjs dist
VITE_BASE_PATH=/Typing-Shark/ yarn build
node scripts/check-bundle-size.mjs dist
npx playwright install --with-deps chromium
yarn test:e2e
```
