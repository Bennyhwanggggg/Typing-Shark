# Developer Setup & Local Architecture Guide (`DEVELOPMENT.md`)

> Companion to [`README.md`](./README.md), [`AGENTS.md`](./AGENTS.md), [`CI_CD.md`](./CI_CD.md), [`architecture/frontend/Frontend_Architecture.md`](./architecture/frontend/Frontend_Architecture.md), [`architecture/backend/Backend_Architecture.md`](./architecture/backend/Backend_Architecture.md), and [`product_specs/Product_Spec.md`](./product_specs/Product_Spec.md).
>
> **Bottom line:** **100% of Typing Shark Web Edition's live functionality runs locally from a single command (`npm start`) with zero separate backend process, zero database, zero Docker containers, and zero `.env` secrets or API keys.**

---

## 1. Component-by-Component Local Runtime Map

| Layer / Component | Local Runtime Today (Phase 1 — 100% Full Functionality) | Where It Lives in Repo | External Server / Keys Needed? |
|---|---|---|---|
| **One-Command Bootstrapper** | Zero-dependency Node ESM launcher resolving Yarn Classic `1.22.22` (`yarn` → `corepack yarn` → `npx --yes yarn@1.22.22`), installing `client/` with `--frozen-lockfile` when missing, and starting Vite | [`package.json`](./package.json), [`scripts/run-client.mjs`](./scripts/run-client.mjs) | **None** |
| **Frontend (`FE`) Shell & Canvas** | TypeScript 5 + React 18 + Vite 5 + **Phaser 3** WebGL (`Rope` spine rigs + Canvas2D fallback) + Zustand (`matchStore`, `runStore`, `audioStore`) on `http://localhost:5173/` | [`client/src/ui/`](./client/src/ui/), [`client/src/game/`](./client/src/game/), [`client/src/state/`](./client/src/state/) | **None** |
| **Sprites, 2x HiDPI Rigs & Audio** | Procedural SVG/Canvas `2x` HiDPI sprite sheets (8 sea creature species × 6 swim frames + X-ray skeleton frames, scuba diver rig, clam & pearl sprites) + zero-asset Web Audio synthesis (ambience, SFX, 3-phase Megalodon boss music) | [`client/src/game/rendering/`](./client/src/game/rendering/), [`client/src/game/sprites/`](./client/src/game/sprites/), [`client/src/audio/SoundEngine.ts`](./client/src/audio/SoundEngine.ts) | **None** (zero CDN / asset server) |
| **Backend (`BE`) / API & Campaign Data** | In-memory deterministic 30-level, 6-Depth-Zone catalog (`2,301` unique curated words, `SHUFFLE_SEED = 8675309`, 4-beat `WaveDirector`, calibrated star par times, Zone-End 24-clam bonus stages, Megalodon Boss) behind async `getLevels()` / `getLevel(id)` | [`client/src/catalog/`](./client/src/catalog/), [`client/src/net/api.ts`](./client/src/net/api.ts) | **None** *(legacy Java `server/` retired; Phase 2 Cloudflare Workers planned)* |
| **Persistence & Leaderboard** | Async `LeaderboardRepository` (`LocalStorageLeaderboardRepository`) storing Top-10 runs by `runId` + Zustand `localStorage` persistence for 1–3 Star Mastery, level unlocks, and audio preferences (with automatic in-memory fallback if storage is blocked) | [`client/src/leaderboard/`](./client/src/leaderboard/), [`client/src/state/runStore.ts`](./client/src/state/runStore.ts), [`client/src/state/audioStore.ts`](./client/src/state/audioStore.ts) | **None** (`window.localStorage`) |
| **Static Production Preview** | Vite production bundle (`client/dist/` with `404.html` SPA fallback + `.nojekyll`) served locally on `http://localhost:4173/` or `/Typing-Shark/` subpath | [`client/vite.config.ts`](./client/vite.config.ts) | **None** |
| **Automated Verification** | ESLint, `tsc --noEmit`, Vitest unit suites, seeded Vitest fuzz/property suites (`client/src/fuzz/`), gzipped bundle budget guard (`<= 1.6 MB`), and 15 headless SwiftShader WebGL Playwright E2E + chaos-monkey suites | [`client/scripts/`](./client/scripts/), [`client/e2e/`](./client/e2e/), [`client/src/fuzz/`](./client/src/fuzz/) | One-time `playwright install --with-deps chromium` for E2E |

---

## 2. One-Command Full-App Startup (Repo Root)

