# 0039 — Automatic GitHub Actions CI & GitHub Pages CD Pipeline

## What changed
Upgraded `.github/workflows/frontend-ci.yml` and `.github/workflows/deploy-pages.yml` into a gated, subpath-verified CI/CD pipeline for `https://bennyhwanggggg.github.io/Typing-Shark/`, added automatic `404.html` SPA fallback + `.nojekyll` emission in `client/vite.config.ts`, parallelized Playwright E2E execution via `client/scripts/run-e2e.mjs`, and added Vitest + Playwright E2E coverage verifying `/Typing-Shark/` builds and `vite preview` gameplay.

## Why
Ensure every PR targeting `main` and push to `main` enforces lint, type-check, unit tests, root + `/Typing-Shark/` bundle checks, and full headless WebGL Playwright E2E verification, while gating GitHub Pages deployments behind quality checks and protecting in-flight Pages deployments from cancellation when `update-recent-changes.yml` pushes `[skip ci]` digest commits.

## Files / areas affected
- `.github/workflows/frontend-ci.yml` — Runs on PRs to `main`, pushes to `main`, and `workflow_dispatch`; adds `VITE_BASE_PATH=/Typing-Shark/` build check, Playwright Chromium caching/install, and `yarn test:e2e`.
- `.github/workflows/deploy-pages.yml` — Gated `verify-and-build` → `deploy` pipeline (`actions/configure-pages@v5`, `actions/upload-pages-artifact@v3`, `actions/deploy-pages@v4`) with `VITE_BASE_PATH=/Typing-Shark/`, `cancel-in-progress: false`, and `[skip ci]` digest guard.
- `client/src/net/basePath.ts`, `client/src/net/basePath.test.ts`, `client/vite.config.ts` — `normalizeBasePath()` helper plus build-time `404.html` and `.nojekyll` emission.
- `client/scripts/run-e2e.mjs`, `client/e2e/launchBrowser.mjs`, `client/e2e/github-pages-preview.e2e.mjs`, `client/src/audio/SoundEngine.ts`, `client/package.json` — Bounded-concurrency E2E runner, unified headless SwiftShader WebGL launcher across all 11 E2E suites, synchronous `masterGain.gain.value` coherence on Mute/Unmute, and `/Typing-Shark/` `vite preview` WebGL E2E verification (`0` failed requests).
- `CI_CD.md`, `architecture/deployment/Deployment_Plan.md`, `.agents/guidelines/VERIFICATION.md` — Synchronized CI/CD documentation.

## Testing / verification
`yarn lint`, `yarn tsc --noEmit`, `yarn test`, root + `VITE_BASE_PATH=/Typing-Shark/` `yarn build`, `node scripts/check-bundle-size.mjs dist`, and all 11 Playwright E2E suites (`yarn test:e2e`) passed locally and on GitHub Actions CI.

## Follow-ups
Enable **Settings → Pages → Source: GitHub Actions** on `Bennyhwanggggg/Typing-Shark` (making the repo Public if on GitHub Free) so `deploy-pages.yml` can publish `https://bennyhwanggggg.github.io/Typing-Shark/`.
