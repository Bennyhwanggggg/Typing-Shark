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
- **Modes:** Single-player Adventure (30 levels across 6 depth zones), Practice, Time Attack, plus online 1v1 Duel, Battle Royale (up to 16 players), and a Daily Challenge.
- **Frontend stack:** TypeScript + React 18 + **Phaser 3** (game canvas) + Vite, with STOMP.js + TanStack Query for networking.
- **Backend stack:** **Java 21 + Spring Boot 3.x** with virtual threads, STOMP-over-WebSocket, external broker (RabbitMQ/Artemis), PostgreSQL + Redis.
- **Deployment target:** Regional Kubernetes clusters (NA/EU/APAC) for < 80 ms ping.
- **Out of scope (currently):** mobile/tablet support, in-game chat, co-op modes, replays, voice typing, monetization (ads/IAP/subscriptions/edu license), anti-cheat infrastructure.

---

## 2. Repository Layout

```
.
├── AGENTS.md                         ← you are here (entry point + routing)
├── CLAUDE.md                         ← Claude Code entry point (imports AGENTS.md)
│
├── .agents/                          ← the agent HARNESS: how we work (see §8)
│   ├── README.md
│   └── guidelines/
│       ├── PRINCIPLES.md             ← golden rules
│       ├── AGENT_LOOP.md             ← plan→implement→verify→review→record + DoD
│       ├── VERIFICATION.md           ← canonical verify commands + evidence
│       ├── ARCHITECTURE_RULES.md     ← layering / dependency direction
│       └── REGRESSION_MEMORY.md      ← easy-to-reintroduce failure modes
│
├── scripts/
│   ├── agent-context.sh              ← session-start context digest
│   └── recent-changes.sh            ← regenerates docs/RECENT_CHANGES.md
│
├── docs/
│   └── RECENT_CHANGES.md             ← GENERATED last-20 digest (do not hand-edit)
│
├── product_specs/                    ← what we are building & why
│   ├── Product_Spec.md               ← top-level product spec (start here)
│   └── levels_and_progression/
│       └── Levels_And_Progression_Spec.md
│
├── architecture/                     ← how we are building it
│   ├── frontend/
│   │   └── Frontend_Architecture.md  ← TypeScript + React + Phaser 3
│   └── backend/
│       └── Backend_Architecture.md   ← Java Spring Boot
│
└── change_log/                       ← what changed, when, and why (see §6)
    ├── README.md
    ├── 0001-initial-bootstrap-build/
    │   └── change_summary.md
    └── ...
```

> **Convention:** every architecture or sub-spec doc links back to the main `Product_Spec.md`. The main spec links *out* to all companion docs from the relevant sections. If you add a new doc, follow the same bidirectional linking pattern.

---

## 3. Where to Find What

Use this table as a routing index when answering a question or planning a change.

| If you need to know about… | Read this | Section |
|---|---|---|
| The product vision, target audience, success metrics | `product_specs/Product_Spec.md` | §1, §2 |
| Core gameplay loop & creature types | `product_specs/Product_Spec.md` | §3 |
| Power-ups | `product_specs/Product_Spec.md` | §3.3 |
| Single-player and online modes | `product_specs/Product_Spec.md` | §4 |
| Accounts, leaderboards, friends, achievements, sharing | `product_specs/Product_Spec.md` | §5 |
| Stats & learning tools (WPM, accuracy heatmaps) | `product_specs/Product_Spec.md` | §6 |
| Technical requirements (PC-only client, server, accessibility) | `product_specs/Product_Spec.md` | §7 |
| Localization & word-list languages | `product_specs/Product_Spec.md` | §8 |
| Roadmap (MVP → v2.0) | `product_specs/Product_Spec.md` | §9 |
| Risks & mitigations | `product_specs/Product_Spec.md` | §10 |
| **Detailed level structure (6 zones, 30 levels)** | `product_specs/levels_and_progression/Levels_And_Progression_Spec.md` | §2 |
| Per-level parameters, win/loss, star-rating | same | §3 |
| Difficulty curve & adaptive assist | same | §4 |
| Word-list strategy & per-zone lists | same | §5 |
| Account XP, level unlocks, Zone Mastery | same | §6 |
| Onboarding flow (Levels 1–3) | same | §7 |
| **Detailed real-time gameplay mechanics (controls, prefix matching, zapper, combo, scoring)** | `product_specs/gameplay/Gameplay_Spec.md` | §2–§12 |
| **Sprite visuals (diver, sharks, piranha, jellyfish, word pill, animations, pause)** | `product_specs/gameplay/Gameplay_Spec.md` | §13 |
| Replayability hooks (Daily Challenge, Endless Trench) | same | §8 |
| **Frontend stack rationale (Phaser vs PixiJS, etc.)** | `architecture/frontend/Frontend_Architecture.md` | §2 |
| Frontend high-level architecture & layer responsibilities | same | §3 |
| Project structure / folder layout (client) | same | §4 |
| Phaser scene stack, input latency budget, asset strategy | same | §5 |
| REST + WebSocket (STOMP) networking from the client | same | §6 |
| React ↔ Phaser bridge pattern | same | §7 |
| Frontend performance budget & monitoring | same | §8 |
| Frontend accessibility implementation | same | §9 |
| Frontend i18n | same | §10 |
| Frontend build / CI / deployment | same | §11 |
| Frontend security concerns | same | §12 |
| **Backend stack rationale (Spring Boot, virtual threads, STOMP)** | `architecture/backend/Backend_Architecture.md` | §2 |
| Backend high-level architecture & service boundaries | same | §3 |
| Real-time match runtime & STOMP destinations | same | §4 |
| Server-side validation pipeline | same | §4.4 |
| Matchmaking (ELO, Redis queues, room assembly) | same | §5 |
| Leaderboard storage strategy | same | §6 |
| PostgreSQL data model | same | §7 |
| Backend security | same | §8 |
| Observability (metrics/tracing/logs/SLOs) | same | §9 |
| Deployment, scaling, regional clusters | same | §10 |
| Backend CI/CD | same | §11 |
| Backend cost considerations | same | §12 |
| Backend risks & mitigations | same | §13 |
| **How we deploy (Vercel frontend + Cloud Run backend), decision matrix, step-by-step** | `architecture/deployment/Deployment_Plan.md` | all |

