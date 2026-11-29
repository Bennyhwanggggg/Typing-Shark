/**
 * Playwright E2E test for multi-word prefix matching in the live Phaser GameScene.
 *
 * Boots an in-process Vite dev server on an ephemeral port, launches headless
 * Chromium, injects a shared-prefix level fixture via the DEV in-memory catalog
 * hook (zero HTTP backend calls), drives real browser keystrokes, and asserts
 * both scene state and rendered Phaser word-pill Text objects across simultaneous
 * matching, narrowing, wrong-key miss preservation, Backspace widening, Tab
 * clear, and exact word completion.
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
  name: 'Prefix Reef',
  difficulty: 'easy',
  durationSeconds: 120,
  spawnRate: 4.0,
  baseSpeed: 18,
  maxActive: 4,
  fishQuota: 10,
  words: ['swim', 'shark', 'shell', 'coral'],
  wordsByLength: {
    short: ['swim'],
    medium: ['shark', 'shell', 'coral'],
    long: [],
    xlong: [],
  },
  variantWeights: {
    blueShark: 0.25,
    orangeShark: 0,
    greenShark: 0.75,
    jelly: 0,
    piranha: 0,
  },
};

const TEST_SUMMARIES = [
  { id: 'level-1', name: 'Prefix Reef', difficulty: 'easy', fishQuota: 10 },
];

async function launchBrowser() {
  return launchHeadlessWebGLBrowser();
}

/** Read live GameScene state + rendered Phaser word-pill text objects. */
async function readSceneSnapshot(page) {
  return page.evaluate(() => {
    const game = window.__phaserGame;
    const scene = game?.scene?.getScene('GameScene');
    if (!scene || !game.scene.isActive('GameScene')) {
      return null;
    }
    const enemies = scene.getEnemiesForTest().map((e) => {
      // Container children: [sprite, wordContainer]; wordContainer.list: [pillBg, typedText, remainText]
      const wordContainer = e.visual.list?.[1];
      const typedObj = wordContainer?.list?.[1];
      const remainObj = wordContainer?.list?.[2];
      const typedText = typedObj?.text ?? '';
      const typedVisible = Boolean(typedObj?.visible);
      const remainText = remainObj?.text ?? '';
      return {
        id: e.id,
        word: e.word,
        x: Math.round(e.x),
        highlightedLength: e.highlightedLength,
        typedText,
        typedVisible,
        remainText,
      };
    });
    return {
      typedPrefix: scene.getTypedPrefixForTest(),
      enemies,
      activeElementTag: document.activeElement?.tagName ?? null,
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

    // Start Level 1 from the menu
    await page.getByRole('button', { name: /Prefix Reef/i }).click();

    // Wait for Phaser GameScene to initialize, then step frames deterministically if headless RAF is slow.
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

    let snap = await readSceneSnapshot(page);
    assert.ok(snap, 'GameScene snapshot should be available');

    const uniqueWords = new Set(snap.enemies.map((e) => e.word));
    assert.equal(
      uniqueWords.size,
      4,
      `SpawnSystem should spawn all 4 unique words without duplicates; got: ${snap.enemies.map((e) => e.word).join(', ')}`,
    );

    const activeWords = snap.enemies.map((e) => e.word);
    assert.ok(
      activeWords.includes('shark') && activeWords.includes('shell') && activeWords.includes('swim') && activeWords.includes('coral'),
      `Expected shark, shell, swim, coral on screen; got: ${activeWords.join(', ')}`,
    );

    // 1. Type 's' -> ALL s-words highlight 's' simultaneously while non-s words stay at 0
    await page.keyboard.press('s');
    snap = await readSceneSnapshot(page);
    assert.equal(snap.typedPrefix, 's');
    for (const e of snap.enemies) {
      if (e.word.startsWith('s')) {
        assert.equal(e.highlightedLength, 1, `${e.word} should highlight 1 char`);
        assert.equal(e.typedText, 's', `${e.word} Phaser typedText should be "s"`);
        assert.equal(e.remainText, e.word.slice(1));
      } else {
        assert.equal(e.highlightedLength, 0, `${e.word} should remain unhighlighted`);
        assert.equal(e.typedText, '');
      }
    }

    // 2. Type 'h' -> narrows to 'sh*' ('shark', 'shell', ...); 'swim'/'surf' clears back to 0
    await page.keyboard.press('h');
    snap = await readSceneSnapshot(page);
    assert.equal(snap.typedPrefix, 'sh');
    for (const e of snap.enemies) {
      if (e.word.startsWith('sh')) {
        assert.equal(e.highlightedLength, 2, `${e.word} should highlight 2 chars`);
        assert.equal(e.typedText, 'sh');
        assert.equal(e.typedVisible, true);
      } else {
        assert.equal(e.highlightedLength, 0, `${e.word} should drop out of candidate set`);
        assert.equal(e.typedText, '');
        assert.equal(e.typedVisible, false, `${e.word} typedText must hide when empty (WebGL R6)`);
      }
    }

    // 3. Wrong key 'z' -> miss recorded, typedPrefix 'sh' and candidate highlights preserved
    await page.keyboard.press('z');
    await page.waitForTimeout(150);
    snap = await readSceneSnapshot(page);
    assert.equal(snap.typedPrefix, 'sh');
    assert.equal(snap.enemies.find((e) => e.word === 'shark')?.highlightedLength, 2);
    assert.equal(snap.enemies.find((e) => e.word === 'shell')?.highlightedLength, 2);
    const hudAfterMiss = await page.locator('.hud').innerText();
    assert.match(hudAfterMiss, /Acc:\s*66\.7%/, `Expected 2/3 accuracy (66.7%) in HUD, got: ${hudAfterMiss}`);

    // 4. Type 'a' -> narrows exclusively to 'shark'; 'shell' clears to 0
    await page.keyboard.press('a');
    snap = await readSceneSnapshot(page);
    assert.equal(snap.typedPrefix, 'sha');
    assert.equal(snap.enemies.find((e) => e.word === 'shark')?.highlightedLength, 3);
    assert.equal(snap.enemies.find((e) => e.word === 'shell')?.highlightedLength, 0);

    // 5. Backspace -> widens prefix back to 'sh', re-highlighting both 'shark' and 'shell'
    await page.keyboard.press('Backspace');
    snap = await readSceneSnapshot(page);
    assert.equal(snap.typedPrefix, 'sh');
    assert.equal(snap.enemies.find((e) => e.word === 'shark')?.highlightedLength, 2);
    assert.equal(snap.enemies.find((e) => e.word === 'shell')?.highlightedLength, 2);

    // 6. Complete 'shell' ('e', 'l', 'l') -> target 'shell' enemy zapped, typedPrefix resets to '', all highlights 0
    const targetShellId = snap.enemies.find((e) => e.word === 'shell')?.id;
    assert.ok(targetShellId !== undefined, 'Expected active "shell" enemy before completion');
    await page.keyboard.press('e');
    await page.keyboard.press('l');
    await page.keyboard.press('l');
    await page.waitForTimeout(150);
    snap = await readSceneSnapshot(page);
    assert.equal(snap.typedPrefix, '');
    assert.ok(
      !snap.enemies.some((e) => e.id === targetShellId),
      `"shell" enemy #${targetShellId} should be removed on completion`,
    );
    for (const e of snap.enemies) {
      assert.equal(e.highlightedLength, 0, `${e.word} highlight should reset after completion`);
      assert.equal(e.typedText, '');
    }
    const hudAfterKill = await page.locator('.hud').innerText();
    assert.match(hudAfterKill, /Run Score:\s*50/, `Expected Run Score: 50 after completing "shell", got: ${hudAfterKill}`);

    // 7. Tab clears entire non-empty typedPrefix without focusing HUD Quit button
    await page.keyboard.press('s');
    await page.keyboard.press('h');
    snap = await readSceneSnapshot(page);
    assert.equal(snap.typedPrefix, 'sh');
    await page.keyboard.press('Tab');
    snap = await readSceneSnapshot(page);
    assert.equal(snap.typedPrefix, '');
    assert.notEqual(snap.activeElementTag, 'BUTTON', 'Tab must not shift focus onto HUD button');

    assert.equal(pageErrors.length, 0, `Expected 0 page errors, got: ${pageErrors.map(String).join('; ')}`);
    console.log('PASS e2e/multi-word-prefix.e2e.mjs — all 7 live-canvas prefix assertions succeeded');
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error('FAIL e2e/multi-word-prefix.e2e.mjs:', err);
  process.exit(1);
});
