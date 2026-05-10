# Backend Architecture — Typing Shark Web Edition

> Companion document to [`../../product_specs/Product_Spec.md`](../../product_specs/Product_Spec.md). This document defines the **Java Spring Boot** backend that powers accounts, matches, and leaderboards. The browser client is covered in [`../frontend/Frontend_Architecture.md`](../frontend/Frontend_Architecture.md).

---

## 1. Goals & Constraints

From the main product spec:
- **Authoritative server** for online modes — server validates word completion against the active per-player game state.
- **WebSocket-based real-time** with fallback to long-polling.
- **Regional servers** (NA, EU, APAC) for < 80 ms ping.
- **Matchmaking p95 wait < 15 s** in peak hours.
- Online modes: **1v1 Duel**, **Battle Royale (up to 16 players)**, **Daily Challenge**.
- Leaderboards (global, country, friends; daily/weekly/monthly/all-time).

These goals shape a **Spring Boot 3.x** backend on **Java 21+ with virtual threads**, a **STOMP-over-WebSocket** real-time layer with an external broker for cross-instance fan-out, and a **microservice-friendly modular monolith** that we can split later if scale demands it.

---

## 2. Recommended Stack (Summary)

| Concern | Choice | Why |
|---|---|---|
| **Language** | Java 21 LTS | Modern language features, virtual threads (Project Loom) |
| **Framework** | Spring Boot 3.3+ | Mandated. Mature, well-supported, excellent WebSocket/STOMP support |
| **Build** | Gradle (Kotlin DSL) | Faster than Maven for incremental builds, better DSL |
| **HTTP layer** | Spring MVC (servlet stack) on Tomcat with virtual threads enabled | Virtual threads (`spring.threads.virtual.enabled=true`) let one server hold tens of thousands of concurrent WebSocket connections without thread-pool tuning |
| **Real-time** | Spring WebSocket + STOMP sub-protocol | Native Spring support; pub/sub model fits multiplayer fan-out; matches frontend STOMP.js client |
| **External STOMP broker** | RabbitMQ (with STOMP plugin) **or** ActiveMQ Artemis | Required for multi-instance fan-out — Spring's in-memory simple broker only knows about local connections, so users on different servers would never see each other's messages |
| **Database (transactional)** | PostgreSQL 16 | ACID, JSONB for flexible attrs, mature, supported on every cloud |
| **Cache & ephemeral state** | Redis 7 | Session state, matchmaking queues, leaderboards (sorted sets), rate limits |
| **Search (optional v1.5)** | OpenSearch | Player search, achievements browsing |
| **Object storage** | S3-compatible (AWS S3 / GCS) | Asset CDN origin; cosmetic uploads later |
| **CDN** | CloudFront / Cloudflare | Static client + region-pinned API edge for non-realtime endpoints |
| **Auth** | OIDC via Keycloak (self-hosted) or Auth0 | Email + Google + Apple; issues short-lived JWTs |
| **Migrations** | Flyway | Versioned, code-reviewed schema changes |
| **API docs** | springdoc-openapi → OpenAPI 3 spec | Generates TS clients consumed by the frontend |
| **Observability** | Micrometer → Prometheus + Grafana; OpenTelemetry → Tempo/Jaeger; Loki for logs | Standard CNCF stack, vendor-portable |
| **Error monitoring** | Sentry (Java SDK) | Same vendor as frontend for unified incident view |
| **Testing** | JUnit 5, AssertJ, Mockito, Testcontainers (Postgres/Redis/RabbitMQ), Spring REST Docs | Real dependencies in tests, no mocks for infra |
| **CI/CD** | Bitbucket Pipelines or GitHub Actions → ArgoCD/Helm to Kubernetes | GitOps deploys |
| **Container** | Distroless Java base image | Small attack surface |
| **Orchestration** | Kubernetes (EKS/GKE) | Regional clusters per zone (NA/EU/APAC) |

### Why STOMP over raw WebSocket?

Raw WebSocket is slightly lighter (~10–20% smaller payloads), but for our use case STOMP wins because:
- Spring Boot has first-class STOMP support with annotation-driven `@MessageMapping` controllers.
- Pub/sub destinations (`/topic/...`, `/queue/...`) map naturally to Duel matches and BR rooms.
- Scaling raw WebSockets across servers requires building our own Redis pub/sub plumbing; STOMP's broker relay handles fan-out across instances out of the box.
- We can plug in an external broker (RabbitMQ/Artemis) the moment we outgrow a single instance.

### Why virtual threads?

