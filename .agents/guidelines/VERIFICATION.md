# Verification — the canonical checks

One canonical command sequence matching CI. If it isn't here, it isn't a gate.
Show the output; don't assert success.

> Source of truth for CI: `.github/workflows/frontend-ci.yml` and
> `.github/workflows/deploy-pages.yml`. Keep this file in sync with them — if
> you change a CI step, change it here too.

## Frontend (`client/`)

```bash
cd client
yarn install --frozen-lockfile      # first time / after lockfile changes
yarn lint                           # ESLint (src, .ts/.tsx)
yarn tsc --noEmit                   # type-check, no output
yarn test                           # Vitest unit + fuzz suites (run mode)
yarn test:fuzz                      # Deterministic seeded Vitest fuzz & property suites (src/fuzz)
yarn build                          # tsc --noEmit + vite build (relative ./ base)
node scripts/check-bundle-size.mjs dist   # bundle-size budget guard (<= 1.6 MB gz)
VITE_BASE_PATH=/Typing-Shark/ yarn build  # GitHub Pages /Typing-Shark/ subpath build + 404.html + .nojekyll
node scripts/check-bundle-size.mjs dist   # bundle-size budget guard on Pages build
yarn test:e2e                       # Headless Chromium WebGL E2E + 6-journey & chaos-monkey suites
```

- **Node** is pinned by `client/.nvmrc` (currently `20.19.0`; also accepts Node
  22.13+/24+).
- **Package manager** is Yarn Classic (`1.22.22`), pinned via `packageManager`
  in `client/package.json`. Do not introduce npm/pnpm lockfiles.
- Expected: ESLint clean, `tsc` silent, all Vitest specs pass, build succeeds,
  bundle-size guard passes, E2E checks pass. Quote test pass counts as evidence.

## Proving gameplay actually works (Phaser legibility)

A green unit-test run does **not** prove the game looks or plays right — Phaser
renders to a `<canvas>`, so its state is invisible to the DOM. When a change
affects gameplay, sprites, levels, speed, or visuals, additionally:

1. Run the static preview or dev server (`cd client && yarn preview` or `yarn dev`) and drive the actual flow,
2. Capture a screenshot or short video of the canvas at the relevant moment, and/or
3. Read observable game state (via `eventBus`, Zustand stores, or `window.__phaserGame`) and quote concrete numbers.

**Gotcha (headless/background browser tabs):** Phaser's game loop is driven by
`requestAnimationFrame`, which browsers freeze when the tab is backgrounded.
Work around it in automation by stepping the loop from devtools/Playwright:
`const g = window.__phaserGame; let t = g.loop.time; for (let i = 0; i < 600; i++) { t += 16; g.loop.step(t); }`.

## Regenerating the recent-changes digest

```bash
scripts/recent-changes.sh          # rewrites docs/RECENT_CHANGES.md (last 20)
```
CI does this automatically on push to `main`
(`.github/workflows/update-recent-changes.yml`); run it locally if you want the
digest fresh in your PR.
