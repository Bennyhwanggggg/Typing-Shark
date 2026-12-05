# Frontend Architecture — Typing Shark Web Edition

> Companion document to [`../../product_specs/Product_Spec.md`](../../product_specs/Product_Spec.md). This document captures the technology choices and architecture for the **100% static TypeScript browser client** (`client/`). Planned Phase 2 serverless edge services (Cloudflare Workers + D1 + Durable Objects) are covered in [`../backend/Backend_Architecture.md`](../backend/Backend_Architecture.md) and [`../deployment/Deployment_Plan.md`](../deployment/Deployment_Plan.md).

---

## 1. Goals & Constraints

- **PC/laptop browsers only** (desktop Chrome, Firefox, Safari, Edge — latest 2 versions; coarse-pointer devices render `<UnsupportedDevice />`).
- **60 FPS** rendering target with **< 30 ms input latency** (typed key → on-screen feedback).
- **<= 1.6 MB gzipped per-chunk bundle budget**, enforced in CI (`client/scripts/check-bundle-size.mjs`).
- **Zero runtime backend required for single-player:** all 30 Adventure levels, the 2,301-word `MasterWordList`, the Megalodon boss encounter, and the local High-Score Leaderboard run self-contained in the browser from a static GitHub Pages deployment.
- **Clean async extension seams for Phase 2:** `LeaderboardRepository` (`client/src/leaderboard/`) decouples UI/state from storage so Cloudflare Workers + D1 global leaderboards and Durable Object multiplayer race rooms can plug in over CORS without restructuring components.

---

## 2. Complete Tech Stack Overview (High Level)

| Layer | Technology | Role in the app |
|---|---|---|
| **Language + runtime target** | TypeScript 5.x + modern desktop browsers | Shared static typing for UI, game systems, and data contracts (`dto.ts`) |
| **App shell** | React 18 + React DOM 18 | Menus, HUD, pause/win/game-over screens, and non-canvas controls |
| **Bundler / dev runtime** | Vite 5 + `@vitejs/plugin-react` | Local HMR, production bundling, static output for GitHub Pages |
| **Game engine** | Phaser 3 (`^3.85.0`) | Canvas/WebGL gameplay loop, scenes, sprites, tweens, and combat effects |
| **State + synchronization** | Zustand (`matchStore`, `runStore`, `audioStore`) + typed `eventBus` | Predictable React ↔ Phaser coordination without direct cross-mutation |
| **Game data** | In-repo deterministic catalog (`src/catalog/`) | 2,301-word master list and seeded level generation (`SHUFFLE_SEED = 8675309`) |
| **Persistence seam** | `LeaderboardRepository` + localStorage implementation | Async storage boundary for top scores now, cloud adapter later |
| **Testing + quality gates** | Vitest, Testing Library, Playwright, ESLint, `tsc`, bundle budget guard | Unit/fuzz/E2E correctness plus static quality/perf budgets |
| **CI/CD** | GitHub Actions + GitHub Pages | PR verification and automatic static deployment from `main` |

### High-Level Architecture (Mermaid)

```mermaid
flowchart LR
  Player[Player Keyboard Input]
  UI[React 18 UI\nmenus + HUD + overlays]
  Phaser[Phaser 3 Scenes\nGameScene + BossScene]
  Stores[Zustand Stores\nmatch/run/audio]
  Bus[Typed Event Bus]
  Catalog[Deterministic Catalog\nMasterWordList + LevelRepository]
  API[In-memory API Facade\nnet/api.ts]
  Leaderboard[Leaderboard Service\nLocalStorage repository]
  Build[Vite Build Output\nStatic dist/]
  Pages[GitHub Pages]

  Player --> Phaser
  Phaser --> Bus
  UI --> Bus
  Bus <--> Stores
  Catalog --> API --> Stores
  Stores --> UI
  Stores --> Leaderboard
  UI --> Leaderboard
  UI --> Build
  Phaser --> Build
  Build --> Pages
```

---

## 3. Tech Stack Deep Dive

### 3.1 Frontend framework and runtime

- **Framework:** React 18 powers all DOM-rendered surfaces outside the gameplay canvas:
  - main menu and level selection,
  - pause overlay and HUD widgets,
  - win/game-over summary screens, and
  - leaderboard and settings controls.
