# AGENTS.md — Typing Shark Web Edition

> **Purpose of this file:** A single entry point for AI coding agents (and new human contributors) working on this repository. It summarises the project, explains the documentation layout, and tells you which document to consult for any given question.
>
> **New here / starting a session?** Run `scripts/agent-context.sh` for a one-shot orientation, then read [`.agents/`](./.agents/) for *how we work* (principles, the agent loop, verification, architecture rules, regression memory). This file is the *map*; `.agents/` is the *method*. See §8.

---

## 1. Project Summary

**Typing Shark Web Edition** is a browser-based typing arcade game inspired by the classic *Typing Shark*. Sea creatures swim toward a diver carrying words on their backs; the player types the words to "harpoon" them before they reach the diver.

### Key Facts
- **Platform:** Web browser on PC/laptop only (desktop Chrome/Firefox/Safari/Edge — latest 2 versions). Mobile and tablet are explicitly out of scope.
- **Genre:** Educational arcade / typing game.
- **Audience:** Students (8+), casual gamers, professionals improving WPM, ESL learners.
- **Modes:** Single-player 30-level Adventure campaign + Megalodon final boss + local High-Score Leaderboard live today; Practice, Time Attack, 1v1 Duel, Battle Royale, and Daily Challenge planned on the roadmap.
- **Current stack (Phase 1 — 100% Static TypeScript SPA):** TypeScript + React 18 + **Phaser 3** (game canvas) + Zustand + Vite (`client/`), including an in-memory deterministic 30-level catalog (`client/src/catalog/`) and an async `LeaderboardService` backed by `localStorage` (`client/src/leaderboard/`).
- **Planned backend stack (Phase 2 — Serverless Edge):** **Cloudflare Workers + D1** (global high-score leaderboard over CORS) and **Cloudflare Durable Objects** (real-time multiplayer typing race rooms via WebSocket Hibernation).
- **Deployment target:** **GitHub Pages** first-class static hosting (`.github/workflows/deploy-pages.yml`), also compatible with Vercel (`client/vercel.json`) and Cloudflare Pages.
- **Out of scope (currently):** mobile/tablet support, in-game chat, co-op modes, replays, voice typing, monetization (ads/IAP/subscriptions/edu license), anti-cheat infrastructure.

---

## 2. Repository Layout

```
.
├── AGENTS.md                        ← you are here (entry point + routing)
├── CLAUDE.md                        ← Claude Code entry point (imports AGENTS.md)
│
├── .agents/                         ← the agent HARNESS: how we work (see §8)
│   └── guidelines/
│       ├── PRINCIPLES.md            ← golden rules
│       ├── AGENT_LOOP.md            ← plan→implement→verify→review→record + DoD
│       ├── VERIFICATION.md          ← canonical verify commands + evidence
│       ├── ARCHITECTURE_RULES.md    ← layering / dependency direction
│       └── REGRESSION_MEMORY.md     ← easy-to-reintroduce failure modes
│
├── client/                          ← 100% static TypeScript + React 18 + Phaser 3 SPA
│   ├── e2e/                         ← Playwright E2E suites (prefix matching + static catalog)
│   ├── scripts/                     ← bundle-size budget check
│   └── src/
│       ├── catalog/                 ← deterministic MasterWordList + 30-level LevelRepository
│       ├── leaderboard/             ← async LeaderboardRepository + localStorage store
│       ├── net/                     ← api.ts (in-memory catalog facade)
│       ├── state/                   ← Zustand matchStore + runStore
│       ├── types/                   ← shared TypeScript DTOs
│       ├── ui/                      ← React menus, HUD, WinScreen, GameOver
│       └── game/                    ← Phaser scenes, entities, sprites, pure systems
│
├── scripts/
│   ├── run-client.mjs               ← one-command root/client Yarn 1 bootstrapper & runner
│   ├── agent-context.sh             ← session-start context digest
│   └── recent-changes.sh            ← regenerates docs/RECENT_CHANGES.md
│
├── DEVELOPMENT.md                   ← component-by-component local dev & persistence guide
├── docs/
│   └── RECENT_CHANGES.md            ← GENERATED last-20 digest (do not hand-edit)
│
├── product_specs/                   ← what we are building & why
│   ├── Product_Spec.md
│   ├── gameplay/Gameplay_Spec.md
│   └── levels_and_progression/Levels_And_Progression_Spec.md
│
├── architecture/                    ← how we are building & deploying it
│   ├── frontend/Frontend_Architecture.md
│   ├── backend/Backend_Architecture.md
│   └── deployment/Deployment_Plan.md
│
└── change_log/                      ← what changed, when, and why (see §6)
```

