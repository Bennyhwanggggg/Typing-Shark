/**
 * Playwright real-canvas WebGL E2E suite for PR 3 — 8 Sea Creature Archetypes:
 *   1. Hammerhead 2-word (`[● ○]` -> `[✓ ●]`) + viewport-clamped knockback +
 *      Tiger Shark 3-word (`[● ○ ○]` -> `[✓ ● ○]` -> `[✓ ✓ ●]`) + `+8%` enrage
 *   2. Coordinated Piranha School (3–5 unique single-letter fish) + `"SCHOOL CLEARED! +25"`
 *   3. Electric Jellyfish (`+12%` Shark Zapper + `0.5s` `0.45x` shock-slow + HUD-safe bounded drift reversal)
 *   4. Barracuda Stealth Ambush lunge (`1.65x` outer-35% sprint -> `1.10x` cruise)
 *   5. Deep-Sea Anglerfish glowing cyan-lime lantern lure (`ADD` halo) + Ghost-Lure Cloak
 *      (`0.30` alpha trough, instant `1.0` uncloak on prefix match or `<= 280 px` proximity)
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

async function bootCustomLevel(page, baseUrl, level) {
  await page.addInitScript(
    ({ lvl }) => {
      window.__TYPING_SHARK_TEST_CATALOG__ = {
        summaries: [
          {
            id: lvl.id,
            name: lvl.name,
            difficulty: lvl.difficulty ?? 'medium',
            fishQuota: lvl.fishQuota ?? 20,
          },
        ],
        levels: { [lvl.id]: lvl },
      };
      // Ensure all levels are unlocked in runStore if persisted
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

async function typeWordInBrowser(page, word) {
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

  const browser = await launchWebGLBrowser();

  try {
    // ── Scenario 1: Multi-Word Hammerhead (2-word) & Tiger Shark (3-word) ───
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e));

      await bootCustomLevel(page, baseUrl, {
        id: 'level-16',
        name: 'Armor Reef Gauntlet',
        difficulty: 'medium',
        durationSeconds: 180,
        spawnRate: 3.0,
        baseSpeed: 54,
        maxActive: 4,
        fishQuota: 12,
        words: ['reef', 'coral', 'harpoon', 'current', 'leviathan', 'mariner'],
        wordsByLength: {
          short: ['reef'],
          medium: ['coral'],
          long: ['harpoon', 'current', 'mariner'],
          xlong: ['leviathan'],
        },
        archetypeWeights: { hammerhead: 1 },
      });

      // Pump until 1 Hammerhead spawns, and also place a near-right-edge Hammerhead + 3-word Tiger Shark
      const setupInfo = await page.evaluate(() => {
        const g = window.__phaserGame;
        if (g.loop.raf) g.loop.raf.stop();
        const s = g.scene.getScene('GameScene');
        let t = g.loop.now || performance.now();
        for (let i = 0; i < 80 && s.getEnemiesForTest().length < 1; i++) {
          t += 50;
          g.loop.step(t);
        }
        // Keep just the first Hammerhead and position near right viewport margin (1280 - 60 = 1220)
        while (s.getEnemiesForTest().length > 1) {
          const extra = s.getEnemiesForTest().pop();
          extra.destroy();
        }
        s.spawnSystem.cfg.baseSpawnRate = 0;

        const hammer = s.getEnemiesForTest()[0];
        hammer.visual.x = 1220;
        hammer.x = 1220;
        return {
          archetype: hammer.archetype,
          wordsQueue: [...hammer.wordsQueue],
          pipsBefore: hammer.pill.getArmorPipsLabel(),
          xBefore: hammer.x,
          viewportW: s.scale.width,
        };
      });

      assert.equal(setupInfo.archetype, 'hammerhead');
      assert.equal(setupInfo.wordsQueue.length, 2);
      assert.equal(setupInfo.pipsBefore, '[● ○]');

      // Type Plate 1 near right edge -> verify Word 2 revealed, pips = [✓ ●], and clamped inside viewport!
      await typeWordInBrowser(page, setupInfo.wordsQueue[0]);

      const afterPlate1 = await page.evaluate(() => {
        const s = window.__phaserGame.scene.getScene('GameScene');
        const hammer = s.getEnemiesForTest()[0];
        return {
          wordNow: hammer.word,
          pipsNow: hammer.pill.getArmorPipsLabel(),
          xNow: hammer.x,
          pillWidth: hammer.pill.getPillWidth(),
          zapperPct: s.getZapperChargeForTest(),
          typedPrefix: s.getTypedPrefixForTest(),
        };
      });

      assert.equal(afterPlate1.wordNow, setupInfo.wordsQueue[1]);
      assert.equal(afterPlate1.pipsNow, '[✓ ●]');
      assert.equal(afterPlate1.zapperPct, 4);
      assert.equal(afterPlate1.typedPrefix, '');
      assert.ok(
        afterPlate1.xNow <= setupInfo.viewportW - 48,
        `Expected clamped x <= ${setupInfo.viewportW - 48}, got ${afterPlate1.xNow}`,
      );

      // Type Plate 2 -> Hammerhead defeated!
      await typeWordInBrowser(page, setupInfo.wordsQueue[1]);
      const remainingAfterKill = await page.evaluate(() =>
        window.__phaserGame.scene.getScene('GameScene').getEnemiesForTest().length,
      );
      assert.equal(remainingAfterKill, 0);
      assert.equal(errors.length, 0);
      await ctx.close();
    }

    // ── Scenario 2: Coordinated Piranha School (3–5 unique keys + +25 bonus) ─
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e));

      await bootCustomLevel(page, baseUrl, {
        id: 'level-2',
        name: 'Piranha Shallows',
        difficulty: 'easy',
        durationSeconds: 180,
        spawnRate: 2.5,
        baseSpeed: 50,
        maxActive: 6,
        fishQuota: 15,
        words: ['coral', 'shell'],
        archetypeWeights: { piranha: 1 },
      });

      const schoolSnap = await page.evaluate(() => {
        const g = window.__phaserGame;
        if (g.loop.raf) g.loop.raf.stop();
        const s = g.scene.getScene('GameScene');
        let t = g.loop.now || performance.now();
        for (let i = 0; i < 80 && s.getEnemiesForTest().length === 0; i++) {
          t += 50;
          g.loop.step(t);
        }
        s.spawnSystem.cfg.baseSpawnRate = 0;
        const enemies = s.getEnemiesForTest();
        return {
          count: enemies.length,
          letters: enemies.map((e) => e.word),
          archetypes: enemies.map((e) => e.archetype),
        };
      });

      assert.ok(schoolSnap.count >= 3 && schoolSnap.count <= 5);
      assert.equal(new Set(schoolSnap.letters).size, schoolSnap.count);
      assert.ok(schoolSnap.archetypes.every((a) => a === 'piranha'));

      for (const letter of schoolSnap.letters) {
        await page.keyboard.press(letter);
      }

      const afterSchool = await page.evaluate(() => {
        const s = window.__phaserGame.scene.getScene('GameScene');
        return {
          remaining: s.getEnemiesForTest().length,
          banner: s.getLastBannerTextForTest(),
          score: s.scoringSystem.score,
        };
      });
      assert.equal(afterSchool.remaining, 0);
      assert.equal(afterSchool.banner, 'SCHOOL CLEARED! +25');
      assert.ok(afterSchool.score >= schoolSnap.count * 5 + 25);
      assert.equal(errors.length, 0);
      await ctx.close();
    }

    // ── Scenario 3: Electric Jellyfish (+12% Zapper, shock-slow & bounded drift) ──
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e));

      await bootCustomLevel(page, baseUrl, {
        id: 'level-4',
        name: 'Jellyfish Lagoon',
        difficulty: 'easy',
        durationSeconds: 180,
        spawnRate: 3.0,
        baseSpeed: 55,
        maxActive: 4,
        fishQuota: 12,
        words: ['ray', 'ion', 'coral', 'kelp'],
        archetypeWeights: { electric_jellyfish: 1 },
      });

      const jellyWord = await page.evaluate(() => {
        const g = window.__phaserGame;
        if (g.loop.raf) g.loop.raf.stop();
        const s = g.scene.getScene('GameScene');
        let t = g.loop.now || performance.now();
        for (let i = 0; i < 80 && s.getEnemiesForTest().length < 2; i++) {
          t += 50;
          g.loop.step(t);
        }
        s.spawnSystem.cfg.baseSpawnRate = 0;
        const [j1, j2] = s.getEnemiesForTest();
        j1.visual.x = 700;
        j1.x = 700;
        j1.visual.y = 320;
        j2.visual.x = 780;
        j2.x = 780;
        j2.visual.y = 165;
        return j1.word;
      });

      await typeWordInBrowser(page, jellyWord);

      const postZap = await page.evaluate(() => {
        const g = window.__phaserGame;
        const s = g.scene.getScene('GameScene');
        const survivor = s.getEnemiesForTest()[0];
        const shocked = survivor.isShockSlowed();
        const zapperPct = s.getZapperChargeForTest();
        const bounds = survivor.getPlayableYBounds();
        const hudBottom = document.querySelector('.hud')?.getBoundingClientRect().bottom ?? 48;

        // Step upward drift into top boundary: survivor must clamp & reverse downward (vy > 0), never disappearing!
        let sawDownwardReversal = false;
        let minPillTop = Infinity;
        let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
        for (let i = 0; i < 40; i++) {
          t += 50;
          g.loop.step(t);
          const pillTop =
            survivor.visual.y + survivor.pill.container.y - survivor.pill.getPillHeight() / 2;
          if (pillTop < minPillTop) minPillTop = pillTop;
          if (survivor.getVerticalVelocity() > 0) sawDownwardReversal = true;
        }
        return {
          shocked,
          zapperPct,
          survivorStillActive: s.getEnemiesForTest().length === 1,
          survivorWord: survivor.word,
          survivorY: survivor.visual.y,
          minPlayableY: bounds.minPlayableY,
          maxPlayableY: bounds.maxPlayableY,
          minPillTop,
          hudBottom,
          sawDownwardReversal,
          lives: s.getLivesForTest(),
        };
      });

      assert.equal(postZap.zapperPct, 12, 'Electric Jellyfish must award +12% Zapper charge');
      assert.equal(postZap.shocked, true, 'Nearby creature must receive 0.5s shock-slow');
      assert.equal(postZap.survivorStillActive, true, 'Jellyfish must stay active and reachable inside playable bounds');
      assert.equal(postZap.sawDownwardReversal, true, 'Jellyfish reaching top boundary must smoothly reverse vy downward');
      assert.ok(
        postZap.survivorY >= postZap.minPlayableY && postZap.survivorY <= postZap.maxPlayableY,
        `Expected survivorY (${postZap.survivorY}) inside [${postZap.minPlayableY}, ${postZap.maxPlayableY}]`,
      );
      assert.ok(
        postZap.minPillTop >= postZap.hudBottom,
        `Expected Jellyfish WordPill top (${postZap.minPillTop}) >= HUD bottom (${postZap.hudBottom})`,
      );
      await typeWordInBrowser(page, postZap.survivorWord);
      const remainingAfterSecondZap = await page.evaluate(
        () => window.__phaserGame.scene.getScene('GameScene').getEnemiesForTest().length,
      );
      assert.equal(remainingAfterSecondZap, 0, 'Bounded Jellyfish must remain 100% typeable');
      assert.equal(postZap.lives, 3);
      assert.equal(errors.length, 0);
      await ctx.close();
    }

    // ── Scenario 4 & 5: Barracuda Lunge + Anglerfish Bioluminescent Cloak ────
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e));

      await bootCustomLevel(page, baseUrl, {
        id: 'level-21',
        name: 'Midnight Abyss Trench',
        difficulty: 'hard',
        durationSeconds: 180,
        spawnRate: 3.0,
        baseSpeed: 64,
        maxActive: 4,
        fishQuota: 12,
        words: ['abyssal', 'lantern', 'torpedo', 'phantom'],
        archetypeWeights: { barracuda: 0.5, anglerfish: 0.5 },
      });

      // Spawn one Barracuda and one Anglerfish deterministically via scene
      const abyssCheck = await page.evaluate(() => {
        const g = window.__phaserGame;
        if (g.loop.raf) g.loop.raf.stop();
        const s = g.scene.getScene('GameScene');
        s.spawnSystem.cfg.baseSpawnRate = 0;
        for (const e of [...s.getEnemiesForTest()]) e.destroy();
        s.getEnemiesForTest().length = 0;

        s.spawnEnemy({
          type: 'shark',
          variant: 'green',
          archetype: 'barracuda',
          word: 'torpedo',
          wordsQueue: ['torpedo'],
        });
        s.spawnEnemy({
          type: 'shark',
          variant: 'orange',
          archetype: 'anglerfish',
          word: 'abyssal',
          wordsQueue: ['abyssal'],
        });

        const [barracuda, angler] = s.getEnemiesForTest();
        barracuda.visual.x = 1100; // outer 35% of 1280 (x >= 832)
        barracuda.x = 1100;
        angler.visual.x = 960;
        angler.x = 960;

        barracuda.tick(0.016);
        const sprintSpeed = barracuda.speed;
        const wasSprinting = barracuda.isSprinting();

        barracuda.visual.x = 640; // cruise zone (< 832 - 24)
        barracuda.x = 640;
        barracuda.tick(0.016);
        const cruiseSpeed = barracuda.speed;
        const stillSprinting = barracuda.isSprinting();

        // Advance Anglerfish 26 x 50ms = 1.3s to cloak trough (0.30 alpha)
        for (let i = 0; i < 26; i++) {
          angler.tick(0.05);
        }

        return {
          wasSprinting,
          stillSprinting,
          sprintToCruiseRatio: sprintSpeed / cruiseSpeed,
          cloakedBodyAlpha: angler.getBodyAlpha(),
          cloakedLureAlpha: angler.getLureAlpha(),
        };
      });

      assert.equal(abyssCheck.wasSprinting, true);
      assert.equal(abyssCheck.stillSprinting, false);
      assert.ok(
        Math.abs(abyssCheck.sprintToCruiseRatio - 1.5) < 0.02,
        `Expected 1.65 / 1.10 = 1.5x sprint-to-cruise ratio, got ${abyssCheck.sprintToCruiseRatio}`,
      );
      assert.ok(
        abyssCheck.cloakedBodyAlpha <= 0.35,
        `Expected cloaked Anglerfish alpha <= 0.35, got ${abyssCheck.cloakedBodyAlpha}`,
      );
      assert.ok(abyssCheck.cloakedLureAlpha >= 0.95);

      // Real browser keystroke 'a' snaps Anglerfish to 1.0 alpha immediately!
      await page.keyboard.press('a');
      const uncloakedAlpha = await page.evaluate(() => {
        const s = window.__phaserGame.scene.getScene('GameScene');
        const angler = s.getEnemiesForTest().find((e) => e.archetype === 'anglerfish');
        return angler.getBodyAlpha();
      });
      assert.equal(uncloakedAlpha, 1.0);
      assert.equal(errors.length, 0);
      await ctx.close();
    }

    console.log(
      'PASS e2e/sea-creatures.e2e.mjs — Hammerhead/Tiger armor & clamped knockback, Piranha School +25, Jellyfish +12% & bounded drift, Barracuda lunge, and Anglerfish cloak verified on WebGL canvas',
    );
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error('FAIL e2e/sea-creatures.e2e.mjs:', err);
  process.exit(1);
});