- **Runtime target:** latest 2 versions of desktop Chrome/Firefox/Safari/Edge; coarse-pointer devices are intentionally routed to `<UnsupportedDevice />`.
- **Build/dev runtime:** Vite 5 handles dev server/HMR and production bundling with relative-path-compatible output (`base: './'` by default, overridable via `VITE_BASE_PATH`).

### 3.2 Game engine and rendering pipeline

- **Engine:** Phaser 3 (`^3.85.0`) is responsible for all live gameplay and the frame loop.
- **Scene stack:**
  1. `BootScene` (bootstrap),
  2. `PreloadScene` (procedural texture generation/loading),
  3. `GameScene` (Adventure mode systems),
  4. `BossScene` (Megalodon encounter).
- **Core gameplay systems (`src/game/systems/`):**
  - `SpawnSystem` for weighted spawn pacing and anti-repeat controls,
  - `TypingSystem` for dynamic prefix matching,
  - `ScoringSystem` for score/time/accuracy/star calculations,
  - `ZapperSystem` for shark-zapper charge/discharge flow.
- **Rendering details:** Phaser Canvas/WebGL rendering plus procedural sprites/effects in `src/game/rendering/` and `src/game/sprites/`.

### 3.3 State management and data flow

- **Global reactive state:** Zustand stores (`matchStore`, `runStore`, `audioStore`) provide the integration boundary for UI, gameplay, and audio.
- **Data sources:**
  - `src/catalog/` provides deterministic level/word data (no runtime network dependency),
  - `src/net/api.ts` exposes an async seam over in-memory catalog access,
  - `src/leaderboard/` exposes async leaderboard persistence via the `LeaderboardRepository` contract.
- **Critical invariant:** React and Phaser coordinate through stores and `game/eventBus.ts`; they do not directly mutate each other.

```mermaid
sequenceDiagram
  participant Player
  participant Phaser as Phaser TypingSystem
  participant Bus as eventBus
  participant Store as Zustand Stores
  participant UI as React HUD/UI
  participant Repo as LeaderboardRepository

  Player->>Phaser: keydown(a-z/backspace/tab/space/enter)
  Phaser->>Bus: emit typing/combat/run events
  Bus->>Store: update match/run/audio state
  Store-->>UI: reactive state update
  UI-->>Player: updated HUD, progress, overlays
  Store->>Repo: persist run summary / high score
  Repo-->>Store: async save/load result
```

### 3.4 Testing stack

- **Unit + integration tests:** Vitest (`yarn test`, `yarn test:unit`) with Testing Library for React surfaces.
- **Fuzz/property coverage:** deterministic Vitest fuzz suites (`yarn test:fuzz`) for edge-case stability.
- **End-to-end validation:** Playwright (`yarn test:e2e`) drives headless Chromium against the live Phaser canvas and static build flows.
- **Static quality gates:** ESLint (`yarn lint`) and TypeScript strict checking (`yarn tsc --noEmit`).

### 3.5 Build, deploy, and CI pipeline

- **Build steps:** `yarn build` plus bundle budget enforcement (`node scripts/check-bundle-size.mjs dist`, `<= 1.6 MB` gzipped JS chunk cap).
- **PR/main verification:** `.github/workflows/frontend-ci.yml` runs install → lint → type-check → tests/fuzz → build(s) → bundle checks → E2E.
- **Production deployment:** `.github/workflows/deploy-pages.yml` builds with `VITE_BASE_PATH=/Typing-Shark/` and publishes static artifacts to GitHub Pages.
- **Deployment target:** static hosting first (GitHub Pages); architecture preserves seams for planned Cloudflare Workers + D1 + Durable Objects extensions.

### 3.6 Tooling and developer ergonomics

- **Package management:** Yarn Classic `1.22.22` pinned in `packageManager` fields.
- **Node version pinning:** `client/.nvmrc` (also mirrored at repo root).
- **One-command local boot:** root scripts (`npm start` / `node scripts/run-client.mjs`) bootstrap and run `client/` consistently.
- **Size/perf guardrail:** explicit bundle-size check script fails fast when chunks exceed budget.
- **Testing ergonomics:** root script wrappers mirror client commands so contributors can work from repo root or `client/`.