> **Convention:** every architecture or sub-spec doc links back to `product_specs/Product_Spec.md`. The main spec links *out* to companion docs from relevant sections. Keep bidirectional links intact.

---

## 3. Where to Find What

| If you need to know about… | Read this | Section |
|---|---|---|
| The product vision, target audience, success metrics | `product_specs/Product_Spec.md` | §1, §2 |
| Core gameplay loop, creature types, power-ups | `product_specs/Product_Spec.md` | §3 |
| Single-player and online modes | `product_specs/Product_Spec.md` | §4 |
| Accounts, leaderboards, friends, achievements, sharing | `product_specs/Product_Spec.md` | §5 |
| Stats & learning tools (WPM, accuracy heatmaps) | `product_specs/Product_Spec.md` | §6 |
| Technical requirements (PC-only client, accessibility) | `product_specs/Product_Spec.md` | §7 |
| Localization & word-list languages | `product_specs/Product_Spec.md` | §8 |
| Roadmap (MVP → v2.0) & risks | `product_specs/Product_Spec.md` | §9, §10 |
| **Detailed level structure (6 zones, 30 levels)** | `product_specs/levels_and_progression/Levels_And_Progression_Spec.md` | §2–§5 |
| **Detailed real-time gameplay mechanics (controls, prefix matching, zapper, combo, scoring)** | `product_specs/gameplay/Gameplay_Spec.md` | §2–§12 |
| **Sprite visuals (diver, sharks, piranha, jellyfish, word pill, animations, pause)** | `product_specs/gameplay/Gameplay_Spec.md` | §13 |
| **Static TypeScript frontend stack, layering & folder layout** | `architecture/frontend/Frontend_Architecture.md` | §2–§5 |
| **Deterministic 30-level TypeScript catalog (`MasterWordList`, `LevelRepository`)** | `client/src/catalog/` & `.agents/guidelines/REGRESSION_MEMORY.md` | R4 |
| **High-score leaderboard & async `LeaderboardRepository` seam** | `client/src/leaderboard/` & `architecture/deployment/Deployment_Plan.md` | §3.1 |
| **Phase 2 serverless edge backend (Cloudflare Workers + D1 + Durable Objects)** | `architecture/backend/Backend_Architecture.md` | §1–§4 |
| **GitHub Pages static deployment + Phase 2 Cloudflare plan** | `architecture/deployment/Deployment_Plan.md` | all |
| **Local developer setup (`FE`, `BE`/persistence, static preview, E2E, troubleshooting)** | `DEVELOPMENT.md` | all |
| **GitHub Actions CI/CD workflows** | `CI_CD.md` | all |

---

## 4. Conventions for Agents

### 4.1 Editing Specs
- **Single source of truth:** if information lives in a sub-spec or architecture doc, `Product_Spec.md` should reference it rather than duplicate it.
- **Section numbering:** keep section numbers contiguous when adding/removing sections.
- **Cross-links:** update both directions of every link when moving or renaming files.
- **Open Questions:** write `_No outstanding open questions at this time._` rather than deleting the section.

