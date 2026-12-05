#!/usr/bin/env node
/**
 * Playwright live-canvas E2E test for 6-Zone WaveDirector, progressive word
 * difficulty, live HUD telemetry, Diver Descent breather, and 1–3 Star Mastery
 * (`leveling-waves.e2e.mjs`).
 *
 * Drives the real Vite dev server + Phaser 3 canvas with zero catalog overrides and verifies:
 *   1. Menu groups all 30 levels into 6 Depth Zones (`0–15 m` .. `1000–4000 m`) with star badges,
 *   2. Level 1 (`Surface Shallows 1`, `fishQuota === 5`, `[1, 1, 1, 2]`, `baseSpeed === 54`)
 *      spawns ONLY `3–4` letter `T1` words, updates live HUD `Wave X/4`, `Depth`, and `Cleared / Total`,
 *      and runs the `2.0s` Diver Descent breather after Wave 3 (halting cleanly under `Enter` pause!),
 *   3. Clearing all 5 fish displays `WinScreen` 1–3 Star Mastery (`★★★`) + Precision/Speed Bonus breakdown,
 *      transitions into Level 2 (`fishQuota === 7`, `5`-letter words), and persists `★★★` on `Menu.tsx` across reload,
 *   4. Mid-campaign Level 15 and apex Level 30 (`Twilight Trench 10`, `Depth >= 3400m`, `78` fish, `208 px/s`)
 *      escalate speed, density, and `LONG`/`XLONG` words with zero `__MISSING` textures or runtime errors.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import { launchHeadlessWebGLBrowser } from './launchBrowser.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');

async function launchBrowser() {
  return launchHeadlessWebGLBrowser();
}

async function stepPhaserFrames(page, frames = 30, dtMs = 16.67) {
  await page.evaluate(
    ({ count, stepMs }) => {
      const g = window.__phaserGame;
      if (!g || typeof g.loop?.callback !== 'function') return;
      g.loop.sleep();
      let t = g.loop.time || performance.now();
      for (let i = 0; i < count; i++) {
        if (typeof g.loop?.callback !== 'function') break;
        t += stepMs;
        g.loop.step(t);
      }
    },
    { count: frames, stepMs: dtMs },
  );
}

async function readSceneState(page) {
  return page.evaluate(() => {
    const g = window.__phaserGame;
    const scene = g?.scene?.getScene('GameScene');
    if (!scene || !g.scene.isActive('GameScene')) return null;
    const enemies = scene.getEnemiesForTest().map((e) => {
      const sprite = e.visual?.list?.[0];
      return {
        id: e.id,
        type: e.type,
        word: e.word,
        x: e.x,
        speed: e.speed,
        textureKey: sprite?.texture?.key ?? null,
      };
    });
    return {
      level: scene.level,
      waveStatus: scene.getWaveStatusForTest(),
      paused: scene.isPausedForTest(),
      enemies,
    };
  });
}

export async function runLevelingWavesE2E() {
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
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('button[title="Surface Shallows 1"]');

    // 1. Verify all 6 Depth Zones render on Menu with depth ranges & star badges
    for (let z = 1; z <= 6; z++) {
      const zoneVisible = await page.getByTestId(`zone-section-${z}`).isVisible();
      assert.equal(zoneVisible, true, `Expected Depth Zone ${z} section on Menu`);
    }
    const menuText = await page.locator('.menu').innerText();
    assert.ok(menuText.includes('Surface Shallows') && menuText.includes('0–15 m'));
    assert.ok(menuText.includes('Coral Gardens') && menuText.includes('15–40 m'));
    assert.ok(menuText.includes('Kelp Forest') && menuText.includes('40–80 m'));
    assert.ok(menuText.includes('Twilight Drop-off') && menuText.includes('80–200 m'));
    assert.ok(menuText.includes('Midnight Abyss') && menuText.includes('200–1000 m'));
    assert.ok(menuText.includes('Hadal Trench') && menuText.includes('1000–4000 m'));

    // 2. Launch real Level 1 and verify fishQuota === 5, baseSpeed === 54, maxActive === 2, words <= 4 chars & live HUD
    await page.click('button[title="Surface Shallows 1"]');
    await page.waitForFunction(() => {
      const g = window.__phaserGame;
      return Boolean(g?.scene?.isActive('GameScene'));
    });

    let state = await readSceneState(page);
    assert.ok(state, 'Expected active GameScene on Level 1');
    assert.equal(state.level.fishQuota, 5, 'Level 1 fishQuota must be 5');
    assert.equal(state.level.maxActive, 2, 'Level 1 maxActive must be 2');
    assert.equal(state.level.baseSpeed, 54, 'Level 1 baseSpeed must be 54 px/s');
    assert.ok(
      state.level.words.every((w) => w.length >= 3 && w.length <= 4),
      `Every Level 1 word must be 3–4 letters, got: ${state.level.words.join(', ')}`,
    );

    const initialHudWave = await page.getByTestId('hud-wave').innerText();
    const initialHudDepth = await page.getByTestId('hud-depth').innerText();
    const initialHudCleared = await page.getByTestId('hud-cleared').innerText();
    const initialHudTime = await page.getByTestId('hud-time').innerText();
    const fullHudText = await page.locator('.hud').innerText();
    assert.match(initialHudWave, /Wave 1\/4/);
    assert.match(initialHudDepth, /Depth:\s*0m/);
    assert.equal(initialHudCleared, 'Cleared: 0/5');
    assert.match(initialHudTime, /Time:\s*\d+:\d{2}\.\d/);
    assert.equal(/\bwpm\b/i.test(fullHudText), false, `HUD must not display WPM, got: ${fullHudText}`);

    // Prime first update() tick so startTime rebases from -1 cleanly
    await stepPhaserFrames(page, 2, 16.67);

    // 3. Clear all 5 fish on Level 1 across the 4 waves, observing Diver Descent breather & Enter pause invariance
    const clearedWords = [];
    let observedDiverDescent = false;

    for (let guard = 0; guard < 90 && clearedWords.length < 5; guard++) {
      const winVisible = await page.locator('h1', { hasText: /You Pass Level 1/i }).count();
      if (winVisible > 0) break;

      await stepPhaserFrames(page, 24, 16.67); // ~0.4s simulated gameplay per step
      state = await readSceneState(page);
      if (!state) break;

      if (state.waveStatus.inDiverDescent && !observedDiverDescent) {
        observedDiverDescent = true;
        const breatherBeforePause = state.waveStatus.breatherRemainingMs;
        await page.keyboard.press('Enter');
        await stepPhaserFrames(page, 20, 16.67);
        const pausedState = await readSceneState(page);
        assert.equal(pausedState.paused, true);
        assert.equal(
          pausedState.waveStatus.breatherRemainingMs,
          breatherBeforePause,
          'Enter pause must halt Diver Descent breather countdown',
        );
        await page.keyboard.press('Enter');
      }

      if (state.enemies.length === 0) continue;

      assert.ok(
        state.enemies.length <= 2,
        `Level 1 active count must respect maxActive=2, saw ${state.enemies.length}`,
      );

      // Pick leftmost threat (closest to diver)
      const target = [...state.enemies].sort((a, b) => a.x - b.x || a.id - b.id)[0];
      assert.ok(
        target.word.length >= 3 && target.word.length <= 4,
        `Spawned Level 1 word "${target.word}" must be 3–4 chars`,
      );
      assert.notEqual(target.textureKey, '__MISSING', 'Spawned creature texture must not be __MISSING');

      for (const ch of target.word) {
        await page.keyboard.press(ch);
        await stepPhaserFrames(page, 1, 16.67);
      }
      clearedWords.push(target.word);
      await stepPhaserFrames(page, 2, 16.67);

      if (clearedWords.length === 3) {
        // Step 1 frame so Wave 3 -> Wave 4 Diver Descent triggers immediately after 3rd fish clears
        await stepPhaserFrames(page, 2, 16.67);
        const midState = await readSceneState(page);
        if (midState?.waveStatus?.inDiverDescent) {
          observedDiverDescent = true;
        }
      }

      if (clearedWords.length === 4) {
        const prematureWin = await page.locator('h1', { hasText: /You Pass Level 1/i }).count();
        assert.equal(prematureWin, 0, 'Level 1 must not end after only 4 fish');
        const hudAt4 = await page.getByTestId('hud-cleared').innerText();
        assert.equal(hudAt4, 'Cleared: 4/5');
      }
    }

    assert.equal(clearedWords.length, 5, `Expected to clear 5 words on Level 1, cleared: ${clearedWords.join(', ')}`);
    assert.equal(observedDiverDescent, true, 'Expected 2.0s Diver Descent breather between Wave 3 and Wave 4');
    await page.waitForSelector('h1:has-text("You Pass Level 1!")', { timeout: 5000 });

    // Verify WinScreen 1–3 Star Mastery, Clear Time, Star Criteria & Flawless Precision Bonus breakdown (zero WPM)
    const winStarsText = await page.getByTestId('win-stars').innerText();
    const winCriteriaText = await page.getByTestId('win-star-criteria').innerText();
    const winBonusText = await page.getByTestId('win-bonus-breakdown').innerText();
    const fullWinText = await page.locator('.menu').innerText();
    assert.ok(winStarsText.includes('★★★'), `Expected 3 stars on flawless Level 1 clear, got: ${winStarsText}`);
    assert.ok(
      winCriteriaText.includes('Time ≤ 0:23') && winCriteriaText.includes('Precision ≥ 95%'),
      `Expected calibrated Level 1 3★ Clear-Time + Precision criteria on WinScreen, got: ${winCriteriaText}`,
    );
    assert.ok(
      winBonusText.includes('+600') && winBonusText.includes('Time Bonus:'),
      `Expected +600 Flawless Precision Bonus & Time Bonus on WinScreen, got: ${winBonusText}`,
    );
    assert.ok(
      fullWinText.includes('Clear Time') && !/\bwpm\b/i.test(fullWinText),
      `WinScreen must show Clear Time and zero WPM, got: ${fullWinText}`,
    );

    // 4. Advance to Level 2 (skipping DiveTransition overlay cleanly if active) and verify progression ramp
    await page.click('button:has-text("Next Level")');
    await page.waitForTimeout(120);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const g = window.__phaserGame;
      const s = g?.scene?.getScene('GameScene');
      return Boolean(g?.scene?.isActive('GameScene') && s?.level?.id === 'level-2');
    });

    const l2State = await readSceneState(page);
    assert.equal(l2State.level.fishQuota, 7, 'Level 2 fishQuota must climb to 7');
    assert.equal(l2State.level.baseSpeed, 58.5, 'Level 2 baseSpeed must climb to 58.5 px/s');
    assert.equal(
      Math.max(...l2State.level.words.map((w) => w.length)),
      5,
      'Level 2 must unlock 5-letter T1 words',
    );
    const l2HudCleared = await page.getByTestId('hud-cleared').innerText();
    assert.equal(l2HudCleared, 'Cleared: 0/7');

    // 5. Return to Menu, verify persisted ★★★ on Level 1 across page reload, then unlock Level 30
    await page.click('button:has-text("Quit to menu")');
    await page.waitForSelector('button[title="Surface Shallows 1"]');
    const l1StarsBeforeReload = await page.getByTestId('level-stars-1').innerText();
    assert.equal(l1StarsBeforeReload, '★★★', 'Level 1 tile on Menu must show earned ★★★');

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('button[title="Surface Shallows 1"]');
    const l1StarsAfterReload = await page.getByTestId('level-stars-1').innerText();
    assert.equal(l1StarsAfterReload, '★★★', 'Earned ★★★ must persist across browser reload');

    await page.evaluate(async () => {
      const mod = await import('/src/state/runStore.ts');
      mod.useRunStore.setState({ highestUnlocked: 30 });
    });

    // Verify rebalanced mid-campaign Zone 3 Level 15 ('Reef Run 5') live on canvas before jumping to Level 30
    await page.waitForSelector('button[title="Reef Run 5"]:not([disabled])');
    await page.click('button[title="Reef Run 5"]');
    await page.waitForFunction(() => {
      const g = window.__phaserGame;
      const s = g?.scene?.getScene('GameScene');
      return Boolean(g?.scene?.isActive('GameScene') && s?.level?.id === 'level-15');
    });

    await stepPhaserFrames(page, 2, 16.67);
    await stepPhaserFrames(page, 180, 16.67); // ~3.0s simulated gameplay on Level 15
    const l15State = await readSceneState(page);
    assert.equal(l15State.level.fishQuota, 36, 'Level 15 fishQuota must be rebalanced to 36');
    assert.equal(l15State.level.baseSpeed, 113, 'Level 15 baseSpeed must be rebalanced to 113 px/s');
    assert.equal(l15State.level.maxActive, 6, 'Level 15 maxActive must be 6');
    assert.ok(l15State.enemies.length >= 2, `Expected live spawns on Level 15, saw ${l15State.enemies.length}`);
    for (const enemy of l15State.enemies) {
      assert.notEqual(enemy.textureKey, '__MISSING', 'Level 15 creature must not use __MISSING texture');
    }
    await page.click('button:has-text("Quit to menu")');
    await page.waitForSelector('button[title="Twilight Trench 10"]:not([disabled])');
    await page.click('button[title="Twilight Trench 10"]');
    await page.waitForFunction(() => {
      const g = window.__phaserGame;
      const s = g?.scene?.getScene('GameScene');
      return Boolean(g?.scene?.isActive('GameScene') && s?.level?.id === 'level-30');
    });

    const l30HudDepth = await page.getByTestId('hud-depth').innerText();
    assert.match(l30HudDepth, /Depth:\s*3400m/);

    await stepPhaserFrames(page, 2, 16.67);
    await stepPhaserFrames(page, 300, 16.67); // ~5.0s simulated gameplay on Level 30
    const l30State = await readSceneState(page);
    assert.equal(l30State.level.fishQuota, 78, 'Level 30 fishQuota must be 78');
    assert.equal(l30State.level.baseSpeed, 208, 'Level 30 baseSpeed must be 208 px/s');
    assert.equal(l30State.level.maxActive, 10, 'Level 30 maxActive must be 10');
    assert.ok(l30State.enemies.length >= 5, `Expected dense spawns on Level 30, saw ${l30State.enemies.length}`);

    const l30SharkWords = l30State.enemies.filter((e) => e.type === 'shark').map((e) => e.word);
    assert.ok(
      l30SharkWords.some((w) => w.length >= 9),
      `Expected long/xlong words on Level 30 sharks, got: ${l30SharkWords.join(', ')}`,
    );
    for (const enemy of l30State.enemies) {
      assert.notEqual(enemy.textureKey, '__MISSING', 'Level 30 creature must not use __MISSING texture');
    }

    assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join('; ')}`);
    console.log(
      `PASS e2e/leveling-waves.e2e.mjs — 6-Zone Menu, 4-beat WaveDirector + 2.0s Diver Descent, ★★★ Mastery, L1 (${clearedWords.join(', ')}) -> L2 -> L30 verified`,
    );
  } finally {
    await browser.close();
    await server.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runLevelingWavesE2E().catch((err) => {
    console.error('FAIL e2e/leveling-waves.e2e.mjs:', err);
    process.exit(1);
  });
}
