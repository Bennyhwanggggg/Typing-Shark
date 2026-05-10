# CI/CD Pipeline

> This document describes the GitHub Actions CI/CD setup for **Typing Shark Web Edition**. It covers pipeline design, SDLC mapping, DevOps best practices, caching strategy, secrets management, and operational guidance.

---

## 1. Overview & Guiding Principles

The pipeline is built around the following DevOps principles:

| Principle | How it is applied |
|---|---|
| **Shift-left** | Lint, type-check, and unit tests run on every PR, catching defects before review. |
| **Fast feedback** | Path filters ensure only changed stacks trigger CI. Concurrency groups cancel stale runs on force-push. |
| **Fail-fast** | Compile/assemble step runs first; tests only run if the build succeeds. |
| **Idempotent & reproducible** | `--frozen-lockfile` (Yarn) and Gradle wrapper pin exact dependency versions. |
| **Least privilege** | All workflows default to `permissions: contents: read`; Pages deploy uses job-scoped elevated permissions. |
| **Observable** | Test results, JaCoCo HTML, Checkstyle reports, and the production bundle are uploaded as artifacts on every run. |
| **Secure by default** | Dependabot keeps dependencies fresh; nightly OWASP Dependency-Check scans for known CVEs. Fork PRs cannot write to the repo or post comments. |

---

## 2. SDLC Mapping

```
Developer pushes branch / opens PR
        │
        ├─► Backend CI (if server/** changed)
        │     build → checkstyle → test → JaCoCo → artifact upload
        │     └─► PR coverage comment (same-repo PRs only)
        │
        └─► Frontend CI (if client/** changed)
              install → lint → tsc → vitest → build → bundle-budget → artifact upload

Merge to main
        │
        ├─► Backend CI  (re-runs on main)
        ├─► Frontend CI (re-runs on main)
        └─► Pages Deploy
              build (VITE_OFFLINE_DEMO=true, --base=/typing-shark-web/) → GitHub Pages

Every night (02:00 UTC)
        └─► Security nightly
              OWASP Dependency-Check → artifact upload (warn-only)
```

---

## 3. Backend CI Pipeline

**File:** `.github/workflows/backend-ci.yml`
**Trigger:** push to `main` or any PR touching `server/**` or the workflow file itself.

| Step | Tool | Purpose | SDLC phase |
|---|---|---|---|
| Checkout | `actions/checkout@v4` | Reproducible source snapshot | All |
| JDK 21 (Temurin) | `actions/setup-java@v4` | Matches production runtime (see `Backend_Architecture.md §2`) | Build |
| Gradle cache | `gradle/actions/setup-gradle@v4` | Cuts ~60 s from cold builds by caching the Gradle dependency cache and wrapper | Build |
| Compile (assemble) | `./gradlew assemble` | Fail fast on compile errors before running slower steps | Build |
| Checkstyle | `./gradlew checkstyleMain checkstyleTest` | Enforces Google Java Style; reports uploaded as artifact | Static analysis |
| Unit + integration tests | `./gradlew test` | Runs JUnit 5 tests including Spring Boot integration tests | Test |
| JaCoCo coverage | `./gradlew jacocoTestReport jacocoTestCoverageVerification` | Generates HTML + XML report; enforces ≥ 50% line coverage (ratchet up over time) | Test |
| Artifact upload | `actions/upload-artifact@v4` | Preserves test results, coverage HTML, Checkstyle reports, and the JAR for 14 days | Observe |
| PR coverage comment | `madrapps/jacoco-report@v1.7.1` | Posts coverage delta as a PR comment; skipped for fork PRs | Review |

### Coverage enforcement
The JaCoCo minimum is set to **50% line coverage** — a generous baseline for greenfield code. Ratchet it upward as the test suite grows.

---

## 4. Frontend CI Pipeline