Before virtual threads, each WebSocket connection consumed a platform thread from Tomcat's pool (default 200), so a single server filled up at ~200 concurrent connections — forcing either bigger pools (~1 MB stack each) or full async rewrites. Virtual threads cost a few KB each, so a single Spring Boot 3.2+ instance can hold **tens of thousands of concurrent WebSocket connections** with no thread-pool tuning. This perfectly fits Battle Royale's 16-player lobbies fanning out to many concurrent rooms.

---

## 3. High-Level Architecture

```
                              ┌─────────────────────┐
                              │    CDN (static)     │
                              │  client SPA bundle  │
                              └──────────┬──────────┘
                                         │
                              ┌──────────▼──────────┐
                              │   API Gateway /     │
                              │   Load Balancer     │
                              │ (sticky for WS)     │
                              └──────────┬──────────┘
                                         │
        ┌────────────────────────────────┼────────────────────────────────┐
        │                                │                                │
┌───────▼────────┐             ┌─────────▼─────────┐            ┌─────────▼────────┐
│  identity-svc  │             │   game-api-svc    │            │  match-svc       │
│  (REST)        │             │   (REST)          │            │  (WebSocket+STOMP│
│                │             │  profile, shop,   │            │   match runtime) │
│  Keycloak/     │             │  leaderboards,    │            │                  │
│  OIDC + JWT    │             │  achievements     │            │                  │
└───────┬────────┘             └────────┬──────────┘            └────────┬─────────┘
        │                               │                                │
        │                               │                                │
        │    ┌──────────────────────────┼────────────────────────────────┤
        │    │                          │                                │
        │    │                ┌─────────▼─────────┐               ┌──────▼──────┐
        │    │                │   PostgreSQL 16   │               │  RabbitMQ   │
        │    │                │  (primary + RR)   │               │  (STOMP     │
        │    │                └─────────┬─────────┘               │   broker)   │
        │    │                          │                         └──────┬──────┘
        │    │                ┌─────────▼─────────┐                      │
        │    └───────────────►│      Redis        │◄─────────────────────┘
        │                     │ (sessions, MMR    │
        │                     │  queues, ZSET LB) │
        │                     └───────────────────┘
        │
   ┌────▼─────────┐
   │  Identity    │
   │  Provider    │
   │  (Keycloak)  │
   └──────────────┘
```

### 3.1 Service Boundaries (Modular Monolith → Microservices)

**Phase 1 (MVP):** A single deployable Spring Boot application split into **modules** (Gradle subprojects). This avoids premature distributed-systems pain.

| Module | Responsibility |
|---|---|
| `identity` | OIDC integration, JWT validation filter, user provisioning |
| `profile` | Player profile, stats, settings, friends |
| `catalog` | Levels, word lists, cosmetics, achievements (mostly read-only, heavily cached) |
| `leaderboard` | Score submission, ranking queries (Redis sorted sets + Postgres durable copy) |
| `matchmaking` | ELO, queue management, room assembly |
| `match` | WebSocket/STOMP match runtime, authoritative gameplay |

**Phase 2 (post-launch scale):** Extract `match` and `matchmaking` into their own deployable services (they have very different scaling profiles from REST endpoints). Other modules stay together.

---

## 4. Real-Time Match Architecture

### 4.1 Connection Lifecycle

```
1. Client obtains short-lived JWT from identity-svc (REST).
2. Client opens WebSocket to wss://api.../ws/match with JWT in STOMP CONNECT headers.
3. Spring HandshakeInterceptor validates JWT during the HTTP upgrade
   → unauthenticated clients are rejected BEFORE the connection opens
   (avoids resource leaks from clients that hold idle WS connections).
4. Server creates a WebSocketSession; principal = userId.
5. Client SUBSCRIBE /user/queue/match-events (private channel)
   and /topic/match/{matchId}/state (after match starts).
6. Heartbeats every 10s; idle timeout 60s.
```

### 4.2 Match Runtime (per match)

A `Match` is an in-memory state machine living on whichever pod accepted the first player's `JOIN_MATCH` message. Other players who land on a different pod still receive updates because broadcasts go through the **external STOMP broker**.

```
┌────────────────────────────────────────────────┐
│           Match Aggregate (in JVM)             │
│                                                │
│  state: WAITING / COUNTDOWN / RUNNING / ENDED  │
│  players: List<PlayerState>                    │
│  level: LevelScript (deterministic)            │
│  rngSeed: long                                 │
│                                                │
│  Inbound events  ─►  MatchEngine.apply(...)    │
│  Outbound events ─►  SimpMessagingTemplate     │
└────────────────────────────────────────────────┘
                       │
                       ▼
            broker: /topic/match/{id}/*
```

