# 0020 — Agent harness setup

## What changed
Added an explicit **agent harness** — scaffolding that lets AI coding agents (and
new humans) gain context, follow a consistent working method, verify their work,
and track history. New pieces:
- `CLAUDE.md` — Claude Code entry point that imports `AGENTS.md` and adds a
  Claude-specific fast path.
- `.agents/` guideline directory — `PRINCIPLES.md`, `AGENT_LOOP.md`
  (plan→implement→verify→review→record + Definition of Done), `VERIFICATION.md`
  (canonical per-stack verify commands, mirrored from CI, + Phaser-legibility
  evidence rules), `ARCHITECTURE_RULES.md` (layering/dependency direction,
  cross-stack DTO/STOMP contracts), and `REGRESSION_MEMORY.md` (four
  already-paid-for bug classes distilled from changes 0005/0010/0016/0017).
- `scripts/agent-context.sh` — read-only session-start orientation digest.
- `scripts/recent-changes.sh` + `docs/RECENT_CHANGES.md` — generated rolling
  digest of the last 20 changes (git commits + curated `change_log/` entries).
- `.github/workflows/update-recent-changes.yml` — regenerates and commits the
  digest on push to `main`.
- `AGENTS.md` updated: layout tree, a new §8 "Agent Harness", and a session-start
  pointer in the purpose blockquote.

## Why
The repo already had strong docs (specs, architecture, change_log) but no single
"how we work" method, no canonical verify contract, and no automated
recent-changes tracking. This formalizes those, following the practices in
OpenAI's *Harness engineering* article and the conventions of several
agent-native example repos (AGENTS.md+CLAUDE.md pairing, a single canonical
verification command, a dedicated agent-guidelines dir, generated change
digests, regression-memory sections).

## Files / areas affected
- New: `CLAUDE.md`, `.agents/**`, `scripts/agent-context.sh`,
  `scripts/recent-changes.sh`, `docs/RECENT_CHANGES.md`,
  `.github/workflows/update-recent-changes.yml`.
- Edited: `AGENTS.md` (layout, §8, purpose note).

## Testing / verification
Docs/automation-only change — no product code touched. Verified both scripts run
cleanly (`agent-context.sh`, `agent-context.sh --brief`, `recent-changes.sh 20`)
and that `docs/RECENT_CHANGES.md` generates with correct links (no `//`) and the
expected 20 change_log entries + git commit stream. Reviewed by a fresh review
subagent; findings folded in.

## Follow-ups
- Optional: wire a Claude Code `SessionStart` hook to run `agent-context.sh`
  automatically (left to the user — hooks live in local settings).
- Keep `VERIFICATION.md` in sync if CI steps change.
