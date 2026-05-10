# 03 — Implementation Plan

## Order of Work
1. **Backend first** (lets us verify with curl before frontend exists)
2. **Frontend** (depends on backend contracts)
3. **README** at repo root
4. **Tests/lint** for both
5. **Smoke test** end-to-end

## Backend tasks (single agent invocation)
Create under `server/`:

### Build & runtime
- `settings.gradle.kts` — root project name `typing-shark-server`
- `build.gradle.kts` — Spring Boot 3.3.x, Java 21, plugins: `org.springframework.boot`, `io.spring.dependency-management`. Dependencies: `spring-boot-starter-web`, `spring-boot-starter-websocket`, `spring-boot-starter-validation`, `spring-boot-starter-test`. Test: JUnit5.
- `gradle/wrapper/gradle-wrapper.properties` and `gradlew` (use Gradle 8.10+)
- `src/main/resources/application.yaml`:
  ```yaml
  server:
    port: 8080
  spring:
    threads:
      virtual:
        enabled: true
    application:
      name: typing-shark-server
  logging:
    level:
      com.typingshark: INFO
  ```

### Code
- `TypingSharkApplication.java` — `@SpringBootApplication` main.
- `config/WebConfig.java` — `WebMvcConfigurer` adding CORS for `http://localhost:5173` on `/api/**`.
- `config/WebSocketConfig.java` — `@EnableWebSocketMessageBroker`; register STOMP endpoint `/ws` (no SockJS for MVP); enable simple broker `/topic`; app destination prefix `/app`; allow origin `http://localhost:5173`.
- `catalog/dto/Level.java` — record `Level(String id, String name, int durationSeconds, double spawnRate, List<String> words)`.
- `catalog/LevelRepository.java` — in-memory `Map<String,Level>` seeded with `"level-1"` (40 common words, 60s, 0.8 spawns/sec).
- `catalog/LevelService.java` — `Optional<Level> findById(String)`.
- `catalog/LevelController.java` — `@RestController @RequestMapping("/api/levels")`; `GET /{id}` returns 200/404.
- `match/EchoController.java` — `@Controller`; `@MessageMapping("/echo") @SendTo("/topic/echo")` accepts `EchoMessage(text)` and returns `EchoResponse(text, serverTimestamp)`.

### Tests
- `LevelControllerTest.java` — `@WebMvcTest(LevelController.class)`; tests 200 for level-1 with non-empty words, 404 for unknown.
- `EchoControllerTest.java` — `@SpringBootTest` with random port + STOMP test client connects, sends, receives within 2s.

## Frontend tasks (single agent invocation)
Create under `client/`:

### Build & runtime
- `package.json` — name `typing-shark-client`, scripts: `dev`, `build`, `preview`, `test`, `lint`. Deps: `react`, `react-dom`, `phaser`, `zustand`, `@stomp/stompjs`. Dev deps: `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, `@types/react`, `@types/react-dom`, `jsdom`, `@testing-library/react`, `eslint`, `@typescript-eslint/parser`, `@typescript-eslint/eslint-plugin`.
- `tsconfig.json` — strict TS, target ES2022, jsx react-jsx.
- `vite.config.ts` — react plugin; dev proxy `/api` → `http://localhost:8080`, `/ws` → `ws://localhost:8080` (with `ws: true`); test config for vitest with jsdom.
- `index.html` — root div + script tag to `/src/main.tsx`.
- `.eslintrc.cjs` — react + ts presets.

### Code
- `src/main.tsx` — bootstrap React 18 root.
- `src/App.tsx` — simple state machine: `menu` ↔ `playing` ↔ `gameover`. Renders `<Menu>`, `<PhaserGame>` + `<HUD>`, or `<GameOver>`.
- `src/ui/Menu.tsx` — title, "Play Adventure Level 1" button, "Ping server" button (uses ws helper, shows result), credits line.
- `src/ui/HUD.tsx` — overlays score/wpm/lives reading from `useMatchStore`.
- `src/ui/GameOver.tsx` — shows result + retry/menu.
- `src/state/matchStore.ts` — Zustand store: `score, wpm, accuracy, lives, status`.
- `src/game/eventBus.ts` — tiny typed pub/sub for game ↔ UI.
- `src/game/PhaserGame.tsx` — `useEffect` mounts a `Phaser.Game` once, passes level data via scene `init`, returns destroy on unmount; subscribes to scene events and pushes them into Zustand via eventBus.
- `src/game/scenes/BootScene.ts` — minimal, transitions to Preload.
- `src/game/scenes/PreloadScene.ts` — no external assets needed for MVP; transitions to Game.
- `src/game/scenes/GameScene.ts` — core gameplay:
  - Spawn timer based on `spawnRate`.
  - Each creature is a Rectangle + Text (no atlas).
  - Word matching with active "locked" creature + character-by-character buffer.
  - Lives = 3; remove creature & life when it reaches `worldHeight`.
  - Tracks WPM (chars typed / 5 / minutes elapsed) and accuracy.
  - Emits `match:scoreChanged`, `match:livesChanged`, `match:ended`.
- `src/game/entities/Creature.ts` — small class wrapping rect + text + word state.
- `src/net/api.ts` — `getLevel(id)`.
- `src/net/ws.ts` — `connect()`, `pingEcho(text): Promise<EchoResponse>`.
- `src/types/dto.ts` — `Level`, `EchoMessage`, `EchoResponse`.

### Tests
- `src/state/matchStore.test.ts` — Vitest: initial state, mutators.
- `src/game/eventBus.test.ts` — pub/sub round-trip.
- `src/net/api.test.ts` — fetch mocked, returns parsed Level.

## README.md (root)
- Project blurb (one paragraph), links AGENTS.md and product specs
- Repository layout tree
- **Prerequisites**: Node 20+ (pinned via `client/.nvmrc`), Yarn Classic 1.22+ (pinned via `packageManager` in `client/package.json`), Java 21+
- **Run backend** (`cd server && ./gradlew bootRun`)
- **Run frontend** (`cd client && yarn install && yarn dev`)
- Open `http://localhost:5173`
- **Test**: `./gradlew test` and `yarn test`
- **Build**: `./gradlew build` and `yarn build`
- Notes on what is/isn't implemented vs the full spec, with link to roadmap
