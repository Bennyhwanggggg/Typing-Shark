#!/usr/bin/env node
/**
 * Playwright live-canvas E2E test for Local Campaign Progress Persistence & Resume
 * (`progress-persistence.e2e.mjs`).
 *
 * Verifies:
 *   1. First-time empty-`localStorage` startup renders clean Menu state with no
 *      Resume banner or Reset Progress button.
 *   2. Clearing Level 1 on the real WebGL Phaser canvas persists unlocked Level 2,
 *      earned `★★★`, all-time `Best` score, and a resumable active run across
 *      `page.reload()` without clicking Next Level first.
 *   3. Clicking `▶ Resume Run` launches directly into Level 2 (`2/30`) with the
 *      saved banked `Run Score`.
 *   4. Taking a diver bite on Level 2 (`lives = 2`), closing the page, and opening
 *      a fresh tab in the same browser context restores `Saved Run · Level 2/30`
 *      with `❤❤ (2/3)` lives and resumes Level 2 with `2` lives in `GameScene`.
 *   5. Non-destructive `New Run` resets the active run while preserving unlocked
 *      levels, stars, and per-level best scores; confirmed `Reset Progress`
 *      (`Cancel` -> preserved, `Confirm Reset` -> wiped) restores factory state.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import { launchHeadlessWebGLBrowser } from './launchBrowser.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');

async function stepPhaserFrames(page, frames = 30, dtMs = 16.67) {
  await page.evaluate(
    ({ count, stepMs }) => {
      const g = window.__phaserGame;
      if (!g || typeof g.loop?.callback !== 'function') return;
      if (g.loop.raf) g.loop.raf.stop();
      let t = Math.max(g.loop.lastTime || 0, g.loop.time || 0, performance.now());
      for (let i = 0; i < count; i++) {
        if (typeof g.loop?.callback !== 'function') break;
        t += stepMs;
        g.loop.step(t);
      }
    },
    { count: frames, stepMs: dtMs },
  );
}

async function stepUntilEnemies(page, minCount = 1, maxFrames = 240, dtMs = 35) {
  for (let i = 0; i < maxFrames; i++) {
    await stepPhaserFrames(page, 1, dtMs);
    const count = await page.evaluate(() => {
      const s = window.__phaserGame?.scene?.getScene?.('GameScene');
      return s?.getEnemiesForTest?.()?.length ?? 0;
    });
    if (count >= minCount) return count;
  }
  return 0;
}

async function clearCurrentLevelByTyping(page) {
  const cleared = [];
  for (let iter = 0; iter < 600; iter++) {
    await stepPhaserFrames(page, 12, 20);
    const snap = await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g?.scene?.getScene('GameScene');
      if (!s || !g.scene.isActive('GameScene') || s.gameEnded) {
        return { ended: true, enemies: [] };
      }
      return {
        ended: false,
        enemies: s.getEnemiesForTest().map((e) => ({
          id: e.id,
          word: e.word,
          x: e.x,
        })),
      };
    });
    if (snap.ended) break;
    if (snap.enemies.length === 0) continue;
    const target = [...snap.enemies].sort((a, b) => a.x - b.x || a.id - b.id)[0];
    for (const ch of target.word) {
      await page.keyboard.press(ch);
      await stepPhaserFrames(page, 1, 16.67);
    }
    cleared.push(target.word);
    await stepPhaserFrames(page, 2, 16.67);
  }
  return cleared;
}

async function maybeCapture(page, artifactsDir, filename) {
  if (!artifactsDir) return;
  fs.mkdirSync(artifactsDir, { recursive: true });
  await page.screenshot({
    path: path.join(artifactsDir, filename),
    type: 'png',
  });
}

export async function runProgressPersistenceE2E() {
  const artifactsDir = process.env.SAVE_PROGRESS_ARTIFACTS_DIR || '';
  const server = await createServer({
    root: clientRoot,
    server: { port: 0, strictPort: false },
    logLevel: 'error',
  });
  await server.listen();
  const address = server.httpServer.address();
  const port = typeof address === 'object' && address ? address.port : 5173;
  const baseUrl = `http://localhost:${port}`;

  const browser = await launchHeadlessWebGLBrowser();

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const pageErrors = [];

    const page1 = await context.newPage();
    page1.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Fresh empty-localStorage cold boot
    await page1.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page1.waitForSelector('button[title="Surface Shallows 1"]');
    assert.equal(
      await page1.getByTestId('resume-run-banner').count(),
      0,
      'Fresh empty-localStorage Menu must not show Resume banner',
    );
    assert.equal(
      await page1.getByTestId('reset-progress-btn').count(),
      0,
      'Fresh empty-localStorage Menu must not show Reset Progress button',
    );
    assert.equal(
      await page1.locator('button[title*="complete Level 1 first"]').isDisabled(),
      true,
      'Level 2 must start locked on fresh boot',
    );

    // 2. Beat Level 1 by typing all 5 real words on WebGL canvas
    await page1.click('button[title="Surface Shallows 1"]');
    await page1.waitForFunction(
      () => Boolean(window.__phaserGame?.scene?.isActive('GameScene')),
      undefined,
      { timeout: 25_000 },
    );

    const cleared = await clearCurrentLevelByTyping(page1);
    assert.equal(cleared.length, 5, `Expected 5 cleared words on Level 1, got ${cleared.length}`);
    await page1.waitForSelector('h1:has-text("You Pass Level 1!")', { timeout: 5000 });

    const savedLevel1Score = await page1.evaluate(() => {
      const raw = window.localStorage.getItem('typing_shark_progress_v1');
      return raw ? JSON.parse(raw)?.activeRun?.score ?? 0 : 0;
    });
    assert.ok(savedLevel1Score > 0, `Expected positive saved score in localStorage, got ${savedLevel1Score}`);

    // Reload right from WinScreen (without clicking Next Level!) -> progress & Level 2 resume must survive!
    await page1.reload({ waitUntil: 'domcontentloaded' });
    await page1.waitForSelector('button[title="Surface Shallows 2"]:not([disabled])');
    await page1.getByTestId('resume-run-banner').waitFor({ state: 'visible' });
    assert.match(
      await page1.getByTestId('resume-run-destination').innerText(),
      /Level 2\/30.*Surface Shallows 2/,
    );
    assert.match(await page1.getByTestId('level-stars-1').innerText(), /★★★/);
    assert.equal(
      await page1.getByTestId('level-best-1').innerText(),
      `Best ${savedLevel1Score}`,
    );

    // 3. Click Resume Run -> launches directly into Level 2 with banked score!
    await page1.getByTestId('resume-run-btn').click();
    await page1.waitForFunction(
      () => {
        const g = window.__phaserGame;
        const s = g?.scene?.getScene('GameScene');
        return Boolean(g?.scene?.isActive('GameScene') && s?.level?.id === 'level-2');
      },
      undefined,
      { timeout: 25_000 },
    );
    await page1.locator('.hud', { hasText: '2/30' }).waitFor({ state: 'visible' });
    const hudOnLv2 = await page1.locator('.hud').innerText();
    assert.ok(
      hudOnLv2.includes(`Run Score: ${savedLevel1Score}`),
      `Expected HUD Run Score ${savedLevel1Score} on resumed Level 2, got: ${hudOnLv2}`,
    );

    // 4. Take 1 diver bite on Level 2 (lives: 3 -> 2), then close tab & reopen a brand-new tab!
    await stepUntilEnemies(page1, 1, 240, 35);
    const livesAfterBite = await page1.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      const biter = s.getEnemiesForTest()[0];
      if (!biter) {
        throw new Error('Expected active enemy on Level 2');
      }
      biter.visual.x = 92;
      biter.x = 92;
      const t = Math.max(g.loop.lastTime || 0, g.loop.time || 0, performance.now()) + 20;
      g.loop.step(t);
      return s.getLivesForTest();
    });
    assert.equal(livesAfterBite, 2, 'Expected 2 lives after diver bite on Level 2');
    await page1.locator('[aria-label="Lives: 2"]').waitFor({ state: 'visible' });

    await page1.close();

    // Reopen site in a brand-new page within the same browser profile
    const page2 = await context.newPage();
    page2.on('pageerror', (err) => pageErrors.push(err.message));
    await page2.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page2.getByTestId('resume-run-banner').waitFor({ state: 'visible' });

    const resumeStatsText = await page2.getByTestId('resume-run-stats').innerText();
    assert.ok(
      resumeStatsText.includes(String(savedLevel1Score)) && resumeStatsText.includes('(2/3)'),
      `Expected saved score ${savedLevel1Score} and 2/3 lives in Resume banner, got: ${resumeStatsText}`,
    );
    await maybeCapture(page2, artifactsDir, 'progress_persistence_01_returning_menu_resume.png');

    // Click Resume Run -> verify Level 2 boots with 2 lives AND banked Run Score!
    await page2.getByTestId('resume-run-btn').click();
    await page2.waitForFunction(
      () => {
        const g = window.__phaserGame;
        const s = g?.scene?.getScene('GameScene');
        return Boolean(g?.scene?.isActive('GameScene') && s?.level?.id === 'level-2');
      },
      undefined,
      { timeout: 25_000 },
    );
    await stepUntilEnemies(page2, 1, 240, 35);
    await stepPhaserFrames(page2, 85, 35);

    const resumedState = await page2.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      return {
        levelId: s.level.id,
        lives: s.getLivesForTest(),
        enemies: s.getEnemiesForTest().length,
      };
    });
    assert.equal(resumedState.levelId, 'level-2');
    assert.equal(resumedState.lives, 2, 'Resumed Level 2 must restore saved 2 lives');
    assert.ok(resumedState.enemies >= 1, 'Expected active enemies rendered on resumed Level 2');
    await page2.locator('[aria-label="Lives: 2"]').waitFor({ state: 'visible' });
    await maybeCapture(page2, artifactsDir, 'progress_persistence_02_resumed_gameplay_hud.png');

    // 5. Return to Menu -> verify clicking Level 2 tile does NOT refill lives to 3/3!
    await page2.getByRole('button', { name: /Quit to menu/i }).click();
    await page2.getByTestId('resume-run-banner').waitFor({ state: 'visible' });

    await page2.click('button[title="Surface Shallows 2"]');
    await page2.waitForFunction(
      () => {
        const g = window.__phaserGame;
        const s = g?.scene?.getScene('GameScene');
        return Boolean(g?.scene?.isActive('GameScene') && s?.level?.id === 'level-2');
      },
      undefined,
      { timeout: 25_000 },
    );
    const tileLives = await page2.evaluate(() =>
      window.__phaserGame.scene.getScene('GameScene').getLivesForTest(),
    );
    assert.equal(
      tileLives,
      2,
      'Clicking the active Level 2 tile on Menu must preserve 2/3 lives rather than refilling to 3/3',
    );

    // 6. Let remaining 2 lives hit 0 -> Game Over must terminate the dead run (no zombie Resume banner on reload)!
    await page2.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      if (g.loop.raf) g.loop.raf.stop();
      let t = Math.max(g.loop.lastTime || 0, g.loop.time || 0, performance.now());
      for (let bite = 0; bite < 2; bite++) {
        for (let i = 0; i < 220 && s.getEnemiesForTest().length < 1; i++) {
          t += 40;
          g.loop.step(t);
        }
        const enemy = s.getEnemiesForTest()[0];
        if (!enemy) throw new Error('Expected enemy for Game Over test');
        enemy.visual.x = 90;
        enemy.x = 90;
        t += 20;
        g.loop.step(t);
      }
    });
    await page2.getByRole('heading', { name: /Game Over/i }).waitFor({ state: 'visible' });

    await page2.reload({ waitUntil: 'domcontentloaded' });
    await page2.waitForSelector('button[title="Surface Shallows 2"]:not([disabled])');
    assert.equal(
      await page2.getByTestId('resume-run-banner').count(),
      0,
      'Game Over must clear the dead active run so reload shows no zombie Resume banner',
    );
    assert.match(await page2.getByTestId('level-stars-1').innerText(), /★★★/);

    // 7. Mandatory Zone-End Clam Bonus gating & deterministic BonusGame seed across mid-bonus reload
    await page2.evaluate(async () => {
      const mod = await import('/src/state/runStore.ts');
      mod.useRunStore.getState().startRun();
      for (let lv = 1; lv <= 4; lv++) {
        mod.useRunStore.getState().setLevelIndex(lv);
        mod.useRunStore.getState().recordLevelWin(150, 20, 40, 40, 3);
      }
    });
    await page2.reload({ waitUntil: 'domcontentloaded' });
    await page2.waitForSelector('button[title="Surface Shallows 5"]:not([disabled])');

    // Clear Level 5 briskly via waveCursor fast-forward -> Level 6 MUST stay locked until Zone 1 Clam Bonus completes!
    await page2.click('button[title="Surface Shallows 5"]');
    await page2.waitForFunction(
      () => {
        const g = window.__phaserGame;
        const s = g?.scene?.getScene('GameScene');
        return Boolean(g?.scene?.isActive('GameScene') && s?.level?.id === 'level-5');
      },
      undefined,
      { timeout: 25_000 },
    );
    await stepUntilEnemies(page2, 1, 240, 35);
    const l5WordsToClear = await page2.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      const enemies = s.getEnemiesForTest();
      while (enemies.length > 1) {
        enemies.pop().destroy();
      }
      s.spawnSystem.waveCursor = s.waveScript.waves.length;
      return enemies[0].remainingWords ? enemies[0].remainingWords() : [enemies[0].word];
    });
    for (const w of l5WordsToClear) {
      for (const ch of w) {
        await page2.keyboard.press(ch);
        await stepPhaserFrames(page2, 1, 16.67);
      }
    }
    await stepPhaserFrames(page2, 10, 20);
    await page2.waitForSelector('h1:has-text("You Pass Level 5!")', { timeout: 5000 });

    await page2.getByRole('button', { name: /Main Menu/i }).click();
    await page2.getByTestId('resume-run-banner').waitFor({ state: 'visible' });
    assert.equal(
      await page2.locator('button[title*="complete Level 5 first"]').isDisabled(),
      true,
      'Level 6 must stay locked until mandatory Zone 1 Clam Bonus is completed',
    );

    // Enter Zone 1 Bonus via Resume Run -> snapshot clam words & pearls -> reload mid-bonus -> verify identical layout!
    await page2.getByTestId('resume-run-btn').click();
    await page2.waitForFunction(
      () => Boolean(window.__phaserGame?.scene?.isActive('BonusScene')),
      undefined,
      { timeout: 25_000 },
    );
    await stepPhaserFrames(page2, 4, 16.67);
    const bonusSnapBeforeReload = await page2.evaluate(() =>
      window.__phaserGame
        .scene.getScene('BonusScene')
        .getBonusSnapshotForTest()
        .clams.map((c) => `${c.id}:${c.word}:${c.hasPearl ? 1 : 0}`),
    );

    await page2.reload({ waitUntil: 'domcontentloaded' });
    await page2.getByTestId('resume-run-btn').waitFor({ state: 'visible' });
    await page2.getByTestId('resume-run-btn').click();
    await page2.waitForFunction(
      () => Boolean(window.__phaserGame?.scene?.isActive('BonusScene')),
      undefined,
      { timeout: 25_000 },
    );
    await stepPhaserFrames(page2, 4, 16.67);
    const bonusSnapAfterReload = await page2.evaluate(() =>
      window.__phaserGame
        .scene.getScene('BonusScene')
        .getBonusSnapshotForTest()
        .clams.map((c) => `${c.id}:${c.word}:${c.hasPearl ? 1 : 0}`),
    );
    assert.deepEqual(
      bonusSnapAfterReload,
      bonusSnapBeforeReload,
      'Mid-bonus reload + Resume Run must preserve exact deterministic pearl & letter layout',
    );

    // 8. Return to Menu -> verify non-destructive New Run & confirmed Reset Progress
    await page2.getByRole('button', { name: /Quit to menu/i }).click();
    await page2.getByTestId('resume-run-banner').waitFor({ state: 'visible' });

    // Non-destructive New Run clears active run banner but keeps unlocked levels & ★★★
    await page2.getByTestId('new-run-btn').click();
    assert.equal(
      await page2.getByTestId('resume-run-banner').count(),
      0,
      'New Run should clear active resumable run banner',
    );
    assert.equal(
      await page2.locator('button[title="Surface Shallows 2"]').isDisabled(),
      false,
      'Non-destructive New Run must keep Level 2 unlocked',
    );
    assert.match(await page2.getByTestId('level-stars-1').innerText(), /★★★/);

    // Reset Progress -> Cancel preserves unlocks -> Confirm Reset wipes back to factory state
    await page2.getByTestId('reset-progress-btn').click();
    await page2.getByTestId('reset-progress-confirm').waitFor({ state: 'visible' });
    await maybeCapture(page2, artifactsDir, 'progress_persistence_03_reset_confirmation.png');

    await page2.getByTestId('cancel-reset-progress-btn').click();
    assert.equal(await page2.getByTestId('reset-progress-confirm').count(), 0);
    assert.equal(
      await page2.locator('button[title="Surface Shallows 2"]').isDisabled(),
      false,
      'Cancelling Reset Progress must keep Level 2 unlocked',
    );

    await page2.getByTestId('reset-progress-btn').click();
    await page2.getByTestId('confirm-reset-progress-btn').click();
    assert.equal(await page2.getByTestId('reset-progress-btn').count(), 0);
    assert.equal(await page2.getByTestId('resume-run-banner').count(), 0);
    assert.match(
      await page2.getByTestId('menu-total-stars').innerText(),
      /0\s*\/\s*90\s*Campaign Stars/,
    );
    assert.equal(
      await page2.locator('button[title*="complete Level 1 first"]').isDisabled(),
      true,
      'Confirmed Reset Progress must re-lock Level 2',
    );

    assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join('; ')}`);
    console.log(
      `PASS e2e/progress-persistence.e2e.mjs — localStorage progress persistence, tab close/reopen Resume (Lv 2, score=${savedLevel1Score}, lives=2/3), New Run & confirmed Reset Progress verified`,
    );
  } finally {
    await browser.close();
    await server.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runProgressPersistenceE2E().catch((err) => {
    console.error('FAIL e2e/progress-persistence.e2e.mjs:', err);
    process.exit(1);
  });
}
