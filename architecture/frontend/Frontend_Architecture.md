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

## 2. Stack Summary

| Layer | Choice | Why |
|---|---|---|
| **Language** | TypeScript 5.x | Strict type safety across catalog, game systems, stores, and UI |
| **Game engine / renderer** | **Phaser 3** (`^3.85.0`) | WebGL + Canvas2D 2D game framework: scene lifecycle, input, tweens, procedural textures |
| **UI shell (menus, HUD, results)** | **React 18** + Vite 5 | Declarative menus, HUD overlays, post-level summary, and leaderboard UI |
| **State management** | **Zustand** (`^4.5.0`) | Lightweight reactive stores (`matchStore`, `runStore`, `audioStore`) bridging React, audio, and Phaser |
| **Procedural Audio** | **Web Audio API** (`src/audio/SoundEngine.ts`) | Zero-asset synthesis for subtle underwater ambience, tactile typing/zap SFX, and 3-phase Megalodon boss music |
| **Catalog & Word Lists** | In-memory TypeScript (`src/catalog/`) | Seeded Mulberry32 PRNG (`8675309`) + fail-fast bucket validators guaranteeing 30 deterministic, cross-level word-unique stages |
| **High-Score Leaderboard** | `LeaderboardService` + `localStorage` (`src/leaderboard/`) | Async `LeaderboardRepository` upserting top runs by `runId`; ready for Phase 2 Cloudflare Workers + D1 adapter |
| **Testing** | Vitest + Testing Library (unit), Playwright (E2E) | Fast unit tests in `jsdom` + headless Chromium verification of live Phaser canvas & static build |
| **Package manager** | Yarn Classic (`1.22.22`) | Pinned via `packageManager` in `client/package.json`; Node pinned via `client/.nvmrc` |

---

## 3. High-Level Architecture & Layering

```
types/ (dto.ts)
  ├──► catalog/ (masterWordList, levelRepository) ──► net/ (api.ts)
  └──► leaderboard/ (LeaderboardRepository, LocalStorageLeaderboardRepository, LeaderboardService)
                                                           │
                                                           ▼
                                               state/ (matchStore, runStore)
                                                    ↙               ↘
                                        ui/ (React DOM)     game/ (Phaser 3 Canvas)
                                                    ↖─── eventBus ───↗
```

### Layer Invariants
1. **`types/`** depends on nothing project-local.
2. **`catalog/`** and **`leaderboard/`** are pure TypeScript modules with no React or Phaser imports.
3. **React and Phaser never mutate each other directly.** All runtime communication flows through `game/eventBus.ts` and Zustand stores (`matchStore`, `runStore`).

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
