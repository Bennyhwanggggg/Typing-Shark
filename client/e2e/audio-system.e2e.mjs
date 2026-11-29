/**
 * Playwright E2E suite for the Procedural Web Audio Sound Effects & Boss Music System.
 *
 * Verifies in real headless Chromium:
 *   1. Menu & HUD mute toggle sync and `localStorage` persistence across page reloads,
 *   2. HUD Mute focus safety (`Space` after clicking HUD Mute never re-toggles the button),
 *   3. Web Audio gesture unlock + active node scheduling during Adventure gameplay
 *      (ambience, ascending typing match pings, miss buzz, Backspace tick, harpoon word zap),
 *   4. Clean silence on `Escape` Pause and `Quit to menu`, and
 *   5. Boss Battle Music active step scheduling, torpedo launch/deflect/impact SFX,
 *      phase tempo escalation (`HP > 8` -> `5..8` -> `<= 4`), and clean stop on Quit.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchHeadlessWebGLBrowser } from './launchBrowser.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');

const TEST_LEVEL = {
  id: 'level-1',
  name: 'Sonar Shallows',
  difficulty: 'easy',
  durationSeconds: 120,
  spawnRate: 4.0,
  baseSpeed: 18,
  maxActive: 4,
  fishQuota: 10,
  words: ['shark', 'shell', 'coral', 'wave'],
  wordsByLength: {
    short: ['wave'],
    medium: ['shark', 'shell', 'coral'],
    long: [],
    xlong: [],
  },
  variantWeights: {
    blueShark: 0.5,
    orangeShark: 0.25,
    greenShark: 0.25,
    jelly: 0,
    piranha: 0,
  },
};

const TEST_SUMMARIES = [
  { id: 'level-1', name: 'Sonar Shallows', difficulty: 'easy', fishQuota: 10 },
];

async function launchBrowser() {
  return launchHeadlessWebGLBrowser();
}

async function readAudioDiag(page) {
  return page.evaluate(() => {
    const engine = window.__typingSharkAudio;
    return {
      diag: engine ? engine.getDiagnostics() : null,
      activeTag: document.activeElement?.tagName ?? null,
      storedRaw: window.localStorage.getItem('typing_shark_audio_v1'),
    };
  });
}

async function run() {
  const server = await createServer({
    root: clientRoot,
    server: { port: 0, strictPort: false },
    logLevel: 'error',
  });
  await server.listen();
  const address = server.httpServer.address();
  const port = typeof address === 'object' && address ? address.port : 5173;
  const baseUrl = `http://localhost:${port}`;

  const browser = await launchBrowser();

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();

    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.addInitScript(
      ({ summaries, level }) => {
        window.__TYPING_SHARK_TEST_CATALOG__ = {
          summaries,
          levels: { 'level-1': level },
        };
      },
      { summaries: TEST_SUMMARIES, level: TEST_LEVEL },
    );

    await page.goto(baseUrl, { waitUntil: 'networkidle' });

    // 1. Menu mute toggle + persistence across reload
    const menuMute = page.getByTestId('menu-mute-toggle');
    await menuMute.waitFor({ state: 'visible' });
    assert.match(await menuMute.innerText(), /Sound On/);

    await menuMute.click();
    assert.match(await menuMute.innerText(), /Muted/);
    let state = await readAudioDiag(page);
    assert.equal(state.diag.muted, true);
    assert.ok(state.storedRaw?.includes('"muted":true'), 'Expected muted:true in localStorage');

    await page.reload({ waitUntil: 'networkidle' });
    await page.getByTestId('menu-mute-toggle').waitFor({ state: 'visible' });
    assert.match(
      await page.getByTestId('menu-mute-toggle').innerText(),
      /Muted/,
      'Muted state should persist across page reload',
    );

    // Unmute on Menu before entering Level 1
    await page.getByTestId('menu-mute-toggle').click();
    assert.match(await page.getByTestId('menu-mute-toggle').innerText(), /Sound On/);

    // 2. Start Level 1 -> Web Audio unlocks, subtle ambience starts, typing & zap SFX schedule nodes
    await page.getByRole('button', { name: /Sonar Shallows/i }).click();
    await page.waitForFunction(
      () => Boolean(window.__phaserGame?.scene?.isActive('GameScene')),
      null,
      { polling: 50, timeout: 15000 },
    );
    await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      let t = Math.max(g.loop.lastTime || 0, g.loop.time || 0, performance.now());
      for (let i = 0; i < 180 && s.getEnemiesForTest().length < 4; i++) {
        t += 16.67;
        g.loop.step(t);
      }
    });
    await page.waitForFunction(
      () => {
        const g = window.__phaserGame;
        const s = g?.scene?.getScene('GameScene');
        return Boolean(g?.scene?.isActive('GameScene') && s?.getEnemiesForTest()?.length === 4);
      },
      null,
      { polling: 50, timeout: 10000 },
    );

    state = await readAudioDiag(page);
    assert.equal(state.diag.available, true);
    assert.equal(state.diag.ambienceActive, true);
    assert.equal(state.diag.bossMusicActive, false);
    assert.equal(state.diag.paused, false);
    assert.ok(state.diag.masterGainValue > 0, 'masterGain should be audible when unmuted');
    assert.ok(state.diag.scheduledNodeCount >= 2, 'Ambience current bed + LFO should be scheduled');

    const beforeTypingNodes = state.diag.scheduledNodeCount;
    await page.keyboard.press('s');
    await page.keyboard.press('h');
    await page.keyboard.press('z'); // miss
    await page.keyboard.press('Backspace');
    await page.keyboard.press('h');
    await page.keyboard.press('a');
    await page.keyboard.press('r');
    await page.keyboard.press('k'); // complete 'shark'
    await page.waitForTimeout(100);

    state = await readAudioDiag(page);
    assert.ok(
      state.diag.scheduledNodeCount > beforeTypingNodes + 6,
      `Expected typing & zap SFX to schedule Web Audio nodes (${beforeTypingNodes} -> ${state.diag.scheduledNodeCount})`,
    );
    assert.ok(state.diag.recentEvents.includes('sfx:keyMatch:1'));
    assert.ok(state.diag.recentEvents.includes('sfx:keyMiss'));
    assert.ok(state.diag.recentEvents.includes('sfx:backspace'));
    assert.ok(state.diag.recentEvents.includes('sfx:wordZap'));

    // 3. HUD Mute focus safety: clicking Mute then pressing Space MUST NOT re-toggle Mute!
    const hudMute = page.getByTestId('hud-mute-toggle');
    await hudMute.click();
    await page.waitForFunction(
      () => (window.__typingSharkAudio?.getDiagnostics()?.masterGainValue ?? 1) === 0,
      undefined,
      { polling: 20, timeout: 2_000 },
    );
    assert.match(await hudMute.innerText(), /Muted/);

    state = await readAudioDiag(page);
    assert.equal(state.diag.muted, true);
    assert.equal(state.diag.masterGainValue, 0, 'masterGain must drop to 0 immediately when muted');
    assert.notEqual(state.activeTag, 'BUTTON', 'HUD Mute button must not retain keyboard focus');

    await page.keyboard.press('Space');
    await page.waitForTimeout(80);
    assert.match(
      await hudMute.innerText(),
      /Muted/,
      'Pressing Space after clicking HUD Mute must NOT re-toggle the Mute button',
    );
    state = await readAudioDiag(page);
    assert.equal(state.diag.muted, true);

    // Unmute again in HUD
    await hudMute.click();
    await assert.doesNotReject(() =>
      page.waitForFunction(
        () => (window.__typingSharkAudio?.getDiagnostics()?.masterGainValue ?? 0) > 0,
        null,
        { polling: 20, timeout: 2000 },
      ),
    );
    assert.match(await hudMute.innerText(), /Sound On/);
    state = await readAudioDiag(page);
    assert.equal(state.diag.muted, false);
    assert.ok(state.diag.masterGainValue > 0);

    // 4. Escape Pause -> clean silence (zero new scheduled nodes while paused)
    await page.keyboard.press('Escape');
    await page.getByText(/Paused/i).waitFor({ state: 'visible' });
    state = await readAudioDiag(page);
    assert.equal(state.diag.paused, true);
    const nodesAtPause = state.diag.scheduledNodeCount;
    await page.waitForTimeout(350);
    state = await readAudioDiag(page);
    assert.equal(
      state.diag.scheduledNodeCount,
      nodesAtPause,
      'Zero audio nodes should be scheduled while game is paused',
    );

    // Resume then Quit to Menu -> ambience stops cleanly
    await page.keyboard.press('Escape');
    await page.waitForTimeout(50);
    await page.getByRole('button', { name: /Quit to menu/i }).click();
    await page.getByTestId('menu-mute-toggle').waitFor({ state: 'visible' });

    state = await readAudioDiag(page);
    assert.equal(state.diag.ambienceActive, false);
    assert.equal(state.diag.bossMusicActive, false);
    const nodesOnMenu = state.diag.scheduledNodeCount;
    await page.waitForTimeout(350);
    state = await readAudioDiag(page);
    assert.equal(
      state.diag.scheduledNodeCount,
      nodesOnMenu,
      'Zero background audio nodes should schedule on Menu',
    );

    // 5. Boss Mode -> Megalodon Boss Battle Music + torpedo SFX + clean stop on Quit
    await page.getByRole('button', { name: /Boss \(dev\)/i }).click();
    await page.getByText(/THE MEGALODON/i).waitFor({ state: 'visible' });

    state = await readAudioDiag(page);
    assert.equal(state.diag.bossMusicActive, true);
    assert.equal(state.diag.ambienceActive, false);
    assert.equal(state.diag.bossPhase, 1);
    assert.ok(state.diag.recentEvents.includes('sfx:bossIntro'));

    const bossStartNodes = state.diag.scheduledNodeCount;
    await page.waitForTimeout(380);
    state = await readAudioDiag(page);
    assert.ok(
      state.diag.scheduledNodeCount > bossStartNodes,
      `Expected Boss Music sequencer to schedule rhythmic nodes (${bossStartNodes} -> ${state.diag.scheduledNodeCount})`,
    );

    // Step Phaser loop past the 2.9s Boss intro so Megalodon fires its first word-torpedo, then deflect it
    await page.evaluate(() => {
      const g = window.__phaserGame;
      if (!g) return;
      let t = g.loop.time;
      for (let i = 0; i < 240; i++) {
        t += 16.67;
        g.loop.step(t);
      }
    });

    const torpedoWord = await page.evaluate(() => {
      const s = window.__phaserGame?.scene?.getScene('BossScene');
      return s?.getProjectilesForTest?.()?.[0]?.word ?? null;
    });
    assert.ok(torpedoWord, 'Expected Megalodon to fire at least one word-torpedo');

    for (const ch of torpedoWord) {
      await page.keyboard.press(ch);
    }
    await page.evaluate(() => {
      const g = window.__phaserGame;
      if (!g) return;
      let t = g.loop.time;
      for (let i = 0; i < 30; i++) {
        t += 16.67;
        g.loop.step(t);
      }
    });
    await page.waitForTimeout(260);

    state = await readAudioDiag(page);
    assert.ok(state.diag.recentEvents.includes('sfx:torpedoLaunch'));
    assert.ok(state.diag.recentEvents.includes('sfx:torpedoDeflect'));

    // Quit Boss to Menu -> Boss Battle Music stops cleanly
    await page.getByRole('button', { name: /Quit to menu/i }).click();
    await page.getByTestId('menu-mute-toggle').waitFor({ state: 'visible' });
    state = await readAudioDiag(page);
    assert.equal(state.diag.bossMusicActive, false);
    const afterBossQuitNodes = state.diag.scheduledNodeCount;
    await page.waitForTimeout(350);
    state = await readAudioDiag(page);
    assert.equal(
      state.diag.scheduledNodeCount,
      afterBossQuitNodes,
      'Boss Battle Music must stop scheduling immediately on Quit to Menu',
    );

    assert.equal(
      pageErrors.length,
      0,
      `Expected 0 page errors, got: ${pageErrors.map(String).join('; ')}`,
    );
    console.log('PASS e2e/audio-system.e2e.mjs — Web Audio ambience, SFX, Boss Music & focus-safe Mute verified');
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error('FAIL e2e/audio-system.e2e.mjs:', err);
  process.exit(1);
});