---

## 4. Project Structure (`client/`)

```
client/
├── e2e/
│   ├── multi-word-prefix.e2e.mjs   # Live-canvas prefix matching E2E
│   ├── static-catalog.e2e.mjs      # Static 30-level GitHub Pages build & leaderboard E2E
│   ├── animation-backdrop.e2e.mjs  # WebGL Rope spine rig, 2x atlas, hitch clamp & 6-zone ocean E2E
│   ├── sea-creatures.e2e.mjs       # 8 sea creature archetypes, multi-word armor, schools & cloak E2E
│   └── audio-system.e2e.mjs        # Procedural Web Audio ambience, SFX, Boss Music & Mute E2E
├── scripts/
│   └── check-bundle-size.mjs       # Hard <= 1.6 MB gzipped JS chunk gate
├── src/
│   ├── audio/                      # Zero-dependency Web Audio SoundEngine (ambience, SFX, Boss Music)
│   ├── catalog/                    # MasterWordList (2,301 words) + 30-level LevelRepository
│   ├── leaderboard/                # Async LeaderboardRepository + localStorage implementation
│   ├── net/                        # api.ts (in-memory catalog facade: getLevels, getLevel)
│   ├── state/                      # matchStore.ts, runStore.ts, audioStore.ts
│   ├── types/                      # dto.ts (Level, LevelSummary, WordsByLength, VariantWeights)
│   ├── ui/                         # Menu, HUD, WinScreen, GameOver, PauseOverlay, UnsupportedDevice
│   ├── game/
│   │   ├── creatures/              # archetypes.ts (8 species), CreatureEntity.ts, lanePicker.ts, schoolTracker.ts
│   │   ├── entities/               # Diver, Enemy, Shark, Piranha, zapFx
│   │   ├── rendering/              # AtlasBuilder (2x HiDPI), CreatureRig (16-slice Rope + WordPill), CombatFx, UnderwaterBackdrop
│   │   ├── scenes/                 # BootScene, PreloadScene, GameScene, BossScene
│   │   ├── sprites/                # Procedural SVG generators, variant mapping, texture loader
│   │   ├── systems/                # TypingSystem, SpawnSystem, ScoringSystem, ZapperSystem
│   │   ├── eventBus.ts             # Typed React ↔ Phaser event bus
│   │   ├── PhaserGame.tsx          # Adventure canvas wrapper
│   │   └── BossGame.tsx            # Megalodon boss canvas wrapper
│   ├── App.tsx
│   └── main.tsx
├── index.html
├── vercel.json
├── vite.config.ts
├── tsconfig.json
└── package.json
```

### Phaser Scene Stack
1. **BootScene** — initializes scene bootstrap and forwards level payload.
2. **PreloadScene** — generates procedural SVG creature & diver textures.
3. **GameScene** — Adventure play scene composed of pure subsystems:
   - `SpawnSystem` — schedules weighted creature spawns with anti-repeat ring buffer.
   - `TypingSystem` — captures keydown, dynamically matches `typedPrefix` across all active creatures simultaneously.
   - `ScoringSystem` — combat score, elapsed clear time, precision/accuracy, combo multiplier, and Clear-Time + Precision 1–3 Star Mastery.
   - `ZapperSystem` — charges and discharges the full-screen Shark Zapper.
4. **BossScene** — Level 30 Megalodon word-torpedo deflection duel.

---

## 5. Build, CI & Static Deployment

- **Vite Base Path:** `vite.config.ts` defaults `base` to `'./'` (overridable via `VITE_BASE_PATH`), emitting relative asset URLs that work out of the box on GitHub Pages (`/Typing-Shark/`), custom domains, Vercel, and `vite preview`.
- **Canonical CI Gate (`.github/workflows/frontend-ci.yml`):**
  `yarn install --frozen-lockfile` → `yarn lint` → `yarn tsc --noEmit` → `yarn test` → `yarn build` → `node scripts/check-bundle-size.mjs dist`.
- **GitHub Pages CD (`.github/workflows/deploy-pages.yml`):** Builds `client/dist` directly on push to `main` and publishes to GitHub Pages with all 30 levels active.

---

## 6. Open Questions

_No outstanding open questions at this time._
