# 0045 — One-Command Root Local Dev Bootstrap, Developer Guide & Repo Hygiene

## What changed
Added a non-workspace root `package.json`, root `.nvmrc`, and zero-dependency `scripts/run-client.mjs` bootstrapper so `npm start`, `npm run dev`, `yarn start`, or `yarn dev` from a fresh `git clone` installs `client/` with `--frozen-lockfile` and launches Vite in one command; created `DEVELOPMENT.md` covering every local component (`FE`, `BE`/persistence adapters, procedural assets/audio, Pages preview, E2E, troubleshooting) and linked it from `README.md` and `AGENTS.md`; cleaned up `.gitignore` rules and tracked stray artifacts; and added Vitest regression coverage.

## Why
Fresh clones previously failed on root `npm start` / `yarn dev` (`ENOENT` / missing `package.json`) and root `nvm use`, risked `corepack enable` `EACCES` errors or interactive `[Y/n]` prompts, lacked a Node 25+ unbundled-Corepack fallback, tracked stray `tsconfig.tsbuildinfo` / `tmp_rovodev_smoke_log.txt` files, and lacked a unified component-by-component developer guide explaining how 100% of game functionality runs locally without a separate backend process.

## Files / areas affected
- `package.json`, `.nvmrc`, `scripts/run-client.mjs`, `scripts/run-client.d.mts`, `client/package.json`, `.claude/launch.json` — one-command root & `client/` launcher plus `build`, `preview`, `lint`, `typecheck`, `test`, `test:unit`, `test:fuzz`, and `test:e2e` wrappers.
- `DEVELOPMENT.md`, `README.md`, `AGENTS.md`, `CLAUDE.md`, `CI_CD.md` — full component-by-component developer guide, multi-word prefix controls, 6-Zone + Clam Bonus overview, `test:fuzz`, and Playwright setup.
- `.gitignore`, `client/.gitignore`, removed `client/tsconfig.tsbuildinfo` & `client/tmp_rovodev_smoke_log.txt` — ignore root lockfiles/`node_modules`, `.env*` (preserving `!.env.example`), `*.tsbuildinfo`, and `tmp_rovodev_*` while keeping `client/yarn.lock` tracked.
- `client/src/onboarding/localDevSetup.test.ts` — automated bootstrap, `.nvmrc`, `.gitignore`, hygiene, and `DEVELOPMENT.md` / `README.md` regression tests.

## Testing / verification
`lint`, `typecheck`, `test:unit`, `test:fuzz`, `build` + bundle budget, all 15 `test:e2e` suites, and clean `/tmp` clone `npm start` + `yarn dev` (`HTTP 200` on `:5173`, clean `git status --porcelain`).

## Follow-ups
None.
