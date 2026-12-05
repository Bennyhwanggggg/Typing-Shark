# Architecture Rules (mechanically-mindable invariants)

The layering and boundary rules a change must not break. These are the
enforceable subset of the full architecture docs — read the detail in
[`architecture/frontend/Frontend_Architecture.md`](../../architecture/frontend/Frontend_Architecture.md),
[`architecture/deployment/Deployment_Plan.md`](../../architecture/deployment/Deployment_Plan.md),
and [`architecture/backend/Backend_Architecture.md`](../../architecture/backend/Backend_Architecture.md).

## Frontend (`client/` — 100% Static TypeScript SPA)

**Stack:** TypeScript + React 18 + **Phaser 3** (game canvas) + Vite; Zustand
stores; in-memory deterministic catalog (`catalog/`); async `LeaderboardRepository`
backed by `localStorage` (`leaderboard/`).

**Layer responsibilities & dependency direction**:
```
types/ (dto)  →  catalog/, leaderboard/ & progress/  →  net/ (api)  →  state/ (stores)  →  audio/  →  ui/ (React)   [DOM/menus/HUD]
                                                                                                    ↘  game/ (Phaser) [canvas]
```
- `types/` depends on nothing project-local. Everything may depend on `types/`.
- `catalog/` (`masterWordList.ts`, `levelRepository.ts`) is pure, deterministic,
  and framework-free. Preserve seeded shuffles (`SHUFFLE_SEED = 8675309`),
  strict cross-level word uniqueness, and fail-fast bucket validators (see
  [`REGRESSION_MEMORY.md`](REGRESSION_MEMORY.md) R4).
- `leaderboard/` exposes an async `LeaderboardRepository` interface (`runId`
  upsert semantics) so Phase 1 uses `LocalStorageLeaderboardRepository` on
  GitHub Pages and Phase 2 can swap in Cloudflare Workers + D1 over CORS with
  zero React UI changes.
- **React and Phaser do not call each other directly.** They communicate only
  through the bridge: the **event bus** (`game/eventBus.ts`) and Zustand stores
  (`state/`). Do not reach into Phaser scene internals from React, or mutate
  React state from inside a scene except via the bus/store.
- Game logic lives in `game/systems/` (`ScoringSystem`, `SpawnSystem`,
  `TypingSystem`, `ZapperSystem`) and `game/scenes/`. Keep systems pure/testable
  where possible — unit tests mock Phaser.
- Sprites/assets: procedural SVG generation lives in `game/sprites/`; texture
  keys are **registered in `PreloadScene`** and must match what scenes reference
  (see [`REGRESSION_MEMORY.md`](REGRESSION_MEMORY.md) R3 — the `__MISSING` bug).

**Non-negotiables**
- No new package manager: Yarn Classic only (`packageManager` in `client/package.json`).
- No mobile/touch code paths (out of scope, `AGENTS.md` §5).
- Respect the input-latency and bundle-size budgets (`<= 1.6 MB` gzipped chunk
  guard in `client/scripts/check-bundle-size.mjs`).

## When a rule must change

These invariants are meant to be stable. If a change genuinely requires
breaking one, update the relevant `architecture/` doc, note the trade-off in
`change_log/NNNN-.../`, and call it out in review.
