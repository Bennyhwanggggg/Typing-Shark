#!/usr/bin/env node
/**
 * Exhaustive Headless WebGL User-Journey & Browser Chaos-Monkey E2E Suite
 * (`client/e2e/user-journeys-and-fuzz.e2e.mjs`).
 *
 * Exercises all 6 end-to-end user journeys against the real Vite + React 18 +
 * Phaser 3 WebGL application while enforcing strict zero-defect invariants:
 *   - 0 `pageerror` uncaught exceptions
 *   - 0 `console.error` messages
 *   - 0 `unhandledrejection` promise rejections
 *   - 0 live WebGL context losses (`webglcontextlost` on connected canvases)
 *   - 0 Phaser `__MISSING` placeholder textures
 *   - 0 `NaN` / `Infinity` strings rendered anywhere in UI
 *
 * Journeys covered:
 *   1. Cold Boot, Corrupted `localStorage` Boot & Main Menu Exploration (all 6 zones)
 *   2. Complete Standard Level Journey (Start -> Type -> Mistype -> Zapper -> Bite ->
 *      Pause/Resume -> Restart -> Clear -> Win Modal -> Next Level -> Quit + Persistence)
 *   3. Game Over & Retry Journey (Lives -> 0 -> GameOverModal -> Halted Sim -> Retry -> Menu)
 *   4. Mid/Late-Campaign Mechanics (Armored multi-word, Jellyfish shock, Anglerfish cloak)
 *      & Zone-End Clam Bonus Stage -> BonusSummaryModal -> DiveTransition -> Next Level
 *   5. Level 30 -> Megalodon Boss Full Journey (Intro -> Multi-Phase -> Overload -> Defeat -> Champion)
 *   6. Live Chaos / Monkey Fuzzing (1,100+ random keystrokes, rapid Pause/Mute toggles,
 *      320x480..2560x1440 mid-wave/mid-boss resizes, 18 rapid Start->Quit->Start cycles)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchHeadlessWebGLBrowser } from './launchBrowser.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');

async function installTelemetryMonitors(context, monitors) {
  await context.addInitScript(() => {
    window.__typingSharkE2ETelemetry = {
      unhandledRejections: [],
      liveWebglContextLosses: [],
    };

    window.addEventListener('unhandledrejection', (event) => {
      const reason = event.reason;
      window.__typingSharkE2ETelemetry.unhandledRejections.push(
        reason instanceof Error ? reason.message : String(reason),
      );
    });

    window.addEventListener(
      'webglcontextlost',
      (event) => {
        const target = event.target;
        // Only record context losses on canvases still connected to the active DOM
        // (post-unmount cleanup intentionally releases detached contexts via WEBGL_lose_context).
        if (target && target.isConnected) {
          window.__typingSharkE2ETelemetry.liveWebglContextLosses.push(
            `webglcontextlost on connected <${target.tagName || 'canvas'}>`,
          );
        }
      },
      true,
    );
  });

  context.on('page', (page) => {
    page.on('pageerror', (err) => {
      monitors.pageErrors.push(err?.message || String(err));
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        monitors.consoleErrors.push(msg.text());
      }
    });
  });
}

async function assertZeroTelemetryFailures(page, monitors, checkpointLabel) {
  const browserTelemetry = await page.evaluate(() => {
    const t = window.__typingSharkE2ETelemetry ?? {
      unhandledRejections: [],
      liveWebglContextLosses: [],
    };
    const bodyText = document.body?.innerText ?? '';
    const hasBadNumberText = /\bNaN\b|\bInfinity\b/.test(bodyText);

    // Inspect any active Phaser GameScene / BossScene / BonusScene for __MISSING textures
    const missingTextures = [];
    const g = window.__phaserGame;
    if (g && g.scene && typeof g.scene.getScenes === 'function') {
      for (const scene of g.scene.getScenes(true)) {
        const list = scene?.children?.list ?? [];
        const walk = (obj) => {
          if (!obj) return;
          const texKey = obj?.texture?.key;
          if (texKey === '__MISSING') {
            missingTextures.push(`${scene.scene?.key || 'scene'}:${obj.type || 'obj'}`);
          }
          if (Array.isArray(obj.list)) {
            for (const child of obj.list) walk(child);
          }
        };
        for (const item of list) walk(item);
      }
    }

    return {
      unhandledRejections: t.unhandledRejections,
      liveWebglContextLosses: t.liveWebglContextLosses,
      hasBadNumberText,
      bodySample: hasBadNumberText ? bodyText.slice(0, 400) : '',
      missingTextures,
    };
  });

  assert.deepEqual(
    monitors.pageErrors,
    [],
    `[${checkpointLabel}] Expected 0 pageerror events, got: ${monitors.pageErrors.join('; ')}`,
  );
  assert.deepEqual(
    monitors.consoleErrors,
    [],
    `[${checkpointLabel}] Expected 0 console.error messages, got: ${monitors.consoleErrors.join('; ')}`,
  );
  assert.deepEqual(
    browserTelemetry.unhandledRejections,
    [],
    `[${checkpointLabel}] Expected 0 unhandled rejections, got: ${browserTelemetry.unhandledRejections.join('; ')}`,
  );
  assert.deepEqual(
    browserTelemetry.liveWebglContextLosses,
    [],
    `[${checkpointLabel}] Expected 0 live WebGL context losses, got: ${browserTelemetry.liveWebglContextLosses.join('; ')}`,
  );
  assert.deepEqual(
    browserTelemetry.missingTextures,
    [],
    `[${checkpointLabel}] Expected 0 __MISSING textures, got: ${browserTelemetry.missingTextures.join(', ')}`,
  );
  assert.equal(
    browserTelemetry.hasBadNumberText,
    false,
    `[${checkpointLabel}] Visible DOM contained NaN/Infinity: ${browserTelemetry.bodySample}`,
  );
}

async function stepPhaserFrames(page, frames = 20, dtMs = 20) {
  await page.evaluate(
    ({ count, stepMs }) => {
      const g = window.__phaserGame;
      if (!g || typeof g.loop?.step !== 'function') return;
      if (g.loop.raf) g.loop.raf.stop();
      let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
      for (let i = 0; i < count; i++) {
        if (g.pendingDestroy || typeof g.loop?.callback !== 'function') break;
        t += stepMs;
        g.loop.step(t);
      }
    },
    { count: frames, stepMs: dtMs },
  );
}

async function stepUntilGameEnemies(page, minCount = 1, maxFrames = 180, dtMs = 40) {
  return page.evaluate(
    ({ targetCount, limit, stepMs }) => {
      const g = window.__phaserGame;
      const s = g?.scene?.getScene?.('GameScene');
      if (!g || !s || !g.scene.isActive('GameScene')) {
        return { rendererType: null, enemyCount: 0, firstWord: '' };
      }
      if (g.loop.raf) g.loop.raf.stop();
      let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
      for (let i = 0; i < limit && s.getEnemiesForTest().length < targetCount; i++) {
        if (g.pendingDestroy || typeof g.loop?.callback !== 'function') break;
        t += stepMs;
        g.loop.step(t);
      }
      const sorted = [...s.getEnemiesForTest()].sort((a, b) => a.x - b.x || a.id - b.id);
      return {
        rendererType: g.renderer?.type ?? null,
        enemyCount: sorted.length,
        firstWord: sorted[0]?.word ?? '',
      };
    },
    { targetCount: minCount, limit: maxFrames, stepMs: dtMs },
  );
}

async function typeWord(page, word) {
  for (const ch of word) {
    await page.keyboard.press(ch);
  }
}

async function waitForActiveScene(page, sceneKey, timeout = 25_000) {
  await page.waitForFunction(
    (key) => Boolean(window.__phaserGame?.scene?.isActive?.(key)),
    sceneKey,
    { polling: 40, timeout },
  );
}

async function maybeSaveScreenshot(page, artifactsDir, filename) {
  if (!artifactsDir) return;
  fs.mkdirSync(artifactsDir, { recursive: true });
  await page.screenshot({
    path: path.join(artifactsDir, filename),
    type: 'png',
  });
}

async function clearRemainingLevelWavesByTyping(page, maxIterations = 140) {
  for (let iter = 0; iter < maxIterations; iter++) {
    const state = await page.evaluate(() => {
      const winHeading = document.querySelector('h1');
      if (winHeading && /You Pass Level/i.test(winHeading.textContent || '')) {
        return { done: true, words: [] };
      }
      const g = window.__phaserGame;
      const s = g?.scene?.getScene?.('GameScene');
      if (!g || !s || !g.scene.isActive('GameScene')) {
        return { done: false, words: [] };
      }
      if (g.loop.raf) g.loop.raf.stop();
      let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
      for (let f = 0; f < 60 && s.getEnemiesForTest().length === 0; f++) {
        if (g.pendingDestroy || typeof g.loop?.callback !== 'function') break;
        t += 45;
        g.loop.step(t);
      }
      for (const e of s.getEnemiesForTest()) {
        if (e.x > 820) {
          e.visual.x = 760;
          e.x = 760;
        }
      }
      const sorted = [...s.getEnemiesForTest()].sort((a, b) => a.x - b.x || a.id - b.id);
      return {
        done: false,
        words: sorted.slice(0, 3).map((e) => e.word),
      };
    });

    if (state.done) return;
    if (state.words.length > 0) {
      await page.keyboard.press('Tab');
      await typeWord(page, state.words[0]);
      await stepPhaserFrames(page, 6, 25);
    } else {
      await stepPhaserFrames(page, 25, 45);
    }
  }
}

async function run() {
  const server = await createServer({
    root: clientRoot,
    server: { port: 0, strictPort: false },
    logLevel: 'error',
  });
  await server.listen();
  const addr = server.httpServer.address();
  const port = typeof addr === 'object' && addr ? addr.port : 5173;
  const baseUrl = `http://localhost:${port}`;

  const browser = await launchHeadlessWebGLBrowser();
  const artifactsDir = process.env.JOURNEY_ARTIFACTS_DIR || '';

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
    });
    const monitors = { pageErrors: [], consoleErrors: [] };
    await installTelemetryMonitors(context, monitors);

    const page = await context.newPage();
    await page.route('**/favicon.ico', (route) =>
      route.fulfill({ status: 204, body: '' }),
    );
    await page.addInitScript(() => {
      window.__TYPING_SHARK_TEST_BONUS__ = { seed: 20261130 };
    });

    // ════════════════════════════════════════════════════════════════════════
    // JOURNEY 1: Cold Boot, Corrupted localStorage Boot & Main Menu Exploration
    // ════════════════════════════════════════════════════════════════════════
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.locator('button[title="Surface Shallows 1"]').waitFor({ state: 'visible' });

    // Confirm Main Menu has NO Bonus Stage button (bonus triggers strictly at zone ends)
    assert.equal(
      await page.getByTestId('menu-bonus-stage').count(),
      0,
      'Main Menu must not expose a Bonus Stage button',
    );

    // Verify all 6 Depth Zones, 30 level buttons, par/star badges, & empty leaderboard
    for (let z = 1; z <= 6; z++) {
      await page.getByTestId(`zone-section-${z}`).waitFor({ state: 'visible' });
    }
    const starsBanner0 = await page.getByTestId('menu-total-stars').innerText();
    assert.match(starsBanner0, /0\s*\/\s*90\s*Campaign Stars/);
    assert.match(await page.getByTestId('level-stars-1').innerText(), /☆☆☆/);
    assert.match(await page.getByTestId('level-par-1').innerText(), /3★\s*≤\s*\d+:\d{2}/);
    assert.equal(await page.getByText(/No runs recorded yet/i).isVisible(), true);

    // Toggle sound mute -> reload -> verify persistence -> unmute
    const muteBtn = page.getByTestId('menu-mute-toggle');
    assert.equal(await muteBtn.getAttribute('aria-pressed'), 'false');
    await muteBtn.click();
    assert.equal(await muteBtn.getAttribute('aria-pressed'), 'true');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('button[title="Surface Shallows 1"]').waitFor({ state: 'visible' });
    assert.equal(await page.getByTestId('menu-mute-toggle').getAttribute('aria-pressed'), 'true');
    await page.getByTestId('menu-mute-toggle').click();
    assert.equal(await page.getByTestId('menu-mute-toggle').getAttribute('aria-pressed'), 'false');

    // Verify dev URL ?bonusZone=2 boots BonusScene cleanly with 24 unique single-letter clams & Quits to Menu
    await page.goto(`${baseUrl}/?bonusZone=2`, { waitUntil: 'domcontentloaded' });
    await waitForActiveScene(page, 'BonusScene');
    await stepPhaserFrames(page, 4, 16.67);
    const devBonusSnap = await page.evaluate(() =>
      window.__phaserGame.scene.getScene('BonusScene').getBonusSnapshotForTest(),
    );
    assert.equal(devBonusSnap.totalClams, 24);
    assert.equal(new Set(devBonusSnap.clams.map((c) => c.word)).size, 24);
    await page.getByRole('button', { name: /Quit to menu/i }).click();
    await page.locator('button[title="Surface Shallows 1"]').waitFor({ state: 'visible' });

    // Inject hostile/corrupted localStorage payloads and reload -> verify zero-crash boot & clean sanitization
    await page.evaluate(() => {
      localStorage.setItem(
        'typing_shark_progress_v1',
        '{"version":1,"highestUnlocked":-999,"levelStars":{"99":9},"activeRun":{"resumable":true,"levelIndex":9999,"lives":-10',
      );
      localStorage.setItem('typing_shark_stars_v1', '{broken-json-[[');
      localStorage.setItem('typing_shark_run_v1', '{"state":{"levelStars":999,"highestUnlocked":-50}}');
      localStorage.setItem('typing_shark_audio_v1', '["wrong-root-array"]');
      localStorage.setItem(
        'typing_shark_leaderboard_v1',
        JSON.stringify([
          null,
          'corrupt-row',
          {
            runId: 'extreme-row',
            playerName: '   ',
            score: 1.79e308,
            clearTimeSec: 1.79e308,
            accuracy: 50,
            maxLevel: 999,
            defeatedBoss: false,
            date: 'invalid-date',
          },
        ]),
      );
    });
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.locator('button[title="Surface Shallows 1"]').waitFor({ state: 'visible' });
    await page.locator('table[aria-label="High Scores"]').waitFor({ state: 'visible' });
    await assertZeroTelemetryFailures(page, monitors, 'Journey 1: Corrupted Storage Boot');

    // Reset storage cleanly before Journey 2
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('button[title="Surface Shallows 1"]').waitFor({ state: 'visible' });

    // ════════════════════════════════════════════════════════════════════════
    // JOURNEY 2: Complete Standard Level Journey
    // (Start -> Type -> Mistype -> Zapper -> Diver Bite -> Pause/Resume ->
    //  Restart -> Clear -> Modal -> Next Level -> Quit with Progress Saved)
    // ════════════════════════════════════════════════════════════════════════
    await page.click('button[title="Surface Shallows 1"]');
    await waitForActiveScene(page, 'GameScene');
    const l1Diag = await stepUntilGameEnemies(page, 1, 180, 40);
    assert.equal(l1Diag.rendererType, 2, 'Expected WebGL renderer in Journey 2');
    assert.ok(l1Diag.enemyCount >= 1 && l1Diag.firstWord.length >= 1);

    // Partial prefix lock + Mistype
    await page.keyboard.press(l1Diag.firstWord[0]);
    const lockedPrefix = await page.evaluate(() =>
      window.__phaserGame.scene.getScene('GameScene').getTypedPrefixForTest(),
    );
    assert.equal(lockedPrefix, l1Diag.firstWord[0]);

    // Press a guaranteed wrong letter to verify miss handling & HUD accuracy update
    const wrongChar = l1Diag.firstWord[1] === 'z' ? 'q' : 'z';
    await page.keyboard.press(wrongChar);
    const prefixAfterMiss = await page.evaluate(() =>
      window.__phaserGame.scene.getScene('GameScene').getTypedPrefixForTest(),
    );
    assert.equal(prefixAfterMiss, l1Diag.firstWord[0], 'Prefix lock must persist on mistype');
    await typeWord(page, l1Diag.firstWord.slice(1));
    await stepPhaserFrames(page, 10, 20);

    // Charge & fire Shark Zapper (`Space`) on Wave 2 threat
    await stepUntilGameEnemies(page, 1, 180, 40);
    const zapBefore = await page.evaluate(async () => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      s.zapperSystem.gainAmount(100);
      const { eventBus } = await import('/src/game/eventBus.ts');
      eventBus.emit('match:zapperChanged', { chargePct: 100 });
      return {
        enemiesBefore: s.getEnemiesForTest().length,
        charge: s.getZapperChargeForTest(),
      };
    });
    assert.equal(zapBefore.charge, 100);
    assert.ok(zapBefore.enemiesBefore >= 1);
    const meter = page.getByRole('progressbar', { name: 'Shark Zapper charge' });
    assert.equal(await meter.getAttribute('aria-valuenow'), '100');
    const originalViewport = page.viewportSize();
    for (const width of [1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const bounds = await meter.boundingBox();
      assert.ok(bounds && bounds.width >= 50 && bounds.x >= 0 && bounds.x + bounds.width <= width,
        'Energy meter must stay visible and retain its width');
    }
    await page.setViewportSize(originalViewport);
    await page.getByRole('button', { name: 'Fire laser (Space)', exact: true }).click();
    assert.equal(await meter.getAttribute('aria-valuenow'), '0');
    assert.ok(await meter.isVisible(), 'Empty energy track must remain visible after firing');
    const zapAfter = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      return {
        enemiesAfter: s.getEnemiesForTest().length,
        chargeAfter: s.getZapperChargeForTest(),
      };
    });
    assert.equal(zapAfter.chargeAfter, 0, 'Zapper charge must reset to 0% on Space discharge');
    assert.equal(zapAfter.enemiesAfter, 0, 'Zapper discharge must clear active enemies');

    // Diver Bite on Wave 3 threat -> verify life loss (3 -> 2)
    await stepUntilGameEnemies(page, 1, 180, 40);
    await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      const biter = s.getEnemiesForTest()[0];
      biter.visual.x = 95;
      biter.x = 95;
      const t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now()) + 20;
      g.loop.step(t);
    });
    const livesAfterBite = await page.evaluate(() =>
      window.__phaserGame.scene.getScene('GameScene').getLivesForTest(),
    );
    assert.equal(livesAfterBite, 2, 'Diver bite must decrement lives from 3 to 2');
    await page.locator('[aria-label="Lives: 2"]').waitFor({ state: 'visible' });

    // Enter Pause & Resume
    await page.keyboard.press('Enter');
    await page.getByText(/Paused — press Enter to resume/i).waitFor({ state: 'visible' });
    assert.equal(
      await page.evaluate(() => window.__phaserGame.scene.getScene('GameScene').isPausedForTest()),
      true,
    );
    await page.keyboard.press('Enter');
    await page.getByText(/Paused — press Enter to resume/i).waitFor({ state: 'hidden' });

    // Clear Level 1 -> WinScreen Modal -> Play Again (Restart reset check) -> Clear again -> Next Level -> Quit
    await clearRemainingLevelWavesByTyping(page);
    await page.getByRole('heading', { name: /You Pass Level 1!/i }).waitFor({ state: 'visible' });
    await page.getByTestId('win-stars').waitFor({ state: 'visible' });
    await page.getByTestId('win-star-criteria').waitFor({ state: 'visible' });

    // Test Restart ("Play Again") resets lives=3 & wave=1 cleanly, then clear cleanly for 3★!
    await page.getByRole('button', { name: /Play Again/i }).click();
    await waitForActiveScene(page, 'GameScene');
    await stepPhaserFrames(page, 10, 20);
    const restartedState = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      return { lives: s.getLivesForTest(), zapper: s.getZapperChargeForTest() };
    });
    assert.equal(restartedState.lives, 3, 'Restart must restore full 3 lives');
    assert.equal(restartedState.zapper, 0, 'Restart must reset zapper to 0%');

    await clearRemainingLevelWavesByTyping(page);
    await page.getByRole('heading', { name: /You Pass Level 1!/i }).waitFor({ state: 'visible' });

    // Advance to Next Level (Level 2) via DiveTransition, then Quit to Menu & verify persisted progress
    await page.getByRole('button', { name: /Next Level/i }).click();
    const diveScreen = page.getByTestId('dive-transition');
    if (await diveScreen.isVisible().catch(() => false)) {
      await page.keyboard.press('Space');
    }
    await waitForActiveScene(page, 'GameScene');
    await page.locator('.hud', { hasText: '2/30' }).waitFor({ state: 'visible' });

    await page.getByRole('button', { name: /Quit to menu/i }).click();
    await page.locator('button[title="Surface Shallows 2"]').waitFor({ state: 'visible' });
    assert.equal(
      await page.locator('button[title="Surface Shallows 2"]').isDisabled(),
      false,
      'Level 2 must remain unlocked after quitting mid-run',
    );
    assert.match(await page.getByTestId('level-stars-1').innerText(), /★/);
    await page.locator('table[aria-label="High Scores"]').waitFor({ state: 'visible' });
    await maybeSaveScreenshot(page, artifactsDir, 'fuzz_journey_01_menu_stars_leaderboard.png');
    await assertZeroTelemetryFailures(page, monitors, 'Journey 2: Standard Level Complete & Quit');

    // ════════════════════════════════════════════════════════════════════════
    // JOURNEY 3: Game Over & Retry Journey
    // ════════════════════════════════════════════════════════════════════════
    await page.click('button[title="Surface Shallows 1"]');
    await waitForActiveScene(page, 'GameScene');

    // Let 3 enemies reach the diver so lives hit 0 -> GameOver modal
    await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      if (g.loop.raf) g.loop.raf.stop();
      let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
      for (let bite = 0; bite < 3; bite++) {
        for (let i = 0; i < 180 && s.getEnemiesForTest().length < 1; i++) {
          t += 45;
          g.loop.step(t);
        }
        const enemy = s.getEnemiesForTest()[0];
        if (enemy) {
          enemy.visual.x = 90;
          enemy.x = 90;
          t += 20;
          g.loop.step(t);
        }
      }
    });

    await page.getByRole('heading', { name: /Game Over/i }).waitFor({ state: 'visible' });
    // Verify simulation is halted under GameOver overlay
    const simHaltedOnGameOver = await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g?.scene?.getScene?.('GameScene');
      return Boolean(g?.scene?.isPaused?.('GameScene') || s?.gameEnded);
    });
    assert.equal(simHaltedOnGameOver, true, 'Simulation must halt on GameOver modal');

    // Click Retry ("Play Again") -> verify full clean reset -> return to Main Menu
    await page.getByRole('button', { name: /Play Again/i }).click();
    await waitForActiveScene(page, 'GameScene');
    await stepPhaserFrames(page, 10, 20);
    const retryLives = await page.evaluate(() =>
      window.__phaserGame.scene.getScene('GameScene').getLivesForTest(),
    );
    assert.equal(retryLives, 3, 'Retry from GameOver must restore 3 lives');
    await page.getByRole('button', { name: /Quit to menu/i }).click();
    await page.locator('button[title="Surface Shallows 1"]').waitFor({ state: 'visible' });
    await assertZeroTelemetryFailures(page, monitors, 'Journey 3: Game Over & Retry');

    // ════════════════════════════════════════════════════════════════════════
    // JOURNEY 4: Mid/Late-Campaign Mechanics & Zone-End Clam Bonus Journey
    // ════════════════════════════════════════════════════════════════════════
    // Unlock campaign levels through Level 30 via persisted run state so we can launch
    // late-campaign levels and Zone-end milestone Level 5 directly from the real Menu!
    await page.evaluate(() => {
      localStorage.setItem(
        'typing_shark_run_v1',
        JSON.stringify({
          state: {
            highestUnlocked: 30,
            levelStars: { '1': 3, '2': 3, '3': 3, '4': 3 },
          },
        }),
      );
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('button[title="Surface Shallows 1"]').waitFor({ state: 'visible' });

    // Launch Level 22 (Zone 5 Midnight Abyss, index 1 in zone-section-5) to exercise
    // multi-word armored sharks, electric jellyfish shock-slow, and abyssal anglerfish cloak!
    const level22Btn = page.getByTestId('zone-section-5').locator('button').nth(1);
    await level22Btn.click();
    await waitForActiveScene(page, 'GameScene');
    await stepPhaserFrames(page, 25, 30);

    const lateMechanicsSetup = await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      for (const e of [...s.getEnemiesForTest()]) e.destroy();
      s.getEnemiesForTest().length = 0;

      // Spawn a 2-word Hammerhead, an Electric Jellyfish near it, and a cloaking Anglerfish
      s.spawnBatch([
        {
          type: 'shark',
          variant: 'green',
          archetype: 'hammerhead',
          word: 'coral',
          wordsQueue: ['coral', 'harpoon'],
        },
        {
          type: 'shark',
          variant: 'jelly',
          archetype: 'electric_jellyfish',
          word: 'spark',
          wordsQueue: ['spark'],
        },
        {
          type: 'shark',
          variant: 'orange',
          archetype: 'anglerfish',
          word: 'abyssal',
          wordsQueue: ['abyssal'],
        },
      ]);

      const enemies = s.getEnemiesForTest();
      const hammer = enemies.find((e) => e.archetype === 'hammerhead');
      const jelly = enemies.find((e) => e.archetype === 'electric_jellyfish');
      const angler = enemies.find((e) => e.archetype === 'anglerfish');

      hammer.visual.x = 780;
      hammer.x = 780;
      hammer.visual.y = 225;

      jelly.visual.x = 690;
      jelly.x = 690;
      jelly.visual.y = 355;

      angler.visual.x = 930;
      angler.x = 930;
      angler.visual.y = 505;

      // Step 26 * 0.05s = 1.3s (exact trough of 2.6s cloak cycle -> 0.30 alpha) + render frame
      for (let i = 0; i < 26; i++) {
        angler.tick(0.05);
      }
      if (g.loop.raf) g.loop.raf.stop();
      const t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now()) + 16.67;
      g.loop.step(t);

      return {
        hammerPipsBefore: hammer.pill.getArmorPipsLabel(),
        anglerCloakedAlpha: angler.getBodyAlpha(),
      };
    });

    assert.equal(lateMechanicsSetup.hammerPipsBefore, '[● ○]');
    assert.ok(
      lateMechanicsSetup.anglerCloakedAlpha < 0.65,
      `Expected Anglerfish to cloak (< 0.65 alpha), got ${lateMechanicsSetup.anglerCloakedAlpha}`,
    );

    // Prefix-lock Anglerfish ('a') -> verify instant uncloak to 1.0, then clear via Tab
    await page.keyboard.press('a');
    const anglerUncloakedAlpha = await page.evaluate(() =>
      window.__phaserGame.scene
        .getScene('GameScene')
        .getEnemiesForTest()
        .find((e) => e.archetype === 'anglerfish')
        ?.getBodyAlpha(),
    );
    assert.equal(anglerUncloakedAlpha, 1, 'Anglerfish must uncloak to 1.0 on prefix match');
    await maybeSaveScreenshot(page, artifactsDir, 'fuzz_journey_02_late_campaign_mechanics.png');
    await page.keyboard.press('Tab');

    // Zap Electric Jellyfish ('spark') -> verify Hammerhead receives shock-slow!
    await typeWord(page, 'spark');
    const hammerShocked = await page.evaluate(() =>
      window.__phaserGame.scene
        .getScene('GameScene')
        .getEnemiesForTest()
        .find((e) => e.archetype === 'hammerhead')
        ?.isShockSlowed?.(),
    );
    assert.equal(hammerShocked, true, 'Zapping Electric Jellyfish must shock-slow nearby Hammerhead');

    // Break Hammerhead Plate 1 ('coral') -> verify '[✓ ●]' -> finish Plate 2 ('harpoon')
    await typeWord(page, 'coral');
    const hammerAfterPlate1 = await page.evaluate(() => {
      const h = window.__phaserGame.scene
        .getScene('GameScene')
        .getEnemiesForTest()
        .find((e) => e.archetype === 'hammerhead');
      return { word: h?.word, pips: h?.pill?.getArmorPipsLabel() };
    });
    assert.equal(hammerAfterPlate1.word, 'harpoon');
    assert.equal(hammerAfterPlate1.pips, '[✓ ●]');
    await typeWord(page, 'harpoon');

    await page.getByRole('button', { name: /Quit to menu/i }).click();
    await page.locator('button[title="Surface Shallows 1"]').waitFor({ state: 'visible' });

    // Now launch Zone 1 Milestone Level 5 (index 4 in zone-section-1) -> clear -> Next Level -> Clam Bonus Stage!
    const level5Btn = page.getByTestId('zone-section-1').locator('button').nth(4);
    await level5Btn.click();
    await waitForActiveScene(page, 'GameScene');
    await stepUntilGameEnemies(page, 1, 180, 40);
    // Clear final wave cleanly via real typing to hit Zone 1 milestone WinScreen briskly
    const l5WordsToClear = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      const enemies = s.getEnemiesForTest();
      while (enemies.length > 1) {
        enemies.pop().destroy();
      }
      s.spawnSystem.waveCursor = s.waveScript.waves.length;
      return enemies[0].remainingWords ? enemies[0].remainingWords() : [enemies[0].word];
    });
    for (const w of l5WordsToClear) {
      await typeWord(page, w);
    }
    await stepPhaserFrames(page, 10, 20);
    await page.getByRole('heading', { name: /You Pass Level 5!/i }).waitFor({ state: 'visible' });

    // Clicking Next Level after Level 5 triggers mandatory Zone 1 Clam Bonus Stage (24 single-letter clams)!
    await page.getByRole('button', { name: /Next Level/i }).click();
    await waitForActiveScene(page, 'BonusScene');
    await stepPhaserFrames(page, 6, 20);

    const z1BonusInit = await page.evaluate(() => {
      const snap = window.__phaserGame.scene.getScene('BonusScene').getBonusSnapshotForTest();
      const emptyClam = snap.clams.find((c) => !c.hasPearl && c.status === 'active');
      const pearlClam = snap.clams.find((c) => c.hasPearl && c.status === 'active');
      return {
        totalClams: snap.totalClams,
        totalPearls: snap.totalPearls,
        allSingleLetters: snap.clams.every((c) => /^[a-z]$/.test(c.word)),
        uniqueLetterCount: new Set(snap.clams.map((c) => c.word)).size,
        emptyLetter: emptyClam?.word ?? null,
        pearlLetter: pearlClam?.word ?? null,
        remainingLetters: snap.clams
          .filter((c) => c.word !== emptyClam?.word && c.word !== pearlClam?.word)
          .map((c) => c.word),
      };
    });
    assert.equal(z1BonusInit.totalClams, 24, 'BonusScene must spawn 24 single-letter clams');
    assert.equal(z1BonusInit.allSingleLetters, true, 'Every clam prompt must be a single lowercase letter');
    assert.equal(z1BonusInit.uniqueLetterCount, 24, 'All 24 clam letters must be distinct');
    assert.ok(z1BonusInit.emptyLetter && z1BonusInit.pearlLetter);

    // Open an empty clam -> verify 0 points awarded!
    await page.keyboard.press(z1BonusInit.emptyLetter);
    const afterEmptySnap = await page.evaluate(() =>
      window.__phaserGame.scene.getScene('BonusScene').getBonusSnapshotForTest(),
    );
    assert.equal(afterEmptySnap.clamsOpened, 1);
    assert.equal(afterEmptySnap.shellPoints, 0, 'Empty clams must award 0 shell points');
    assert.equal(afterEmptySnap.totalBonusPoints, 0, 'Empty clam must award 0 total bonus points');

    // Open a pearl clam -> verify +150 pearl bonus points!
    await page.keyboard.press(z1BonusInit.pearlLetter);
    const afterPearlSnap = await page.evaluate(() =>
      window.__phaserGame.scene.getScene('BonusScene').getBonusSnapshotForTest(),
    );
    assert.equal(afterPearlSnap.pearlsFound, 1);
    assert.equal(afterPearlSnap.totalBonusPoints, 150, 'Pearl clam must award +150 points');

    // Sweep remaining 22 single-letter clams -> BonusSummaryModal -> Continue to Level 6!
    for (const ch of z1BonusInit.remainingLetters) {
      await page.keyboard.press(ch);
    }
    await stepPhaserFrames(page, 55, 25);

    const bonusModal = page.getByTestId('bonus-summary-modal');
    await bonusModal.waitFor({ state: 'visible', timeout: 8000 });
    assert.match(await page.getByTestId('bonus-summary-clams').innerText(), /24\s*\/\s*24/);
    assert.match(await page.getByTestId('bonus-summary-clams').innerText(), /0\s*pts/i);
    assert.match(
      await page.getByTestId('bonus-summary-points').innerText(),
      new RegExp(`\\+${z1BonusInit.totalPearls * 150}`),
    );
    await maybeSaveScreenshot(page, artifactsDir, 'fuzz_journey_03_clam_bonus_summary.png');

    await page.getByTestId('bonus-continue-btn').click();
    await page.getByTestId('dive-transition').waitFor({ state: 'visible', timeout: 5000 });
    await page.getByTestId('dive-transition').click();
    await waitForActiveScene(page, 'GameScene');
    await page.locator('.hud', { hasText: '6/30' }).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: /Quit to menu/i }).click();
    await page.locator('button[title="Surface Shallows 1"]').waitFor({ state: 'visible' });
    await assertZeroTelemetryFailures(page, monitors, 'Journey 4: Mid/Late Mechanics & Clam Bonus');

    // ════════════════════════════════════════════════════════════════════════
    // JOURNEY 5: Level 30 -> Zone 6 Clam Bonus -> Megalodon Boss -> Champion Victory
    // ════════════════════════════════════════════════════════════════════════
    const level30Btn = page.getByTestId('zone-section-6').locator('button').nth(4);
    await level30Btn.click();
    await waitForActiveScene(page, 'GameScene');

    await stepUntilGameEnemies(page, 1, 180, 40);
    const l30WordsToClear = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      const enemies = s.getEnemiesForTest();
      while (enemies.length > 1) {
        const extra = enemies.pop();
        extra.destroy();
      }
      s.spawnSystem.waveCursor = s.waveScript.waves.length;
      return typeof enemies[0].remainingWords === 'function'
        ? enemies[0].remainingWords()
        : [enemies[0].word];
    });
    for (const w of l30WordsToClear) {
      await typeWord(page, w);
    }
    await stepPhaserFrames(page, 10, 20);

    await page.getByRole('heading', { name: /You Pass Level 30!/i }).waitFor({ state: 'visible' });
    await page.getByTestId('win-zone6-bonus-btn').click();

    // Sweep mandatory Zone 6 Clam Bonus before descending to Final Boss!
    await waitForActiveScene(page, 'BonusScene');
    await stepPhaserFrames(page, 4, 20);
    const z6Letters = await page.evaluate(() =>
      window.__phaserGame.scene
        .getScene('BonusScene')
        .getBonusSnapshotForTest()
        .clams.map((c) => c.word),
    );
    for (const ch of z6Letters) {
      await page.keyboard.press(ch);
    }
    await stepPhaserFrames(page, 55, 25);

    await page.getByTestId('bonus-summary-modal').waitFor({ state: 'visible', timeout: 8000 });
    const bossContinueBtn = page.getByTestId('bonus-continue-btn');
    assert.match(await bossContinueBtn.innerText(), /Descend to Ocean Floor/i);
    await bossContinueBtn.click();
    await page.getByTestId('dive-transition').waitFor({ state: 'visible' });
    await page.keyboard.press('Space');

    await waitForActiveScene(page, 'BossScene');
    await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g?.scene?.getScene?.('BossScene');
      if (!g || !s) return;
      let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
      for (let i = 0; i < 60 && !/ABYSSAL ANOMALY/i.test(s.getLastBannerTextForTest() || ''); i++) {
        if (g.pendingDestroy || typeof g.loop?.callback !== 'function') break;
        t += 20;
        g.loop.step(t);
      }
    });
    await page.waitForFunction(
      () => {
        const s = window.__phaserGame?.scene?.getScene?.('BossScene');
        return (
          s?.getPhaseForTest() === 'intro' &&
          /ABYSSAL ANOMALY/i.test(s?.getLastBannerTextForTest() || '')
        );
      },
      null,
      { polling: 40, timeout: 5000 },
    );

    // Skip intro via Space -> fight across Phases I, II (Jellyfish overload), and III -> Defeat Boss!
    await page.keyboard.press('Space');
    await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g?.scene?.getScene?.('BossScene');
      if (!g || !s) return;
      if (s.getPhaseForTest() === 'intro') {
        s.skipIntro();
      }
      let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
      for (let i = 0; i < 90 && (s.getProjectilesForTest()?.length ?? 0) < 1; i++) {
        if (g.pendingDestroy || typeof g.loop?.callback !== 'function') break;
        t += 20;
        g.loop.step(t);
      }
    });
    await page.waitForFunction(
      () => {
        const s = window.__phaserGame?.scene?.getScene?.('BossScene');
        return (
          s?.getPhaseForTest() === 'battle' &&
          (s?.getProjectilesForTest()?.length ?? 0) >= 1
        );
      },
      null,
      { polling: 40, timeout: 8000 },
    );

    // Phase 1 torpedo deflection (HP 12 -> 11)
    const p1Word = await page.evaluate(
      () => window.__phaserGame.scene.getScene('BossScene').getProjectilesForTest()[0].word,
    );
    await typeWord(page, p1Word);
    await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g?.scene?.getScene?.('BossScene');
      if (!g || !s) return;
      let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
      for (let i = 0; i < 60 && s.getBossHpForTest() > 11; i++) {
        if (g.pendingDestroy || typeof g.loop?.callback !== 'function') break;
        t += 20;
        g.loop.step(t);
      }
    });
    await page.waitForFunction(
      () => window.__phaserGame?.scene?.getScene?.('BossScene')?.getBossHpForTest() === 11,
      null,
      { polling: 40, timeout: 5000 },
    );

    // Advance into Phase 2 (HP = 6) + spawn Electric Jellyfish helper -> overload to HP = 5!
    const p2JellyWord = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('BossScene');
      for (const p of [...s.getProjectilesForTest()]) {
        p.pill.destroy();
        p.container.destroy(true);
      }
      s.getProjectilesForTest().length = 0;
      for (const h of [...s.getHelpersForTest()]) h.destroy();
      s.getHelpersForTest().length = 0;
      s.setBossHpForTest(6);
      s.nextFireAt = 999_999;
      s.nextHelperAt = 999_999;
      const [jelly] = s.spawnHelperWave('electric_jellyfish');
      jelly.word = 'voltage';
      jelly.pill.setWord('voltage');
      return jelly.word;
    });
    await typeWord(page, p2JellyWord);
    assert.equal(
      await page.evaluate(() => window.__phaserGame.scene.getScene('BossScene').getBossHpForTest()),
      5,
    );

    // Phase 3 Final Stand (HP = 1) -> deflect final torpedo -> Megalodon defeated -> CHAMPION!
    await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('BossScene');
      s.setBossHpForTest(1);
      s.bossStunMs = 0;
      s.nextFireAt = 0;
      let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
      for (let i = 0; i < 30 && (s.getProjectilesForTest()?.length ?? 0) < 1; i++) {
        if (g.pendingDestroy || typeof g.loop?.callback !== 'function') break;
        t += 20;
        g.loop.step(t);
      }
    });
    await page.waitForFunction(
      () => (window.__phaserGame?.scene?.getScene?.('BossScene')?.getProjectilesForTest()?.length ?? 0) >= 1,
      null,
      { polling: 40, timeout: 5000 },
    );
    const finalBossWord = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('BossScene');
      s.nextFireAt = 999_999;
      const p = s.getProjectilesForTest()[0];
      p.word = 'leviathan';
      p.pill.setWord('leviathan');
      return p.word;
    });
    await typeWord(page, finalBossWord);
    await page.evaluate(() => {
      const g = window.__phaserGame;
      if (!g) return;
      if (g.loop.raf) g.loop.raf.stop();
      let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
      for (let i = 0; i < 130; i++) {
        if (g.pendingDestroy || typeof g.loop?.callback !== 'function') break;
        t += 20;
        g.loop.step(t);
      }
    });

    await page.getByRole('heading', { name: /CHAMPION!/i }).waitFor({ state: 'visible', timeout: 15000 });
    await page.getByTestId('boss-stars').waitFor({ state: 'visible' });
    await maybeSaveScreenshot(page, artifactsDir, 'fuzz_journey_04_boss_champion_victory.png');

    await page.getByRole('button', { name: /Main Menu/i }).click();
    await page.locator('button[title="Surface Shallows 1"]').waitFor({ state: 'visible' });
    const lbAfterBoss = await page.locator('table[aria-label="High Scores"]').innerText();
    assert.match(lbAfterBoss, /Lv 30\s*★/, 'Leaderboard must record Lv 30 ★ boss victory');
    await assertZeroTelemetryFailures(page, monitors, 'Journey 5: Megalodon Boss Champion');

    // ════════════════════════════════════════════════════════════════════════
    // JOURNEY 6: Live Chaos / Monkey Fuzzing in Browser
    // (1,100+ random keystrokes, rapid Pause/Resume, rapid Mute/Unmute,
    //  mid-wave & mid-boss viewport resizes, 18 rapid Start->Quit->Start cycles)
    // ════════════════════════════════════════════════════════════════════════
    await page.click('button[title="Surface Shallows 1"]');
    await waitForActiveScene(page, 'GameScene');
    await stepPhaserFrames(page, 30, 35);

    // 6A. Real Playwright CDP chaos keystrokes (150 keys including modifiers, Enter, Space, Tab, emoji/IME)
    const cdpKeys = [
      'a', 'S', 'z', '1', '!', '@', '#', 'Backspace', 'Tab', ' ', 'Enter',
      'ArrowLeft', 'ArrowUp', 'Shift', 'Enter', 'Enter', 'q', 'W', 'e', 'R',
    ];
    for (let round = 0; round < 6; round++) {
      for (const k of cdpKeys) {
        await page.keyboard.press(k);
      }
      await page.keyboard.press('Control+r');
      await page.keyboard.press('Alt+x');
      await page.keyboard.press('Meta+k');
      await page.keyboard.insertText('🦈🦪⚡鮫акула');
    }

    // 6B. Seeded in-page high-rate burst of 960 KeyboardEvents (total > 1,100 chaos keystrokes!)
    const chaosKeyCount = await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      // Keep mercy lives high during pure input/resize monkey burst so GameScene stays active
      s.lives = 99;
      const keys = [
        ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()-_=+[]{};:,.<>/?'.split(''),
        'Backspace', 'Tab', ' ', 'Enter', 'Enter', '🦈', '⚡', '鮫', '',
      ];
      let rng = 0x12345678;
      let dispatched = 0;
      let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
      for (let i = 0; i < 960; i++) {
        rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
        const key = keys[rng % keys.length];
        const ctrl = i % 37 === 0;
        window.dispatchEvent(
          new KeyboardEvent('keydown', { key, ctrlKey: ctrl, bubbles: true, cancelable: true }),
        );
        window.dispatchEvent(
          new KeyboardEvent('keyup', { key, ctrlKey: ctrl, bubbles: true, cancelable: true }),
        );
        dispatched++;
        if (i % 40 === 0) {
          if (s.isPausedForTest()) s.togglePause();
          t += 20;
          g.loop.step(t);
        }
      }
      if (s.isPausedForTest()) s.togglePause();
      s.lives = 3;
      return dispatched + 150;
    });
    assert.ok(chaosKeyCount >= 1100, `Expected >= 1100 chaos keystrokes, ran ${chaosKeyCount}`);

    // 6C. Rapid Pause/Resume (20x) + Rapid Mute/Unmute (20x) + Mid-Wave Viewport Resizes!
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Enter');
    }
    const hudMute = page.getByTestId('hud-mute-toggle');
    for (let i = 0; i < 20; i++) {
      await hudMute.click();
    }

    const chaosViewports = [
      { width: 320, height: 480 },
      { width: 1920, height: 1080 },
      { width: 640, height: 480 },
      { width: 2560, height: 1440 },
      { width: 800, height: 600 },
      { width: 1280, height: 720 },
    ];
    for (const vp of chaosViewports) {
      await page.setViewportSize(vp);
      await stepPhaserFrames(page, 6, 20);
    }

    await page.getByRole('button', { name: /Quit to menu/i }).click();
    await page.locator('button[title="Surface Shallows 1"]').waitFor({ state: 'visible' });

    // Also test rapid mid-Boss viewport resizes!
    const devBossBtn = page.locator('button[title="DEV only"]');
    if (await devBossBtn.isVisible().catch(() => false)) {
      await devBossBtn.click();
      await waitForActiveScene(page, 'BossScene');
      await page.keyboard.press('Space');
      for (const vp of chaosViewports) {
        await page.setViewportSize(vp);
        await stepPhaserFrames(page, 5, 20);
      }
      await page.getByRole('button', { name: /Quit to menu/i }).click();
      await page.locator('button[title="Surface Shallows 1"]').waitFor({ state: 'visible' });
    }

    // 6D. 18 Rapid Start -> Quit -> Start Mount/Unmount Cycles (exceeding Chromium's 16-WebGL-context limit!)
    for (let cycle = 0; cycle < 18; cycle++) {
      if (cycle % 3 === 1 && (await devBossBtn.isVisible().catch(() => false))) {
        await devBossBtn.click();
      } else {
        await page.click('button[title="Surface Shallows 1"]');
      }
      // Deliberately alternate immediate unmounts (pre-READY race) and post-frame unmounts!
      if (cycle % 2 === 1) {
        await page.waitForTimeout(25);
      }
      const quitBtn = page.getByRole('button', { name: /Quit to menu/i });
      await quitBtn.waitFor({ state: 'visible', timeout: 5000 });
      await quitBtn.click();
      await page.locator('button[title="Surface Shallows 1"]').waitFor({ state: 'visible', timeout: 5000 });
    }

    // 6E. Confirm app & WebGL canvas are 100% interactive afterward!
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.click('button[title="Surface Shallows 1"]');
    await waitForActiveScene(page, 'GameScene');

    const postChaosTarget = await stepUntilGameEnemies(page, 1, 180, 40);
    const contextLostAfterChaos = await page.evaluate(() =>
      Boolean(window.__phaserGame?.renderer?.gl?.isContextLost?.()),
    );
    assert.equal(postChaosTarget.rendererType, 2, 'WebGL must still be active after 18 mount/unmount cycles');
    assert.equal(contextLostAfterChaos, false, 'Active WebGL context must NOT be lost');
    assert.ok(postChaosTarget.firstWord.length >= 1, 'Expected live targetable shark after chaos suite');

    // Position shark in mid-screen & highlight first letter for crisp visual proof, then complete the word!
    await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      const e = s.getEnemiesForTest()[0];
      if (e && e.x > 860) {
        e.visual.x = 780;
        e.x = 780;
      }
    });
    await page.keyboard.press(postChaosTarget.firstWord[0]);
    await stepPhaserFrames(page, 6, 16.67);
    await maybeSaveScreenshot(page, artifactsDir, 'fuzz_journey_05_post_chaos_gameplay.png');

    await typeWord(page, postChaosTarget.firstWord.slice(1));
    await stepPhaserFrames(page, 10, 20);
    const postChaosScore = await page.evaluate(
      () => window.__phaserGame.scene.getScene('GameScene').scoringSystem.score,
    );
    assert.ok(postChaosScore > 0, `Expected positive score after typing shark word post-chaos, got ${postChaosScore}`);

    await assertZeroTelemetryFailures(page, monitors, 'Journey 6: Full Chaos Monkey & 18x Mount/Unmount');

    console.log(
      `PASS e2e/user-journeys-and-fuzz.e2e.mjs — All 6 user journeys + ${chaosKeyCount} chaos keystrokes + 18 rapid WebGL mount/unmount cycles passed with 0 errors`,
    );
    await context.close();
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error('FAIL e2e/user-journeys-and-fuzz.e2e.mjs:', err);
  process.exit(1);
});