---

## 4. Conventions for Agents

When making changes, follow these rules so the docs stay coherent.

### 4.1 Editing Specs
- **Single source of truth:** if information lives in a sub-spec or architecture doc, the main `Product_Spec.md` should reference it (not duplicate it).
- **Section numbering:** when removing or adding sections in `Product_Spec.md`, renumber subsequent sections so they stay contiguous.
- **Cross-links:** when moving or renaming a file, update both directions of every link that references it.
- **Open Questions:** if a section has none, write `_No outstanding open questions at this time._` rather than deleting the section.

### 4.2 Code Changes (when source code is added)
- **Frontend code** lives in `client/` per the structure described in `Frontend_Architecture.md` §4.
- **Backend code** lives in modules described in `Backend_Architecture.md` §3.1 — modular monolith now, microservices later.
- **DTO contracts:** the backend OpenAPI spec generates the TypeScript clients used by the frontend; never hand-edit generated clients.
- **WebSocket contracts:** STOMP destination strings and DTOs are listed in `Backend_Architecture.md` §4.3 — keep frontend STOMP topic subscriptions and backend `@MessageMapping` paths in sync.

### 4.3 Tests
- Backend: JUnit 5 + AssertJ + Testcontainers (Postgres/Redis/RabbitMQ), Spring REST Docs.
- Frontend: Vitest (unit), Playwright (e2e), Storybook (UI components). Package manager is **Yarn (Classic 1.22.x)**, pinned via `client/package.json`'s `packageManager` field; Node version is pinned via `client/.nvmrc`.
- Both stacks ship with perf-budget guards in CI (bundle size on the frontend, p99 latency on the backend).

### 4.4 Naming & Style
- Spec/architecture file names use `Title_Case_With_Underscores.md`.
- Folder names use `lower_snake_case`.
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

If a request lands here that would re-introduce one of these, raise it to the user before adding it back to a doc.

---

## 6. Change Log

All non-trivial changes to this repository are documented under the top-level [`change_log/`](./change_log/) folder. This folder is the source of truth for **what changed, when, and why** — agents should both read it (to understand history) and write to it (when shipping new work).

### 6.1 Folder structure

```
change_log/
├── README.md                                 ← convention reference (mirrors §6.2 below)
├── 0001-initial-bootstrap-build/
│   ├── change_summary.md                     ← MANDATORY, <= 300 words
│   ├── plan.md                               ← optional: implementation plan
│   ├── decisions.md                          ← optional: trade-offs / why-not-X
│   ├── reviews/                              ← optional: review rounds
│   │   └── round-1.md
│   ├── topics/                               ← optional: deep-dives
│   │   └── ...
│   └── evidence.md                           ← optional: test output, smoke results
├── 0002-add-leaderboards/
│   └── change_summary.md
├── 0003-online-duel-mode/
│   └── change_summary.md
└── ...
```

### 6.2 Conventions

- **One subfolder per feature / change**, named `NNNN-kebab-case-title/` where `NNNN` is a zero-padded 4-digit ordinal (`0001`, `0002`, …). The numeric prefix preserves chronological order without depending on filesystem listing.
- **Every subfolder MUST contain a `change_summary.md`** (≤ 300 words) covering:
  - **What changed** (1–2 sentences)
  - **Why** (motivation, linking to a Jira ticket / spec section if applicable)
  - **Files / areas affected** (bullet list)
  - **Testing / verification** (one line)
  - **Follow-ups** (if any)
