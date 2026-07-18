# Deployment Plan — Typing Shark Web Edition

> Companion to [`Product_Spec.md`](../../product_specs/Product_Spec.md) and the
> [frontend](../frontend/Frontend_Architecture.md) / [backend](../backend/Backend_Architecture.md)
> architecture docs. Covers **how we deploy** the two independently-shippable
> halves of the app, the decision behind the chosen hosts, the code/config
> changes required, and a copy-pasteable step-by-step guide.

**Chosen stack:** **Vercel** for the frontend, **Google Cloud Run** for the
backend, connected via a same-origin Vercel rewrite for REST and a direct
`wss://` WebSocket. Rationale: both are fully **managed** (no OS to patch),
**scale** automatically, have strong **security** defaults (managed TLS, edge
protection, container isolation), and are cheap at hobby scale.

---

## 1. What we're deploying

| Half | Build output | Runtime needs |
|---|---|---|
| **Frontend** (`client/`) | Static SPA (`dist/`) — Vite + React + Phaser | None (CDN static hosting) |
| **Backend** (`server/`) | Spring Boot fat JAR (Java 21) | A JVM/container; **no database**; REST `/api/**` + in-memory STOMP WebSocket `/ws` |

The backend is stateless with an **in-memory** message broker, so it runs as a
**single instance** today (see §7 scaling note).

---

## 2. Decision matrix

Ratings: ★ (weak) → ★★★★★ (strong). **Bold** = chosen.

### Frontend hosts

| Host | Managed | Security | Scale | Connect to backend | Cost (hobby) | Notes |
|---|---|---|---|---|---|---|
| **Vercel** ✅ | ★★★★★ | ★★★★☆ | ★★★★★ | ★★★★★ `vercel.json` rewrites proxy `/api` → backend (same-origin, no CORS) | $0 Hobby (non-commercial) / $20 Pro | Best DX, preview deploys per PR, git-push auto-deploy |
| Cloudflare Pages | ★★★★★ | ★★★★★ | ★★★★★ | ★★★★ proxy via Pages Functions | $0 unlimited bandwidth | Strongest edge WAF/DDoS; alternative if commercial/$0 matters |
| GitHub Pages (current) | ★★★★☆ | ★★★☆☆ | ★★★★★ | ★★☆☆☆ **CORS only — cannot proxy or set headers** | $0 (public repo) | Already wired for offline demo; weakest for connecting to a backend |
| Netlify | ★★★★★ | ★★★★☆ | ★★★★★ | ★★★★★ redirects/proxy | $0 (tighter credits) | Equivalent to Vercel |
| Hostinger (shared) | ★★★☆☆ | ★★★☆☆ | ★★★☆☆ | via VPS only | ~$3–10/mo | PHP/WordPress-oriented, no git-CI — not worth it for a static SPA |

### Backend hosts (WebSocket-capable JVM)

| Host | Managed | Security | Scale | Cost (hobby) | Notes |
|---|---|---|---|---|---|
| **Google Cloud Run** ✅ | ★★★★★ | ★★★★★ | ★★★★★ auto 0→N | $0 free tier; ~$5–15/mo warm | Fully managed containers, IAM, secrets, autoscale; JVM cold start unless `min-instances≥1` |
| Render | ★★★★★ | ★★★★☆ | ★★★★☆ | $7/mo always-on | Easiest git-connect alternative; free tier sleeps (bad for a game) |
| Fly.io | ★★★★☆ | ★★★★☆ | ★★★★☆ | ~$2–5/mo | Cheapest always-on; slightly more infra-aware |
| Railway | ★★★★★ | ★★★★☆ | ★★★★☆ | ~$5/mo (creeps) | Managed but less predictable cost |
| AWS App Runner | ★★★★★ | ★★★★★ | ★★★★★ | — | ❌ **no WebSocket support** — excluded |
| Vercel / Netlify functions | — | — | — | — | ❌ serverless only — can't run a long-lived JVM/WebSocket |
| Hostinger VPS / Lightsail / EC2 / GCE | ★★☆☆☆ | ★★★☆☆ (your burden) | ★★☆☆☆ manual | $3.50–6/mo | Against the managed preference — you patch OS/TLS/firewall |