### Prerequisites
- **Node.js:** `20 LTS` (`^20.19.0`), `22 LTS` (`^22.13.0`), or `>=24`, pinned to `20.19.0` by both root [`.nvmrc`](./.nvmrc) and [`client/.nvmrc`](./client/.nvmrc).
- **Yarn Classic (`1.22.22`):** Pinned via `packageManager` in [`package.json`](./package.json) and [`client/package.json`](./client/package.json). **No manual global install or `sudo corepack enable` is required.**
- **Desktop Browser:** Latest Chrome, Firefox, Safari, or Edge (mobile/touch viewports are intentionally unsupported and render `<UnsupportedDevice />`).

### Clone & Run in One Command

```bash
git clone https://github.com/Bennyhwanggggg/Typing-Shark.git
cd Typing-Shark

# Optional if you use nvm / fnm:
nvm use

# Installs client/ dependencies on first run (--frozen-lockfile) and boots Vite on :5173
npm start
```

Equivalent one-command aliases from the repository root:

```bash
npm run dev
yarn start
yarn dev
```

### What `npm start` Does Under the Hood (`scripts/run-client.mjs`)
1. Sanitizes parent `npm_config_*` / `npm_lifecycle_*` environment variables (preventing `npm` from polluting Yarn's cache path) and sets `COREPACK_ENABLE_DOWNLOAD_PROMPT=0` so Corepack never blocks on an interactive `[Y/n]` prompt.
2. Checks whether `client/node_modules`, `client/node_modules/.yarn-integrity`, and `client/node_modules/vite/package.json` exist.
3. If missing, resolves Yarn Classic `1.x` automatically in priority order:
   - `yarn` on `PATH` (global Yarn `1.x` or an active Corepack shim),
   - `corepack yarn` (stock Node 20 / 22 / 24 where `corepack enable` was never run or where `/usr/local/bin` is root-owned),
   - `npx --yes yarn@1.22.22` (Node 25+, where Corepack is no longer bundled with Node.js),
   and runs `install --frozen-lockfile` inside `client/` — leaving `client/yarn.lock` untouched and creating zero `package-lock.json` files.
4. Launches Vite (`http://localhost:5173/`) directly via `node` with clean `SIGINT` / `SIGTERM` forwarding.

---

## 3. Frontend (`FE` — `client/`) Deep Dive

### Running or Debugging Directly Inside `client/`
If you prefer working inside `client/`:

```bash
cd client
nvm use                                              # reads client/.nvmrc (20.19.0)
COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack yarn install --frozen-lockfile
yarn dev                                             # http://localhost:5173/
```

Note: `client/package.json` also routes `yarn dev` / `yarn start` / `npm start` through `../scripts/run-client.mjs`, so running `cd client && npm run dev` on a fresh clone safely bootstraps via Yarn `--frozen-lockfile` instead of mutating `client/yarn.lock`.

### Environment Variables
- **Zero `.env` files or secrets are required** for local development, testing, or production builds.
- **Optional build/preview base-path override:**
  - `VITE_BASE_PATH` (read in [`client/vite.config.ts`](./client/vite.config.ts) and normalized by [`client/src/net/basePath.ts`](./client/src/net/basePath.ts)):
    - Unset (default): `'./'` — portable relative asset URLs for local dev and root hosting.
    - `'/Typing-Shark/'`: GitHub Pages project subpath (`npm run build:pages`).

### Procedural `2x` HiDPI Graphics & Web Audio (Zero Media Server)
- **Sprites & Spine Rigs:** [`PreloadScene.ts`](./client/src/game/scenes/PreloadScene.ts), [`AtlasBuilder.ts`](./client/src/game/rendering/AtlasBuilder.ts), [`SpeciesSwimFrames.ts`](./client/src/game/rendering/SpeciesSwimFrames.ts), and [`ClamSprites.ts`](./client/src/game/rendering/ClamSprites.ts) rasterize procedural SVG/Canvas textures at `2x` HiDPI directly into WebGL textures at boot (`CreatureRig.ts` 16-slice `Phaser.GameObjects.Rope` meshes, scuba diver rig, X-ray skeleton frames, and seabed clams/pearls). No external image server or asset bucket is needed.
- **Procedural Web Audio:** [`SoundEngine.ts`](./client/src/audio/SoundEngine.ts) synthesizes underwater ambience, keystroke/harpoon/zapper/bite/clam-pearl SFX, and 3-phase Megalodon boss battle music directly via the browser Web Audio API (respecting browser autoplay unlock on first gesture and the focus-safe Mute button in `Menu.tsx` / `HUD.tsx`).

### Developer Shortcuts (`import.meta.env.DEV` Only)
When running `npm start` / `yarn dev` (automatically stripped in `npm run build` production bundles):
- **`⚡ Boss (dev)` button** in the top bar of the Main Menu ([`client/src/ui/Menu.tsx`](./client/src/ui/Menu.tsx)) jumps straight into the Level 30 Megalodon Final Boss encounter without clearing Levels 1–30 first.
- **Browser DevTools inspection globals:**
  - `window.__phaserGame` ([`client/src/game/phaserLifecycle.ts`](./client/src/game/phaserLifecycle.ts)) — active `Phaser.Game` instance (useful for inspecting scenes or stepping `game.loop.step(t)`).
  - `window.__runStore` ([`client/src/state/runStore.ts`](./client/src/state/runStore.ts)) — Zustand campaign run/star store (`window.__runStore.getState()`).

---

## 4. Backend (`BE`) & Persistence Layer — Getting 100% Full Functionality Locally

### Why There Is No Separate Backend Server to Start
**100% of current Typing Shark functionality runs self-contained in the browser:**
- All **30 campaign levels** across **6 Depth Zones** (*Surface Shallows* 1–5, *Coral Gardens* 6–10, *Kelp Forest* 11–15, *Twilight Drop-off* 16–20, *Midnight Abyss* 21–25, *Hadal Trench* 26–30)
- **Mandatory Zone-End 24-Clam Single-Letter (`a–z`) Pearl Bonus stages** after Levels 5, 10, 15, 20, 25, and 30 (`0` pts empty clam, `+150` pts pearl)
- **Level 30 Megalodon Final Boss** word-torpedo deflection & helper-creature encounter
- **Clear-Time + Precision 1–3 Star Mastery** ratings (`90` campaign stars total)
- **Persistent Local High-Score Leaderboard** (`Top 10` stored runs, `Top 5` rendered on the Main Menu) and audio preferences

You do **not** need to start any Java, Node API, Docker, Postgres/SQLite, Redis, or WebSocket server to play, develop, or run the full test suite locally.

### Retired Legacy Spring Boot Backend (`server/`)
Earlier iterations of this repository (prior to [`change_log/0027-static-typescript-catalog-and-leaderboard/`](./change_log/0027-static-typescript-catalog-and-leaderboard/change_summary.md)) included a stateless Java 21 / Spring Boot `server/` prototype on `localhost:8080`. That backend was **completely retired and removed** once the deterministic catalog and leaderboard persistence moved into TypeScript:
- Do not look for `./gradlew bootRun` or a `:8080` service.
- If you have an old local clone with an untracked `server/` directory left over from before change `0027`, it is completely unused and safe to delete.

### Local Data & Persistence Adapters in `client/src/`
All data retrieval and persistence flow through clean async TypeScript seams so UI and Phaser scenes remain decoupled from storage:

1. **Campaign & Word Catalog Facade ([`client/src/catalog/`](./client/src/catalog/) + [`client/src/net/api.ts`](./client/src/net/api.ts)):**
   - [`masterWordList.ts`](./client/src/catalog/masterWordList.ts): `2,301` unique English words validated fail-fast across `SHORT`, `MEDIUM`, `LONG`, and `XLONG` buckets.
   - [`levelRepository.ts`](./client/src/catalog/levelRepository.ts): Deterministic Mulberry32 PRNG (`SHUFFLE_SEED = 8675309`) partitioning all 30 levels with strict cross-level word uniqueness.
   - [`waveScripts.ts`](./client/src/catalog/waveScripts.ts) & [`starTargets.ts`](./client/src/catalog/starTargets.ts): 6 Depth Zone profiles, 4-beat `WaveDirector` pacing, and calibrated 1–3 star par times.
   - [`api.ts`](./client/src/net/api.ts): Async `getLevels()` and `getLevel(id)` facade consumed by React.

2. **High-Score Leaderboard Repository ([`client/src/leaderboard/`](./client/src/leaderboard/)):**
   - [`types.ts`](./client/src/leaderboard/types.ts): Async `LeaderboardRepository` interface (`listTopRuns(limit)`, `recordRun(entry)`, `clear()`).
   - [`localStorageLeaderboardRepository.ts`](./client/src/leaderboard/localStorageLeaderboardRepository.ts): Stores up to `10` top runs (`DEFAULT_MAX_STORED_RUNS = 10`) in `window.localStorage` under `typing_shark_leaderboard_v1`, upserting progressive wins within the same campaign run via `runId`, guarding against replay score inflation, and falling back seamlessly to in-memory storage if `localStorage` throws `SecurityError` or `QuotaExceededError`.
   - [`leaderboardService.ts`](./client/src/leaderboard/leaderboardService.ts): Service singleton (`leaderboardService`) wiring `LocalStorageLeaderboardRepository` by default.

3. **Campaign Progress & Active Run Repository ([`client/src/progress/`](./client/src/progress/)):**
   - [`localStorageProgressRepository.ts`](./client/src/progress/localStorageProgressRepository.ts): Versioned, schema-validated `LocalStorageProgressRepository` (`typing_shark_progress_v1`) persisting unlocked levels (`highestUnlocked`), per-level best stars & best scores/times, and the active resumable campaign run (`runId`, `levelIndex`, `score`, `lives`, `target`) across page reloads, with legacy migration from `typing_shark_stars_v1` / `typing_shark_run_v1` and graceful in-memory fallback on `QuotaExceededError` / `SecurityError`.

4. **Browser `localStorage` Keys Reference:**

   | `localStorage` Key | Owner Module | Stored Data |
   |---|---|---|
   | `typing_shark_progress_v1` | [`client/src/progress/localStorageProgressRepository.ts`](./client/src/progress/localStorageProgressRepository.ts) | Versioned `PersistedCampaignProgress` (`highestUnlocked`, `levelStars`, `campaignBestScores`, `campaignBestClearTimes`, and `activeRun` resume snapshot) |
   | `typing_shark_leaderboard_v1` | [`client/src/leaderboard/localStorageLeaderboardRepository.ts`](./client/src/leaderboard/localStorageLeaderboardRepository.ts) | Top-10 `LeaderboardEntry[]` (`runId`, `playerName`, `score`, `clearTimeSec`, `accuracy`, `maxLevel`, `defeatedBoss`, `date`) |
   | `typing_shark_stars_v1` | [`client/src/progress/localStorageProgressRepository.ts`](./client/src/progress/localStorageProgressRepository.ts) | Synced best `1..3` Star Mastery map per campaign level (`Record<number, 1 \| 2 \| 3>`) |
   | `typing_shark_run_v1` | [`client/src/progress/localStorageProgressRepository.ts`](./client/src/progress/localStorageProgressRepository.ts) | Legacy backward-compatible reader for pre-existing `highestUnlocked` / `levelStars` |
   | `typing_shark_audio_v1` | [`client/src/state/audioStore.ts`](./client/src/state/audioStore.ts) | `{ muted: boolean, masterVolume: number }` |

### Future Phase 2 Backend Seam (Cloudflare Workers + D1 + Durable Objects)
When Phase 2 online features (global leaderboards and real-time 1v1 / Battle Royale multiplayer races) are built (see [`architecture/backend/Backend_Architecture.md`](./architecture/backend/Backend_Architecture.md) and [`architecture/deployment/Deployment_Plan.md`](./architecture/deployment/Deployment_Plan.md)):
- A `CloudflareLeaderboardRepository` implementing `LeaderboardRepository` will call `GET/POST /api/leaderboard` on a **Cloudflare Worker + D1** database (falling back automatically to `LocalStorageLeaderboardRepository` when offline or when `VITE_LEADERBOARD_API_URL` is unset).
- Real-time multiplayer race rooms will run on **Cloudflare Durable Objects** (WebSocket Hibernation), testable locally via `npx wrangler dev`.

---

## 5. Production Static Build & GitHub Pages Simulation

### Standard Production Build & Local Preview (`./` Base Path)

```bash
npm run build            # Runs tsc --noEmit && vite build -> client/dist/ (plus 404.html + .nojekyll)
npm run check:bundle     # Enforces <= 1.6 MB gzipped per-chunk JS budget
npm run preview          # Serves client/dist/ at http://localhost:4173/
```

### Exact GitHub Pages Subpath Simulation (`/Typing-Shark/`)
Production deploys to `https://bennyhwanggggg.github.io/Typing-Shark/`. To build and preview the exact `/Typing-Shark/` subpath locally:

```bash
npm run build:pages      # Builds client/dist/ with VITE_BASE_PATH=/Typing-Shark/
npm run check:bundle     # Verifies gzipped chunk size budget
cd client && VITE_BASE_PATH=/Typing-Shark/ yarn preview
# Open http://localhost:4173/Typing-Shark/
```

This is also automatically verified end-to-end by [`client/e2e/github-pages-preview.e2e.mjs`](./client/e2e/github-pages-preview.e2e.mjs).

---

## 6. Testing & Quality Gates

All quality gates can be run either from the **repository root** (via `npm run ...` / `yarn ...`) or from **`client/`**:

| Check | From Repo Root | From `client/` | What It Verifies |
|---|---|---|---|
| **Lint** | `npm run lint` | `yarn lint` | ESLint across `client/src/**/*.{ts,tsx}` |
| **Type-check** | `npm run typecheck` | `yarn tsc --noEmit` | Strict TypeScript verification |
| **Unit tests** | `npm run test:unit` | `yarn test:unit` | Fast Vitest unit suites (excludes `src/fuzz/**`) |
| **Seeded fuzz suites** | `npm run test:fuzz` | `yarn test:fuzz` | Deterministic property & chaos fuzzing (`typingAndInput`, `simulationBoundsAndClock`, `persistenceAndStorage`) |
| **All Vitest suites** | `npm test` | `yarn test` | Combined unit + fuzz Vitest suites |
| **Bundle budget** | `npm run build && npm run check:bundle` | `yarn build && node scripts/check-bundle-size.mjs dist` | Ensures every `.js` chunk is `<= 1.6 MB` gzipped |
| **Playwright WebGL E2E** | `npm run test:e2e` | `yarn test:e2e` | All 15 headless SwiftShader WebGL E2E suites (including `/Typing-Shark/` preview, 6 user journeys, and chaos-monkey fuzzing) |
| **User Journeys E2E only** | `npm run test:e2e:journeys` | `yarn test:e2e:journeys` | Runs [`client/e2e/user-journeys-and-fuzz.e2e.mjs`](./client/e2e/user-journeys-and-fuzz.e2e.mjs) standalone |

### One-Time Playwright Browser Setup (Before First `test:e2e` Run)
Playwright E2E tests launch headless Chromium with SwiftShader WebGL flags ([`client/e2e/launchBrowser.mjs`](./client/e2e/launchBrowser.mjs)). Install Chromium once on a new machine:

```bash
# From repo root:
npx --prefix client playwright install --with-deps chromium

# Or from client/:
cd client && npx playwright install --with-deps chromium
```

*(On macOS where `--with-deps` is a no-op for apt packages, `npx --prefix client playwright install chromium` is also sufficient.)*

---

## 7. Troubleshooting

1. **Port `5173` (dev) or `4173` (preview) is already in use:**
   Pass a custom port through to Vite:
   ```bash
   npm start -- --port 5174
   npm run preview -- --port 4174
   ```
2. **`corepack enable` fails with `EACCES: permission denied` (macOS `.pkg` / Linux system Node):**
   You do **not** need `sudo corepack enable`. Run `npm start` (or `npm run <script>`) from the repo root — `scripts/run-client.mjs` invokes `corepack yarn` directly with `COREPACK_ENABLE_DOWNLOAD_PROMPT=0` using your user-writable `~/.cache/node/corepack` directory.
3. **Using Node.js 25+ where Corepack is no longer bundled with Node:**
   `scripts/run-client.mjs` automatically falls back to `npx --yes yarn@1.22.22` when neither `yarn` nor `corepack` is on `PATH`.
4. **Accidentally ran raw `npm install` inside `client/` and dirtied `client/yarn.lock`:**
   Do not commit `package-lock.json` or npm-mutated `client/yarn.lock` changes (CI enforces `yarn install --frozen-lockfile`). Restore cleanly with:
   ```bash
   git checkout -- client/yarn.lock
   rm -f package-lock.json client/package-lock.json
   npm run install:client
   ```
5. **Resetting local Leaderboard, Star Mastery, or Audio state during testing:**
   Open Browser DevTools Console on `http://localhost:5173` and run:
   ```js
   ['typing_shark_progress_v1', 'typing_shark_leaderboard_v1', 'typing_shark_stars_v1', 'typing_shark_run_v1', 'typing_shark_audio_v1']
     .forEach((k) => localStorage.removeItem(k));
   location.reload();
   ```
6. **Phaser canvas appears frozen in a backgrounded browser tab:**
   Browsers throttle `requestAnimationFrame` in hidden tabs. Keep the game tab visible during manual testing, or step `window.__phaserGame.loop.step(t)` in automation (see [`.agents/guidelines/VERIFICATION.md`](./.agents/guidelines/VERIFICATION.md)).
