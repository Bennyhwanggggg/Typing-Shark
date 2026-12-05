/**
 * Playwright real-canvas WebGL E2E suite for the HUD Pause Button & `Enter` Shortcut Badge:
 *   1. Renders the underwater HUD Pause button + `<kbd>Enter</kbd>` shortcut badge
 *      across Adventure waves, Megalodon Boss fight, and Clam & Pearl Bonus stage
 *      with zero HUD/WordPill/Boss-HP overlap at 1024px, 1280px, and 1440px.
 *   2. Clicking HUD Pause pauses gameplay cleanly, opens `<PauseOverlay />` with
 *      `Enter` keycap hints, preserves active `typedPrefix` and Shark Zapper energy,
 *      and ignores stray typing/Space while paused.
 *   3. Resuming via HUD Resume click, Overlay Resume click, or `Enter` key releases
 *      button focus (`document.activeElement === document.body`), immediately accepts
 *      remaining word letters to harpoon active sharks, and fires Shark Zapper cleanly.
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

  const artifactsDir = process.env.PAUSE_ARTIFACTS_DIR || '';
  if (artifactsDir) {
    fs.mkdirSync(artifactsDir, { recursive: true });
  }

  const browser = await launchHeadlessWebGLBrowser();

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    // ── 1. Adventure Normal Waves: HUD Pause + <kbd>Enter</kbd>, Layout & Focus-Safe Typing ──
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    const l1Btn = page.locator('button[title="Surface Shallows 1"]');
    await l1Btn.waitFor({ state: 'visible', timeout: 8000 });
    await l1Btn.click();

    await page.waitForFunction(
      () => Boolean(window.__phaserGame?.scene?.isActive('GameScene')),
      { timeout: 25000 },
    );

    // Pump frames until at least 2 creatures are swimming on screen
    await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      let t = Math.max(g.loop.lastTime || 0, g.loop.now || 0, performance.now());
      for (let i = 0; i < 160 && s.getEnemiesForTest().length < 2; i++) {
        t += 40;
        g.loop.step(t);
      }
      if (g.loop.raf) g.loop.raf.stop();
    });

    const hudPauseBtn = page.getByTestId('hud-pause-btn');
    const hudPauseKbd = page.getByTestId('hud-pause-shortcut-kbd');
    await hudPauseBtn.waitFor({ state: 'visible' });
    assert.equal(await hudPauseBtn.getAttribute('aria-label'), 'Pause game');
    assert.equal(await hudPauseBtn.getAttribute('aria-keyshortcuts'), 'Enter');
    assert.equal(await hudPauseBtn.getAttribute('title'), 'Pause game (Enter)');
    assert.equal(await hudPauseKbd.innerText(), 'Enter');
    assert.equal(
      await hudPauseKbd.evaluate((el) => el.tagName),
      'KBD',
      'Shortcut badge must use semantic <kbd>',
    );

    // Activate combo badge + charge zapper to verify full HUD non-overlap across 1024/1280/1440px
    await page.evaluate(async () => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      s.scoringSystem.combo = 12;
      s.scoringSystem.multiplier = 3;
      s.zapperSystem.charge = 100;
      const { eventBus } = await import('/src/game/eventBus.ts');
      eventBus.emit('match:zapperChanged', { chargePct: 100 });
      s.emitScore();
    });

    for (const width of [1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 720 });
      const layout = await page.evaluate(() => {
        const hud = document.querySelector('.hud');
        const audio = document.querySelector('[data-testid="hud-mute-toggle"]');
        const pause = document.querySelector('[data-testid="hud-pause-btn"]');
        const quit = document.querySelector('.hud-quit');
        const zapper = document.querySelector('.hud-zapper');
        const combo = document.querySelector('.hud-combo');
        const s = window.__phaserGame.scene.getScene('GameScene');
        const minPillTop = Math.min(
          ...s.getEnemiesForTest().map(
            (e) => e.visual.y + e.pill.container.y - e.pill.getPillHeight() / 2,
          ),
        );
        return {
          hudBottom: hud?.getBoundingClientRect().bottom ?? 0,
          minPillTop,
          audioBox: audio?.getBoundingClientRect().toJSON() ?? null,
          pauseBox: pause?.getBoundingClientRect().toJSON() ?? null,
          quitBox: quit?.getBoundingClientRect().toJSON() ?? null,
          zapperBox: zapper?.getBoundingClientRect().toJSON() ?? null,
          comboBox: combo?.getBoundingClientRect().toJSON() ?? null,
        };
      });
      assert.ok(
        layout.hudBottom <= 72,
        `HUD height at ${width}px must stay <= 72px, got ${layout.hudBottom}`,
      );
      assert.ok(
        layout.minPillTop >= layout.hudBottom,
        `WordPill top (${layout.minPillTop}) must stay below HUD bottom (${layout.hudBottom}) at ${width}px`,
      );
      assert.ok(
        layout.pauseBox && layout.pauseBox.x >= 0 && layout.pauseBox.x + layout.pauseBox.width <= width,
        `Pause button must fit inside ${width}px viewport`,
      );
      assert.equal(rectsOverlap(layout.audioBox, layout.pauseBox), false);
      assert.equal(rectsOverlap(layout.pauseBox, layout.quitBox), false);
      assert.equal(rectsOverlap(layout.comboBox, layout.pauseBox), false);
      assert.equal(rectsOverlap(layout.zapperBox, layout.pauseBox), false);
      assert.ok(
        Math.abs((layout.audioBox?.y ?? 0) - (layout.pauseBox?.y ?? 999)) <= 3 &&
          Math.abs((layout.pauseBox?.y ?? 0) - (layout.quitBox?.y ?? 999)) <= 3,
        `Sound, Pause, and Quit buttons must stay grouped on the same horizontal row at ${width}px`,
      );
    }
    await page.setViewportSize({ width: 1280, height: 720 });

    // Advance swim frames so sharks are clearly mid-ocean in the viewport
    await stepPhaserFrames(page, 45, 45);

    // Pick a >=3-letter enemy word so we can pause MID-WORD and finish typing after resume
    const targetInfo = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      let target = s.getEnemiesForTest().find((e) => e.word.length >= 3);
      if (!target) {
        s.spawnEnemy({
          type: 'shark',
          variant: 'blue',
          archetype: 'reef_shark',
          word: 'harbor',
          wordsQueue: ['harbor'],
        });
        target = s.getEnemiesForTest().find((e) => e.word === 'harbor');
        target.visual.x = 760;
        target.x = 760;
      }
      return { id: target.id, word: target.word };
    });
    assert.ok(targetInfo.word.length >= 3);

    // Type first 2 characters before pausing
    const prefixPart = targetInfo.word.slice(0, 2);
    const remainPart = targetInfo.word.slice(2);
    for (const ch of prefixPart) {
      await page.keyboard.press(ch);
    }
    await stepPhaserFrames(page, 2, 16);

    if (artifactsDir) {
      await page.screenshot({
        path: path.join(artifactsDir, 'hud_pause_button_enter_badge.png'),
      });
    }

    // Click HUD Pause button -> pauses cleanly, preserves prefix & 100% laser charge, releases focus
    await hudPauseBtn.click();
    const overlay = page.getByTestId('pause-overlay');
    await overlay.waitFor({ state: 'visible' });

    if (artifactsDir) {
      await page.screenshot({
        path: path.join(artifactsDir, 'pause_overlay_enter_resume.png'),
      });
    }

    const pausedDiag = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      return {
        paused: s.isPausedForTest(),
        prefix: s.getTypedPrefixForTest(),
        zapper: s.getZapperChargeForTest(),
        charsTyped: s.scoringSystem.charsTyped,
        activeTag: document.activeElement?.tagName ?? '',
      };
    });
    assert.equal(pausedDiag.paused, true);
    assert.equal(pausedDiag.prefix, prefixPart, 'Active typedPrefix must be preserved on pause');
    assert.equal(pausedDiag.zapper, 100, 'Laser energy must be preserved on pause');
    assert.equal(pausedDiag.activeTag, 'BODY', 'HUD Pause button must not retain focus');
    assert.equal(await hudPauseBtn.getAttribute('aria-label'), 'Resume game');
    assert.equal(await hudPauseBtn.getAttribute('title'), 'Resume game (Enter)');
    assert.equal(await page.getByTestId('pause-overlay-shortcut-kbd').innerText(), 'Enter');

    // Stray letters & Space while paused must be ignored (no prefix mutation, no misses, no discharge)
    await page.keyboard.press('z');
    await page.keyboard.press('Space');
    const afterPausedKeys = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      return {
        paused: s.isPausedForTest(),
        prefix: s.getTypedPrefixForTest(),
        zapper: s.getZapperChargeForTest(),
        charsTyped: s.scoringSystem.charsTyped,
      };
    });
    assert.equal(afterPausedKeys.paused, true);
    assert.equal(afterPausedKeys.prefix, prefixPart);
    assert.equal(afterPausedKeys.zapper, 100);
    assert.equal(afterPausedKeys.charsTyped, pausedDiag.charsTyped);

    // Click HUD Resume button while paused -> resumes cleanly with zero focus retention
    await hudPauseBtn.click();
    await overlay.waitFor({ state: 'hidden' });
    assert.equal(
      await page.evaluate(() => window.__phaserGame.scene.getScene('GameScene').isPausedForTest()),
      false,
    );

    // Click HUD Pause again, then click PauseOverlay Resume button -> resumes & finishes mid-word harpoon!
    await hudPauseBtn.click();
    await overlay.waitFor({ state: 'visible' });
    await page.getByTestId('pause-overlay-resume-btn').click();
    await overlay.waitFor({ state: 'hidden' });
    assert.equal(
      await page.evaluate(() => document.activeElement?.tagName ?? ''),
      'BODY',
      'Overlay Resume button must release focus back to BODY',
    );

    // Immediately type remaining letters -> target enemy is harpooned without a single swallowed keystroke!
    for (const ch of remainPart) {
      await page.keyboard.press(ch);
    }
    const afterWordComplete = await page.evaluate((targetId) => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      return {
        prefixNow: s.getTypedPrefixForTest(),
        stillAlive: s.getEnemiesForTest().some((e) => e.id === targetId),
        zapper: s.getZapperChargeForTest(),
      };
    }, targetInfo.id);
    assert.equal(afterWordComplete.prefixNow, '');
    assert.equal(afterWordComplete.stillAlive, false, 'Target shark must be harpooned upon completing word after resume');
    assert.equal(afterWordComplete.zapper, 100);

    // B2: Explicitly calling .focus() on HUD Pause button must immediately blur via onFocus
    // so Enter still pauses/resumes cleanly and Space still fires Shark Zapper (zero swallowed keys)!
    await page.evaluate(() => {
      document.querySelector('[data-testid="hud-pause-btn"]')?.focus();
    });
    assert.equal(
      await page.evaluate(() => document.activeElement?.tagName ?? ''),
      'BODY',
      'Programmatic .focus() on PauseButton must immediately blur back to BODY',
    );
    await page.keyboard.press('Enter');
    await overlay.waitFor({ state: 'visible' });
    await page.evaluate(() => {
      document.querySelector('[data-testid="pause-overlay-resume-btn"]')?.focus();
    });
    await page.keyboard.press('Enter');
    await overlay.waitFor({ state: 'hidden' });

    // Ensure at least 1 enemy is on screen, call .focus() on PauseButton, then press Space -> laser fires!
    await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      if (s.getEnemiesForTest().length === 0) {
        s.spawnEnemy({
          type: 'shark',
          variant: 'blue',
          archetype: 'reef_shark',
          word: 'kelp',
          wordsQueue: ['kelp'],
        });
      }
      document.querySelector('[data-testid="hud-pause-btn"]')?.focus();
    });
    await page.keyboard.press('Space');
    const afterLaser = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      return {
        paused: s.isPausedForTest(),
        zapper: s.getZapperChargeForTest(),
        enemies: s.getEnemiesForTest().length,
      };
    });
    assert.equal(afterLaser.paused, false, 'Space laser fire must never trigger Pause button');
    assert.equal(afterLaser.zapper, 0, 'Space after PauseButton.focus() must discharge Shark Zapper');
    assert.equal(afterLaser.enemies, 0);

    // ── 2. Megalodon Boss Fight: HUD Pause + <kbd>Enter</kbd>, 1024px Combo Non-Overlap & Resume Typing ──
    await page.getByRole('button', { name: /Quit to menu/i }).click();
    const bossDevBtn = page.getByRole('button', { name: /Boss \(dev\)/i });
    await bossDevBtn.waitFor({ state: 'visible' });
    await bossDevBtn.click();

    await page.waitForFunction(
      () => Boolean(window.__phaserGame?.scene?.isActive('BossScene')),
      { timeout: 25000 },
    );
    await stepPhaserFrames(page, 5, 20);
    await page.keyboard.press('Space'); // Skip Megalodon intro into active battle
    await stepPhaserFrames(page, 40, 35);

    // B3: Activate x3 combo + 6-digit Run Score during Boss fight and verify zero overlap
    // between .hud / .hud-actions / .hud-combo and [data-testid="boss-hp-hud"] across 1024/1280/1440px
    // in BOTH unpaused and paused states (and bossHpBox.bottom <= 132 BOSS_HUD_SAFE_TOP_Y)!
    await page.evaluate(async () => {
      const runMod = await import('/src/state/runStore.ts');
      runMod.useRunStore.setState({ score: 128450, levelIndex: 30 });
      const s = window.__phaserGame.scene.getScene('BossScene');
      s.scoringSystem.combo = 14;
      s.scoringSystem.multiplier = 3;
      s.emitScore();
    });

    for (const width of [1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 720 });
      await page.waitForTimeout(30);
      const bossLayout = await page.evaluate(() => {
        const hud = document.querySelector('.hud');
        const actions = document.querySelector('.hud-actions');
        const combo = document.querySelector('.hud-combo');
        const bossHp = document.querySelector('[data-testid="boss-hp-hud"]');
        const pause = document.querySelector('[data-testid="hud-pause-btn"]');
        const zapper = document.querySelector('.hud-zapper');
        return {
          hudBox: hud?.getBoundingClientRect().toJSON() ?? null,
          actionsBox: actions?.getBoundingClientRect().toJSON() ?? null,
          comboBox: combo?.getBoundingClientRect().toJSON() ?? null,
          bossHpBox: bossHp?.getBoundingClientRect().toJSON() ?? null,
          pauseVisible: Boolean(pause && pause.getBoundingClientRect().width > 0),
          hasCombo: Boolean(combo && combo.getBoundingClientRect().width > 0),
          hasZapperInBoss: Boolean(zapper),
        };
      });
      assert.equal(bossLayout.pauseVisible, true);
      assert.equal(bossLayout.hasCombo, true, 'Boss HUD test must render active x3 combo badge');
      assert.equal(bossLayout.hasZapperInBoss, false, 'Unused Shark Zapper meter must be hidden in Boss HUD');
      assert.equal(
        rectsOverlap(bossLayout.hudBox, bossLayout.bossHpBox),
        false,
        `HUD (${JSON.stringify(bossLayout.hudBox)}) must not overlap Boss HP bar (${JSON.stringify(bossLayout.bossHpBox)}) at ${width}px with active combo`,
      );
      assert.equal(
        rectsOverlap(bossLayout.actionsBox, bossLayout.bossHpBox),
        false,
        `HUD actions must not overlap Boss HP bar at ${width}px`,
      );
      assert.ok(
        bossLayout.bossHpBox && bossLayout.bossHpBox.bottom <= 132,
        `Boss HP bar bottom (${bossLayout.bossHpBox?.bottom}) must stay <= 132px (BOSS_HUD_SAFE_TOP_Y) at ${width}px`,
      );
      if (width === 1024 && artifactsDir) {
        await page.screenshot({
          path: path.join(artifactsDir, 'boss_hud_1024_combo_pause_badge.png'),
        });
      }
    }

    // Also verify 1024x720 Boss HUD non-overlap while PAUSED (`Resume Enter` state)
    await page.setViewportSize({ width: 1024, height: 720 });
    await hudPauseBtn.click();
    await overlay.waitFor({ state: 'visible' });
    const pausedBoss1024 = await page.evaluate(() => {
      const hud = document.querySelector('.hud');
      const bossHp = document.querySelector('[data-testid="boss-hp-hud"]');
      return {
        paused: window.__phaserGame.scene.getScene('BossScene').isPausedForTest(),
        hudBox: hud?.getBoundingClientRect().toJSON() ?? null,
        bossHpBox: bossHp?.getBoundingClientRect().toJSON() ?? null,
      };
    });
    assert.equal(pausedBoss1024.paused, true);
    assert.equal(
      rectsOverlap(pausedBoss1024.hudBox, pausedBoss1024.bossHpBox),
      false,
      'Paused Boss HUD at 1024px with active combo must not overlap Boss HP bar',
    );
    await page.getByTestId('pause-overlay-resume-btn').click();
    await overlay.waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 1280, height: 720 });
    assert.equal(
      await page.evaluate(() => window.__phaserGame.scene.getScene('BossScene').isPausedForTest()),
      false,
    );

    // Verify immediate typing responsiveness in BossScene after click-resuming
    const bossFirstChar = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('BossScene');
      let targets = s.getUnifiedTargets();
      if (targets.length === 0) {
        s.spawnHelperWave?.();
        targets = s.getUnifiedTargets();
      }
      return targets[0]?.word?.[0] ?? null;
    });
    if (bossFirstChar) {
      await page.keyboard.press(bossFirstChar);
      const bossTyped = await page.evaluate(
        () => window.__phaserGame.scene.getScene('BossScene').typingSystem.typedPrefix,
      );
      assert.equal(bossTyped, bossFirstChar, 'BossScene must immediately accept typing after click-resume');
    }

    // ── 3. Clam & Pearl Bonus Stage: Bonus HUD Pause + <kbd>Enter</kbd> & Immediate Single-Char Clam Open ──
    await page.goto(`${baseUrl}/?bonusZone=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () => Boolean(window.__phaserGame?.scene?.isActive('BonusScene')),
      { timeout: 25000 },
    );
    await stepPhaserFrames(page, 6, 20);

    const bonusHud = page.getByTestId('bonus-hud');
    await bonusHud.waitFor({ state: 'visible' });
    assert.equal(await page.getByTestId('hud-pause-shortcut-kbd').innerText(), 'Enter');

    await hudPauseBtn.click();
    await overlay.waitFor({ state: 'visible' });
    assert.equal(
      await page.evaluate(
        () => window.__phaserGame.scene.getScene('BonusScene').getBonusSnapshotForTest().paused,
      ),
      true,
    );

    await hudPauseBtn.click();
    await overlay.waitFor({ state: 'hidden' });
    const clamLetter = await page.evaluate(() => {
      const snap = window.__phaserGame.scene.getScene('BonusScene').getBonusSnapshotForTest();
      const unopened = snap.clams.find((c) => !c.opened);
      return unopened?.word ?? null;
    });
    assert.ok(clamLetter && clamLetter.length === 1);
    await page.keyboard.press(clamLetter);
    const openedCount = await page.evaluate(
      () => window.__phaserGame.scene.getScene('BonusScene').getBonusSnapshotForTest().clamsOpened,
    );
    assert.equal(openedCount, 1, 'Clam Bonus must immediately open clam on keystroke after click-resume');

    assert.equal(
      pageErrors.length,
      0,
      `Expected 0 page errors, got: ${pageErrors.map(String).join('; ')}`,
    );

    await context.close();
    console.log(
      'PASS e2e/pause-button-shortcut.e2e.mjs — HUD Pause + <kbd>Enter</kbd> badge, 1024/1280/1440 non-overlap, mid-word & laser preservation, and zero-focus-trap resume verified across Adventure, Boss & Clam Bonus',
    );
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error('FAIL e2e/pause-button-shortcut.e2e.mjs:', err);
  process.exit(1);
});
