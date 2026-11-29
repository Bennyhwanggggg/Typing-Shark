# Deployment Plan — Typing Shark Web Edition

> Companion to [`Product_Spec.md`](../../product_specs/Product_Spec.md) and the
> [frontend](../frontend/Frontend_Architecture.md) / [backend](../backend/Backend_Architecture.md)
> architecture docs. Covers **Phase 1 (live): 100% static TypeScript SPA on GitHub Pages**
> and **Phase 2 (planned): serverless global leaderboards & multiplayer rooms on Cloudflare**.

---

## 1. Architecture Overview by Phase

| Phase | Scope | Hosting / Runtime | Persistence & Real-Time |
|---|---|---|---|
| **Phase 1 (Current)** | 30-level Adventure campaign, Megalodon Boss, local High-Score Leaderboard | **GitHub Pages** (static `client/dist/` bundle; also compatible with Vercel / Cloudflare Pages) | In-memory deterministic TS catalog (`client/src/catalog/`, seed `8675309`) + browser `localStorage` (`LocalStorageLeaderboardRepository`) |
| **Phase 2 (Planned)** | Global High-Score Leaderboard + 1v1 Duel & Battle Royale typing races | Static SPA on **GitHub Pages** calling **Cloudflare Workers** over HTTPS + CORS | **Cloudflare D1** (edge SQLite leaderboard) + **Cloudflare Durable Objects** (stateful WebSocket Hibernation race rooms) |

### Why this replaced Spring Boot + Cloud Run
- **Zero idle cost & zero cold starts:** Moving the deterministic 30-level catalog into pure TypeScript eliminated the stateless Java `server/` container, removing JVM cold-start latency and the ~$5–15/mo `min-instances: 1` Cloud Run cost.
- **No offline/online split:** Previously, GitHub Pages required `VITE_OFFLINE_DEMO=true` and accidentally served `level-1.json` for all 30 levels. Now a single static build (`yarn build`) ships the full 2,301-word `MasterWordList` and all 30 levels identically everywhere.
- **Native single-room WebSocket state in Phase 2:** Cloudflare Durable Objects co-locate authoritative room state and WebSocket connections in a single globally-routed actor without needing an external RabbitMQ/Redis STOMP broker.

---

## 2. Phase 1 — Static Frontend on GitHub Pages (Current)

### 2.1 Build & Base-Path Strategy
- `client/vite.config.ts` normalizes `VITE_BASE_PATH` via `normalizeBasePath()` (`client/src/net/basePath.ts`), defaulting to `'./'` locally and setting `'/Typing-Shark/'` in GitHub Pages builds (`VITE_BASE_PATH=/Typing-Shark/ yarn build`).
- Every production build also emits `dist/404.html` (identical SPA fallback so deep links under `/Typing-Shark/...` load `/Typing-Shark/assets/...` cleanly without 404ing) and `dist/.nojekyll`.
- Relative `./assets/...` (default) or explicit `/Typing-Shark/assets/...` URLs allow the static `client/dist` artifact to run cleanly on:
  - **GitHub Pages project URLs** (`https://<owner>.github.io/Typing-Shark/`),
  - **Custom apex/subdomains** (`https://typingshark.example.com/`),
  - **Vercel** (`client/vercel.json` SPA rewrite) or **Cloudflare Pages**, and
  - **Local preview** (`cd client && yarn preview` or `VITE_BASE_PATH=/Typing-Shark/ yarn preview`).
- All creature and diver sprites are procedural SVGs generated in-memory, so there are no external texture path issues.

### 2.2 Automated GitHub Pages Workflow (`.github/workflows/deploy-pages.yml`)
On every push to `main` (excluding automated `[skip ci]` digest commits from `update-recent-changes.yml`) or manual `workflow_dispatch`, with `concurrency: { group: pages, cancel-in-progress: false }`:
1. **`verify-and-build` job:** Sets up Node (`client/.nvmrc`) + Corepack (`yarn@1.22.22`), runs `yarn install --frozen-lockfile`, `yarn lint`, `yarn tsc --noEmit`, `yarn test`, builds `client/dist` with `VITE_BASE_PATH=/Typing-Shark/ yarn build`, verifies the bundle-size budget (`node scripts/check-bundle-size.mjs dist` <= 1.6 MB gzipped per `.js` chunk), runs all 11 headless Playwright WebGL E2E suites (`yarn test:e2e`), and uploads `client/dist` via `actions/upload-pages-artifact@v3`.
2. **`deploy` job (`needs: verify-and-build`):** Runs `actions/configure-pages@v5` and `actions/deploy-pages@v4` with job-scoped `pages: write` and `id-token: write` permissions.

