# Verification — the canonical checks

One canonical command sequence per stack, identical to what CI runs. If it isn't
here, it isn't a gate. Show the output; don't assert success.

> Source of truth for CI: `.github/workflows/frontend-ci.yml`,
> `.github/workflows/backend-ci.yml`. Keep this file in sync with them — if you
> change a CI step, change it here too.

## Frontend (run in `client/`)

```bash
cd client
yarn install --frozen-lockfile      # first time / after lockfile changes
yarn lint                           # ESLint (src, .ts/.tsx)
yarn tsc --noEmit                   # type-check, no output
yarn test                           # Vitest unit tests (run mode)
yarn build                          # tsc --noEmit + vite build
node scripts/check-bundle-size.mjs dist   # bundle-size budget guard
```

- **Node** is pinned by `client/.nvmrc` (currently `20.19.0`); use `nvm use`.
- **Package manager** is Yarn Classic (1.22.x), pinned via `packageManager` in
  `client/package.json`. Do not introduce npm/pnpm lockfiles.
- Expected: ESLint clean, `tsc` silent, all Vitest specs pass, build succeeds,
  bundle-size guard passes. Quote the Vitest pass count as evidence.

## Backend (run in `server/`)

```bash
cd server
./gradlew assemble --no-daemon                              # compile
./gradlew checkstyleMain checkstyleTest --no-daemon         # static analysis
./gradlew test --no-daemon                                  # JUnit unit + integration
./gradlew jacocoTestReport jacocoTestCoverageVerification --no-daemon   # coverage gate
```

- **JDK 21 (Temurin).** Backend is Java 21 + Spring Boot (Gradle Kotlin DSL —
  the build script is `.kts`, the *source* is Java).
- Reports land in `server/build/reports/{tests,jacoco,checkstyle}/`.
- Expected: `BUILD SUCCESSFUL`, Checkstyle clean, tests green, coverage
  verification passes.

## Proving gameplay actually works (Phaser legibility)

A green test run does **not** prove the game looks or plays right — Phaser
renders to a `<canvas>`, so its state is invisible to the DOM and to
screenshots-as-text. When a change affects gameplay, sprites, levels, speed, or
visuals, additionally:

1. Run the dev server (`cd client && yarn dev`) and drive the actual flow, or
2. Capture a screenshot of the canvas at the relevant moment, and/or
3. Read observable game state (e.g. via the event bus / stores, or values
   exposed for inspection) and quote the concrete numbers.

Precedent: `change_log/0019-…/change_summary.md` verifies with a live-API check
of level speeds **and** a Chrome screenshot of rendered word pills — do the same
class of evidence for visual/gameplay work.

## Contract checks (when touching networking)

If you change DTOs or STOMP destinations, verify both sides still agree:
- Backend REST/`@MessageMapping` shapes ↔ frontend `client/src/types/dto.ts`
  and STOMP subscriptions in `client/src/net/`.
- See [`ARCHITECTURE_RULES.md`](ARCHITECTURE_RULES.md) and
  [`AGENTS.md`](../../AGENTS.md) §4.2.

## Regenerating the recent-changes digest

```bash
scripts/recent-changes.sh          # rewrites docs/RECENT_CHANGES.md (last 20)
```
CI does this automatically on push to `main`
(`.github/workflows/update-recent-changes.yml`); run it locally if you want the
digest fresh in your PR.
