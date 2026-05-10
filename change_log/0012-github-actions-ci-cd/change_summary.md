# 0012 — GitHub Actions CI/CD

## What changed
Added a full GitHub Actions CI/CD pipeline: four workflow files, Dependabot configuration, Checkstyle + JaCoCo integration in the Gradle build, a frontend bundle-size budget script, an offline demo fallback level, and a GitHub Pages deploy workflow.

## Why
User request to implement production-grade CI (build, lint, test, coverage, security scanning) for both the Java/Gradle backend and the Yarn/Vite/Vitest frontend, plus a GitHub Pages deploy of the frontend as an offline playable demo. Scope defined by `fl_ci_cd/plan.md` and `fl_ci_cd/reviews/round-1.md`.

## Files / areas affected
- **New:** `.github/workflows/backend-ci.yml` — JDK 21, Gradle assemble → Checkstyle → test → JaCoCo coverage → artifact upload → PR coverage comment (same-repo only)
- **New:** `.github/workflows/frontend-ci.yml` — Node 20, Yarn frozen install → ESLint → tsc → vitest → Vite build → bundle-size budget
- **New:** `.github/workflows/deploy-pages.yml` — offline demo build (`VITE_OFFLINE_DEMO=true`, `--base=/typing-shark-web/`) → GitHub Pages deploy
- **New:** `.github/workflows/security-nightly.yml` — nightly OWASP Dependency-Check (warn-only, artifact upload, never gates PRs)
- **New:** `.github/dependabot.yml` — weekly Dependabot PRs for Gradle, npm, and GitHub Actions
- **New:** `server/config/checkstyle/checkstyle.xml` — Google Checks 10.18.0
- **New:** `server/config/checkstyle/suppressions.xml` — suppresses Javadoc rules for bootstrap-quality code (TODO: remove as codebase matures)
- **Edited:** `server/build.gradle.kts` — added `jacoco`, `checkstyle`, and conditional `org.owasp.dependencycheck` plugins plus configuration
- **New:** `client/scripts/check-bundle-size.mjs` — fails CI if largest gzipped JS chunk exceeds 1.6 MB
- **New:** `client/public/demo/level-1.json` — offline fallback level matching the `Level` DTO schema
- **Edited:** `client/src/net/api.ts` — branches on `VITE_OFFLINE_DEMO` to fetch from `/demo/level-1.json` instead of `/api/levels/level-1`
- **Edited:** `README.md` — added CI status badges and link to `CI_CD.md`
- **New:** `CI_CD.md` — full pipeline documentation (9+ sections)

## Testing / verification
All verification commands from `fl_ci_cd/reviews/round-1.md` run locally: `./gradlew assemble`, `checkstyleMain`, `test jacocoTestReport jacocoTestCoverageVerification`, frontend `yarn install`, `lint`, `tsc --noEmit`, `test`, `build`, bundle-size check, and Pages offline build with base-path verification. YAML files validated via Python `yaml.safe_load`.

## Follow-ups
- Replace `OWNER` placeholder in README badge URLs with the actual GitHub username/org once the repo is hosted
- Enable branch protection in GitHub repo settings (require `Backend CI / build-and-test` and `Frontend CI / lint-test-build`)
- Enable Dependabot and GitHub Code Scanning (secret scanning + SARIF upload) in Settings → Code security
- Ratchet JaCoCo line-coverage minimum up from the current baseline as test coverage grows
