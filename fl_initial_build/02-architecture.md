# 02 — MVP Architecture

```
┌────────────────────────┐         REST           ┌──────────────────────────┐
│  Browser (Vite dev)    │  GET /api/levels/{id} │  Spring Boot 3 (Java 21) │
│  React shell           │ ─────────────────────► │  - REST controllers      │
│  + Phaser 3 game       │                        │  - STOMP /ws endpoint    │
│  + STOMP.js client     │  STOMP /ws /app/echo  │  - In-memory level repo  │
│                        │ ◄────────────────────► │  - Simple in-mem broker  │
└────────────────────────┘                        └──────────────────────────┘
       :5173 (Vite)                                        :8080 (Tomcat)
       proxies /api and /ws to :8080
```

## Frontend Module Layout (`client/`)
```
client/
├── package.json
├── tsconfig.json
├── vite.config.ts
├── index.html
└── src/
    ├── main.tsx              # React entry
    ├── App.tsx               # Routes/menu
    ├── ui/
    │   ├── Menu.tsx
    │   ├── HUD.tsx
    │   └── GameOver.tsx
    ├── game/
    │   ├── PhaserGame.tsx    # React wrapper, mounts once
    │   ├── scenes/
    │   │   ├── BootScene.ts
    │   │   ├── PreloadScene.ts
    │   │   └── GameScene.ts
    │   ├── entities/
    │   │   └── Creature.ts
    │   └── eventBus.ts       # typed React<->Phaser bus
    ├── net/
    │   ├── api.ts            # fetch wrapper
    │   └── ws.ts             # STOMP client
    ├── state/
    │   └── matchStore.ts     # Zustand
    └── types/
        └── dto.ts            # Mirrors backend DTOs
```

## Backend Module Layout (`server/`)
```
server/
├── build.gradle.kts
├── settings.gradle.kts
├── gradle/wrapper/...
├── gradlew, gradlew.bat
└── src/
    ├── main/
    │   ├── java/com/typingshark/
    │   │   ├── TypingSharkApplication.java
    │   │   ├── config/
    │   │   │   ├── WebConfig.java          # CORS for :5173
    │   │   │   └── WebSocketConfig.java    # STOMP setup
    │   │   ├── catalog/
    │   │   │   ├── LevelController.java    # GET /api/levels/{id}
    │   │   │   ├── LevelService.java
    │   │   │   ├── LevelRepository.java    # in-memory
    │   │   │   └── dto/Level.java
    │   │   └── match/
    │   │       └── EchoController.java     # /app/echo -> /topic/echo
    │   └── resources/
    │       └── application.yaml            # virtual threads on
    └── test/
        └── java/com/typingshark/
            ├── catalog/LevelControllerTest.java
            └── match/EchoControllerTest.java
```

## End-to-End Flow (single-player Level 1)
1. User clicks "Play Level 1" in React menu.
2. React calls `GET /api/levels/level-1` → returns `{ id, durationSeconds, words[], spawnRate }`.
3. React mounts `<PhaserGame levelData={...} />`.
4. Phaser `GameScene`:
   - Spawns falling rectangles labelled with words at `spawnRate`.
   - Captures `keydown`, builds buffer, "locks" first creature whose word starts with buffer.
   - On full match → kills creature, +score, +WPM stats.
   - If creature reaches bottom → -1 life. At 0 lives → emit `match:ended` event.
5. React HUD subscribes to event bus for live `score/wpm/lives` updates.
6. On end → React shows `<GameOver>` with replay/menu buttons.

## STOMP Echo (proves real-time wiring)
- Client connects to `ws://localhost:8080/ws`, subscribes `/topic/echo`.
- `EchoController.echo(payload)` annotated `@MessageMapping("/echo") @SendTo("/topic/echo")` returns `payload` with server timestamp.
- Menu has a "Ping server" button that sends `{text:"hi"}` and shows the echo. This is the canary for STOMP.