- **All other files in the subfolder are optional** but encouraged for substantial changes:
  - `plan.md` — implementation plan
  - `decisions.md` — Architecture Decision Records or trade-off notes
  - `reviews/round-N.md` — one file per review round; never overwrite earlier rounds
  - `topics/*.md` — deep dives on subsystems
  - `evidence.md` — raw test output, smoke-test results, screenshots
- **Don't edit older entries** to "fix" history. Add a new entry that supersedes them, and link backward from the new `change_summary.md`.
- **Numbering races:** if two parallel branches both pick the same `NNNN`, the second one to merge increments theirs. Treat the number as a sortable identifier, not a stable URL.

### 6.3 How to read the change log

When investigating *how something came to be*:
1. **List subfolders by ordinal** to see the chronological feature stream.
2. **Read each `change_summary.md`** first — they're capped at 300 words so scanning the full history is cheap.
3. **Drop into `plan.md`, `decisions.md`, `reviews/`, or `evidence.md`** of a specific entry only when you need depth.
4. **Cross-reference the spec / architecture docs** — `change_summary.md` should cite the `product_specs/` or `architecture/` section it implements, and those docs should be kept in sync.

### 6.4 How to write a new entry

When shipping a new feature or material change:
1. Pick the next ordinal: look at the highest existing `NNNN-…` folder and add 1.
2. Create `change_log/NNNN-kebab-case-title/change_summary.md` first (the 300-word summary).
3. Add any optional artifacts (`plan.md`, `decisions.md`, `reviews/`, `evidence.md`) as the work progresses.
4. Update the relevant `product_specs/` or `architecture/` doc if the change altered the spec.
5. If the change adds a new top-level concern, also update §3 (Where to Find What) and §5 (Out-of-Scope Reminders) of this `AGENTS.md`.

> **Note on `fl_*/` planning folders:** the auto-iterate workflow creates top-level `fl_*/` folders (e.g. `fl_feature_name/plan.md`, `reviews/`, `evidence.md`) while iterating on a feature. These are **local-only working artifacts** and **must not be committed to the repo root** — `fl_*/` is gitignored at the root `.gitignore`. The shared, version-controlled history of every change lives under `change_log/` per §6 above. Earlier features that *were* tracked in `fl_*/` folders have since been removed; their summaries are preserved in `change_log/000N-…/change_summary.md`.

---

## 7. How to Extend This Document

If you add a new sub-spec, architecture doc, or top-level concern:
1. Add a new row (or section) to **§3 Where to Find What** routing table.
2. If the new area introduces or removes scope, update **§5 Out-of-Scope Reminders**.
3. Make sure the new file links back to `product_specs/Product_Spec.md` and that `Product_Spec.md` references it from the most relevant section.
4. Record the change with a new entry under [`change_log/`](./change_log/) per **§6 Change Log**.

---

## 8. Agent Harness (`.agents/`)

This repo is set up as an **agent harness** — scaffolding that lets an AI coding
agent work reliably and safely. Where §1–§7 tell you *what* the project is and
*where* things live, the harness tells you *how to work*. (Background:
[OpenAI, *Harness engineering*](https://openai.com/index/harness-engineering/).)

### 8.1 The method — [`.agents/`](./.agents/)
Read these before/while working:
- [`.agents/guidelines/PRINCIPLES.md`](./.agents/guidelines/PRINCIPLES.md) — golden rules (read every session).
- [`.agents/guidelines/AGENT_LOOP.md`](./.agents/guidelines/AGENT_LOOP.md) — the plan → implement → verify → review → record loop + Definition of Done.
- [`.agents/guidelines/VERIFICATION.md`](./.agents/guidelines/VERIFICATION.md) — the canonical verify commands and how to show evidence.
- [`.agents/guidelines/ARCHITECTURE_RULES.md`](./.agents/guidelines/ARCHITECTURE_RULES.md) — layering / dependency-direction invariants.
- [`.agents/guidelines/REGRESSION_MEMORY.md`](./.agents/guidelines/REGRESSION_MEMORY.md) — bugs that keep coming back; read before touching those areas.

### 8.2 Orientation & the last-20-changes digest
- `scripts/agent-context.sh` — session-start digest: the map, the canonical verify
  commands, and the most recent changes. `--brief` trims to map + commands.
- [`docs/RECENT_CHANGES.md`](./docs/RECENT_CHANGES.md) — a **generated** rolling
  digest of the last 20 changes (git commits + curated `change_log/` entries).
  Regenerate with `scripts/recent-changes.sh`; CI keeps it fresh on push to
  `main` (`.github/workflows/update-recent-changes.yml`). Do not hand-edit it.

### 8.3 Verification is the definition of done
There is one canonical command sequence per stack (frontend / backend),
identical to CI, in [`VERIFICATION.md`](./.agents/guidelines/VERIFICATION.md).
"It compiles" is not done: a change is done when those checks pass **and** you
have shown evidence — and for gameplay/visual work, real-canvas evidence, since
Phaser state is invisible to the DOM.

---

_Last updated to reflect the reorganized `product_specs/` and `architecture/` folder layout._
