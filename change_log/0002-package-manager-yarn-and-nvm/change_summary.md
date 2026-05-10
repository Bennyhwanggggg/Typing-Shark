# 0002 — Switch Frontend to Yarn + Pin Node via nvm

## What changed
Switched the frontend package manager from **pnpm** to **Yarn (Classic 1.22.x)** and pinned the Node and Yarn versions for reproducibility:

- `client/.nvmrc` (new) → pins Node to `20.18.0` (current LTS line).
- `client/package.json` → added `engines.node >= 20`, `engines.yarn >= 1.22`, and `packageManager: "yarn@1.22.22"` so Corepack auto-activates the correct Yarn version per project.
- `client/.gitignore` → added Yarn cache / install-state / PnP entries.
- Removed leftover `client/bun.lock` from the sandbox build; `yarn.lock` will be generated on first `yarn install` and should be committed.
- Updated all forward-looking docs (`README.md`, `AGENTS.md`, `architecture/frontend/Frontend_Architecture.md`) and the historical planning artifacts in `fl_initial_build/` for consistency.

## Why
- The user prefers Yarn for familiarity and broader team adoption.
- Pinning Node via `.nvmrc` and the package manager via Corepack makes the toolchain reproducible across developer machines without requiring global installs.
- `engines` field gives a clear warning (or hard fail with `engine-strict=true`) when someone is on the wrong runtime.

## Files / areas affected
- `client/` — `.nvmrc` (new), `package.json` (`engines`, `packageManager`), `.gitignore`, `bun.lock` (deleted)
- Docs — `README.md`, `AGENTS.md`, `architecture/frontend/Frontend_Architecture.md`, `fl_initial_build/{01-overview,03-implementation-plan,04-testing,evidence}.md`

## Testing / verification
- `tsc --noEmit` in `client/` passes with exit 0 (no test rewrites required for the manager swap; only scripts changed in `package.json` from earlier).
- README's documented developer flow (`nvm install && nvm use && corepack enable && yarn install && yarn dev`) is consistent across all docs.

## Follow-ups
- After running `yarn install` locally, commit the generated `client/yarn.lock`.
- Optional: add `client/.yarnrc` with `engine-strict=true` to make wrong Node versions hard-fail.