**File:** `.github/workflows/frontend-ci.yml`
**Trigger:** push to `main` or any PR touching `client/**` or the workflow file itself.

| Step | Tool | Purpose | SDLC phase |
|---|---|---|---|
| Checkout | `actions/checkout@v4` | Reproducible source snapshot | All |
| Node 20 | `actions/setup-node@v4` (reads `client/.nvmrc`) | Matches pinned Node version; Yarn cache keyed on `yarn.lock` | Build |
| Corepack | `corepack enable` | Activates the exact Yarn 1.22.22 declared in `packageManager` | Build |
| Install | `yarn install --frozen-lockfile` | Reproducible installs; fails if `yarn.lock` is out of date | Build |
| Lint | `yarn lint` (ESLint) | Catches code-style and common React/TS mistakes | Static analysis |
| Type-check | `yarn tsc --noEmit` | Full TypeScript compile without emitting output | Static analysis |
| Unit tests | `yarn test` (Vitest) | Fast in-process unit and component tests | Test |
| Build | `yarn build` | Production Vite build; fails on TS errors (tsc is part of the build script) | Build |
| Bundle-size budget | `node scripts/check-bundle-size.mjs dist` | Fails if the largest gzipped JS chunk exceeds **1.6 MB** | Performance |
| Artifact upload | `actions/upload-artifact@v4` | Preserves `client/dist` for 14 days | Observe |

### Bundle-size budget
`client/scripts/check-bundle-size.mjs` gzip-compresses every `.js` file in `dist/assets/` and checks the largest one against the 1.6 MB budget. Adjust the constant in the script if Phaser is upgraded to a significantly larger version.

---

## 5. Pages Deploy Pipeline

**File:** `.github/workflows/deploy-pages.yml`
**Trigger:** push to `main` (paths: `client/**`) or manual `workflow_dispatch`.

The Pages site is an **offline demo** — it runs the full game using a hard-coded level (`client/public/demo/level-1.json`) instead of the live API.

### Offline demo strategy
- `VITE_OFFLINE_DEMO=true` is set at build time.
- `client/src/net/api.ts` detects this flag and fetches `${BASE_URL}demo/level-1.json` instead of `/api/levels/level-1`.
- `--base=/typing-shark-web/` sets the asset base path so all `<script>` and `<link>` tags resolve correctly under the GitHub Pages sub-path.
- All sprites are inline SVG → texture (no external asset URLs), so no base-path issues there.
- Any future asset added to `client/public/` must be referenced via `import.meta.env.BASE_URL + 'asset.png'`.

### Rollback
Re-run a previous successful `deploy` job from the Actions tab, or revert the commit on `main` and let the workflow re-deploy.

### Required repo settings
1. **Settings → Pages → Source:** `GitHub Actions` (not a branch).
2. The `deploy` job uses the `github-pages` environment with job-scoped `pages: write` and `id-token: write` permissions.

---

## 6. Branch Protection & Required Checks

Configure in **Settings → Branches → Branch protection rules** for `main`:

| Setting | Value |
|---|---|
| Require status checks to pass | ✅ |
| Required checks | `Backend CI / build-and-test`, `Frontend CI / lint-test-build` |
| Require branches to be up to date | ✅ (recommended) |
| Restrict who can push | Maintainers only |

> These settings cannot be configured via a PR; a repo admin must enable them.

---

## 7. Caching Strategy & Security Model

### Caching
| Cache | Mechanism | Key |
|---|---|---|
| Gradle dependency cache | `gradle/actions/setup-gradle@v4` (built-in) | Gradle files hash |
| Yarn package cache | `actions/setup-node@v4` with `cache: 'yarn'` | `client/yarn.lock` hash |

### Action pinning
- **First-party GitHub actions** (`actions/*`) are pinned to major version tags (e.g. `@v4`) per GitHub's own guidance.
- **Third-party actions** should be pinned to full commit SHAs in a production repository. Current state uses tag references for readability; pin to SHAs before enabling on a public repo with broad write permissions.