**Why Cloud Run over the alternatives:** it's the most *managed* option that
also supports WebSockets, autoscales, runs on the existing **GCP account**, has a
$0 free tier, and needs no OS management. Render is the runner-up for pure ease.

---

## 3. How the two connect (important)

A static/SPA frontend connects to the backend **from the user's browser**, not
from the host. Two paths:

- **REST `/api/**` → same-origin proxy (recommended).** Vercel rewrites forward
  `/api/*` to Cloud Run server-side, so the browser only ever talks to the
  Vercel origin → **no CORS**, and the Cloud Run URL stays hidden.
- **WebSocket `/ws` → direct `wss://`.** Vercel rewrites don't proxy WebSocket
  upgrades, so the browser connects straight to `wss://<cloud-run-url>/ws`. This
  is cross-origin, so the backend must allow the Vercel origin (see §4).

```
                 ┌──────────────── Vercel (CDN + edge) ─────────────────┐
 Browser ──────► │  static SPA  +  rewrite: /api/* → Cloud Run (proxied) │ ──► Cloud Run
    │            └──────────────────────────────────────────────────────┘     (REST)
    └───────────────────────  wss://<cloud-run>/ws  (direct) ───────────────►  Cloud Run (WS)
```

---

## 4. Required code / config changes

These make the app environment-configurable for prod (today several values are
hardcoded to localhost). Apply before the first deploy.

### 4.1 Backend — honor Cloud Run's `$PORT`
`server/src/main/resources/application.yaml`:
```yaml
server:
  port: ${PORT:8080}     # was: 8080  — Cloud Run injects PORT
```

### 4.2 Backend — env-driven CORS + WebSocket origins
`server/.../config/WebConfig.java`:
```java
@Value("${app.allowed-origins:http://localhost:5173}")
private String[] allowedOrigins;

@Override
public void addCorsMappings(CorsRegistry registry) {
    registry.addMapping("/api/**")
            .allowedOrigins(allowedOrigins)               // was: "http://localhost:5173"
            .allowedMethods("GET", "POST", "PUT", "DELETE", "OPTIONS")
            .allowedHeaders("*")
            .maxAge(3600);
}
```
`server/.../config/WebSocketConfig.java` (use *patterns* so Vercel preview URLs
like `https://typing-shark-git-*.vercel.app` also work):
```java
@Value("${app.allowed-origins:http://localhost:5173}")
private String[] allowedOrigins;

@Override
public void registerStompEndpoints(StompEndpointRegistry registry) {
    registry.addEndpoint("/ws").setAllowedOriginPatterns(allowedOrigins);  // was setAllowedOrigins("http://localhost:5173")
}
```
Set at deploy time via env `APP_ALLOWED_ORIGINS` (Spring relaxed binding maps it
to `app.allowed-origins`; comma-separated → `String[]`), e.g.
`https://typing-shark.vercel.app,https://*.vercel.app`.

### 4.3 Backend — container image
`server/Dockerfile` (multi-stage; no local Java needed — Cloud Build runs it):
```dockerfile
# ---- build ----
FROM eclipse-temurin:21-jdk AS build
WORKDIR /app
COPY . .
RUN ./gradlew --no-daemon clean bootJar

# ---- run ----
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app/build/libs/*.jar app.jar
ENV JAVA_OPTS="-XX:MaxRAMPercentage=75"
ENTRYPOINT ["sh","-c","java $JAVA_OPTS -jar app.jar"]
```
(Alternative, no Dockerfile: `gcloud run deploy --source .` uses Google
Buildpacks and auto-detects Gradle. A Dockerfile is more explicit/reproducible.)

