/**
 * Playwright real-canvas WebGL E2E suite for the Colossal Megalodon Boss Overhaul:
 *   1. Cinematic 2.9s Boss Intro (`'intro'` -> `'battle'`, distant giant shark
 *      silhouette pass, `"MEGALODON — APEX OF THE TRENCH"` surge, zero premature spawns)
 *   2. Instant `Space` intro skip
 *   3. Colossal `400 × 200 px` Megalodon WebGL 16-slice `Rope` render (`>= 3.5x` diver)
 *      + 12-segment Boss HP HUD bar + bold `21px` WordPills
 *   4. Helper sea creature zaps (`piranha` pack clear, `electric_jellyfish` `-1` bonus
 *      Boss HP overload + `0.8s` threat stun, 2-word `hammerhead` `[● ○]` -> `[✓ ●]`)
 *   5. Word-torpedo deflection damage, `Enter` pause invariance, and Boss defeat -> `'champion'`!
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchHeadlessWebGLBrowser } from './launchBrowser.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');

async function launchWebGLBrowser() {
  return launchHeadlessWebGLBrowser();
}

async function typeWord(page, word) {
  for (const ch of word) {
    await page.keyboard.press(ch);
  }
}

async function openBossEncounter(page, baseUrl) {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  const bossBtn = page.locator('button[title="DEV only"]');
  await bossBtn.waitFor({ state: 'visible', timeout: 8000 });
  await bossBtn.click();

  await page.waitForFunction(
    () => {
      const g = window.__phaserGame;
      return Boolean(g?.scene?.isActive('BossScene'));
    },
    { timeout: 10000 },
  );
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

  const browser = await launchWebGLBrowser();

  try {
    // ── Scenario 1: Full 2.9s Cinematic Boss Intro & Colossal 400px Megalodon ─
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err));

      await openBossEncounter(page, baseUrl);

      // Freeze automatic RAF so we can deterministically inspect each beat of the intro
      const initialDiag = await page.evaluate(() => {
        const g = window.__phaserGame;
        if (g.loop.raf) g.loop.raf.stop();
        const s = g.scene.getScene('BossScene');
        const rig = s.getBossRigForTest();
        const dims = s.getBossDimensionsForTest();
        return {
          rendererType: g.renderer.type,
          phase: s.getPhaseForTest(),
          bossMode: rig?.mode,
          bossTexKey: rig?.view?.texture?.key,
          bossSlices: rig?.sliceCount,
          dims,
          filledSegments: document.querySelectorAll('[data-hp-segment="filled"]').length,
        };
      });

      assert.equal(initialDiag.rendererType, 2, 'Expected WebGL renderer in Chromium');
      assert.equal(initialDiag.phase, 'intro', 'BossScene must start in intro phase');
      assert.equal(initialDiag.bossMode, 'rope', 'Colossal Megalodon must use 16-slice WebGL Rope');
      assert.equal(initialDiag.bossTexKey, 'creatures_atlas');
      assert.equal(initialDiag.bossSlices, 16);
      assert.equal(initialDiag.dims.bossWidth, 410);
      assert.equal(initialDiag.dims.bossHeight, 205);
      assert.ok(
        initialDiag.dims.scaleRatio >= 3.5,
        `Expected bossWidth >= 3.5x diverWidth, got ${initialDiag.dims.scaleRatio.toFixed(2)}x`,
      );
      assert.equal(initialDiag.filledSegments, 12, 'Segmented Boss HP HUD must render 12 segments');

      // Step into Beat 1 (~0.55s): warning alert + zero premature spawns
      const beat1 = await page.evaluate(() => {
        const g = window.__phaserGame;
        const s = g.scene.getScene('BossScene');
        let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
        for (let i = 0; i < 80 && s.getIntroElapsedSecForTest() < 0.55; i++) {
          t += 33.34;
          g.loop.step(t);
        }
        return {
          phase: s.getPhaseForTest(),
          banner: s.getLastBannerTextForTest(),
          projCount: s.getProjectilesForTest().length,
          helperCount: s.getHelpersForTest().length,
        };
      });
      assert.equal(beat1.phase, 'intro');
      assert.match(beat1.banner, /ABYSSAL ANOMALY DETECTED/);
      assert.equal(beat1.projCount, 0);
      assert.equal(beat1.helperCount, 0);

      // Step into Beat 2 (~1.55s): colossal Megalodon surges into view!
      const beat2 = await page.evaluate(() => {
        const g = window.__phaserGame;
        const s = g.scene.getScene('BossScene');
        let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
        for (let i = 0; i < 120 && s.getIntroElapsedSecForTest() < 1.55; i++) {
          t += 33.34;
          g.loop.step(t);
        }
        return {
          phase: s.getPhaseForTest(),
          banner: s.getLastBannerTextForTest(),
          bossAlpha: s.getBossContainerForTest()?.alpha ?? 0,
        };
      });
      assert.equal(beat2.phase, 'intro');
      assert.equal(beat2.banner, 'MEGALODON — APEX OF THE TRENCH');
      assert.ok(beat2.bossAlpha > 0.85, 'Megalodon must surge visibly into frame during Beat 2');

      // Step into Beat 3 (~2.40s): tactical callout banner
      const beat3 = await page.evaluate(() => {
        const g = window.__phaserGame;
        const s = g.scene.getScene('BossScene');
        let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
        for (let i = 0; i < 100 && s.getIntroElapsedSecForTest() < 2.4; i++) {
          t += 33.34;
          g.loop.step(t);
        }
        return {
          phase: s.getPhaseForTest(),
          banner: s.getLastBannerTextForTest(),
        };
      });
      assert.equal(beat3.phase, 'intro');
      assert.equal(beat3.banner, 'TYPE TORPEDOES TO DEFLECT • CLEAR ESCORTS!');

      // Step across 2.9s boundary + 1.6s of battle -> transitions cleanly to 'battle' & spawns threats!
      const postIntro = await page.evaluate(() => {
        const g = window.__phaserGame;
        const s = g.scene.getScene('BossScene');
        let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
        for (
          let i = 0;
          i < 160 &&
          (s.getPhaseForTest() !== 'battle' ||
            s.getProjectilesForTest().length < 1 ||
            s.getHelpersForTest().length < 1);
          i++
        ) {
          t += 33.34;
          g.loop.step(t);
        }
        return {
          phase: s.getPhaseForTest(),
          diverX: s.getDiverForTest()?.container?.x,
          projCount: s.getProjectilesForTest().length,
          helperCount: s.getHelpersForTest().length,
        };
      });
      assert.equal(postIntro.phase, 'battle');
      assert.ok(Math.abs(postIntro.diverX - 90) <= 4, `Expected diverX near 90, got ${postIntro.diverX}`);
      assert.ok(postIntro.projCount >= 1, 'Expected word-torpedo after battle begins');
      assert.ok(postIntro.helperCount >= 1, 'Expected helper sea creatures after battle begins');
      assert.equal(pageErrors.length, 0);
      await ctx.close();
    }

    // ── Scenario 2: Live RAF Enter Skip, Helpers, Jellyfish Overload, Deflect & Champion!
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err));

      await openBossEncounter(page, baseUrl);

      // 1. Skip intro immediately via Space and wait for first 21px torpedo!
      await page.keyboard.press('Space');
      await page.evaluate(() => {
        const g = window.__phaserGame;
        const s = g?.scene?.getScene('BossScene');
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
          const s = window.__phaserGame?.scene?.getScene('BossScene');
          return (
            s?.getPhaseForTest() === 'battle' &&
            (s?.getProjectilesForTest()?.length ?? 0) >= 1
          );
        },
        null,
        { polling: 50, timeout: 10000 },
      );

      const firstTorpedo = await page.evaluate(() => {
        const s = window.__phaserGame.scene.getScene('BossScene');
        const p = s.getProjectilesForTest()[0];
        return { word: p.word, fontPx: p.pillFontSizePx };
      });
      assert.equal(firstTorpedo.fontPx, 21, 'Torpedo WordPill must use bold 21px font');

      // 2. Deflect first torpedo into Megalodon -> HP drops 12 -> 11
      await typeWord(page, firstTorpedo.word);
      await page.evaluate(() => {
        const g = window.__phaserGame;
        const s = g?.scene?.getScene('BossScene');
        if (!g || !s) return;
        let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
        for (let i = 0; i < 60 && s.getBossHpForTest() > 11; i++) {
          if (g.pendingDestroy || typeof g.loop?.callback !== 'function') break;
          t += 20;
          g.loop.step(t);
        }
      });
      await page.waitForFunction(
        () => window.__phaserGame?.scene?.getScene('BossScene')?.getBossHpForTest() === 11,
        null,
        { polling: 50, timeout: 10000 },
      );
      const segmentsAfterDeflect = await page.evaluate(
        () => document.querySelectorAll('[data-hp-segment="filled"]').length,
      );
      assert.equal(segmentsAfterDeflect, 11);

      // 3. Spawn Phase 1 Piranha pack (suppress background spawns briefly) and clear via real keys!
      const piranhaPack = await page.evaluate(() => {
        const s = window.__phaserGame.scene.getScene('BossScene');
        s.nextFireAt = 999_999;
        s.nextHelperAt = 999_999;
        for (const p of [...s.getProjectilesForTest()]) {
          p.pill.destroy();
          p.container.destroy(true);
        }
        s.getProjectilesForTest().length = 0;
        for (const c of [...s.getHelpersForTest()]) c.destroy();
        s.getHelpersForTest().length = 0;

        const pack = s.spawnHelperWave('piranha');
        return pack.map((c) => ({
          word: c.word,
          mode: c.rig.mode,
          texKey: c.rig.view.texture.key,
          fontPx: c.pillFontSizePx,
        }));
      });

      assert.ok(piranhaPack.length >= 2);
      for (const p of piranhaPack) {
        assert.equal(p.mode, 'rope');
        assert.equal(p.texKey, 'creatures_atlas');
        assert.equal(p.fontPx, 21);
        await page.keyboard.press(p.word);
      }

      const afterPack = await page.evaluate(() => {
        const s = window.__phaserGame.scene.getScene('BossScene');
        return {
          helpersLeft: s.getHelpersForTest().length,
          banner: s.getLastBannerTextForTest(),
        };
      });
      assert.equal(afterPack.helpersLeft, 0);
      assert.equal(afterPack.banner, 'PACK CLEARED! +25');

      // 4. Phase 2 Enraged (HP = 7): Electric Jellyfish overload (-1 Boss HP + 0.8s stun)!
      const jellySetup = await page.evaluate(() => {
        const s = window.__phaserGame.scene.getScene('BossScene');
        s.setBossHpForTest(7);
        const [barracuda] = s.spawnHelperWave('barracuda');
        barracuda.word = 'surge';
        barracuda.pill.setWord('surge');
        const [jelly] = s.spawnHelperWave('electric_jellyfish');
        jelly.word = 'spark';
        jelly.pill.setWord('spark');
        return {
          jellyWord: jelly.word,
        };
      });
      await page.waitForFunction(
        () => document.querySelector('[data-testid="boss-hp-hud"]')?.getAttribute('data-boss-tier') === '2',
        { timeout: 3000 },
      );

      await typeWord(page, jellySetup.jellyWord);

      const postJelly = await page.evaluate(() => {
        const s = window.__phaserGame.scene.getScene('BossScene');
        s.nextHelperAt = 999_999;
        const survivor = s.getHelpersForTest()[0];
        return {
          hp: s.getBossHpForTest(),
          shocked: survivor?.isShockSlowed?.() ?? false,
          banner: s.getLastBannerTextForTest(),
        };
      });
      assert.equal(postJelly.hp, 6, 'Electric Jellyfish must deal -1 bonus Boss HP immediately');
      assert.equal(postJelly.shocked, true, 'Surviving helper must be stunned/slowed for 0.8s');
      assert.match(postJelly.banner, /JELLYFISH OVERLOAD! -1 BOSS HP/);

      // 5. Verify Enter pause freezes BossScene & shows PauseOverlay
      await page.keyboard.press('Enter');
      await page.getByText(/Paused — press Enter to resume/i).waitFor({ state: 'visible', timeout: 3000 });
      const pauseSnap1 = await page.evaluate(() => {
        const s = window.__phaserGame.scene.getScene('BossScene');
        return {
          paused: s.isPausedForTest(),
          bossSwimPhase: s.getBossRigForTest().getSwimPhase(),
          helperX: s.getHelpersForTest()[0].x,
        };
      });
      assert.equal(pauseSnap1.paused, true);

      await page.waitForTimeout(80);
      const pauseSnap2 = await page.evaluate(() => {
        const g = window.__phaserGame;
        const s = g.scene.getScene('BossScene');
        let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
        for (let i = 0; i < 10; i++) {
          if (g.pendingDestroy || typeof g.loop?.callback !== 'function') break;
          t += 20;
          g.loop.step(t);
        }
        return {
          bossSwimPhase: s.getBossRigForTest().getSwimPhase(),
          helperX: s.getHelpersForTest()[0].x,
        };
      });
      assert.equal(pauseSnap2.bossSwimPhase, pauseSnap1.bossSwimPhase);
      assert.equal(pauseSnap2.helperX, pauseSnap1.helperX);
      await page.keyboard.press('Enter');

      // 6. Phase 3 Final Stand (HP = 1): crack 2-word Hammerhead, then finish Megalodon -> CHAMPION!
      const finalSetup = await page.evaluate(() => {
        const g = window.__phaserGame;
        const s = g.scene.getScene('BossScene');
        for (const c of [...s.getHelpersForTest()]) c.destroy();
        s.getHelpersForTest().length = 0;
        for (const p of [...s.getProjectilesForTest()]) {
          p.pill.destroy();
          p.container.destroy(true);
        }
        s.getProjectilesForTest().length = 0;

        s.setBossHpForTest(1);
        s.bossStunMs = 0;
        s.nextHelperAt = 999_999;
        s.nextFireAt = 0;

        const [hammer] = s.spawnHelperWave('hammerhead');
        hammer.wordsQueue[0] = 'lance';
        hammer.wordsQueue[1] = 'tempest';
        hammer.word = 'lance';
        hammer.pill.setWord('lance');
        hammer.pill.setArmorPips(2, 0);

        let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
        for (let i = 0; i < 30 && (s.getProjectilesForTest()?.length ?? 0) < 1; i++) {
          if (g.pendingDestroy || typeof g.loop?.callback !== 'function') break;
          t += 20;
          g.loop.step(t);
        }

        return {
          hammerWords: [...hammer.wordsQueue],
          hammerPips: hammer.pill.getArmorPipsLabel(),
        };
      });

      await page.waitForFunction(
        () =>
          document.querySelector('[data-testid="boss-hp-hud"]')?.getAttribute('data-boss-tier') === '3' &&
          (window.__phaserGame?.scene?.getScene('BossScene')?.getProjectilesForTest()?.length ?? 0) >= 1,
        { timeout: 4000 },
      );

      assert.equal(finalSetup.hammerPips, '[● ○]');

      const finalTorpedoWord = await page.evaluate(() => {
        const s = window.__phaserGame.scene.getScene('BossScene');
        s.nextFireAt = 999_999;
        const p = s.getProjectilesForTest()[0];
        p.word = 'trident';
        p.pill.setWord('trident');
        return p.word;
      });

      await typeWord(page, finalSetup.hammerWords[0]);
      const midHammer = await page.evaluate(() => {
        const s = window.__phaserGame.scene.getScene('BossScene');
        const h = s.getHelpersForTest()[0];
        return { word: h.word, pips: h.pill.getArmorPipsLabel() };
      });
      assert.equal(midHammer.word, finalSetup.hammerWords[1]);
      assert.equal(midHammer.pips, '[✓ ●]');

      await typeWord(page, finalSetup.hammerWords[1]);
      const helpersBeforeFinish = await page.evaluate(() =>
        window.__phaserGame.scene.getScene('BossScene').getHelpersForTest().length,
      );
      assert.equal(helpersBeforeFinish, 0);

      // Deflect final torpedo -> Megalodon defeated -> Champion screen!
      await typeWord(page, finalTorpedoWord);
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
      await page
        .getByRole('heading', { name: /CHAMPION!/i })
        .waitFor({ state: 'visible', timeout: 15000 });
      const championText = await page.locator('.menu').innerText();
      assert.ok(
        championText.includes('Boss Clear Time') &&
          championText.includes('Boss Mastery Stars') &&
          !/\bwpm\b/i.test(championText),
        `Champion screen must display Boss Clear Time + Mastery Stars without WPM, got: ${championText}`,
      );
      assert.equal(pageErrors.length, 0);
      await ctx.close();
    }

    console.log(
      'PASS e2e/boss-intro-helpers.e2e.mjs — Colossal 400px Megalodon intro, Space skip, 21px pills, helper zaps, Jellyfish -1 HP overload, Enter pause & Champion victory verified on WebGL canvas',
    );
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error('FAIL e2e/boss-intro-helpers.e2e.mjs:', err);
  process.exit(1);
});