### Fork PR safety
- Fork PRs receive `GITHUB_TOKEN` with read-only scope.
- The JaCoCo PR comment step is guarded by `github.event.pull_request.head.repo.fork == false` to prevent token-escalation via a malicious fork.

---

## 8. Secrets Management

| Secret | Where used | Notes |
|---|---|---|
| `GITHUB_TOKEN` | JaCoCo PR comment | Automatically provided by GitHub Actions; no setup needed |
| (none currently) | — | No additional secrets are required for the current pipeline |

Future secrets (e.g. deploy keys, API tokens) should be stored in **Settings → Secrets and variables → Actions** and referenced as `${{ secrets.SECRET_NAME }}`. Never hard-code credentials in workflow files.

---

## 9. Performance & Flakiness Budget

| Workflow | Timeout | Expected wall-clock time |
|---|---|---|
| Backend CI | 15 min | ~3–5 min (warm cache) |
| Frontend CI | 15 min | ~2–4 min (warm cache) |
| Pages Deploy | 10 min | ~2–3 min |
| Security Nightly | 30 min | ~15–25 min (OWASP DB download) |

If a job consistently exceeds 50% of its timeout, investigate caching misses or dependency bloat.

---

## 10. Future Work

| Item | Notes |
|---|---|
| Docker image + GHCR push | Build and push the Spring Boot image on merge to main; tag with commit SHA |
| Kubernetes CD | Deploy to regional clusters (NA/EU/APAC) via Helm or Kustomize; see `Backend_Architecture.md §10` |
| Semantic-release | Automate version bumping and CHANGELOG generation on merge to `main` |
| Slack / Teams notifications | Add a webhook step on workflow failure |
| SARIF upload for OWASP | Use `github/codeql-action/upload-sarif` to surface CVEs in the Security tab |
| Playwright E2E in CI | Run `npx playwright test` in a headless Chromium job; currently excluded (see `Frontend_Architecture.md §11`) |
| Pin third-party action SHAs | Replace `@v1.7.1` tag references with full commit SHAs |

---

## Appendix: Badge URLs & Troubleshooting

### Badge URLs
Replace `OWNER` with your GitHub username or organisation:

```
Backend CI:   https://github.com/OWNER/typing-shark-web/actions/workflows/backend-ci.yml/badge.svg
Frontend CI:  https://github.com/OWNER/typing-shark-web/actions/workflows/frontend-ci.yml/badge.svg
Pages Deploy: https://github.com/OWNER/typing-shark-web/actions/workflows/deploy-pages.yml/badge.svg
```

### Reproducing CI locally

```bash
# Backend
cd server
./gradlew assemble --no-daemon
./gradlew checkstyleMain checkstyleTest --no-daemon
./gradlew test jacocoTestReport jacocoTestCoverageVerification --no-daemon

# Frontend
cd client
corepack enable
yarn install --frozen-lockfile
yarn lint
yarn tsc --noEmit
yarn test
yarn build
node scripts/check-bundle-size.mjs dist

# Pages offline demo build
VITE_OFFLINE_DEMO=true yarn build --base=/typing-shark-web/
grep '/typing-shark-web/assets/' dist/index.html
```

### Common issues

| Symptom | Fix |
|---|---|
| `yarn.lock` out of date in CI | Run `yarn install` locally and commit the updated `yarn.lock` |
| Checkstyle fails on new code | Add a targeted suppression in `server/config/checkstyle/suppressions.xml` or fix the style violation |
| JaCoCo coverage below minimum | Either add tests or (temporarily) lower the minimum with a TODO comment |
| Pages 404 on assets | Ensure the asset is referenced via `import.meta.env.BASE_URL + 'filename'`, not an absolute path |
| OWASP nightly fails | The failure is `|| true` — check the uploaded artifact for CVE details and update the affected dependency |
