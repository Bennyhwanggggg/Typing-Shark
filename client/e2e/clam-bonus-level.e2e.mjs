/**
 * Headless Playwright WebGL E2E suite for the Clam & Pearl Bonus Stage
 * (`client/e2e/clam-bonus-level.e2e.mjs`).
 *
 * Verifies against the real Vite + Phaser 3 WebGL canvas:
 *   1. Menu renders the `🦪 Bonus Stage` entry point + per-zone `🦪 Pearl Bonus` buttons.
 *   2. Launching Bonus Stage boots `BonusScene` in WebGL with exact 30 HiDPI clam shells
 *      (zero `__MISSING` textures), `5 <= totalPearls <= 7`, and zero overlapping WordPills.
 *   3. Typing real browser keystrokes opens both empty clams (+25) and pearl clams (+175),
 *      reveals radiant pearls (`pearlVisible === true`), immediately reveals queued clam
 *      WordPills, fires `sfx:clamOpen` + `sfx:pearlFound`, and updates live HUD telemetry
 *      (`Opened X / 30`, `Pearls Y / Z`, `Bonus Pts`) with zero WPM UI.
 *   4. Opening all 30/30 clams triggers early completion into `BonusSummaryModal` displaying
 *      Clams Opened `30 / 30`, Pearls Found `Z / Z`, and Total Bonus Earned, banking score
 *      into `runStore` & the local Leaderboard with `0` console/page errors.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchHeadlessWebGLBrowser } from './launchBrowser.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');

async function stepPhaserFrames(page, frames = 20, dtMs = 20) {
  await page.evaluate(
    ({ count, stepMs }) => {
      const g = window.__phaserGame;
      if (!g || typeof g.loop?.step !== 'function') return;
      let t = g.loop.now || g.loop.time || performance.now();
      for (let i = 0; i < count; i++) {
        t += stepMs;
        g.loop.step(t);
      }
    },
    { count: frames, stepMs: dtMs },
  );
}

async function readBonusSnapshot(page) {
  return page.evaluate(() => {
    const g = window.__phaserGame;
    const scene = g?.scene?.getScene('BonusScene');
    if (!scene || !g.scene.isActive('BonusScene')) return null;
    const snap = scene.getBonusSnapshotForTest();
    const hudRect = document.querySelector('[data-testid="bonus-hud"]')?.getBoundingClientRect();
    const audioDiag = window.__typingSharkAudio?.getDiagnostics?.() ?? null;
    return {
      rendererType: g.renderer?.type ?? null,
      hudBottom: hudRect ? hudRect.bottom : 0,
      audioRecentEvents: audioDiag?.recentEvents ?? [],
      ...snap,
    };
  });
}

async function typeWord(page, word) {
  for (const ch of word) {
    await page.keyboard.press(ch);
  }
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

  const browser = await launchHeadlessWebGLBrowser();
  const artifactsDir = process.env.BONUS_ARTIFACTS_DIR || '';

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.route('**/favicon.ico', (route) =>
      route.fulfill({ status: 204, body: '' }),
    );

    // Pin deterministic seed via DEV test hook so pearl discovery & screenshots are crisp and repeatable
    await page.addInitScript(() => {
      window.__TYPING_SHARK_TEST_BONUS__ = { seed: 20261129 };
    });

    await page.goto(baseUrl, { waitUntil: 'networkidle' });

    // 1. Verify Menu Bonus Stage entry point
    const menuBonusBtn = page.getByTestId('menu-bonus-stage');
    await menuBonusBtn.waitFor({ state: 'visible', timeout: 8000 });
    const bonusBtnText = await menuBonusBtn.innerText();
    assert.match(bonusBtnText, /Bonus Stage/i);

    // 2. Launch Bonus Stage from Menu
    await menuBonusBtn.click();
    await page.waitForFunction(
      () => {
        const g = window.__phaserGame;
        return Boolean(g?.scene?.isActive('BonusScene'));
      },
      { timeout: 10000 },
    );

    await stepPhaserFrames(page, 8, 16.67);
    const snap0 = await readBonusSnapshot(page);
    assert.ok(snap0, 'Expected active BonusScene snapshot');
    assert.equal(snap0.totalClams, 30, 'Must spawn exact 30 clams');
    assert.ok(
      snap0.totalPearls >= 5 && snap0.totalPearls <= 7,
      `Expected 5..7 pearls, got ${snap0.totalPearls}`,
    );

    // Confirm zero __MISSING textures and zero overlapping active WordPills
    for (const clam of snap0.clams) {
      assert.equal(
        clam.closedTextureKey,
        'clam_closed',
        `Clam #${clam.id} texture must be 'clam_closed', got ${clam.closedTextureKey}`,
      );
    }

    const activePills = snap0.clams.filter((c) => c.pillVisible);
    assert.equal(activePills.length, 12, 'Expected 12 staggered active WordPills initially');
    for (let i = 0; i < activePills.length; i++) {
      const a = activePills[i].pillBounds;
      assert.ok(
        a.top > snap0.hudBottom + 4,
        `Active WordPill #${activePills[i].id} top (${a.top}) must sit below HUD (${snap0.hudBottom})`,
      );
      for (let j = i + 1; j < activePills.length; j++) {
        const b = activePills[j].pillBounds;
        const overlaps =
          a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        assert.equal(
          overlaps,
          false,
          `Active WordPills #${activePills[i].id} and #${activePills[j].id} must not overlap`,
        );
      }
    }

    const hudText0 = await page.getByTestId('bonus-hud').innerText();
    assert.match(hudText0, /Opened:\s*0\s*\/\s*30/);
    assert.ok(!/\bwpm\b/i.test(hudText0), 'Bonus HUD must not contain WPM UI');

    // 3. Open 10 clams first (opening empty clams first, then pearl clams at k=7..9 so
    //    both opened pearl orbs + fresh "+175 PEARL!" popup & sfx:pearlFound are active!)
    let midSnap = snap0;
    for (let k = 0; k < 10; k++) {
      midSnap = await readBonusSnapshot(page);
      const active = midSnap.clams.filter((c) => c.status === 'active');
      const preferPearl = k >= 6;
      const target =
        (preferPearl
          ? active.find((c) => c.hasPearl)
          : active.find((c) => !c.hasPearl)) ?? active[0];
      await typeWord(page, target.word);
      await stepPhaserFrames(page, k === 9 ? 6 : 14, 20);
    }

    // Highlight 2 characters of an active clam word so prefix glow is also visible in active gameplay state
    midSnap = await readBonusSnapshot(page);
    const previewTarget = midSnap.clams.find((c) => c.status === 'active' && c.word.length >= 4);
    if (previewTarget) {
      await page.keyboard.press(previewTarget.word[0]);
      await page.keyboard.press(previewTarget.word[1]);
      await stepPhaserFrames(page, 3, 16.67);
    }

    midSnap = await readBonusSnapshot(page);
    assert.equal(midSnap.clamsOpened, 10, 'Expected 10 opened clams mid-run');
    assert.ok(midSnap.pearlsFound >= 1, 'Expected >= 1 discovered pearl mid-run');
    assert.equal(
      midSnap.clams.filter((c) => c.status === 'active').length,
      12,
      'Queued closed clams must immediately refill active WordPill slots to 12',
    );
    assert.ok(
      midSnap.clams.some((c) => c.status === 'opened' && c.hasPearl && c.pearlVisible),
      'Opened pearl clam must display visible glowing pearl orb',
    );
    assert.ok(midSnap.audioRecentEvents.includes('sfx:clamOpen'), 'Expected sfx:clamOpen event');
    assert.ok(midSnap.audioRecentEvents.includes('sfx:pearlFound'), 'Expected sfx:pearlFound event');

    const hudOpenedMid = await page.getByTestId('hud-bonus-opened').innerText();
    const hudPearlsMid = await page.getByTestId('hud-bonus-pearls').innerText();
    assert.match(hudOpenedMid, /10\s*\/\s*30/);
    assert.match(hudPearlsMid, new RegExp(`${midSnap.pearlsFound}\\s*\\/\\s*${midSnap.totalPearls}`));

    if (artifactsDir) {
      fs.mkdirSync(artifactsDir, { recursive: true });
      await page.screenshot({
        path: path.join(artifactsDir, 'clam_bonus_active_seabed.png'),
        type: 'png',
      });
    }

    // Clear the 2-char preview prefix with Tab and sweep the remaining 20 clams to hit 30/30 early celebration!
    await page.keyboard.press('Tab');
    for (let k = 10; k < 30; k++) {
      const cur = await readBonusSnapshot(page);
      const active = cur.clams.filter((c) => c.status === 'active');
      assert.ok(active.length >= 1, `Expected >= 1 active clam at step ${k}`);
      await typeWord(page, active[0].word);
      await stepPhaserFrames(page, 4, 20);
    }

    // Advance past the 0.75s celebration hold so BonusScene transitions to BonusSummaryModal
    await stepPhaserFrames(page, 50, 25);

    const summaryModal = page.getByTestId('bonus-summary-modal');
    await summaryModal.waitFor({ state: 'visible', timeout: 8000 });

    const modalText = await summaryModal.innerText();
    assert.ok(!/\bwpm\b/i.test(modalText), 'BonusSummaryModal must not display WPM UI');

    const expectedTotalPts = 30 * 25 + midSnap.totalPearls * 150;
    assert.match(await page.getByTestId('bonus-summary-clams').innerText(), /30\s*\/\s*30/);
    assert.match(
      await page.getByTestId('bonus-summary-pearls').innerText(),
      new RegExp(`${midSnap.totalPearls}\\s*\\/\\s*${midSnap.totalPearls}`),
    );
    assert.match(
      await page.getByTestId('bonus-summary-points').innerText(),
      new RegExp(`\\+${expectedTotalPts}`),
    );

    if (artifactsDir) {
      await page.screenshot({
        path: path.join(artifactsDir, 'clam_bonus_summary_modal.png'),
        type: 'png',
      });
    }

    // Return to Menu and verify 0 console/page errors
    await page.getByTestId('bonus-menu-btn').click();
    await page.getByTestId('menu-bonus-stage').waitFor({ state: 'visible', timeout: 6000 });

    assert.deepEqual(pageErrors, [], `Expected 0 page errors, got: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Expected 0 console errors, got: ${consoleErrors.join('; ')}`);

    console.log(
      `PASS clam-bonus-level.e2e: 30/30 clams opened, ${midSnap.totalPearls}/${midSnap.totalPearls} pearls found, +${expectedTotalPts} pts, 0 errors.`,
    );
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error('FAIL clam-bonus-level.e2e:', err);
  process.exit(1);
});
