# 0025 — Deploy-ready config (Vercel + Cloud Run)

## What changed
Applied the prod-config changes from the deployment plan (0024) so the repo can
be deployed to Vercel (frontend) + Cloud Run (backend) with no code edits — only
env vars at deploy time. All defaults preserve current dev behavior.

- **Backend `$PORT`**: `application.yaml` → `server.port: ${PORT:8080}` (Cloud
  Run/Render inject PORT).
- **Env-driven origins**: `WebConfig` (CORS) and `WebSocketConfig` (STOMP) now
  read `app.allowed-origins` (env `APP_ALLOWED_ORIGINS`, comma-separated),
  defaulting to `http://localhost:5173`. WebSocket uses
  `setAllowedOriginPatterns` so wildcard preview URLs (e.g. `https://*.vercel.app`)
  work.
- **Container**: new `server/Dockerfile` (multi-stage temurin build → JRE
  runtime) + `server/.dockerignore`.
- **Frontend config**: `api.ts` reads `VITE_API_BASE` (default `''` → relative);
  `ws.ts` reads `VITE_WS_URL` (default same-origin `ws://` for the dev proxy);
  new `client/vercel.json` (SPA fallback; optional `/api` proxy documented).
- Doc §4.5/§6 reconciled to match (VITE_API_BASE default; proxy rewrite optional).

## Files / areas affected
- Backend: `application.yaml`, `config/WebConfig.java`, `config/WebSocketConfig.java`, `Dockerfile` (new), `.dockerignore` (new).
- Frontend: `src/net/api.ts`, `src/net/ws.ts`, `vercel.json` (new).
- Docs: `architecture/deployment/Deployment_Plan.md` §4.5/§6.

## Testing / verification
Frontend: ESLint/tsc/**172 vitest**/build/bundle pass (defaults keep behavior
identical — relative `/api`, same-origin WS via Vite proxy). Backend:
`checkstyleMain checkstyleTest test` BUILD SUCCESSFUL. Dockerfile not
container-built locally (no Docker in the dev sandbox); its `./gradlew bootJar`
step is verified by the normal backend build.

## Follow-ups
- First deploy: create the Cloud Run service + Vercel project per the guide, set
  `APP_ALLOWED_ORIGINS` / `VITE_WS_URL` / `VITE_API_BASE`.
- Add the Cloud Run GitHub Actions workflow (doc §8) after configuring Workload
  Identity Federation secrets.
