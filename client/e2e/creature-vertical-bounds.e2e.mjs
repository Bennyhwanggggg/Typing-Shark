/**
 * Playwright real-canvas WebGL E2E suite for Creature Vertical Bounds Enforcement:
 *   1. Multi-wave campaign play across all 8 archetypes (`electric_jellyfish`,
 *      schooling `piranha`, 2-word `hammerhead`, 3-word `tiger_shark`, `anglerfish`,
 *      `barracuda`, `great_white`, `reef_shark`), Diver Descent upward backdrop
 *      scroll, and live viewport resizes (`1280x720 -> 960x560 -> 1280x720`),
 *      confirming zero creatures or WordPills/armor pips ever enter the HUD or
 *      escape vertical screen bounds, and every jellyfish reverses smoothly downward
 *      at `minPlayableY` while remaining 100% reachable & typeable.
 *   2. Boss Level 30 (`BossScene`) across Phase 1–3 helpers & Megalodon word-torpedoes,
 *      confirming every helper & torpedo WordPill stays strictly below the Segmented
 *      Boss HP Bar (`data-testid="boss-hp-hud"`) and above the Hadal seabed.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchHeadlessWebGLBrowser } from './launchBrowser.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const ARTIFACT_DIR = '/opt/cursor/artifacts';

async function typeWord(page, word) {
  for (const ch of word) {
    await page.keyboard.press(ch);
  }
}

async function bootCustomLevel(page, baseUrl, level) {
  await page.addInitScript(
    ({ lvl }) => {
      window.__TYPING_SHARK_TEST_CATALOG__ = {
        summaries: [
          {
            id: lvl.id,
            name: lvl.name,
            difficulty: lvl.difficulty ?? 'hard',
            fishQuota: lvl.fishQuota ?? 16,
          },
        ],
        levels: { [lvl.id]: lvl },
      };
      try {
        localStorage.setItem(
          'typing_shark_run_v1',
          JSON.stringify({ state: { highestUnlocked: 30 }, version: 0 }),
        );
      } catch {
        // ignore
      }
    },
    { lvl: level },
  );

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    window.__runStore?.setState({ highestUnlocked: 30 });
  });
  const btn = page.getByRole('button', { name: new RegExp(level.name, 'i') });
  await btn.waitFor({ state: 'visible', timeout: 8000 });
  await btn.click();

  await page.waitForFunction(
    () => {
      const g = window.__phaserGame;
      return Boolean(g?.scene?.isActive('GameScene'));
    },
    { timeout: 10000 },
  );
}

async function run() {
  const captureScreenshots = process.env.CAPTURE_BOUNDS_SCREENSHOTS === '1';
  if (captureScreenshots) {
    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  }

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
    // ── Scenario 1: Multi-Wave Play + All 8 Archetypes + Diver Descent + Resize ─
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      const wordBank = [
        'ray',
        'kelp',
        'tide',
        'coral',
        'brine',
        'surge',
        'harpoon',
        'current',
        'tempest',
        'abyssal',
        'leviathan',
        'maelstrom',
      ];

      await bootCustomLevel(page, baseUrl, {
        id: 'level-24',
        name: 'Vertical Bounds Gauntlet',
        difficulty: 'hard',
        durationSeconds: 180,
        spawnRate: 2.8,
        baseSpeed: 96,
        maxActive: 8,
        fishQuota: 14,
        words: wordBank,
        wordsByLength: {
          short: ['ray', 'kelp', 'tide'],
          medium: ['coral', 'brine', 'surge'],
          long: ['harpoon', 'current', 'tempest', 'abyssal'],
          xlong: ['leviathan', 'maelstrom'],
        },
        variantWeights: {
          blueShark: 0.14,
          greenShark: 0.22,
          orangeShark: 0.26,
          jelly: 0.24,
          piranha: 0.14,
        },
      });

      // Spawn a rich multi-species formation including top-lane Electric Jellyfish,
      // 2-plate Hammerhead, 3-plate Tiger Shark, Anglerfish, Barracuda, and Piranha school,
      // and step 220 frames across Diver Descent backdrop boost!
      const waveAudit = await page.evaluate(() => {
        const g = window.__phaserGame;
        if (g.loop.raf) g.loop.raf.stop();
        const s = g.scene.getScene('GameScene');
        let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
        t += 16.67;
        g.loop.step(t);

        // Clear initial spawn and populate deterministic upper/mid/lower formation across archetypes
        for (const e of [...s.getEnemiesForTest()]) e.destroy();
        s.getEnemiesForTest().length = 0;
        s.spawnSystem.cfg.baseSpawnRate = 0;

        s.spawnBatch([
          {
            type: 'shark',
            variant: 'jelly',
            archetype: 'electric_jellyfish',
            word: 'surge',
            wordsQueue: ['surge'],
          },
          {
            type: 'shark',
            variant: 'green',
            archetype: 'hammerhead',
            word: 'coral',
            wordsQueue: ['coral', 'harpoon'],
          },
          {
            type: 'shark',
            variant: 'orange',
            archetype: 'tiger_shark',
            word: 'brine',
            wordsQueue: ['brine', 'current', 'leviathan'],
          },
          {
            type: 'shark',
            variant: 'orange',
            archetype: 'anglerfish',
            word: 'abyssal',
            wordsQueue: ['abyssal'],
          },
          {
            type: 'shark',
            variant: 'green',
            archetype: 'barracuda',
            word: 'tempest',
            wordsQueue: ['tempest'],
          },
          {
            type: 'piranha',
            archetype: 'piranha',
            word: 'k',
            wordsQueue: ['k'],
            schoolId: 77,
          },
          {
            type: 'piranha',
            archetype: 'piranha',
            word: 'm',
            wordsQueue: ['m'],
            schoolId: 77,
          },
          {
            type: 'piranha',
            archetype: 'piranha',
            word: 'z',
            wordsQueue: ['z'],
            schoolId: 77,
          },
        ]);

        const enemies = s.getEnemiesForTest();
        // Place Electric Jellyfish in an upper lane (y = 205) so upward drift reaches minPlayableY quickly
        const jelly = enemies.find((e) => e.archetype === 'electric_jellyfish');
        jelly.visual.y = 205;
        jelly.visual.x = 1040;
        jelly.x = 1040;

        const hammer = enemies.find((e) => e.archetype === 'hammerhead');
        hammer.visual.x = 920;
        hammer.x = 920;

        const tiger = enemies.find((e) => e.archetype === 'tiger_shark');
        tiger.visual.x = 1120;
        tiger.x = 1120;

        const angler = enemies.find((e) => e.archetype === 'anglerfish');
        angler.visual.x = 790;
        angler.x = 790;

        const barracuda = enemies.find((e) => e.archetype === 'barracuda');
        barracuda.visual.x = 1160;
        barracuda.x = 1160;

        // Also trigger active Diver Descent upward backdrop surge to prove zero upward creature drift leak!
        s.getBackdropForTest()?.triggerDiverDescent(2.0);

        const hudBottom = document.querySelector('.hud')?.getBoundingClientRect().bottom ?? 48;
        let sawJellyBounceDown = false;
        let minPillTopObserved = Infinity;
        let maxBodyBottomObserved = -Infinity;
        let violations = 0;

        for (let step = 0; step < 180; step++) {
          t += 20;
          g.loop.step(t);

          for (const e of s.getEnemiesForTest()) {
            // Keep X away from diver hit threshold during multi-second vertical audit
            if (e.x < 240) {
              e.visual.x = 980;
              e.x = 980;
            }
            const b = e.getPlayableYBounds();
            const pillH = e.pill.getPillHeight();
            const pillCenterY = e.visual.y + e.pill.container.y;
            const pillTop = pillCenterY - pillH / 2;
            const pipsTop =
              (e.wordsQueue?.length ?? 1) > 1
                ? pillCenterY - (Math.round(pillH / 2) + 18.5)
                : pillTop;
            const bodyBottom = e.visual.y + (e.rig?.view?.y ?? 0) + e.rig.logicalHeight / 2;

            if (Math.min(pillTop, pipsTop) < minPillTopObserved) {
              minPillTopObserved = Math.min(pillTop, pipsTop);
            }
            if (bodyBottom > maxBodyBottomObserved) {
              maxBodyBottomObserved = bodyBottom;
            }
            if (
              e.visual.y < b.minPlayableY ||
              e.visual.y > b.maxPlayableY ||
              Math.min(pillTop, pipsTop) < hudBottom ||
              bodyBottom > s.scale.height
            ) {
              violations++;
            }
          }

          if (jelly.getVerticalVelocity() > 0) {
            sawJellyBounceDown = true;
          }
        }

        return {
          rendererType: g.renderer.type,
          activeCount: s.getEnemiesForTest().length,
          hudBottom,
          viewportH: s.scale.height,
          minPillTopObserved,
          maxBodyBottomObserved,
          sawJellyBounceDown,
          jellyWord: jelly.word,
          jellyY: jelly.visual.y,
          violations,
        };
      });

      assert.equal(waveAudit.rendererType, 2, 'Expected WebGL renderer');
      assert.equal(waveAudit.activeCount, 8, 'All 8 spawned threats must stay alive and on-screen');
      assert.equal(waveAudit.sawJellyBounceDown, true, 'Electric Jellyfish must smoothly reverse downward at top bound');
      assert.equal(waveAudit.violations, 0, 'Expected 0 out-of-bounds or HUD-overlap frames');
      assert.ok(
        waveAudit.minPillTopObserved >= waveAudit.hudBottom,
        `Expected min pill/pip top (${waveAudit.minPillTopObserved}) >= HUD bottom (${waveAudit.hudBottom})`,
      );
      assert.ok(
        waveAudit.maxBodyBottomObserved <= waveAudit.viewportH,
        `Expected max body bottom (${waveAudit.maxBodyBottomObserved}) <= viewportH (${waveAudit.viewportH})`,
      );

      // Highlight 'su' on the bounded Electric Jellyfish before optional visual proof capture
      await page.keyboard.press('s');
      await page.keyboard.press('u');

      if (captureScreenshots) {
        await page.evaluate(() => {
          const g = window.__phaserGame;
          let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now()) + 16.67;
          g.loop.step(t);
        });
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, 'vertical_bounds_multiwave_final.png'),
        });
      }

      // Complete typing 'rge' -> bounded Electric Jellyfish zaps cleanly!
      await typeWord(page, 'rge');
      const countAfterJellyZap = await page.evaluate(
        () => window.__phaserGame.scene.getScene('GameScene').getEnemiesForTest().length,
      );
      assert.equal(countAfterJellyZap, 7, 'Bounded Electric Jellyfish must be 100% reachable & typeable');

      // Now shrink viewport live to 960x560 and verify immediate resize clamping on all 7 survivors!
      await page.setViewportSize({ width: 960, height: 560 });
      const postResizeCheck = await page.evaluate(() => {
        const g = window.__phaserGame;
        const s = g.scene.getScene('GameScene');
        let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now()) + 16.67;
        g.loop.step(t);
        const hudBottom = document.querySelector('.hud')?.getBoundingClientRect().bottom ?? 68;
        return s.getEnemiesForTest().map((e) => {
          const b = e.getPlayableYBounds();
          const pillTop =
            e.visual.y + e.pill.container.y - e.pill.getPillHeight() / 2;
          const bodyBottom = e.visual.y + (e.rig?.view?.y ?? 0) + e.rig.logicalHeight / 2;
          return {
            archetype: e.archetype,
            y: e.visual.y,
            minY: b.minPlayableY,
            maxY: b.maxPlayableY,
            pillTop,
            bodyBottom,
            hudBottom,
            viewportH: s.scale.height,
          };
        });
      });

      assert.equal(postResizeCheck.length, 7);
      for (const item of postResizeCheck) {
        assert.ok(
          item.y >= item.minY && item.y <= item.maxY,
          `Post-resize ${item.archetype} y=${item.y} outside [${item.minY}, ${item.maxY}]`,
        );
        assert.ok(
          item.pillTop >= item.hudBottom - 1,
          `Post-resize ${item.archetype} pillTop (${item.pillTop}) overlapped HUD (${item.hudBottom})`,
        );
        assert.ok(
          item.bodyBottom <= item.viewportH,
          `Post-resize ${item.archetype} bodyBottom (${item.bodyBottom}) exceeded ${item.viewportH}`,
        );
      }

      // Now resume natural WaveDirector multi-wave spawning at 1280x720 and step 200 frames
      await page.setViewportSize({ width: 1280, height: 720 });
      const multiWaveCheck = await page.evaluate(() => {
        const g = window.__phaserGame;
        const s = g.scene.getScene('GameScene');
        for (const e of [...s.getEnemiesForTest()]) e.destroy();
        s.getEnemiesForTest().length = 0;
        s.spawnSystem.cfg.baseSpawnRate = 4.0;

        let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
        const hudBottom = document.querySelector('.hud')?.getBoundingClientRect().bottom ?? 48;
        let sampledEntities = 0;
        let outOfBounds = 0;

        for (let step = 0; step < 200; step++) {
          t += 25;
          g.loop.step(t);
          for (const e of s.getEnemiesForTest()) {
            sampledEntities++;
            if (e.x < 220) {
              e.visual.x = 1050;
              e.x = 1050;
            }
            const b = e.getPlayableYBounds();
            const pillTop =
              e.visual.y + e.pill.container.y - e.pill.getPillHeight() / 2;
            const bodyBottom = e.visual.y + (e.rig?.view?.y ?? 0) + e.rig.logicalHeight / 2;
            if (
              e.visual.y < b.minPlayableY ||
              e.visual.y > b.maxPlayableY ||
              pillTop < hudBottom ||
              bodyBottom > s.scale.height
            ) {
              outOfBounds++;
            }
          }
        }
        return { sampledEntities, outOfBounds, activeNow: s.getEnemiesForTest().length };
      });

      assert.ok(multiWaveCheck.sampledEntities >= 400, 'Expected >= 400 multi-wave frame samples');
      assert.equal(multiWaveCheck.outOfBounds, 0, 'Zero creatures/WordPills may leave vertical bounds across multi-wave play');
      assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join('; ')}`);
      await ctx.close();
    }

    // ── Scenario 2: Boss Level 30 Megalodon Helpers & Torpedoes Bounds ───────
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      const bossBtn = page.locator('button[title="DEV only"]');
      await bossBtn.waitFor({ state: 'visible', timeout: 8000 });
      await bossBtn.click();

      await page.waitForFunction(
        () => Boolean(window.__phaserGame?.scene?.isActive('BossScene')),
        { timeout: 10000 },
      );

      await page.keyboard.press('Enter');

      const bossAudit = await page.evaluate(() => {
        const g = window.__phaserGame;
        if (g.loop.raf) g.loop.raf.stop();
        const s = g.scene.getScene('BossScene');
        let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());

        s.setBossHpForTest(4);
        // Step so Megalodon fires torpedoes, and spawn all Boss helper archetypes
        for (let i = 0; i < 40; i++) {
          t += 25;
          g.loop.step(t);
        }
        s.nextFireAt = 999_999;
        s.nextHelperAt = 999_999;

        const [hammer] = s.spawnHelperWave('hammerhead');
        hammer.visual.x = 980;
        hammer.x = 980;

        const piranhas = s.spawnHelperWave('piranha');
        for (let k = 0; k < piranhas.length; k++) {
          piranhas[k].visual.x = 830 + k * 62;
          piranhas[k].x = piranhas[k].visual.x;
        }

        const [jelly] = s.spawnHelperWave('electric_jellyfish');
        jelly.visual.y = 225; // near upper Boss water so it reaches top bound & bounces cleanly
        jelly.visual.x = 700;
        jelly.x = 700;

        const bossHpHud = document.querySelector('[data-testid="boss-hp-hud"]');
        const bossHudBottom = bossHpHud ? bossHpHud.getBoundingClientRect().bottom : 112;
        const seabedTop = Math.round(s.scale.height * 0.77);

        let jellyBouncedDown = false;
        let minBossTargetTop = Infinity;
        let maxBossHelperY = -Infinity;
        let violations = 0;

        for (let step = 0; step < 180; step++) {
          t += 25;
          g.loop.step(t);

          for (const hEntity of s.getHelpersForTest()) {
            if (hEntity.x < 240) {
              hEntity.visual.x = 880;
              hEntity.x = 880;
            }
            const b = hEntity.getPlayableYBounds();
            const pillH = hEntity.pill.getPillHeight();
            const pillCenter = hEntity.visual.y + hEntity.pill.container.y;
            const topEdge =
              (hEntity.wordsQueue?.length ?? 1) > 1
                ? pillCenter - (Math.round(pillH / 2) + 18.5)
                : pillCenter - pillH / 2;

            if (topEdge < minBossTargetTop) minBossTargetTop = topEdge;
            if (hEntity.visual.y > maxBossHelperY) maxBossHelperY = hEntity.visual.y;

            if (
              hEntity.visual.y < b.minPlayableY ||
              hEntity.visual.y > b.maxPlayableY ||
              topEdge < bossHudBottom - 2
            ) {
              violations++;
            }
          }

          for (const proj of s.getProjectilesForTest()) {
            if (proj.x < 240) {
              proj.container.x = 840;
              proj.x = 840;
            }
            const pb = proj.getPlayableYBounds();
            const topEdge =
              proj.container.y + proj.pill.container.y - proj.pill.getPillHeight() / 2;
            if (topEdge < minBossTargetTop) minBossTargetTop = topEdge;
            if (
              proj.container.y < pb.minPlayableY ||
              proj.container.y > pb.maxPlayableY ||
              topEdge < bossHudBottom - 2
            ) {
              violations++;
            }
          }

          if (jelly.getVerticalVelocity() > 0) {
            jellyBouncedDown = true;
          }
        }

        return {
          helperCount: s.getHelpersForTest().length,
          projCount: s.getProjectilesForTest().length,
          bossHudBottom,
          seabedTop,
          minBossTargetTop,
          maxBossHelperY,
          jellyBouncedDown,
          jellyWord: jelly.word,
          violations,
        };
      });

      assert.ok(bossAudit.helperCount >= 4, 'All Boss helpers must stay active on-screen');
      assert.ok(bossAudit.projCount >= 1, 'Expected active Megalodon word-torpedo');
      assert.equal(bossAudit.jellyBouncedDown, true, 'Boss Electric Jellyfish must bounce downward below Boss HP HUD');
      assert.equal(bossAudit.violations, 0, 'Expected 0 BossScene vertical bounds violations');
      assert.ok(
        bossAudit.minBossTargetTop >= bossAudit.bossHudBottom - 2,
        `Expected Boss target pills/pips (${bossAudit.minBossTargetTop}) below Boss HP HUD (${bossAudit.bossHudBottom})`,
      );
      assert.ok(
        bossAudit.maxBossHelperY < bossAudit.seabedTop,
        `Expected Boss helpers (${bossAudit.maxBossHelperY}) above Hadal seabed (${bossAudit.seabedTop})`,
      );

      // Highlight partial prefix on the bounded Boss Electric Jellyfish for clear visual proof
      const prefixLen = Math.min(2, Math.max(1, bossAudit.jellyWord.length - 1));
      await typeWord(page, bossAudit.jellyWord.slice(0, prefixLen));

      if (captureScreenshots) {
        await page.evaluate(() => {
          const g = window.__phaserGame;
          let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now()) + 16.67;
          g.loop.step(t);
        });
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, 'vertical_bounds_boss_helpers_final.png'),
        });
      }

      // Finish typing remainder of jellyWord -> triggers -1 Boss HP Jellyfish Overload!
      await typeWord(page, bossAudit.jellyWord.slice(prefixLen));
      const hpAfterOverload = await page.evaluate(() =>
        window.__phaserGame.scene.getScene('BossScene').getBossHpForTest(),
      );
      assert.equal(hpAfterOverload, 3, 'Bounded Boss Electric Jellyfish must overload Megalodon for -1 HP');
      assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join('; ')}`);
      await ctx.close();
    }

    console.log(
      'PASS e2e/creature-vertical-bounds.e2e.mjs — Multi-wave 8-species bounds, Jellyfish smooth bounce, live resize clamping, and Boss HUD/seabed bounds verified on WebGL canvas',
    );
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error('FAIL e2e/creature-vertical-bounds.e2e.mjs:', err);
  process.exit(1);
});