### 2.3 Required GitHub Repository Settings
1. Navigate to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
2. The `deploy` job uses the `github-pages` environment with job-scoped `pages: write` and `id-token: write` permissions.

---

## 3. Phase 2 — Global Leaderboards & Multiplayer on Cloudflare (Planned)

```
┌─────────────────────────── Browser (GitHub Pages Origin) ───────────────────────────┐
│  React UI + Phaser 3 Canvas                                                         │
│   ├── client/src/catalog/      (30 deterministic levels in-memory)                  │
│   ├── client/src/leaderboard/  (LeaderboardService → LeaderboardRepository)         │
│   └── future race client       (WebSocket room client)                              │
└───────────────────┬──────────────────────────────────────────────┬──────────────────┘
                    │ HTTPS REST + CORS                            │ WSS + CORS/Origin check
                    ▼                                              ▼
     ┌──────────────────────────────┐               ┌─────────────────────────────────┐
     │ Cloudflare Worker (API Edge) │               │ Cloudflare Worker →             │
     │  GET  /api/leaderboard       │               │   Durable Object (RaceRoomDO)   │
     │  POST /api/leaderboard       │               │  WSS /api/rooms/:roomId/ws      │
     └──────────────┬───────────────┘               └─────────────────────────────────┘
                    ▼
     ┌──────────────────────────────┐
     │ Cloudflare D1 (SQLite)       │
     │  Table: leaderboard_runs     │
     │  ON CONFLICT(run_id) UPSERT  │
     └──────────────────────────────┘
```

### 3.1 Global High-Score Leaderboard (`Cloudflare Workers + D1`)
`client/src/leaderboard/` is already structured around an async `LeaderboardRepository` interface (`listTopRuns(limit)` and `recordRun(entry)`), keyed by a persistent per-run `runId` stored in `runStore`.

To plug in the global leaderboard in Phase 2:
1. Provision a D1 database (`wrangler d1 create typing-shark-leaderboard`) with schema:
   ```sql
   CREATE TABLE IF NOT EXISTS leaderboard_runs (
     run_id TEXT PRIMARY KEY,
     player_name TEXT NOT NULL DEFAULT 'Diver',
     score INTEGER NOT NULL,
     clear_time_sec REAL,
     accuracy REAL NOT NULL,
     max_level INTEGER NOT NULL,
     defeated_boss INTEGER NOT NULL DEFAULT 0,
     recorded_at TEXT NOT NULL
   );
   CREATE INDEX IF NOT EXISTS idx_leaderboard_score
     ON leaderboard_runs (score DESC, defeated_boss DESC, max_level DESC, accuracy DESC, clear_time_sec ASC);
   ```
2. Expose `GET /api/leaderboard?limit=10` and `POST /api/leaderboard` on a Cloudflare Worker with strict CORS headers allowing the GitHub Pages origin (`https://<owner>.github.io`) and basic rate-limiting / payload bounds validation (`score >= 0`, `0 <= accuracy <= 1`, `1 <= max_level <= 30`, `clear_time_sec >= 0`).
3. Use `INSERT INTO leaderboard_runs ... ON CONFLICT(run_id) DO UPDATE SET score = MAX(leaderboard_runs.score, excluded.score), ...` so progressive level wins within a single campaign run update the same row rather than creating duplicate entries.
4. Add `CloudflareLeaderboardRepository` in `client/src/leaderboard/` (falling back to `LocalStorageLeaderboardRepository` when offline or when `VITE_LEADERBOARD_API_URL` is unset).

### 3.2 Real-Time Multiplayer Typing Races (`Cloudflare Durable Objects`)
For 1v1 Duel and Battle Royale (up to 16 players):
1. **Matchmaking / Room Routing:** A Worker endpoint (`POST /api/rooms/join`) assigns players to an open room ID and routes `wss://<worker>/api/rooms/:roomId/ws` to a `RaceRoom` Durable Object.
2. **Authoritative Single-Room State:** Each `RaceRoom` Durable Object generates a deterministic word stream (reusing the same seeded `MasterWordList` bucket rules), tracks each participant's cursor/progress/lives in memory, validates word completions, and broadcasts compact JSON deltas to room sockets.
3. **WebSocket Hibernation:** Idle lobby waits hibernate automatically at $0 compute while keeping WebSocket connections open.

---

## 4. Open Questions

_No outstanding open questions at this time._
