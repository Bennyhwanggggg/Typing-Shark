# Change Log

This folder records every non-trivial change to the repository. See [`AGENTS.md` §6](../AGENTS.md) for the canonical convention; this README is a quick reference.

## Structure

```
change_log/
├── README.md                              ← this file
├── 0001-initial-bootstrap-build/
│   ├── change_summary.md                  ← MANDATORY, ≤ 300 words
│   ├── plan.md                            ← optional
│   ├── decisions.md                       ← optional
│   ├── reviews/round-N.md                 ← optional
│   ├── topics/*.md                        ← optional
│   └── evidence.md                        ← optional
├── 0002-NEXT-CHANGE/
│   └── change_summary.md
└── ...
```

## Rules

- **One subfolder per feature/change**, named `NNNN-kebab-case-title/`.
- `NNNN` is a zero-padded 4-digit ordinal that preserves chronological order.
- **Every subfolder must contain `change_summary.md` (≤ 300 words).**
- All other files are optional but encouraged for substantial changes.
- Never overwrite older entries — add a new entry and link backward.

## How to add a new entry

1. Find the highest existing `NNNN-…` folder and add 1 to the number.
2. Create `change_log/NNNN-kebab-case-title/change_summary.md` first.
3. Add optional artifacts (`plan.md`, `decisions.md`, `reviews/`, `evidence.md`) as the work progresses.
4. Update the relevant `product_specs/` or `architecture/` doc if the change altered the spec.
5. If the change adds a new top-level concern, update `AGENTS.md` §3 and §5 too.

## How to read this folder

- Sort by folder name (zero-padded ordinal = correct chronological order).
- Read `change_summary.md` of each entry first — they're capped at 300 words.
- Open `plan.md` / `decisions.md` / `evidence.md` only for entries you need depth on.
