/**
 * Headless Playwright WebGL E2E suite for the Clam & Pearl Bonus Stage
 * (`client/e2e/clam-bonus.e2e.mjs`).
 *
 * Verifies against the real Vite + Phaser 3 WebGL canvas:
 *   1. Main Menu renders zero standalone `Bonus Stage` buttons or skip options.
 *   2. Clearing a zone-end level (`Level 5`, end of Zone 1) automatically routes
 *      `Next Level` into `BonusScene` in WebGL (mandatory, zero skip button).
 *   3. `BonusScene` spawns exact 24 (`<= 26`) HiDPI clam shells (`0` `__MISSING` textures),
 *      `5 <= totalPearls <= 7`, and 24 globally distinct single-character `[a-z]` badges
 *      with zero pairwise overlap.
 *   4. Pressing an empty clam's single character opens that exact clam in 1 keystroke,
 *      awards `0` points (`shellPoints === 0`, `totalBonusPoints === 0`), spawns `0`
 *      `+pts` popups, and leaves HUD Run Score unchanged; pressing a pearl clam's single
 *      character awards `+150` points, reveals the glowing pearl orb, spawns `+150 PEARL!`,
 *      and emits `sfx:pearlFound`.
 *   5. Opening all 24/24 clams triggers `BonusSummaryModal` (`0` empty points, pearl-only
 *      total, zero WPM UI, zero replay/skip buttons) and cleanly continues via
 *      `DiveTransition` into `Level 6` with carried-over pearl score intact.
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

function parseHudRunScore(text) {
  const m = /(\d+)/.exec(text);
  assert.ok(m, `Expected numeric Run Score in "${text}"`);
  return Number.parseInt(m[1], 10);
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

    // Keep all 30 genuine Menu level summaries intact; only make Level 5 & Level 6 1-fish
    // fixtures so real campaign zone-end transition runs deterministically.
    await page.addInitScript(() => {
      const makeQuickLevel = (id, name, word) => ({
        id,
        name,
        difficulty: 'easy',
        durationSeconds: 120,
        spawnRate: 4.0,
        baseSpeed: 32,
        maxActive: 2,
        fishQuota: 1,
        words: [word, 'coral', 'kelp'],
        wordsByLength: {
          short: [word],
          medium: ['coral'],
          long: ['harpoon'],
          xlong: [],
        },
        variantWeights: {
          blueShark: 1,
          orangeShark: 0,
          greenShark: 0,
          jelly: 0,
          piranha: 0,
        },
      });

      window.__TYPING_SHARK_TEST_CATALOG__ = {
        levels: {
          'level-5': makeQuickLevel('level-5', 'Surface Shallows 5', 'reef'),
          'level-6': makeQuickLevel('level-6', 'Coral Gardens 1', 'wave'),
        },
      };
      window.__TYPING_SHARK_TEST_BONUS__ = { seed: 20261130 };
    });

    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.getByTitle('Surface Shallows 1').waitFor({ state: 'visible', timeout: 8000 });

    // 1. Verify Main Menu has NO standalone Bonus Stage button anywhere
    assert.equal(
      await page.getByTestId('menu-bonus-stage').count(),
      0,
      'Main Menu must not render standalone Bonus Stage button',
    );
    const allMenuButtons = await page.locator('button').allInnerTexts();
    assert.equal(
      allMenuButtons.some((label) => /bonus/i.test(label)),
      false,
      `Main Menu buttons must not offer optional Bonus Stage: ${allMenuButtons.join(', ')}`,
    );

    if (artifactsDir) {
      fs.mkdirSync(artifactsDir, { recursive: true });
      await page.screenshot({
        path: path.join(artifactsDir, 'clam_bonus_01_menu_no_bonus_btn.png'),
        type: 'png',
      });
    }

    // 2. Unlock up to Level 5 in runStore, beat Level 5, and verify automatic mandatory Zone 1 Bonus trigger
    await page.evaluate(async () => {
      const mod = await import('/src/state/runStore.ts');
      for (let lv = 1; lv <= 4; lv++) {
        mod.useRunStore.getState().setLevelIndex(lv);
        mod.useRunStore.getState().recordLevelWin(150, 20, 40, 40, 3);
      }
      mod.useRunStore.setState({ highestUnlocked: 5, levelIndex: 5 });
    });

    await page.getByTitle('Surface Shallows 5').click();
    await page.waitForFunction(
      () => {
        const g = window.__phaserGame;
        const s = g?.scene?.getScene('GameScene');
        return Boolean(g?.scene?.isActive('GameScene') && s?.getEnemiesForTest()?.length >= 1);
      },
      undefined,
      { timeout: 15000 },
    );

    const lv5Word = await page.evaluate(
      () => window.__phaserGame.scene.getScene('GameScene').getEnemiesForTest()[0].word,
    );
    await typeWord(page, lv5Word);

    // WinScreen on Level 5 has Next Level + Zone Cleared hint, and ZERO skip-bonus buttons
    await page.getByTestId('win-bonus-milestone-hint').waitFor({ state: 'visible', timeout: 8000 });
    assert.equal(
      await page.getByRole('button', { name: /skip/i }).count(),
      0,
      'Level 5 WinScreen must not offer any skip-bonus button',
    );

    await page.getByRole('button', { name: /next level/i }).click();
    await page.waitForFunction(
      () => {
        const g = window.__phaserGame;
        return Boolean(g?.scene?.isActive('BonusScene'));
      },
      undefined,
      { timeout: 15000 },
    );

    await stepPhaserFrames(page, 8, 16.67);
    const snap0 = await readBonusSnapshot(page);
    assert.ok(snap0, 'Expected active BonusScene snapshot');
    assert.equal(snap0.zoneNumber, 1, 'Expected Zone 1 Bonus Stage after Level 5');
    assert.equal(snap0.totalClams, 24, 'Must spawn exact 24 clams (<= 26)');
    assert.ok(snap0.totalClams <= 26, 'Clam count must be <= 26');
    assert.ok(
      snap0.totalPearls >= 5 && snap0.totalPearls <= 7,
      `Expected 5..7 pearls, got ${snap0.totalPearls}`,
    );

    // Verify every clam has a unique single lowercase [a-z] character and valid texture
    const seenLetters = new Set();
    for (const clam of snap0.clams) {
      assert.equal(
        clam.closedTextureKey,
        'clam_closed',
        `Clam #${clam.id} texture must be 'clam_closed', got ${clam.closedTextureKey}`,
      );
      assert.match(
        clam.word,
        /^[a-z]$/,
        `Clam #${clam.id} prompt "${clam.word}" must be a single lowercase character`,
      );
      assert.equal(
        seenLetters.has(clam.word),
        false,
        `Duplicate clam character "${clam.word}" found on seabed`,
      );
      seenLetters.add(clam.word);
    }
    assert.equal(seenLetters.size, 24, 'All 24 clams must have distinct characters');

    const activePills = snap0.clams.filter((c) => c.pillVisible);
    assert.equal(activePills.length, 24, 'All 24 closed clams must display single-letter badges');
    for (let i = 0; i < activePills.length; i++) {
      const a = activePills[i].pillBounds;
      assert.ok(
        a.top > snap0.hudBottom + 4,
        `Active badge #${activePills[i].id} top (${a.top}) must sit below HUD (${snap0.hudBottom})`,
      );
      for (let j = i + 1; j < activePills.length; j++) {
        const b = activePills[j].pillBounds;
        const overlaps =
          a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        assert.equal(
          overlaps,
          false,
          `Active badges #${activePills[i].id} and #${activePills[j].id} must not overlap`,
        );
      }
    }

    // Verify HUD has zero skip buttons and zero WPM UI
    const hudText0 = await page.getByTestId('bonus-hud').innerText();
    assert.match(hudText0, /Opened:\s*0\s*\/\s*24/);
    assert.ok(!/\bwpm\b/i.test(hudText0), 'Bonus HUD must not contain WPM UI');
    assert.equal(
      await page.getByRole('button', { name: /skip/i }).count(),
      0,
      'Bonus Stage HUD must not offer any skip button',
    );

    if (artifactsDir) {
      await page.screenshot({
        path: path.join(artifactsDir, 'clam_bonus_02_seabed_single_letter_clams.png'),
        type: 'png',
      });
    }

    const baseRunScore = parseHudRunScore(
      await page.getByTestId('hud-bonus-run-score').innerText(),
    );

    // 3. Open 4 EMPTY clams via 1 keystroke each -> strictly 0 points, 0 popups, unchanged Run Score
    for (let k = 0; k < 4; k++) {
      const snap = await readBonusSnapshot(page);
      const emptyClam = snap.clams.find((c) => c.status === 'active' && !c.hasPearl);
      assert.ok(emptyClam, 'Expected active empty clam');
      await page.keyboard.press(emptyClam.word);
      await stepPhaserFrames(page, 6, 20);

      const afterEmpty = await readBonusSnapshot(page);
      assert.equal(afterEmpty.clamsOpened, k + 1, 'One keystroke must open exact 1 clam');
      assert.equal(afterEmpty.pearlsFound, 0);
      assert.equal(afterEmpty.shellPoints, 0, 'Empty clams must award 0 shell points');
      assert.equal(afterEmpty.totalBonusPoints, 0, 'Empty clams must award 0 bonus points');
      assert.deepEqual(
        afterEmpty.activePopups,
        [],
        `Empty clam #${emptyClam.id} must NOT spawn any +pts score popup`,
      );
    }

    assert.match(await page.getByTestId('hud-bonus-points').innerText(), /\+0\b/);
    assert.equal(
      parseHudRunScore(await page.getByTestId('hud-bonus-run-score').innerText()),
      baseRunScore,
      'HUD Run Score must remain unchanged after opening empty clams',
    );

    // 4. Open 2 PEARL clams -> +150 pts each (+300 total), glowing pearl orb, +150 PEARL! popup & SFX
    for (let p = 0; p < 2; p++) {
      const snap = await readBonusSnapshot(page);
      const pearlClam = snap.clams.find((c) => c.status === 'active' && c.hasPearl);
      assert.ok(pearlClam, 'Expected active pearl clam');
      await page.keyboard.press(pearlClam.word);
      await stepPhaserFrames(page, p === 1 ? 6 : 14, 20);
    }

    const midSnap = await readBonusSnapshot(page);
    assert.equal(midSnap.clamsOpened, 6, 'Expected 4 empty + 2 pearl = 6 opened clams');
    assert.equal(midSnap.pearlsFound, 2, 'Expected 2 discovered pearls');
    assert.equal(midSnap.shellPoints, 0);
    assert.equal(midSnap.pearlBonusPoints, 300);
    assert.equal(midSnap.totalBonusPoints, 300);
    assert.ok(
      midSnap.activePopups.some((txt) => txt === '+150 PEARL!'),
      `Expected "+150 PEARL!" floating popup, got: ${midSnap.activePopups.join(', ')}`,
    );
    assert.ok(
      midSnap.clams.some((c) => c.status === 'opened' && c.hasPearl && c.pearlVisible),
      'Opened pearl clam must display visible glowing pearl orb',
    );
    assert.ok(midSnap.audioRecentEvents.includes('sfx:clamOpen'), 'Expected sfx:clamOpen event');
    assert.ok(midSnap.audioRecentEvents.includes('sfx:pearlFound'), 'Expected sfx:pearlFound event');

    assert.match(await page.getByTestId('hud-bonus-opened').innerText(), /6\s*\/\s*24/);
    assert.match(
      await page.getByTestId('hud-bonus-pearls').innerText(),
      new RegExp(`2\\s*\\/\\s*${midSnap.totalPearls}`),
    );
    assert.match(await page.getByTestId('hud-bonus-points').innerText(), /\+300\b/);
    assert.equal(
      parseHudRunScore(await page.getByTestId('hud-bonus-run-score').innerText()),
      baseRunScore + 300,
    );

    if (artifactsDir) {
      await page.screenshot({
        path: path.join(artifactsDir, 'clam_bonus_03_empty_vs_pearl_zero_empty_pts.png'),
        type: 'png',
      });
    }

    // 5. Sweep all remaining active clams until 24/24 are opened -> BonusSummaryModal
    for (let guard = 0; guard < 48; guard++) {
      const cur = await readBonusSnapshot(page);
      if (!cur) break;
      const active = cur.clams.filter((c) => c.status === 'active');
      if (active.length === 0) break;
      await page.keyboard.press(active[0].word);
      await stepPhaserFrames(page, 4, 20);
    }

    // Advance past the 0.75s celebration hold so BonusScene transitions to BonusSummaryModal
    await stepPhaserFrames(page, 65, 25);

    const summaryModal = page.getByTestId('bonus-summary-modal');
    await summaryModal.waitFor({ state: 'visible', timeout: 8000 });

    const modalText = await summaryModal.innerText();
    assert.ok(!/\bwpm\b/i.test(modalText), 'BonusSummaryModal must not display WPM UI');
    assert.equal(
      await page.getByTestId('bonus-replay-btn').count(),
      0,
      'BonusSummaryModal must not offer standalone Play Bonus Again button',
    );

    const expectedPearlPts = midSnap.totalPearls * 150;
    const expectedRunTotal = baseRunScore + expectedPearlPts;

    const summaryClamsText = await page.getByTestId('bonus-summary-clams').innerText();
    assert.match(summaryClamsText, /24\s*\/\s*24/);
    assert.match(summaryClamsText, /Empty clams:\s*0 pts/i);
    assert.match(
      await page.getByTestId('bonus-summary-pearls').innerText(),
      new RegExp(`${midSnap.totalPearls}\\s*\\/\\s*${midSnap.totalPearls}`),
    );
    assert.match(
      await page.getByTestId('bonus-summary-points').innerText(),
      new RegExp(`\\+${expectedPearlPts}\\b`),
    );
    assert.match(
      await page.getByTestId('bonus-summary-run-total').innerText(),
      new RegExp(`\\b${expectedRunTotal}\\b`),
    );

    if (artifactsDir) {
      await page.screenshot({
        path: path.join(artifactsDir, 'clam_bonus_04_summary_modal.png'),
        type: 'png',
      });
    }

    // 6. Continue cleanly after BonusSummaryModal -> DiveTransition -> Level 6 with score carry-over
    const continueBtn = page.getByTestId('bonus-continue-btn');
    assert.match(await continueBtn.innerText(), /Continue to Level 6/i);
    // CI flake guard: Enter is the canonical continue control for this modal and
    // avoids occasional Playwright "stable element" timing races on animated canvases.
    await page.keyboard.press('Enter');

    const diveOverlay = page.getByTestId('dive-transition');
    await diveOverlay.waitFor({ state: 'visible', timeout: 8000 });
    await page.keyboard.press('Space');

    await page.waitForFunction(
      () => {
        const g = window.__phaserGame;
        const s = g?.scene?.getScene('GameScene');
        return Boolean(g?.scene?.isActive('GameScene') && s?.level?.id === 'level-6');
      },
      undefined,
      { timeout: 20000 },
    );

    const bankedRunScore = await page.evaluate(async () => {
      const mod = await import('/src/state/runStore.ts');
      return mod.useRunStore.getState().score;
    });
    assert.equal(
      bankedRunScore,
      expectedRunTotal,
      'Run score entering Level 6 must equal baseRunScore + pearl-only bonus points',
    );

    assert.deepEqual(pageErrors, [], `Expected 0 page errors, got: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Expected 0 console errors, got: ${consoleErrors.join('; ')}`);

    console.log(
      `PASS clam-bonus.e2e: mandatory Zone 1 bonus (L5 -> 24 single-letter clams -> 0 empty pts / +${expectedPearlPts} pearl pts -> L6), 0 errors.`,
    );
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error('FAIL clam-bonus.e2e:', err);
  process.exit(1);
});
