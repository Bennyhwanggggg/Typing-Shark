# 0024 — Deployment plan (Vercel + Google Cloud Run)

## What changed
Added [`architecture/deployment/Deployment_Plan.md`](../../architecture/deployment/Deployment_Plan.md):
a decision matrix comparing frontend hosts (Vercel, Cloudflare Pages, GitHub
Pages, Netlify, Hostinger) and backend hosts (Cloud Run, Render, Fly.io,
Railway, App Runner, VPS options) on managed-ness, security, scale, cost, and
ease of connecting the SPA to the backend — plus a copy-pasteable step-by-step
guide for the chosen stack.

## Why
The team needed a concrete, evaluated deployment path optimizing for cheapest +
easiest + most **managed**, with security and scale considered. Decision:
**Vercel** (frontend) + **Google Cloud Run** (backend), connected via a Vercel
rewrite that proxies `/api` same-origin (no CORS) and a direct `wss://`
WebSocket. Both are fully managed, autoscale, and have strong TLS/edge security.

## Files / areas affected
- New: `architecture/deployment/Deployment_Plan.md`.
- `AGENTS.md` §3 routing table — added a Deployment row.
- Docs only; no product code changed.

## Testing / verification
Documentation change — no build impact. The guide documents (but does not yet
apply) the required prod-config changes: `server.port: ${PORT:8080}`,
env-driven CORS/WS origins (`APP_ALLOWED_ORIGINS`), a `server/Dockerfile`,
`client/vercel.json` REST-proxy rewrite, and a `VITE_WS_URL` (wss) for the
socket, plus an optional Cloud Run GitHub Actions workflow (WIF).

## Follow-ups
- Implement the §4 config changes + `server/Dockerfile` + `client/vercel.json`
  when ready to cut the first deploy.
- Swap the in-memory STOMP broker for an external broker before scaling the
  backend past one instance (needed for real multiplayer).
