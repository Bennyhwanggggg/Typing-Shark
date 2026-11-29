# Engineering Principles (golden rules)

The non-negotiable rules for any change to Typing Shark. They are short on
purpose — read them every session. Rationale lives in the linked docs.

## 1. The repository is the single source of truth
If a decision, constraint, or piece of context isn't in the repo, it doesn't
exist for the next agent. Push it into a file: a spec, an architecture doc, a
`change_log/` entry, or one of these guidelines. Don't rely on chat history,
commit messages alone, or memory.

## 2. Read before you write
Before changing an area, read the relevant `product_specs/` and `architecture/`
sections (use the routing table in [`AGENTS.md`](../../AGENTS.md) §3) and skim
[`REGRESSION_MEMORY.md`](REGRESSION_MEMORY.md). Cheap to read; expensive to
re-derive.

## 3. Verification is the definition of done
"It compiles" is not done. A change is done when the canonical checks in
[`VERIFICATION.md`](VERIFICATION.md) pass **and** you have shown evidence
(command output, and for gameplay a screenshot / observed behavior). Never
assert success — demonstrate it. See [`AGENT_LOOP.md`](AGENT_LOOP.md).

## 4. Respect the layering
Follow the dependency direction in [`ARCHITECTURE_RULES.md`](ARCHITECTURE_RULES.md):
`types/` → `catalog/` & `leaderboard/` → `net/` → `state/` → `ui/` / `game/`.
Frontend logic must not leak across the React↔Phaser bridge except via
`eventBus` and Zustand stores. No circular deps.

## 5. Smallest coherent change
Prefer one focused, atomic change per session over a sprawling refactor. It
reviews faster, reverts cleanly, and keeps context legible. If a task is large,
plan it (see the loop) and land it in reviewable slices.

## 6. Reuse before you build
Prefer existing utilities, systems, and patterns (e.g. the `systems/` classes,
the event bus, the shared DTO types) over hand-rolled variants. Match the style,
naming, and test conventions of the surrounding code.

## 7. Keep contracts and generated files honest
- Never hand-edit generated files (`docs/RECENT_CHANGES.md`). Edit the generator
  (`scripts/recent-changes.sh`) or the source, then regenerate.
- Keep `client/src/types/dto.ts` and `client/src/leaderboard/types.ts` clean so
  future Cloudflare Workers + D1 / Durable Objects adapters remain drop-in.

## 8. Record what you did
Every non-trivial change gets a `change_log/NNNN-kebab-title/change_summary.md`
(≤300 words: what / why / files / testing / follow-ups). This is how the next
session — human or agent — learns what happened. See [`AGENTS.md`](../../AGENTS.md) §6.

## 9. Stay in scope
The out-of-scope list in [`AGENTS.md`](../../AGENTS.md) §5 is a guardrail, not a
suggestion. If a request would re-introduce excluded scope (mobile, chat, anti-
cheat, monetization, …), surface it to the user before acting.

## 10. Leave the harness better than you found it
If a guideline here is wrong, stale, or missing, fix it in the same change. When
you learn a build/run/test fact the hard way, write it down so nobody re-learns
it.