### 4.2 Code Changes
- **Application code** lives under `client/` per `Frontend_Architecture.md` §4.
- **Catalog invariants:** `client/src/catalog/` owns the 2,301-word `MasterWordList` and deterministic 30-level `LevelRepository` (`SHUFFLE_SEED = 8675309`). Keep bucket validators fail-fast and preserve strict cross-level word uniqueness.
- **Leaderboard boundary:** `client/src/leaderboard/` exposes an async `LeaderboardRepository` keyed by `runId` so `LocalStorageLeaderboardRepository` works offline today and a Cloudflare Workers + D1 adapter can plug in cleanly in Phase 2.

### 4.3 Tests & Quality Gates
- Unit tests: Vitest + Testing Library (`cd client && yarn test`).
- Live-canvas & static-build E2E tests: Playwright (`cd client && yarn test:e2e`).
- Package manager is **Yarn Classic (`1.22.22`)**, pinned via `client/package.json`'s `packageManager` field; Node version is pinned via `client/.nvmrc`.
- Bundle-size budget (`<= 1.6 MB` gzipped per `.js` chunk) is enforced in CI via `client/scripts/check-bundle-size.mjs`.

### 4.4 Naming & Style
- Spec/architecture file names use `Title_Case_With_Underscores.md`.
- Folder names use `lower_snake_case` (or `NNNN-kebab-case-title` under `change_log/`).
- Inside docs, use ATX headings (`#`, `##`), tables for structured data, and fenced code blocks with language hints.

---

## 5. Out-of-Scope Reminders

To prevent scope creep, these are **explicitly excluded** from current planning:
- Mobile / tablet browsers, touch input
- In-game chat or emote chat
- Co-op modes
- Match replays / Async Ghost Race
- Voice-typing accessibility
- Any monetization (ads, IAP, subscriptions, edu/classroom license)
- Server-side anti-cheat infrastructure (audit Kafka, manual review queue, timing-based heuristics)

If a request would re-introduce one of these, raise it to the user before acting.

---

## 6. Change Log

All non-trivial changes to this repository are documented under [`change_log/`](./change_log/).

### 6.1 Conventions
- **One subfolder per feature / change**, named `NNNN-kebab-case-title/` where `NNNN` is a zero-padded 4-digit ordinal.
- **Every subfolder MUST contain a `change_summary.md`** (≤ 300 words) covering:
  - **What changed** (1–2 sentences)
  - **Why** (motivation / spec section)
  - **Files / areas affected** (bullet list)
  - **Testing / verification** (one line)
  - **Follow-ups** (if any)
- **Don't edit older entries** to "fix" history. Add a new entry that supersedes them.
- **Do not commit `fl_*/` working folders** — they are local-only and gitignored.

---

## 7. How to Extend This Document

1. Add a new row to **§3 Where to Find What** when adding a new sub-spec or subsystem.
2. Update **§5 Out-of-Scope Reminders** if scope changes.
3. Keep bidirectional links with `product_specs/Product_Spec.md`.
4. Record non-trivial changes under [`change_log/`](./change_log/).

---

## 8. Agent Harness (`.agents/`)

Read these before/while working:
- [`.agents/guidelines/PRINCIPLES.md`](./.agents/guidelines/PRINCIPLES.md) — golden rules.
- [`.agents/guidelines/AGENT_LOOP.md`](./.agents/guidelines/AGENT_LOOP.md) — plan → implement → verify → review → record + Definition of Done.
- [`.agents/guidelines/VERIFICATION.md`](./.agents/guidelines/VERIFICATION.md) — canonical verify commands and real-canvas evidence rules.
- [`.agents/guidelines/ARCHITECTURE_RULES.md`](./.agents/guidelines/ARCHITECTURE_RULES.md) — layering invariants.
- [`.agents/guidelines/REGRESSION_MEMORY.md`](./.agents/guidelines/REGRESSION_MEMORY.md) — easy-to-reintroduce failure modes.
- [`docs/RECENT_CHANGES.md`](./docs/RECENT_CHANGES.md) — generated rolling digest of the last 20 changes (`scripts/recent-changes.sh`).
