# CLAUDE.md

@AGENTS.md

> Claude Code reads this file automatically. The `@AGENTS.md` import above pulls
> in the full project entry point and routing table — that is the primary
> source. This file adds the Claude-specific fast path.

## First 60 seconds of a session

1. Orient: run `scripts/agent-context.sh` (map + verify commands + recent
   changes). Add `--brief` for just the map and commands.
2. Skim what recently changed: `docs/RECENT_CHANGES.md` (generated last-20
   digest) and the top of [`change_log/`](change_log/).
3. Read the harness guidelines for how we work: [`.agents/`](.agents/) —
   at minimum [`PRINCIPLES.md`](.agents/guidelines/PRINCIPLES.md) and
   [`AGENT_LOOP.md`](.agents/guidelines/AGENT_LOOP.md).

## How to work here

Follow the **plan → implement → verify → review → record** loop in
[`.agents/guidelines/AGENT_LOOP.md`](.agents/guidelines/AGENT_LOOP.md). The
Definition of Done is: canonical checks pass **with shown evidence**, contracts
stay clean, the change is in scope, and a `change_log/` entry is written.

## Canonical verification (definition of done)

Full detail + expected output in
[`.agents/guidelines/VERIFICATION.md`](.agents/guidelines/VERIFICATION.md).

```bash
# Quick local dev server from repo root (auto-bootstraps client/ via Yarn 1):
npm start

# Canonical verification (run in client/, or via root `npm run ...` scripts):
cd client && yarn lint && yarn tsc --noEmit && yarn test && yarn test:fuzz \
 && yarn build && node scripts/check-bundle-size.mjs dist && yarn test:e2e
```

Green unit tests do **not** prove gameplay works — Phaser renders to `<canvas>`.
For visual/gameplay changes, drive the game and show a screenshot or observed state.

## Before you touch these areas

Read [`.agents/guidelines/REGRESSION_MEMORY.md`](.agents/guidelines/REGRESSION_MEMORY.md)
first — Phaser scene timing, sprite texture keys, and the deterministic
TypeScript level/word catalog (`client/src/catalog/`) have each caused a real
bug that a naive test suite could miss.

## Don't

- Don't hand-edit generated files: `docs/RECENT_CHANGES.md` (regenerate with
  `scripts/recent-changes.sh`).
- Don't introduce npm/pnpm (Yarn Classic only) or mobile/touch code paths.
- Don't commit `fl_*/` working folders — they're gitignored; the shared history
  lives in `change_log/` (`AGENTS.md` §6).
