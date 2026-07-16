# The Agent Loop

How to take a change from request to landed, safely and repeatably. This is the
**plan → implement → verify → review → record** cycle
([Plan–Execute–Verify](https://openai.com/index/harness-engineering/), adapted
for this repo). Follow it for anything beyond a trivial edit.

```
        ┌──────────────────────────────────────────────────────────┐
        ▼                                                          │
  0. ORIENT → 1. PLAN → 2. IMPLEMENT → 3. VERIFY → 4. REVIEW → 5. RECORD
        ▲                                  │            │
        └───────── repair (≤3 tries) ──────┘◄───────────┘
```

## 0. Orient
- Run `scripts/agent-context.sh` (map + verify commands + recent changes).
- Confirm the tree is in a good state before you start: the previous session
  should have left it green. If `git status` is dirty or the canonical checks
  fail *before* you touch anything, surface that — don't build on a broken base.
- Read the relevant spec/architecture sections and
  [`REGRESSION_MEMORY.md`](REGRESSION_MEMORY.md) for the area you're touching.

## 1. Plan
- State the intended change **and its acceptance criteria** up front: which
  files may change, which checks must pass, what observable behavior proves it.
- For small changes, a couple of sentences is enough (ephemeral plan).
- For substantial work, write a durable plan. This repo's convention is a
  local, gitignored working folder `fl_<feature>/plan.md` (+ `reviews/`,
  `evidence.md`) while iterating — see [`AGENTS.md`](../../AGENTS.md) §6 note.
  The shared history lands later in `change_log/`.

## 2. Implement
- Smallest coherent change (PRINCIPLES §5). One task at a time; don't let the
  context fill with unrelated work.
- Match surrounding code style, naming, and test conventions.
- Respect [`ARCHITECTURE_RULES.md`](ARCHITECTURE_RULES.md).

## 3. Verify — the definition of done
Run the canonical checks in [`VERIFICATION.md`](VERIFICATION.md) for the stack(s)
you touched. **Show evidence**, don't assert:
- Paste the relevant command output (test counts, build success).
- For gameplay/visual changes, drive the game and capture a screenshot or a
  described observation (Phaser state isn't in the DOM — a green test run alone
  does not prove the game looks/behaves right).

If a check fails: feed the specific failure back as a **targeted repair**, not a
broad rewrite. Cap self-correction at ~3 attempts on the same failure; if still
stuck, stop and escalate with what you tried and the exact error.

## 4. Review
Generation ≠ evaluation — the author is a poor judge of their own work. Before
landing:
- Re-read the diff adversarially, trying to *refute* it (edge cases, contract
  drift, regression-memory items).
- For non-trivial changes, get a fresh review: the `/code-review` skill, a
  review subagent, or a human. Capture material findings in
  `change_log/NNNN-.../reviews/round-N.md`.

## 5. Record
- Write `change_log/NNNN-kebab-title/change_summary.md` (≤300 words). Pick the
  next ordinal above the current highest.
- Update any `product_specs/` or `architecture/` doc the change altered
  (keep bidirectional links intact — [`AGENTS.md`](../../AGENTS.md) §4.1).
- If you learned a durable failure mode, add it to
  [`REGRESSION_MEMORY.md`](REGRESSION_MEMORY.md).
- Write a descriptive commit. `docs/RECENT_CHANGES.md` regenerates from git +
  `change_log/` automatically (CI, or `scripts/recent-changes.sh` locally).

## Definition of Done checklist
- [ ] Canonical verification passes for every stack touched ([`VERIFICATION.md`](VERIFICATION.md)).
- [ ] Evidence shown (command output; screenshot/observation for gameplay).
- [ ] Contracts (DTO / STOMP) still in sync across stacks, if touched.
- [ ] In scope ([`AGENTS.md`](../../AGENTS.md) §5); layering respected.
- [ ] `change_log/` entry written; affected specs/architecture updated.
- [ ] Reviewed (self-adversarial + fresh review for non-trivial work).
