#!/usr/bin/env bash
# recent-changes.sh — regenerate docs/RECENT_CHANGES.md
#
# Produces a rolling digest of the last N (default 20) code changes so an AI
# agent (or a new human contributor) can catch up on repository history without
# scanning the full git log or every change_log/ entry.
#
# It combines two sources of truth:
#   1. git history            → the last N commits (what physically changed)
#   2. change_log/NNNN-*/      → the last N curated change summaries (what & why)
#
# This file is GENERATED. Do not hand-edit docs/RECENT_CHANGES.md — edit this
# script (or add a change_log entry) and re-run it. CI runs it on push to main.
#
# Usage:
#   scripts/recent-changes.sh [N]        # N = number of changes, default 20
set -euo pipefail

N="${1:-20}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$REPO_ROOT/docs/RECENT_CHANGES.md"
cd "$REPO_ROOT"

mkdir -p "$(dirname "$OUT")"

# Write to a temp file and atomically move into place, so a mid-run failure
# never leaves docs/RECENT_CHANGES.md truncated or corrupted.
TMP="$(mktemp "${TMPDIR:-/tmp}/recent-changes.XXXXXX")"
trap 'rm -f "$TMP"' EXIT

{
  echo "# Recent Changes (last $N)"
  echo
  echo "> **GENERATED FILE — do not hand-edit.** Regenerate with"
  echo "> \`scripts/recent-changes.sh\`. This digest is the fast path for an agent"
  echo "> to learn what recently changed and why. For the full curated history see"
  echo "> [\`change_log/\`](../change_log/); for the routing index see [\`AGENTS.md\`](../AGENTS.md)."
  echo
  echo "## Curated change log (most recent $N)"
  echo
  echo "One line per \`change_log/\` entry, newest first. Read the linked"
  echo "\`change_summary.md\` (≤300 words each) for the what/why/testing."
  echo

  # Curated change_log entries, newest ordinal first.
  found_cl=0
  # shellcheck disable=SC2012
  for dir in $(ls -d change_log/[0-9]*/ 2>/dev/null | sort -r | head -n "$N"); do
    found_cl=1
    dir="${dir%/}"          # strip trailing slash so links don't get '//'
    summary="$dir/change_summary.md"
    title=""
    if [ -f "$summary" ]; then
      # First markdown H1 line, stripped of leading '# '. `|| true` so a
      # summary without an H1 doesn't trip `set -euo pipefail` and abort.
      title="$(grep -m1 '^# ' "$summary" | sed 's/^# *//' || true)"
    fi
    slug="${dir#change_log/}"
    if [ -n "$title" ]; then
      echo "- [\`$slug\`](../$summary) — $title"
    else
      echo "- [\`$slug\`](../${dir}/) — _(no change_summary.md)_"
    fi
  done
  if [ "$found_cl" -eq 0 ]; then
    echo "_No change_log entries found._"
  fi

  echo
  echo "## Git commits (last $N)"
  echo
  echo "Raw commit stream, newest first. Descriptive commits are the agent's"
  echo "session-to-session memory — read these to see what the previous session did."
  echo
  echo '```'
  git log -n "$N" --pretty=format:'%h  %ad  %s' --date=short 2>/dev/null || echo "(no git history)"
  echo
  echo '```'
} > "$TMP"

mv "$TMP" "$OUT"
echo "Wrote $OUT"
