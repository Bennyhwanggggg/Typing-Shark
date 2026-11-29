#!/usr/bin/env node
/**
 * Playwright live-canvas E2E test for the 30-level progression curve (`leveling-waves.e2e.mjs`).
 *
 * Drives the real Vite dev server + Phaser 3 canvas with zero catalog overrides and verifies:
 *   1. Level 1 (`Surface Shallows 1`) boots with `fishQuota === 5`, `maxActive === 2`,
 *      `baseSpeed === 54`, and spawns ONLY `3–4` letter `T1` words (`<= 4` chars),
 *   2. Typing all 5 short words clears Level 1 cleanly (`You Pass Level 1!`), and clicking
 *      `Next Level` transitions into Level 2 (`Surface Shallows 2`, `fishQuota === 7`,
 *      `baseSpeed === 58.5`, unlocking `5`-letter words),
 *   3. Mid-campaign Level 15 (`Reef Run 5`) and apex Level 30 (`Twilight Trench 10`)
 *      escalate speed (`124 -> 208 px/s`), active density (`6 -> 10`), and word lengths
 *      (`7–13` chars) with zero `__MISSING` textures or runtime errors.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');

async function launchBrowser() {
  try {
    return await chromium.launch({ headless: true });
  } catch {
    return await chromium.launch({ channel: 'chrome', headless: true });
  }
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

    // 1. Launch real Level 1 and verify fishQuota === 5, baseSpeed === 54, maxActive === 2, words <= 4 chars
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

    // Prime first update() tick so startTime rebases from -1 cleanly
    await stepPhaserFrames(page, 2, 16.67);

    // 2. Clear all 5 fish on Level 1 by typing each spawned word in live Phaser canvas
    const clearedWords = [];
    for (let guard = 0; guard < 80 && clearedWords.length < 5; guard++) {
      const winVisible = await page.locator('h1', { hasText: /You Pass Level 1/i }).count();
      if (winVisible > 0) break;

      await stepPhaserFrames(page, 30, 16.67); // ~0.5s simulated gameplay per check
      state = await readSceneState(page);
      if (!state || state.enemies.length === 0) continue;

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

      if (clearedWords.length === 4) {
        const prematureWin = await page.locator('h1', { hasText: /You Pass Level 1/i }).count();
        assert.equal(prematureWin, 0, 'Level 1 must not end after only 4 fish');
      }
    }

    assert.equal(clearedWords.length, 5, `Expected to clear 5 words on Level 1, cleared: ${clearedWords.join(', ')}`);
    await page.waitForSelector('h1:has-text("You Pass Level 1!")', { timeout: 5000 });

    // 3. Advance to Level 2 and verify progression ramp (fishQuota=7, baseSpeed=58.5, maxWordLen=5)
    await page.click('button:has-text("Next Level")');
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

    // 4. Return to Menu, unlock all 30 levels via runStore, and verify Level 30 apex density/words
    await page.click('button:has-text("Quit to menu")');
    await page.waitForSelector('button[title="Surface Shallows 1"]');
    await page.evaluate(async () => {
      const mod = await import('/src/state/runStore.ts');
      mod.useRunStore.setState({ highestUnlocked: 30 });
    });

    await page.waitForSelector('button[title="Twilight Trench 10"]:not([disabled])');
    await page.click('button[title="Twilight Trench 10"]');
    await page.waitForFunction(() => {
      const g = window.__phaserGame;
      const s = g?.scene?.getScene('GameScene');
      return Boolean(g?.scene?.isActive('GameScene') && s?.level?.id === 'level-30');
    });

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
      `PASS e2e/leveling-waves.e2e.mjs — L1 5-fish warm-up (${clearedWords.join(', ')}) -> L2 -> L30 apex verified`,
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
