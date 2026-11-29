# 0027 — Migrate 30-level catalog to static TypeScript, add localStorage leaderboard, and retire Spring Boot backend

## What changed
Migrated Typing Shark to a 100% static TypeScript SPA hosted first-class on GitHub Pages by porting `MasterWordList` (2,301 curated words across `SHORT`, `MEDIUM`, `LONG`, `XLONG`) and `LevelRepository` (all 30 deterministic levels, seed `8675309`, strict cross-level word uniqueness) into `client/src/catalog/`, wiring `client/src/net/api.ts` directly to it, adding an async `LeaderboardService` + `LocalStorageLeaderboardRepository` (`runId` upsert + replay score-inflation guard), and removing the Spring Boot `server/` stack and STOMP WebSocket ping.

## Why
The Java backend held no database or external broker—only an in-memory level generator and echo canary—while GitHub Pages previously relied on `VITE_OFFLINE_DEMO=true` (which mistakenly served `level-1.json` for all 30 levels). Moving the catalog to TypeScript makes GitHub Pages a zero-backend, full-30-level deployment today while preparing clean async contracts (`LeaderboardRepository`) for Phase 2 Cloudflare Workers + D1 (global leaderboards) and Durable Objects (real-time multiplayer typing races).

## Files / areas affected
- **Catalog & API:** `client/src/catalog/*`, `client/src/net/api.ts`, `client/src/net/api.test.ts`, `client/src/types/dto.ts`, removed `client/public/demo/*` and `client/src/net/ws.ts`.
- **Leaderboard & UI:** `client/src/leaderboard/*`, `client/src/state/runStore.ts`, `client/src/ui/Menu.tsx`, `client/src/App.tsx`, and unit/E2E tests (`client/e2e/static-catalog.e2e.mjs`).
- **Retired Backend & Updated CI/Docs:** removed `server/`, `.github/workflows/backend-ci.yml`, `.github/workflows/security-nightly.yml`, `@stomp/stompjs`; updated `.github/workflows/deploy-pages.yml`, `client/vite.config.ts`, `AGENTS.md`, `CLAUDE.md`, `.agents/guidelines/*`, `architecture/*`, `CI_CD.md`, `README.md`.

## Testing / verification
`yarn lint`, `yarn tsc --noEmit`, `yarn test` (200+ Vitest tests), `yarn build`, `check-bundle-size.mjs` (~405 KB gz <= 1.6 MB budget), and `yarn test:e2e` (live-canvas prefix + static GitHub Pages subpath E2E) all pass.

## Follow-ups
- Phase 2: implement `CloudflareLeaderboardRepository` against Cloudflare Workers + D1 and multiplayer race rooms on Cloudflare Durable Objects (`Deployment_Plan.md` §3).