### 4.4 Frontend — configurable WebSocket URL
`client/src/net/ws.ts`:
```ts
brokerURL: import.meta.env.VITE_WS_URL ?? ('ws://' + window.location.host + '/ws'),
```
Dev keeps using the Vite proxy (`ws://localhost:5173/ws`); prod uses
`VITE_WS_URL=wss://<cloud-run-url>/ws`.

### 4.5 Frontend — REST base + `vercel.json`
There are two ways to point the SPA at the backend; **both are implemented**:

**Default — direct call via `VITE_API_BASE` (no known URL needed at commit).**
`client/src/net/api.ts` reads `VITE_API_BASE` (default `''` → relative). Set it
on Vercel to the Cloud Run URL; the browser then calls the backend directly and
CORS (enabled in §4.2) permits it. `client/vercel.json` just does SPA fallback:
```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

**Optional — same-origin proxy (no CORS, hides backend URL).** Once you know the
Cloud Run URL, add an `/api` rewrite *before* the SPA fallback and leave
`VITE_API_BASE` unset:
```json
"rewrites": [
  { "source": "/api/(.*)", "destination": "https://<cloud-run-url>/api/$1" },
  { "source": "/(.*)", "destination": "/index.html" }
]
```

Do **not** set `VITE_OFFLINE_DEMO` on Vercel — that flag is only for the GitHub
Pages offline build. WebSocket always connects directly via `VITE_WS_URL` (§4.4).

---

## 5. Step-by-step: Backend on Google Cloud Run

**Prerequisites:** a GCP project with billing enabled, and the [`gcloud` CLI](https://cloud.google.com/sdk/docs/install).

```bash
# 1. Auth + select project
gcloud auth login
gcloud config set project YOUR_PROJECT_ID

# 2. Enable the APIs (one-time)
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

# 3. Deploy from the server/ directory (builds the Dockerfile via Cloud Build)
cd server
gcloud run deploy typing-shark-api \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --memory 512Mi \
  --cpu 1 \
  --min-instances 1 \
  --max-instances 1 \
  --timeout 3600 \
  --set-env-vars "APP_ALLOWED_ORIGINS=https://REPLACE-WITH-VERCEL-DOMAIN"
```
- `--min-instances 1` removes JVM cold starts (needed for smooth gameplay);
  set `0` for a literal $0 bill if you accept a few-second first-hit delay.
- `--max-instances 1` because the STOMP broker is in-memory (see §7).
- `--timeout 3600` lets WebSocket connections stay open up to 60 min (the STOMP
  client auto-reconnects anyway).
- If the container OOMs on boot, bump `--memory 1Gi`.

**Verify:**
```bash
URL=$(gcloud run services describe typing-shark-api --region us-central1 --format='value(status.url)')
curl "$URL/actuator/health"      # {"status":"UP"}
curl "$URL/api/levels" | head -c 200
```
Note the `$URL` (e.g. `https://typing-shark-api-xxxxx-uc.a.run.app`) — you need
it for the frontend rewrite and `VITE_WS_URL`.

---

## 6. Step-by-step: Frontend on Vercel

**Prerequisite:** a Vercel account (sign in with GitHub).

1. **Put the Cloud Run URL in `client/vercel.json`** (§4.5) and commit.
2. **Import the repo** at vercel.com → *Add New… → Project* → select the repo.
3. **Project settings:**
   - **Root Directory:** `client`
   - **Framework Preset:** Vite (auto-detected)
   - Build command `yarn build`, Output dir `dist`, Install `yarn install --frozen-lockfile` (auto).
4. **Environment variables:** `VITE_WS_URL = wss://<cloud-run-url>/ws` and
   `VITE_API_BASE = https://<cloud-run-url>` (omit `VITE_API_BASE` if you instead
   add the same-origin `/api` proxy rewrite from §4.5).
5. **Deploy.** You get `https://<project>.vercel.app`. Every push to `main`
   redeploys prod; every PR gets a preview URL automatically.
