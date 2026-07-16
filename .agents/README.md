# `.agents/` — the agent harness

> **Purpose:** this directory is the *harness* for AI coding agents working on
> Typing Shark. It holds the operating guidelines an agent should read to work
> the way this repo expects — the "how we work" that complements the "what /
> where" routing table in the top-level [`AGENTS.md`](../AGENTS.md).

The term **harness** comes from
[OpenAI's *Harness engineering*](https://openai.com/index/harness-engineering/):
model capability is rarely the bottleneck — the bottleneck is whether the repo
makes its state **legible**, its verification **deterministic**, and its
knowledge **retrievable within the context window**. If you are not the model,
you are the harness. These files are that scaffolding.

## What to read, and when

| File | Read it when… |
|---|---|
| [`guidelines/PRINCIPLES.md`](guidelines/PRINCIPLES.md) | Always — the golden rules for any change. |
| [`guidelines/AGENT_LOOP.md`](guidelines/AGENT_LOOP.md) | Before starting work — the plan → implement → verify → review → record loop and the Definition of Done. |
| [`guidelines/VERIFICATION.md`](guidelines/VERIFICATION.md) | Before claiming anything works — the canonical verify commands and how to produce *evidence*. |
| [`guidelines/ARCHITECTURE_RULES.md`](guidelines/ARCHITECTURE_RULES.md) | Before adding/moving code — layering and dependency-direction rules for both stacks. |
| [`guidelines/REGRESSION_MEMORY.md`](guidelines/REGRESSION_MEMORY.md) | Before touching gameplay/sprites/levels — bugs that keep coming back and how to avoid re-introducing them. |

## Fast start

Run the session-start digest to orient in one command:

```bash
scripts/agent-context.sh          # full digest (map + verify commands + recent changes)
scripts/agent-context.sh --brief  # just the map + verify commands
```

And skim what recently changed:

```bash
cat docs/RECENT_CHANGES.md        # generated last-20 digest
```

## The rest of the map

- **What & why** → [`product_specs/`](../product_specs/)
- **How it's built** → [`architecture/`](../architecture/)
- **What changed, when, why** → [`change_log/`](../change_log/) (curated) and
  [`docs/RECENT_CHANGES.md`](../docs/RECENT_CHANGES.md) (generated digest)
- **Routing index for everything** → [`AGENTS.md`](../AGENTS.md)

## Keeping the harness honest

These docs are only useful if they stay true. When something here is wrong or
stale, fix it in the same change — a lying harness is worse than none. If you
discover a build/test/run fact the hard way, record it (in
[`VERIFICATION.md`](guidelines/VERIFICATION.md) or
[`REGRESSION_MEMORY.md`](guidelines/REGRESSION_MEMORY.md)) so the next session
doesn't have to.
