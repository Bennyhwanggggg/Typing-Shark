#!/usr/bin/env bash
# agent-context.sh — print a session-start context digest for an AI agent.
#
# Run this at the start of an agent session to orient quickly: it points at the
# guideline files, prints the canonical verification commands, and shows the
# most recent changes. It is READ-ONLY and side-effect free (it does not
# regenerate anything — use scripts/recent-changes.sh for that).
#
# Usage:
#   scripts/agent-context.sh            # full digest
#   scripts/agent-context.sh --brief    # just the map + verify commands
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"
BRIEF=0
[ "${1:-}" = "--brief" ] && BRIEF=1

cat <<'EOF'
================================================================================
 Typing Shark — Agent Context Digest
================================================================================

WHERE TO LOOK (read on demand — do not load everything up front)
  AGENTS.md ................... entry point + routing table (start here)
  .agents/guidelines/ ......... how to work in this repo:
      PRINCIPLES.md ........... engineering golden rules
      AGENT_LOOP.md ........... plan -> implement -> verify -> review -> record
      VERIFICATION.md ......... canonical verify commands + how to prove it works
      ARCHITECTURE_RULES.md ... layering / dependency-direction rules
      REGRESSION_MEMORY.md .... easy-to-reintroduce failure modes (read before touching)
  product_specs/ .............. what we are building & why
  architecture/ ............... how it is built (frontend / backend)
  change_log/ ................. curated per-change history (what/why/testing)
  docs/RECENT_CHANGES.md ...... generated digest of the last 20 changes

CANONICAL VERIFICATION (the "definition of done" — see VERIFICATION.md)
  Frontend (run in client/):
      yarn install --frozen-lockfile
      yarn lint && yarn tsc --noEmit && yarn test && yarn build
      node scripts/check-bundle-size.mjs dist
  Backend (run in server/):
      ./gradlew assemble checkstyleMain checkstyleTest test \
                jacocoTestReport jacocoTestCoverageVerification --no-daemon
================================================================================
EOF

if [ "$BRIEF" -eq 1 ]; then
  exit 0
fi

echo
echo "RECENT CHANGES (last 10 commits)"
echo "--------------------------------------------------------------------------------"
git log -n 10 --pretty=format:'  %h  %ad  %s' --date=short 2>/dev/null || echo "  (no git history)"
echo
echo
echo "LATEST CHANGE-LOG ENTRIES"
echo "--------------------------------------------------------------------------------"
# shellcheck disable=SC2012
ls -d change_log/[0-9]*/ 2>/dev/null | sort -r | head -n 5 | while read -r dir; do
  slug="${dir#change_log/}"; slug="${slug%/}"
  title="$(grep -m1 '^# ' "$dir/change_summary.md" 2>/dev/null | sed 's/^# *//' || true)"
  echo "  $slug — ${title:-(no summary)}"
done
echo