- **Tick rate:** event-driven (no fixed tick) for typing events; a 5 Hz "snapshot" message keeps clients in sync for things like creature positions.
- **Determinism:** the `LevelScript` + `rngSeed` means every player sees the same creature spawns; this is critical for fair Daily Challenges.
- **Persistence:** match outcomes (final scores, key timing log) are persisted to Postgres at match end; in-flight state is *not* persisted — a crashed pod aborts in-flight matches with a "server hiccup, refunding entry" message.

### 4.3 Message Schema (STOMP destinations)

| Direction | Destination | Payload | Notes |
|---|---|---|---|
| C → S | `/app/match/{id}/join` | `JoinRequest{token}` | Initial join |
| C → S | `/app/match/{id}/word` | `WordTyped{wordId, ts, text}` | Per-word event |
| C → S | `/app/match/{id}/powerup` | `PowerUpUse{type}` | Use power-up |
| S → C | `/topic/match/{id}/state` | `MatchSnapshot{players[], creatures[], tick}` | 5 Hz |
| S → C | `/topic/match/{id}/event` | `MatchEvent{type, payload}` | Discrete events |
| S → C | `/user/queue/match-events` | `PrivateMatchEvent` | Private to one player |

### 4.4 Server-Side Validation

Server-side validation of every `WordTyped` event:
1. **Membership check** — is the word currently active on screen for that player?
2. **Sequence check** — letters arrive in expected order (sub-event level for pufferfish/octopus).
3. **State update** — only after validation does the server mutate authoritative match state and broadcast.

Invalid events are dropped silently (no client-visible error) and logged for diagnostics.

---

## 5. Matchmaking

- **ELO** per mode (Duel ELO, BR placement-based score).
- **Queues** stored in Redis sorted sets (`zadd queue:duel:na <elo> <userId>`).
- **Matcher worker** runs every 500 ms per region, widening ELO band over time:
  - 0–5 s wait: ±50 ELO
  - 5–15 s: ±150
  - 15 s+: ±400 (then bot-fill for BR if shortfall ≤ 4 players)
- **Room assembly**: matcher picks a `match-svc` pod via consistent hashing (smaller variance in load) and tells clients which pod to connect to. Sticky session via `match-svc-pod-id` cookie keeps reconnects on the same pod when possible.

---

## 6. Leaderboards

Hybrid model:
- **Redis Sorted Sets** for fast read + top-N queries (`ZREVRANGE` is O(log N + M)).
  - Keys: `lb:{mode}:{period}:{regionOrGlobal}` (e.g., `lb:duel-elo:weekly:global`).
  - TTL on period-bucketed keys (weekly/monthly) → auto-rotation.
- **PostgreSQL** durable copy for historical analytics and recovery.
- Score submissions go: `match-svc` → Redis (sync) → Kafka topic `score.submitted.v1` → consumer writes to Postgres.

---

## 7. Data Model (Postgres — selected tables)

```sql
-- Players
CREATE TABLE players (
  id UUID PRIMARY KEY,
  oidc_subject TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  country_code CHAR(2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  xp BIGINT NOT NULL DEFAULT 0,
  account_level INT NOT NULL DEFAULT 1
);

-- Match results (one row per player per match)
CREATE TABLE match_results (
  id UUID PRIMARY KEY,
  match_id UUID NOT NULL,
  player_id UUID NOT NULL REFERENCES players(id),
  mode TEXT NOT NULL,                 -- 'adventure', 'duel', 'br', 'daily'
  level_id TEXT,                      -- nullable for non-adventure
  score INT NOT NULL,
  wpm NUMERIC(5,2) NOT NULL,
  accuracy NUMERIC(5,4) NOT NULL,
  stars SMALLINT,                     -- 0..3 for adventure
  placement INT,                      -- for BR
  finished_at TIMESTAMPTZ NOT NULL,
  client_version TEXT
);
CREATE INDEX ON match_results (player_id, finished_at DESC);
CREATE INDEX ON match_results (mode, finished_at DESC);

-- Friend graph (undirected; insert symmetric pair)
CREATE TABLE friendships (
  player_id UUID NOT NULL REFERENCES players(id),
  friend_id UUID NOT NULL REFERENCES players(id),
  status TEXT NOT NULL,               -- 'pending', 'accepted'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, friend_id)
);

-- Owned cosmetics
CREATE TABLE inventory (
  player_id UUID NOT NULL REFERENCES players(id),
  item_id TEXT NOT NULL,
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source TEXT NOT NULL,               -- 'level-reward', 'achievement'
  PRIMARY KEY (player_id, item_id)
);
```

