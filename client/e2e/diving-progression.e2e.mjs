/**
 * Playwright real-canvas E2E verification for:
 * 1. Continuous upward-scrolling diving background (`dy < 0`) on Levels 1–30
 *    with `showSeabed === false` (open deep water at bottom of viewport),
 * 2. Post-level "DIVING DEEPER..." transition screen (`DEPTH: 15m -> 35m`,
 *    ticking live depth readout, skippable via click / Space / Enter),
 * 3. Strictly darker rendered WebGL canvas water & attenuated sunlight across
 *    Levels 1 -> 15 -> 28,
 * 4. Level 30 WinScreen -> "DESCENDING TO THE OCEAN FLOOR..." -> Final Boss
 *    (`BossScene`) with `showSeabed === true` and rendered hydrothermal seabed.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { PNG } from 'pngjs';
import { launchHeadlessWebGLBrowser } from './launchBrowser.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');

function analyzeCanvasPng(buf) {
  const png = PNG.sync.read(buf);
  const { width, height, data } = png;

  // Sample central open-water band (avoiding top HUD bar) for overall water luminance
  let sumLum = 0;
  let count = 0;
  let bottomWarmVentPixels = 0;

  for (let y = Math.floor(height * 0.14); y < height; y += 2) {
    for (let x = Math.floor(width * 0.12); x < Math.floor(width * 0.88); x += 2) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      sumLum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
      count++;

      if (y >= Math.floor(height * 0.74) && r > 110 && r > b + 35) {
        bottomWarmVentPixels++;
      }
    }
  }

  return {
    avgLuminance: sumLum / Math.max(1, count),
    bottomWarmVentPixels,
  };
}

async function typeWordOnCanvas(page, word) {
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
  const addr = server.httpServer.address();
  const port = typeof addr === 'object' && addr ? addr.port : 5173;
  const baseUrl = `http://localhost:${port}`;

  const browser = await launchHeadlessWebGLBrowser();

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    // Inject lightweight 1-word-quota fixtures for Level 1 & Level 30 so real
    // typing completes levels deterministically while preserving genuine IDs.
    await page.addInitScript(() => {
      const makeTestLevel = (id, name, word) => ({
        id,
        name,
        difficulty: id === 'level-30' ? 'hard' : 'easy',
        durationSeconds: 120,
        spawnRate: 4.0,
        baseSpeed: 28,
        maxActive: 3,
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
        summaries: [
          { id: 'level-1', name: 'Surface Shallows 1', difficulty: 'easy', fishQuota: 1 },
          { id: 'level-2', name: 'Surface Shallows 2', difficulty: 'easy', fishQuota: 5 },
          { id: 'level-15', name: 'Reef Run 5', difficulty: 'medium', fishQuota: 5 },
          { id: 'level-28', name: 'Twilight Trench 8', difficulty: 'hard', fishQuota: 5 },
          { id: 'level-30', name: 'Twilight Trench 10', difficulty: 'hard', fishQuota: 1 },
        ],
        levels: {
          'level-1': makeTestLevel('level-1', 'Surface Shallows 1', 'reef'),
          'level-2': makeTestLevel('level-2', 'Surface Shallows 2', 'wave'),
          'level-15': makeTestLevel('level-15', 'Reef Run 5', 'current'),
          'level-28': makeTestLevel('level-28', 'Twilight Trench 8', 'trench'),
          'level-30': makeTestLevel('level-30', 'Twilight Trench 10', 'dive'),
        },
      };
    });

    await page.goto(baseUrl, { waitUntil: 'networkidle' });

    // ── 1. Level 1 Open-Water Dive (`showSeabed === false` + `dy < 0`) ───────
    await page.getByTitle('Surface Shallows 1').click();
    await page.waitForFunction(
      () => {
        const g = window.__phaserGame;
        const s = g?.scene?.getScene('GameScene');
        return Boolean(g?.scene?.isActive('GameScene') && s?.getEnemiesForTest()?.length >= 1);
      },
      { timeout: 10000 },
    );

    const diveMotionCheck = await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      const b = s.getBackdropForTest();
      const elems = b.getDivingElementsForTest();
      const side = elems.sideFeatures.find((f) => f.y > 220);
      const fish = elems.distantShoal.find((f) => f.y > 220);
      const bubble = elems.diveParticles.find((p) => p.kind === 'bubble' && p.y > 220);
      const before = {
        showSeabed: b.isShowingSeabed(),
        seabedTopY: b.getSeabedTopY(),
        depthProgress: b.getDepthProgress(),
        sideY: side.y,
        fishY: fish.y,
        bubbleY: bubble.y,
        scrollPx: b.getDiveScrollPx(),
      };

      let t = g.loop.now || performance.now();
      for (let i = 0; i < 12; i++) {
        t += 25;
        g.loop.step(t);
      }

      return {
        before,
        after: {
          sideY: side.y,
          fishY: fish.y,
          bubbleY: bubble.y,
          scrollPx: b.getDiveScrollPx(),
        },
      };
    });

    assert.equal(diveMotionCheck.before.showSeabed, false, 'Level 1 must not show seabed');
    assert.equal(diveMotionCheck.before.seabedTopY, null);
    assert.equal(diveMotionCheck.before.depthProgress, 0);
    assert.ok(
      diveMotionCheck.after.sideY < diveMotionCheck.before.sideY,
      'Side cliff features must scroll upward (dy < 0)',
    );
    assert.ok(
      diveMotionCheck.after.fishY < diveMotionCheck.before.fishY,
      'Distant fish shoal must move upward (dy < 0)',
    );
    assert.ok(
      diveMotionCheck.after.bubbleY < diveMotionCheck.before.bubbleY,
      'Dive bubbles must stream upward (dy < 0)',
    );
    assert.ok(diveMotionCheck.after.scrollPx > diveMotionCheck.before.scrollPx);

    const level1Shot = await page.screenshot({ type: 'png' });
    const level1Stats = analyzeCanvasPng(level1Shot);

    // ── 2. Complete Level 1 -> WinScreen -> Next Level -> "DIVING DEEPER..." ─
    const firstEnemyWord = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      return s.getEnemiesForTest()[0].word;
    });
    await typeWordOnCanvas(page, firstEnemyWord);

    await page.getByRole('button', { name: /next level/i }).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: /next level/i }).click();

    const diveOverlay = page.getByTestId('dive-transition');
    await diveOverlay.waitFor({ state: 'visible' });
    const rangeText = await page.getByTestId('dive-depth-range').innerText();
    assert.match(rangeText, /DEPTH:\s*15m\s*->\s*35m/, `Unexpected depth range: ${rangeText}`);

    // Let live depth tick briefly, then press Space to skip into Level 2
    await page.waitForTimeout(220);
    const tickedDepth = await page.getByTestId('dive-live-depth').innerText();
    assert.ok(
      Number.parseInt(tickedDepth, 10) >= 15,
      `Expected live depth >= 15m, got ${tickedDepth}`,
    );
    await page.keyboard.press(' ');

    await page.waitForFunction(
      () => {
        const g = window.__phaserGame;
        const s = g?.scene?.getScene('GameScene');
        return (
          Boolean(g?.scene?.isActive('GameScene')) &&
          (s?.getBackdropForTest()?.getDepthProgress() ?? 0) > 0
        );
      },
      { timeout: 6000 },
    );

    // ── 3. Progressive Per-Level Water Darkening (Level 1 -> 15 -> 28) ───────
    await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      // Clear enemies for clean water-column comparison across levels
      for (const e of s.getEnemiesForTest()) e.destroy();
      s.getEnemiesForTest().length = 0;
      s.getBackdropForTest().setDepthZone(1 + (14 / 29) * 5); // Level 15
      g.loop.step((g.loop.now || performance.now()) + 16.67);
    });
    const level15Shot = await page.screenshot({ type: 'png' });
    const level15Stats = analyzeCanvasPng(level15Shot);

    await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      s.getBackdropForTest().setDepthZone(1 + (27 / 29) * 5); // Level 28
      g.loop.step((g.loop.now || performance.now()) + 33.34);
    });
    const level28Shot = await page.screenshot({ type: 'png' });
    const level28Stats = analyzeCanvasPng(level28Shot);

    assert.ok(
      level1Stats.avgLuminance > level15Stats.avgLuminance + 22,
      `Level 1 (${level1Stats.avgLuminance.toFixed(1)}) must be substantially brighter than Level 15 (${level15Stats.avgLuminance.toFixed(1)})`,
    );
    assert.ok(
      level15Stats.avgLuminance > level28Stats.avgLuminance + 22,
      `Level 15 (${level15Stats.avgLuminance.toFixed(1)}) must be substantially brighter than Level 28 (${level28Stats.avgLuminance.toFixed(1)})`,
    );

    // ── 4. Level 30 Win -> Zone 6 Bonus -> "DESCENDING TO THE OCEAN FLOOR..." -> Boss Seabed ─
    await page.getByRole('button', { name: /quit/i }).click();
    await page.getByTitle('Surface Shallows 1').waitFor({ state: 'visible' });

    // Unlock Level 30 directly on the in-memory Zustand runStore in Vite dev mode
    await page.evaluate(async () => {
      const mod = await import('/src/state/runStore.ts');
      mod.useRunStore.setState({ highestUnlocked: 30, levelIndex: 30 });
    });

    await page.getByTitle('Twilight Trench 10').click();
    await page.waitForFunction(
      () => {
        const g = window.__phaserGame;
        const s = g?.scene?.getScene('GameScene');
        return Boolean(g?.scene?.isActive('GameScene') && s?.getEnemiesForTest()?.length >= 1);
      },
      { timeout: 10000 },
    );

    const lv30Seabed = await page.evaluate(() =>
      window.__phaserGame.scene.getScene('GameScene').getBackdropForTest().isShowingSeabed(),
    );
    assert.equal(lv30Seabed, false, 'Level 30 must still be open water (showSeabed === false)');

    const lv30Word = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      return s.getEnemiesForTest()[0].word;
    });
    await typeWordOnCanvas(page, lv30Word);

    const zone6BonusBtn = page.getByTestId('win-zone6-bonus-btn');
    await zone6BonusBtn.waitFor({ state: 'visible' });
    await zone6BonusBtn.click();

    await page.waitForFunction(
      () => {
        const g = window.__phaserGame;
        return Boolean(g?.scene?.isActive('BonusScene'));
      },
      undefined,
      { timeout: 15000 },
    );

    const zone6Letters = await page.evaluate(() => {
      const bs = window.__phaserGame.scene.getScene('BonusScene');
      return bs.getBonusSnapshotForTest().clams.map((c) => c.word);
    });
    for (const ch of zone6Letters) {
      await page.keyboard.press(ch);
    }
    await page.evaluate(() => {
      const g = window.__phaserGame;
      let t = g.loop.now || performance.now();
      for (let i = 0; i < 45; i++) {
        t += 25;
        g.loop.step(t);
      }
    });

    const descendBtn = page.getByRole('button', { name: /descend to ocean floor/i });
    await descendBtn.waitFor({ state: 'visible' });
    await descendBtn.click();

    await page.getByText(/descending to the ocean floor/i).waitFor({ state: 'visible' });
    // Let the ~1.75s transition auto-complete naturally into BossScene!
    await page.waitForFunction(
      () => {
        const g = window.__phaserGame;
        return Boolean(g?.scene?.isActive('BossScene'));
      },
      { timeout: 5000 },
    );

    const bossSeabedDiag = await page.evaluate(() => {
      const g = window.__phaserGame;
      const bs = g.scene.getScene('BossScene');
      const b = bs.getBackdropForTest();
      let t = g.loop.now || performance.now();
      for (let i = 0; i < 6; i++) {
        t += 25;
        g.loop.step(t);
      }
      return {
        showSeabed: b.isShowingSeabed(),
        seabedTopY: b.getSeabedTopY(),
        ventPlumes: b.getPalette().ventPlumes,
      };
    });

    assert.equal(bossSeabedDiag.showSeabed, true, 'BossScene must render ocean seabed');
    assert.equal(bossSeabedDiag.seabedTopY, Math.round(720 * 0.75));
    assert.equal(bossSeabedDiag.ventPlumes, true);

    const bossShot = await page.screenshot({ type: 'png' });
    const bossStats = analyzeCanvasPng(bossShot);
    assert.ok(
      bossStats.bottomWarmVentPixels >= 15,
      `Expected hydrothermal vent glow pixels on Boss seabed, saw ${bossStats.bottomWarmVentPixels}`,
    );

    assert.equal(
      pageErrors.length,
      0,
      `Expected 0 page errors, got: ${pageErrors.map(String).join('; ')}`,
    );
    console.log(
      'PASS e2e/diving-progression.e2e.mjs — Upward Diving Motion, Per-Level Darkening, DiveTransition & Boss Seabed verified',
    );
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error('FAIL e2e/diving-progression.e2e.mjs:', err);
  process.exit(1);
});
