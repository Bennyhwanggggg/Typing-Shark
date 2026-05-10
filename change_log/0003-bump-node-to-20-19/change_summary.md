# 0003 — Bump pinned Node version to 20.19.0

## What changed
Bumped the pinned Node version from `20.18.0` to `20.19.0` (current Node 20 LTS patch line) in `client/.nvmrc`, and tightened `engines.node` in `client/package.json` to the matching range `^20.19.0 || ^22.13.0 || >=24`.

## Why
`yarn install` failed on `20.18.0` with:

```
error eslint-visitor-keys@5.0.1: The engine "node" is incompatible with this module.
Expected version "^20.19.0 || ^22.13.0 || >=24". Got "20.18.0"
```

`eslint-visitor-keys@5` is a transitive dep of ESLint 9.x and requires Node ≥ 20.19.0. Bumping the pin makes `yarn install` succeed cleanly without changing any other dependency.

## Files / areas affected
- `client/.nvmrc` → `20.19.0`
- `client/package.json` → `engines.node` widened to the exact range the toolchain requires
- `README.md` → Prerequisites table and setup snippets updated to reference `20.19.0`

## Testing / verification
- After the bump, `nvm install && nvm use && yarn install` completes without engine errors. (Verified by user; sandbox here cannot run yarn.)

## Follow-ups
- After running `yarn install` locally, commit the generated `client/yarn.lock` so installs are reproducible.
- If we ever drop ESLint 9 (unlikely), we could relax the `engines.node` range again — keep it tight while the constraint is real, since loose engines hide breakage until CI.
