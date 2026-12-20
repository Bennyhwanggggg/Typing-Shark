/**
 * Playwright real-canvas WebGL E2E suite for Keyboard Assist Mode:
 *   1. Default OFF setting, enabling/disabling from Menu, and localStorage persistence across reload.
 *   2. Dedicated docked layout below the gameplay viewport with ZERO bounding-box overlap
 *      between canvas / HUD / Boss HP bar and the keyboard dock, and ZERO page scrollbars
 *      across 1280x720 and 1440x900 viewports (Adventure, Megalodon Boss, and Clam Bonus).
 *   3. Live key + finger highlight updates as the player types a target word (expected next key,
 *      correct key press, wrong key press, F/J homing markers, and left/right SVG hand guides).
 *   4. Live toggling mid-game (HUD button) and during pause (PauseOverlay) without resetting the run.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchHeadlessWebGLBrowser } from './launchBrowser.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');

function rectsOverlap(a, b) {
  if (!a || !b) return false;
  return (
    a.x < b.x + b.width - 0.5 &&
    a.x + a.width > b.x + 0.5 &&
    a.y < b.y + b.height - 0.5 &&
    a.y + a.height > b.y + 0.5
  );
}

async function stepPhaserFrames(page, frames = 15, dtMs = 25) {
  await page.evaluate(
    ({ count, step }) => {
      const g = window.__phaserGame;
      if (!g?.loop || typeof g.loop.step !== 'function') return;
      if (g.loop.raf) g.loop.raf.stop();
      let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
      for (let i = 0; i < count; i++) {
        if (g.pendingDestroy || typeof g.loop?.callback !== 'function') break;
        t += step;
        g.loop.step(t);
      }
    },
    { count: frames, step: dtMs },
  );
}

async function assertDockedLayoutClean(page, viewportW, viewportH, label) {
  await page.setViewportSize({ width: viewportW, height: viewportH });
  await page.waitForFunction(
    () => {
      const vp = document.querySelector('[data-testid="gameplay-viewport"]');
      const g = window.__phaserGame;
      if (!vp || !g?.scale) return false;
      const r = vp.getBoundingClientRect();
      return (
        Math.abs(g.scale.width - r.width) <= 4 &&
        Math.abs(g.scale.height - r.height) <= 4
      );
    },
    { timeout: 4000 },
  );
  await stepPhaserFrames(page, 4, 20);

  const metrics = await page.evaluate(() => {
    const hud = document.querySelector('.hud');
    const canvas = document.querySelector('canvas');
    const viewport = document.querySelector('[data-testid="gameplay-viewport"]');
    const dock = document.querySelector('[data-testid="keyboard-assist-dock"]');
    const keyboard = document.querySelector('[data-testid="ka-keyboard"]');
    const handOverlay = document.querySelector('[data-testid="ka-hand-overlay"]');
    const palmLeft = document.querySelector('[data-testid="palm-left"]');
    const palmRight = document.querySelector('[data-testid="palm-right"]');
    const palmLabelLeft = document.querySelector('[data-testid="palm-label-left"]');
    const palmLabelRight = document.querySelector('[data-testid="palm-label-right"]');
    const bossHp = document.querySelector('[data-testid="boss-hp-hud"]');
    const g = window.__phaserGame;
    return {
      innerW: window.innerWidth,
      innerH: window.innerHeight,
      scrollW: document.documentElement.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
      hudBox: hud?.getBoundingClientRect().toJSON() ?? null,
      canvasBox: canvas?.getBoundingClientRect().toJSON() ?? null,
      viewportBox: viewport?.getBoundingClientRect().toJSON() ?? null,
      dockBox: dock?.getBoundingClientRect().toJSON() ?? null,
      keyboardBox: keyboard?.getBoundingClientRect().toJSON() ?? null,
      handOverlayBox: handOverlay?.getBoundingClientRect().toJSON() ?? null,
      palmLeftBox: palmLeft?.getBoundingClientRect().toJSON() ?? null,
      palmRightBox: palmRight?.getBoundingClientRect().toJSON() ?? null,
      palmLabelLeftBox: palmLabelLeft?.getBoundingClientRect().toJSON() ?? null,
      palmLabelRightBox: palmLabelRight?.getBoundingClientRect().toJSON() ?? null,
      handOverlayPointerEvents: handOverlay
        ? getComputedStyle(handOverlay).pointerEvents
        : null,
      bossHpBox: bossHp?.getBoundingClientRect().toJSON() ?? null,
      phaserScaleW: g?.scale?.width ?? 0,
      phaserScaleH: g?.scale?.height ?? 0,
    };
  });

  assert.ok(metrics.dockBox && metrics.dockBox.height > 120, `${label}: dock must be visible`);
  assert.ok(metrics.canvasBox && metrics.canvasBox.height > 300, `${label}: canvas must be visible`);
  assert.ok(metrics.hudBox && metrics.hudBox.height > 20, `${label}: HUD must be visible`);
  assert.ok(metrics.keyboardBox && metrics.handOverlayBox, `${label}: keyboard and hand overlay must exist`);
  assert.ok(
    metrics.palmLeftBox && metrics.palmRightBox && metrics.palmLabelLeftBox && metrics.palmLabelRightBox,
    `${label}: palm silhouettes and L/R labels must render`,
  );

  // Hand overlay SVG must sit directly on top of the QWERTY keyboard with pointer-events: none
  assert.equal(
    metrics.handOverlayPointerEvents,
    'none',
    `${label}: hand overlay SVG must have pointer-events: none`,
  );
  assert.ok(
    Math.abs(metrics.handOverlayBox.left - metrics.keyboardBox.left) <= 2 &&
      Math.abs(metrics.handOverlayBox.right - metrics.keyboardBox.right) <= 2 &&
      Math.abs(metrics.handOverlayBox.top - metrics.keyboardBox.top) <= 2 &&
      metrics.handOverlayBox.bottom >= metrics.keyboardBox.bottom - 2 &&
      metrics.handOverlayBox.bottom <= metrics.dockBox.bottom + 0.5 &&
      metrics.handOverlayBox.bottom <= metrics.innerH + 0.5,
    `${label} @ ${viewportW}x${viewportH}: hand overlay (${JSON.stringify(metrics.handOverlayBox)}) must directly overlay keyboard (${JSON.stringify(metrics.keyboardBox)}) inside dock & viewport`,
  );

  // Zero bottom clipping on palm strokes & L/R palm labels inside SVG viewBox, dock, and viewport
  for (const [partName, box] of [
    ['palm-left', metrics.palmLeftBox],
    ['palm-right', metrics.palmRightBox],
    ['palm-label-left', metrics.palmLabelLeftBox],
    ['palm-label-right', metrics.palmLabelRightBox],
  ]) {
    assert.ok(
      box.bottom <= metrics.handOverlayBox.bottom - 1 &&
        box.bottom <= metrics.dockBox.bottom - 1 &&
        box.bottom <= metrics.innerH - 1,
      `${label} @ ${viewportW}x${viewportH}: ${partName} bottom (${box.bottom.toFixed(1)}) must stay strictly inside overlay (${metrics.handOverlayBox.bottom.toFixed(1)}), dock (${metrics.dockBox.bottom.toFixed(1)}), and viewport (${metrics.innerH})`,
    );
  }

  // Zero page scrollbars
  assert.ok(
    metrics.scrollH <= metrics.innerH + 1,
    `${label} @ ${viewportW}x${viewportH}: expected no vertical scrollbar (scrollH=${metrics.scrollH}, innerH=${metrics.innerH})`,
  );
  assert.ok(
    metrics.scrollW <= metrics.innerW + 1,
    `${label} @ ${viewportW}x${viewportH}: expected no horizontal scrollbar (scrollW=${metrics.scrollW}, innerW=${metrics.innerW})`,
  );

  // Fully inside viewport
  assert.ok(metrics.canvasBox.top >= -0.5, `${label}: canvas top inside viewport`);
  assert.ok(
    metrics.dockBox.bottom <= metrics.innerH + 0.5,
    `${label}: dock bottom (${metrics.dockBox.bottom}) inside viewport (${metrics.innerH})`,
  );
  assert.ok(
    metrics.dockBox.left >= -0.5 && metrics.dockBox.right <= metrics.innerW + 0.5,
    `${label}: dock horizontally inside viewport`,
  );

  // ZERO overlap between gameplay canvas/HUD and the keyboard assist dock
  assert.equal(
    rectsOverlap(metrics.canvasBox, metrics.dockBox),
    false,
    `${label} @ ${viewportW}x${viewportH}: canvas (${JSON.stringify(metrics.canvasBox)}) must NEVER overlap dock (${JSON.stringify(metrics.dockBox)})`,
  );
  assert.equal(
    rectsOverlap(metrics.hudBox, metrics.dockBox),
    false,
    `${label} @ ${viewportW}x${viewportH}: HUD must NEVER overlap dock`,
  );
  assert.ok(
    metrics.canvasBox.bottom <= metrics.dockBox.top + 1,
    `${label} @ ${viewportW}x${viewportH}: canvas bottom (${metrics.canvasBox.bottom}) must sit above dock top (${metrics.dockBox.top})`,
  );
  assert.ok(
    Math.abs(metrics.phaserScaleH - metrics.viewportBox.height) <= 4,
    `${label} @ ${viewportW}x${viewportH}: Phaser scale height (${metrics.phaserScaleH}) must match gameplay viewport (${metrics.viewportBox.height})`,
  );

  if (metrics.bossHpBox) {
    assert.equal(
      rectsOverlap(metrics.bossHpBox, metrics.dockBox),
      false,
      `${label}: Boss HP HUD must not overlap dock`,
    );
    assert.equal(
      rectsOverlap(metrics.hudBox, metrics.bossHpBox),
      false,
      `${label}: Boss HUD must not overlap Boss HP bar`,
    );
  }

  return metrics;
}

async function assertFingertipOnKey(page, fingerId, keyId, label) {
  const pos = await page.evaluate(
    ({ fId, kId }) => {
      const tip = document.querySelector(`[data-testid="fingertip-${fId}"]`);
      const key = document.querySelector(`[data-testid="ka-key-${kId}"]`);
      const finger = document.querySelector(`[data-testid="finger-${fId}"]`);
      if (!tip || !key || !finger) return null;
      const tr = tip.getBoundingClientRect();
      const kr = key.getBoundingClientRect();
      return {
        targetKeyAttr: finger.getAttribute('data-target-key'),
        tipCx: tr.left + tr.width / 2,
        tipCy: tr.top + tr.height / 2,
        keyCx: kr.left + kr.width / 2,
        keyCy: kr.top + kr.height / 2,
      };
    },
    { fId: fingerId, kId: keyId },
  );
  assert.ok(pos, `${label}: missing fingertip-${fingerId} or ka-key-${keyId}`);
  assert.equal(pos.targetKeyAttr, keyId, `${label}: finger ${fingerId} should target key ${keyId}`);
  const dist = Math.hypot(pos.tipCx - pos.keyCx, pos.tipCy - pos.keyCy);
  assert.ok(
    dist <= 5,
    `${label}: fingertip-${fingerId} (${pos.tipCx.toFixed(1)}, ${pos.tipCy.toFixed(1)}) must land directly on ka-key-${keyId} (${pos.keyCx.toFixed(1)}, ${pos.keyCy.toFixed(1)}), dist=${dist.toFixed(2)}px`,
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

  const screenshotOut = process.env.KEYBOARD_ASSIST_SCREENSHOT || '';
  if (screenshotOut) {
    fs.mkdirSync(path.dirname(screenshotOut), { recursive: true });
  }

  const browser = await launchHeadlessWebGLBrowser();

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    // ── 1. Default OFF + Menu Toggle + Persistence Across Reload ─────────────
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    const menuToggle = page.getByTestId('menu-keyboard-assist-toggle');
    await menuToggle.waitFor({ state: 'visible', timeout: 8000 });
    assert.equal(await menuToggle.getAttribute('aria-pressed'), 'false');
    assert.ok((await menuToggle.innerText()).includes('OFF'));

    // Start Level 1 with default OFF -> dock must NOT render
    await page.locator('button[title="Surface Shallows 1"]').click();
    await page.waitForFunction(
      () => Boolean(window.__phaserGame?.scene?.isActive('GameScene')),
      { timeout: 25000 },
    );
    assert.equal(await page.getByTestId('keyboard-assist-dock').count(), 0);

    // Return to Menu, toggle ON, reload page -> must persist ON
    await page.getByRole('button', { name: /Quit to menu/i }).click();
    await menuToggle.waitFor({ state: 'visible' });
    await menuToggle.click();
    assert.equal(await menuToggle.getAttribute('aria-pressed'), 'true');
    assert.ok((await menuToggle.innerText()).includes('ON'));

    await page.reload({ waitUntil: 'domcontentloaded' });
    await menuToggle.waitFor({ state: 'visible' });
    assert.equal(
      await menuToggle.getAttribute('aria-pressed'),
      'true',
      'Keyboard Assist Mode ON must persist across page reload',
    );

    // ── 2. Adventure Gameplay: Docked Layout (1280x720 & 1440x900) + Live Highlights ──
    await page.locator('button[title="Surface Shallows 1"]').click();
    await page.waitForFunction(
      () => Boolean(window.__phaserGame?.scene?.isActive('GameScene')),
      { timeout: 25000 },
    );

    const dock = page.getByTestId('keyboard-assist-dock');
    await dock.waitFor({ state: 'visible' });

    // Verify F/J homing markers & left/right SVG hand illustrations are visible
    await page.getByTestId('ka-home-marker-f').waitFor({ state: 'visible' });
    await page.getByTestId('ka-home-marker-j').waitFor({ state: 'visible' });
    await page.getByTestId('hand-left').waitFor({ state: 'visible' });
    await page.getByTestId('hand-right').waitFor({ state: 'visible' });

    // Pump frames so natural sharks swim onto the canvas, then verify zero-overlap layout at 1280x720 and 1440x900
    await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
      for (let i = 0; i < 160 && s.getEnemiesForTest().length < 3; i++) {
        t += 40;
        g.loop.step(t);
      }
      if (g.loop.raf) g.loop.raf.stop();
    });

    await assertDockedLayoutClean(page, 1440, 900, 'Adventure');
    await assertDockedLayoutClean(page, 1024, 768, 'Adventure');
    const advMetrics1280 = await assertDockedLayoutClean(page, 1280, 720, 'Adventure');

    // Verify every active creature & WordPill is strictly inside the resized canvas above the dock
    const creaturesInBounds = await page.evaluate((canvasH) => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      const hudBottom = document.querySelector('.hud')?.getBoundingClientRect().bottom ?? 0;
      const diverY = s.getDiverForTest()?.container?.y ?? 0;
      return {
        diverY,
        diverInside: diverY > hudBottom && diverY < canvasH,
        enemies: s.getEnemiesForTest().map((e) => ({
          word: e.word,
          pillTop: e.visual.y + e.pill.container.y - e.pill.getPillHeight() / 2,
          bodyBottom: e.visual.y + (e.rig?.logicalHeight ?? 50) / 2,
        })),
        hudBottom,
      };
    }, advMetrics1280.canvasBox.height);

    assert.equal(creaturesInBounds.diverInside, true, 'Diver must sit cleanly inside resized gameplay viewport');
    for (const e of creaturesInBounds.enemies) {
      assert.ok(
        e.pillTop >= creaturesInBounds.hudBottom - 1,
        `Enemy "${e.word}" WordPill top (${e.pillTop}) must clear HUD (${creaturesInBounds.hudBottom})`,
      );
      assert.ok(
        e.bodyBottom <= advMetrics1280.canvasBox.height + 2,
        `Enemy "${e.word}" body bottom (${e.bodyBottom}) must stay above dock (canvasH=${advMetrics1280.canvasBox.height})`,
      );
    }

    // Spawn a crisp deterministic lineup for live highlight testing & visual evidence screenshot
    await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      for (const e of [...s.getEnemiesForTest()]) e.destroy();
      s.getEnemiesForTest().length = 0;
      s.typingSystem.clearPrefix();

      s.spawnEnemy({
        type: 'shark',
        variant: 'blue',
        archetype: 'reef_shark',
        word: 'harpoon',
        wordsQueue: ['harpoon'],
      });
      s.spawnEnemy({
        type: 'shark',
        variant: 'orange',
        archetype: 'tiger_shark',
        word: 'coral',
        wordsQueue: ['coral', 'tide'],
      });
      s.spawnEnemy({
        type: 'jelly',
        variant: 'jelly',
        archetype: 'electric_jellyfish',
        word: 'spark',
        wordsQueue: ['spark'],
      });

      const enemies = s.getEnemiesForTest();
      enemies[0].visual.x = 560;
      enemies[0].x = 560;
      enemies[0].visual.y = 225;
      enemies[1].visual.x = 880;
      enemies[1].x = 880;
      enemies[1].visual.y = 335;
      enemies[2].visual.x = 1040;
      enemies[2].x = 1040;
      enemies[2].visual.y = 195;
      s.syncHighlights();
    });
    await stepPhaserFrames(page, 6, 16);

    // Closest enemy is "harpoon" -> 'h' (right-index) must be expected and fingertip lands on 'h'
    assert.equal(await page.getByTestId('ka-key-h').getAttribute('data-key-state'), 'expected');
    assert.equal(
      await page.getByTestId('finger-right-index').getAttribute('data-finger-state'),
      'expected',
    );
    await assertFingertipOnKey(page, 'right-index', 'h', 'Initial cue H');
    await assertFingertipOnKey(page, 'left-index', 'f', 'Resting Left Index on F');

    // Type 'h' -> 'a' -> locks onto "harpoon", next expected key becomes 'r' (left-index reaches to R)!
    await page.keyboard.press('h');
    await page.keyboard.press('a');
    await stepPhaserFrames(page, 3, 16);

    assert.equal(await page.getByTestId('ka-key-r').getAttribute('data-key-state'), 'expected');
    assert.equal(
      await page.getByTestId('finger-left-index').getAttribute('data-finger-state'),
      'expected',
    );
    await assertFingertipOnKey(page, 'left-index', 'r', 'Locked target R reach');
    await assertFingertipOnKey(page, 'right-index', 'j', 'Resting Right Index returns to J');
    assert.ok(
      (await page.getByTestId('ka-target-word').innerText()).toLowerCase().includes('harpoon'),
    );
    assert.ok((await page.getByTestId('ka-finger-prompt').innerText()).includes('Next: R'));

    // Capture clean visual evidence screenshot right here (mid-word locked, active sharks, R + Left Index reaching onto R!)
    if (screenshotOut) {
      await page.waitForTimeout(420); // Let 'a' flash + CSS fade settle so 'r' expected glow is crystal clear
      await page.screenshot({ path: screenshotOut });
    }

    // Wrong key press ('z' -> left-pinky) must reach to 'z' as pressed-wrong while 'r' stays expected!
    await page.keyboard.down('z');
    assert.equal(await page.getByTestId('ka-key-z').getAttribute('data-key-state'), 'pressed-wrong');
    assert.equal(
      await page.getByTestId('finger-left-pinky').getAttribute('data-finger-state'),
      'pressed-wrong',
    );
    await assertFingertipOnKey(page, 'left-pinky', 'z', 'Wrong press Z reach');
    await assertFingertipOnKey(page, 'left-index', 'r', 'Expected R stays targeted during miss');
    assert.equal(await page.getByTestId('ka-key-r').getAttribute('data-key-state'), 'expected');
    await assertDockedLayoutClean(page, 1280, 720, 'Adventure Downward Reach (Z)');
    await page.keyboard.up('z');

    // Correct key press ('r' -> left-index) advances target to 'p' (right-pinky reaches to P)!
    await page.keyboard.down('r');
    assert.equal(await page.getByTestId('ka-key-r').getAttribute('data-key-state'), 'pressed-correct');
    assert.equal(
      await page.getByTestId('finger-left-index').getAttribute('data-finger-state'),
      'pressed-correct',
    );
    assert.equal(await page.getByTestId('ka-key-p').getAttribute('data-key-state'), 'expected');
    assert.equal(
      await page.getByTestId('finger-right-pinky').getAttribute('data-finger-state'),
      'expected',
    );
    await assertFingertipOnKey(page, 'right-pinky', 'p', 'Next target P reach');
    await page.keyboard.up('r');

    // ── 3. Toggle OFF & ON Mid-Game and During Pause Without Resetting Run ───
    const hudToggle = page.getByTestId('hud-keyboard-assist-toggle');
    await hudToggle.click();
    assert.equal(await dock.count(), 0, 'HUD toggle must hide dock mid-game');
    assert.equal(
      await page.evaluate(() => window.__phaserGame.scene.getScene('GameScene').getTypedPrefixForTest()),
      'har',
      'Toggling Keyboard Assist OFF mid-game must preserve active typedPrefix and run',
    );

    // Pause -> toggle back ON from PauseOverlay -> resume -> finish typing "harpoon"!
    await page.getByTestId('hud-pause-btn').click();
    await page.getByTestId('pause-overlay').waitFor({ state: 'visible' });
    const pauseToggle = page.getByTestId('pause-keyboard-assist-toggle');
    await pauseToggle.click();
    await dock.waitFor({ state: 'visible' });
    await assertDockedLayoutClean(page, 1280, 720, 'Adventure Paused');

    await page.getByTestId('pause-overlay-resume-btn').click();
    await page.getByTestId('pause-overlay').waitFor({ state: 'hidden' });

    for (const ch of 'poon') {
      await page.keyboard.press(ch);
    }
    const harpoonCleared = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      return {
        prefix: s.getTypedPrefixForTest(),
        hasHarpoon: s.getEnemiesForTest().some((e) => e.word === 'harpoon'),
      };
    });
    assert.equal(harpoonCleared.prefix, '');
    assert.equal(harpoonCleared.hasHarpoon, false, 'Target shark must be harpooned cleanly after mid-run toggles');

    // ── 4. Boss Fight & Clam Bonus Non-Blocking Dock Verification ────────────
    await page.getByRole('button', { name: /Quit to menu/i }).click();
    await page.getByRole('button', { name: /Boss \(dev\)/i }).click();
    await page.waitForFunction(
      () => Boolean(window.__phaserGame?.scene?.isActive('BossScene')),
      { timeout: 25000 },
    );
    await stepPhaserFrames(page, 4, 20);
    await assertDockedLayoutClean(page, 1280, 720, 'Boss Intro');
    assert.equal(
      await page.getByTestId('ka-key-space').getAttribute('data-key-state'),
      'expected',
      'Boss intro should cue Spacebar to skip intro',
    );
    await page.keyboard.press('Space');
    await stepPhaserFrames(page, 25, 30);
    await assertDockedLayoutClean(page, 1024, 768, 'Boss Battle');
    await assertDockedLayoutClean(page, 1440, 900, 'Boss Battle');
    await assertDockedLayoutClean(page, 1280, 720, 'Boss Battle');

    // Clam & Pearl Bonus Stage at 1024x768, 1440x900 & 1280x720 with Keyboard Assist enabled
    await page.goto(`${baseUrl}/?bonusZone=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () => Boolean(window.__phaserGame?.scene?.isActive('BonusScene')),
      { timeout: 25000 },
    );
    await stepPhaserFrames(page, 6, 20);
    await assertDockedLayoutClean(page, 1024, 768, 'Clam Bonus');
    await assertDockedLayoutClean(page, 1440, 900, 'Clam Bonus');
    const bonusMetrics = await assertDockedLayoutClean(page, 1280, 720, 'Clam Bonus');

    // Verify all 24 clam shells & pills fit cleanly inside the resized bonus canvas above the dock
    const bonusBounds = await page.evaluate((canvasH) => {
      const snap = window.__phaserGame.scene.getScene('BonusScene').getBonusSnapshotForTest();
      const maxClamBottom = Math.max(...snap.clams.map((c) => c.y + 23));
      const minPillTop = Math.min(...snap.clams.map((c) => c.pillBounds.top));
      return { count: snap.clams.length, maxClamBottom, minPillTop, canvasH };
    }, bonusMetrics.canvasBox.height);

    assert.equal(bonusBounds.count, 24);
    assert.ok(
      bonusBounds.maxClamBottom <= bonusBounds.canvasH - 4,
      `All 24 clams must fit above dock (maxClamBottom=${bonusBounds.maxClamBottom}, canvasH=${bonusBounds.canvasH})`,
    );
    assert.ok(
      bonusBounds.minPillTop >= 110,
      `Top row clam pills (${bonusBounds.minPillTop}) must stay below bonus banner`,
    );

    assert.equal(
      pageErrors.length,
      0,
      `Expected 0 page errors, got: ${pageErrors.map(String).join('; ')}`,
    );

    await context.close();
    console.log(
      'PASS e2e/keyboard-assist-mode.e2e.mjs — default OFF, reload persistence, translucent hand overlay aligned on keyboard (pointer-events: none), dynamic fingertip-to-key reach, zero-overlap docked layout (1024x768, 1280x720 & 1440x900 across Adventure/Boss/Clam Bonus), and non-resetting mid-game & pause toggles verified',
    );
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error('FAIL e2e/keyboard-assist-mode.e2e.mjs:', err);
  process.exit(1);
});