Migrations are managed by **Flyway**; every change goes through a code review.

---

## 8. Security

- **TLS everywhere** (TLS 1.3 only). Internal mesh uses mTLS via the service mesh (Istio/Linkerd).
- **Auth at the upgrade**, not after — handshake interceptor validates JWT before the WebSocket opens, preventing unauthenticated clients from holding open connections and consuming resources.
- **CORS:** explicit allow-list of our own origins. **Never** use `setAllowedOrigins("*")` — that allows any website to open a WebSocket using users' cookies for authenticated requests.
- **Rate limits:** Redis-backed token bucket per IP and per user (e.g., 30 REST req/sec, 50 STOMP msg/sec).
- **Input validation:** Spring Validation on every DTO; all numeric fields bounded.
- **Audit log:** every admin/moderation action goes to an append-only Kafka topic + S3 archive.
- **Secrets:** Vault or cloud-native secret manager; never in `application.yml`.

---

## 9. Observability

- **Metrics (Micrometer → Prometheus):**
  - Per-pod: open WebSocket connections, msgs/sec in/out, GC, CPU, virtual-thread count.
  - Per-match: average tick latency, p99 word-validation latency.
  - Business: matches/sec by mode, matchmaking wait p95, daily active players.
- **Tracing (OpenTelemetry):** trace context propagated through STOMP headers so we can trace a single typed-word event from browser → match-svc → Postgres write.
- **Logs (structured JSON → Loki):** correlation ID per request; per-match log channel.
- **SLOs:**
  - REST API availability: 99.9% monthly.
  - Match service availability: 99.5% (lower because in-flight matches are best-effort).
  - Matchmaking p95 < 15 s (mirrors product spec).

---

## 10. Deployment & Scaling

- **Regional clusters:** NA (us-east-1), EU (eu-west-1), APAC (ap-southeast-2).
  - Each cluster runs a full stack (api + match + Redis + RabbitMQ).
  - Postgres is **regional primary + cross-region read replica** for global leaderboards (writes go to home region; cross-region replay via Debezium).
- **Pod scaling:**
  - REST services: HPA on CPU & request-rate.
  - Match service: HPA on **open WebSocket count** (custom metric) — typically 5,000 connections/pod headroom thanks to virtual threads.
- **Rolling deploys:** match-svc pods drain by stopping new joins, waiting for in-flight matches (max 10 min) to end, then terminating.
- **Disaster recovery:** RPO 5 min (Postgres WAL ship), RTO 30 min for a region failover.

---

## 11. CI / CD

- **Gradle build** → unit tests → Testcontainers integration tests → static analysis (Spotless, SpotBugs, OWASP dep-check).
- **Docker image** built with Cloud Native Buildpacks → pushed to private registry.
- **Helm chart** per service; **ArgoCD** syncs to clusters from a `gitops` repo.
- **Schema migrations** run as a Kubernetes Job before the new app version takes traffic.
- **Canary deploys:** 5% → 25% → 100% based on error-rate and p99 latency SLO checks.

---

## 12. Cost Considerations

- Tomcat with virtual threads + STOMP broker relay means a **single match-svc pod** (4 vCPU / 8 GiB) can comfortably handle thousands of concurrent connections. Conservative starting capacity: 3 pods/region.
- Redis cluster: 3 nodes × 4 GiB / region (sufficient for ~5M players' active session/leaderboard state).
- Postgres: 1 primary + 2 replicas / region; ~200 GB / region year 1.
- CDN egress dominates frontend cost; backend REST traffic is small (sub-MB JSON responses).

---

## 13. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| In-memory simple broker silently drops cross-instance messages | **Use external broker (RabbitMQ STOMP plugin or Artemis) from day 1** — even at MVP scale we have ≥ 2 pods for HA |
| `setAllowedOrigins("*")` accidentally shipped | Lint check + integration test that fails on wildcard origins |
| Session leak in `afterConnectionClosed` exception path | Wrap cleanup in try/catch and also handle `handleTransportError` (fires on network errors before close) |
| Stale `HttpSession` data read during WS message handling after HTTP session expiry | Never read from `HttpSession` post-handshake; copy needed attributes into `WebSocketSession` attributes at connect time |
| Hot-pod problem (one match-svc pod gets all popular matches) | Consistent-hash matchmaking + custom HPA metric on connection count |
| RabbitMQ becomes a SPOF | Run RabbitMQ as a 3-node cluster with quorum queues per region |

---

## 14. Open Questions

_No outstanding open questions at this time._