6. **Close the loop — tell the backend the frontend's origin:**
   ```bash
   gcloud run services update typing-shark-api --region us-central1 \
     --set-env-vars "APP_ALLOWED_ORIGINS=https://<project>.vercel.app,https://*.vercel.app"
   ```
7. **(Optional) custom domain:** add it in Vercel → Domains; Vercel manages TLS.
   Add the apex/custom domain to `APP_ALLOWED_ORIGINS` too.

> **Order tip:** deploy the backend first (step 5 gives a URL for the rewrite),
> deploy the frontend, then run step 6 to allow the real Vercel origin.

---

## 7. Scaling, cost & security notes

**Scaling**
- **Frontend** scales infinitely on Vercel's CDN — non-issue.
- **Backend** currently must stay at **one instance**: the STOMP `SimpleBroker`
  keeps subscriptions in memory, so multiple Cloud Run instances wouldn't share
  pub/sub state. That's fine for the level catalog + ping today. **Before real
  multiplayer/leaderboards**, switch to an external broker (RabbitMQ/Redis) and
  raise `--max-instances` (see [Backend_Architecture.md](../backend/Backend_Architecture.md) §4).

**Cost (hobby scale)**
- Vercel Hobby: **$0** (personal/non-commercial; Pro is $20/mo for commercial).
- Cloud Run: **$0** on the free tier with `min-instances 0`; ~**$5–15/mo** with
  one always-warm instance to avoid cold starts.

**Security**
- Managed TLS on both ends; **use `wss://`** for the socket (plain `ws://` is
  blocked as mixed content on an HTTPS page).
- Keep the REST proxy so the Cloud Run URL isn't exposed and there's no CORS
  surface for REST; lock WebSocket origins with `setAllowedOriginPatterns`.
- No database → small attack surface. Main risks are CORS/origin misconfig and
  DDoS; Vercel's edge absorbs the latter for static assets. Consider Cloud Run
  request limits / Cloud Armor if the API gets abused.
- Never commit secrets; there are none today, but future keys go in Cloud Run
  **env vars / Secret Manager** and Vercel **Environment Variables**, not git.

---

## 8. CI/CD automation

- **Vercel** deploys automatically on push to `main` (prod) and on every PR
  (preview) via its GitHub integration — no workflow to write.
- **Cloud Run** can auto-deploy from GitHub Actions using
  [`google-github-actions/deploy-cloudrun`](https://github.com/google-github-actions/deploy-cloudrun)
  with **Workload Identity Federation** (keyless — no long-lived JSON key):

```yaml
# .github/workflows/deploy-cloud-run.yml
name: Deploy backend to Cloud Run
on:
  push:
    branches: [main]
    paths: ['server/**', '.github/workflows/deploy-cloud-run.yml']
permissions:
  contents: read
  id-token: write        # required for Workload Identity Federation
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: google-github-actions/auth@v2
        with:
          workload_identity_provider: ${{ secrets.GCP_WIF_PROVIDER }}
          service_account: ${{ secrets.GCP_DEPLOY_SA }}
      - uses: google-github-actions/deploy-cloudrun@v2
        with:
          service: typing-shark-api
          source: server
          region: us-central1
          flags: >-
            --allow-unauthenticated --memory 512Mi --min-instances 1
            --max-instances 1 --timeout 3600
```
One-time WIF setup (pool + provider + a deploy service account with
`roles/run.admin`, `roles/cloudbuild.builds.editor`, `roles/iam.serviceAccountUser`,
`roles/artifactregistry.writer`) is documented in the action's README; store the
provider resource name and SA email as repo secrets `GCP_WIF_PROVIDER` /
`GCP_DEPLOY_SA`.

The existing GitHub Pages workflow (`deploy-pages.yml`) can be **removed** once
Vercel is the frontend host, or kept as a free $0 offline-demo mirror.

---

## 9. Open questions

_No outstanding open questions at this time._
