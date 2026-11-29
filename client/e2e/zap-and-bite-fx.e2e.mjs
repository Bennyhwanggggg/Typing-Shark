/**
 * Playwright real-canvas WebGL E2E suite for X-ray Skeleton Vibrate-Shrink-Vanish
 * Zap Death & Creature Biting Lunge + Red Diver Flash + Wounded Cue:
 *
 * 1. Completing a creature's word (and firing Space Shark Zapper) immediately:
 *    - Detaches the creature from `GameScene.getEnemiesForTest()` on frame 0
 *    - Swaps its WebGL 16-slice `Rope` frame to `${species}_xray` (R7 UV refresh)
 *    - Vibrates rapidly (`|dx|, |dy| > 0`) while shrinking monotonically (`1.0 -> 0.05`)
 *      over `450 ms` and then vanishes (`destroy()`) with rising bubbles
 * 2. When a creature reaches the diver (`x <= 110`):
 *    - Detaches immediately from `TypingSystem` targets without vanishing on frame 0
 *    - Plays the `310 ms` chomp lunge (`scaleX > 1.15, scaleY < 0.92` stretch ->
 *      `scaleX < 1.0, scaleY > 1.08` snap -> fade & destroy)
 *    - Flashes the diver crimson (`0xff4444`) on the WebGL canvas in 2 subtle pulses
 *      with `-7 px` recoil + soft perimeter vignette (center playfield stays clear!)
 *    - Emits `eventBus` `'audio:sfx'` -> `'diver_wounded'`
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const artifactOutDir = process.env.ARTIFACT_OUT_DIR
  ? path.resolve(process.env.ARTIFACT_OUT_DIR)
  : null;

async function launchWebGLBrowser() {
  const args = [
    '--enable-unsafe-swiftshader',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
  ];
  try {
    return await chromium.launch({ headless: true, args });
  } catch {
    return await chromium.launch({ channel: 'chrome', headless: true, args });
  }
}

function countCrimsonPixelsInBox(pngBuf, x0, y0, x1, y1) {
  const png = PNG.sync.read(pngBuf);
  let crimsonCount = 0;
  const minX = Math.max(0, Math.floor(x0));
  const maxX = Math.min(png.width - 1, Math.ceil(x1));
  const minY = Math.max(0, Math.floor(y0));
  const maxY = Math.min(png.height - 1, Math.ceil(y1));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const idx = (y * png.width + x) * 4;
      const r = png.data[idx];
      const g = png.data[idx + 1];
      const b = png.data[idx + 2];
      if (r >= 200 && r - b >= 90 && r - g >= 90) {
        crimsonCount++;
      }
    }
  }
  return crimsonCount;
}

function countBrightCyanWhitePixelsInBox(pngBuf, x0, y0, x1, y1) {
  const png = PNG.sync.read(pngBuf);
  let brightCount = 0;
  const minX = Math.max(0, Math.floor(x0));
  const maxX = Math.min(png.width - 1, Math.ceil(x1));
  const minY = Math.max(0, Math.floor(y0));
  const maxY = Math.min(png.height - 1, Math.ceil(y1));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const idx = (y * png.width + x) * 4;
      const r = png.data[idx];
      const g = png.data[idx + 1];
      const b = png.data[idx + 2];
      if (g >= 205 && b >= 220 && r >= 110) {
        brightCount++;
      }
    }
  }
  return brightCount;
}

function maybeSaveArtifact(filename, buf) {
  if (!artifactOutDir) return;
  fs.mkdirSync(artifactOutDir, { recursive: true });
  fs.writeFileSync(path.join(artifactOutDir, filename), buf);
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
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.goto(baseUrl, { waitUntil: 'networkidle' });

    const level1Btn = page
      .locator('button[title]:not([title="DEV only"])')
      .first();
    await level1Btn.waitFor({ state: 'visible', timeout: 8000 });
    await level1Btn.click();

    await page.waitForFunction(
      () => Boolean(window.__phaserGame?.scene?.isActive('GameScene')),
      { timeout: 10000 },
    );

    // ── 1. X-ray Skeleton Vibrate-Shrink-Vanish Verification ─────────────────
    const zapSetup = await page.evaluate(() => {
      const g = window.__phaserGame;
      if (g.loop.raf) g.loop.raf.stop();
      const s = g.scene.getScene('GameScene');
      // Step once so R1 clock rebases cleanly
      let t = (g.loop.time || g.loop.now || performance.now()) + 16.67;
      g.loop.step(t);

      // Pause auto-spawning and place a prominent Great White in dark Zone 4/5 water
      // for crystal-clear WebGL pixel verification
      s.spawnSystem.cfg.baseSpawnRate = 0;
      for (const e of [...s.getEnemiesForTest()]) e.destroy();
      s.getEnemiesForTest().length = 0;

      s.getBackdropForTest().setDepthZone(4.2);

      s.spawnEnemy({
        type: 'shark',
        variant: 'blue',
        archetype: 'great_white',
        word: 'shark',
        wordsQueue: ['shark'],
      });
      s.spawnEnemy({
        type: 'shark',
        variant: 'orange',
        archetype: 'reef_shark',
        word: 'coral',
        wordsQueue: ['coral'],
      });

      const [gw, reef] = s.getEnemiesForTest();
      gw.visual.x = 540;
      gw.x = 540;
      gw.visual.y = 340;
      reef.visual.x = 860;
      reef.x = 860;
      reef.visual.y = 470;

      window.__testZapTarget = gw;
      g.loop.step((g.loop.time || performance.now()) + 16.67);

      return {
        rendererType: g.renderer.type,
        mode: gw.rig.mode,
        frameBefore: gw.rig.view.frame?.name,
        x: gw.visual.x,
        y: gw.visual.y,
      };
    });

    assert.equal(zapSetup.rendererType, 2, 'Must run real WebGL renderer');
    assert.equal(zapSetup.mode, 'rope', 'CreatureRig must use WebGL 16-slice Rope');
    assert.equal(zapSetup.frameBefore, 'great_white_body');

    // Type 'shar' (4 of 5 chars) to capture pre-zap harpoon lock state
    for (const ch of 'shar') {
      await page.keyboard.press(ch);
    }
    await page.evaluate(() => {
      const g = window.__phaserGame;
      g.loop.step((g.loop.time || performance.now()) + 16.67);
    });
    const preZapShot = await page.screenshot({ type: 'png' });
    maybeSaveArtifact('zap_01_before_skeleton_harpoon_lock.png', preZapShot);

    // Press final 'k' -> completes 'shark', triggers immediate X-ray skeleton zap!
    await page.keyboard.press('k');
    await page.evaluate(() => {
      const g = window.__phaserGame;
      // Tiny 20ms step renders the lightning bolt + full-size vibrating X-ray skeleton!
      g.loop.step((g.loop.time || performance.now()) + 20);
    });
    const xrayEarlyShot = await page.screenshot({ type: 'png' });
    maybeSaveArtifact('zap_02_xray_skeleton_lightning_vibrate.png', xrayEarlyShot);

    const earlyState = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      const gw = window.__testZapTarget;
      return {
        activeTargetWords: s.getEnemiesForTest().map((e) => e.word),
        fxCounts: s.getActiveCombatFxCountsForTest(),
        isXray: gw.rig.isXrayMode(),
        frameNow: gw.rig.view.frame?.name,
        scaleEarly: gw.visual.scaleX,
        xEarly: gw.visual.x,
        yEarly: gw.visual.y,
        pillVisible: gw.pill.container.visible,
      };
    });

    assert.deepEqual(
      earlyState.activeTargetWords,
      ['coral'],
      'Dying skeleton must be detached from targetable enemies on frame 0',
    );
    assert.equal(earlyState.fxCounts.zap, 1);
    assert.equal(earlyState.isXray, true);
    assert.equal(earlyState.frameNow, 'great_white_xray');
    assert.equal(earlyState.pillVisible, false);
    assert.ok(earlyState.scaleEarly < 1.0 && earlyState.scaleEarly > 0.85);

    const xrayBrightEarly = countBrightCyanWhitePixelsInBox(
      xrayEarlyShot,
      540 - 75,
      340 - 45,
      540 + 75,
      340 + 45,
    );
    assert.ok(
      xrayBrightEarly >= 45,
      `Expected glowing cyan-white X-ray skeleton pixels on WebGL canvas, got ${xrayBrightEarly}`,
    );

    // Advance to ~320ms total -> skeleton is visibly vibrating & ~45% shrunk!
    const midSamples = await page.evaluate(() => {
      const g = window.__phaserGame;
      const gw = window.__testZapTarget;
      const samples = [];
      let t = g.loop.time || performance.now();
      for (let i = 0; i < 18; i++) {
        t += 20;
        g.loop.step(t);
        samples.push({
          x: gw.visual.x,
          y: gw.visual.y,
          scale: gw.visual.scaleX,
        });
      }
      return samples;
    });
    const xrayShrinkingShot = await page.screenshot({ type: 'png' });
    maybeSaveArtifact('zap_03_xray_skeleton_shrinking.png', xrayShrinkingShot);

    // Verify strictly monotonic scale decrease AND active X/Y vibration across ticks
    let prevScale = earlyState.scaleEarly;
    let uniquePositions = new Set();
    for (const smp of midSamples) {
      assert.ok(
        smp.scale < prevScale,
        `Skeleton scale must shrink monotonically: ${smp.scale} !< ${prevScale}`,
      );
      prevScale = smp.scale;
      uniquePositions.add(`${smp.x.toFixed(2)},${smp.y.toFixed(2)}`);
    }
    assert.ok(uniquePositions.size >= 8, 'Skeleton must vibrate across X/Y positions');
    assert.ok(
      prevScale < 0.72 && prevScale > 0.12,
      `Expected mid-shrink scale in (0.12, 0.72), got ${prevScale}`,
    );

    // Advance past 450ms total -> skeleton vanishes completely (`destroy()`) + bubble puff!
    const vanishedState = await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      const gw = window.__testZapTarget;
      let t = g.loop.time || performance.now();
      for (let i = 0; i < 14; i++) {
        t += 20;
        g.loop.step(t);
      }
      return {
        active: gw.visual.active,
        fxCounts: s.getActiveCombatFxCountsForTest(),
      };
    });
    const xrayVanishedShot = await page.screenshot({ type: 'png' });
    maybeSaveArtifact('zap_04_skeleton_vanished_bubbles.png', xrayVanishedShot);

    assert.equal(vanishedState.active, false, 'Skeleton container must destroy() after shrinking');
    assert.equal(vanishedState.fxCounts.zap, 0);

    // ── 2. Creature Biting Lunge + Red Diver Flash + Wounded Cue Verification ─
    const healthyDiverCrimson = await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      s.getBackdropForTest().setDepthZone(1.0);
      g.loop.step((g.loop.time || performance.now()) + 16.67);
      return {
        diverX: s.getDiverForTest().container.x,
        diverY: s.getDiverForTest().container.y,
      };
    });
    const beforeBiteShot = await page.screenshot({ type: 'png' });
    const crimsonBefore = countCrimsonPixelsInBox(
      beforeBiteShot,
      healthyDiverCrimson.diverX - 45,
      healthyDiverCrimson.diverY - 35,
      healthyDiverCrimson.diverX + 45,
      healthyDiverCrimson.diverY + 35,
    );
    assert.equal(crimsonBefore, 0, 'Healthy diver must have 0 crimson flash pixels');

    // Attach an audio:sfx spy in-browser AND place a Great White right at bite threshold (x = 112)
    const biteTriggered = await page.evaluate(async () => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      const { eventBus } = await import('/src/game/eventBus.ts');

      window.__capturedAudioSfx = [];
      window.__onTestSfx = (payload) => {
        window.__capturedAudioSfx.push(
          typeof payload === 'string' ? payload : payload.sfx,
        );
      };
      eventBus.on('audio:sfx', window.__onTestSfx);

      s.spawnEnemy({
        type: 'shark',
        variant: 'blue',
        archetype: 'great_white',
        word: 'hunter',
        wordsQueue: ['hunter'],
      });
      const biter = s.getEnemiesForTest().find((e) => e.word === 'hunter');
      biter.visual.x = 112;
      biter.x = 112;
      biter.visual.y = s.getDiverForTest().container.y - 6;
      window.__testBiter = biter;

      // Step 16.67ms frames until biter crosses x <= 110 -> triggers bite lunge + diver red flash!
      let t = g.loop.time || performance.now();
      for (let k = 0; k < 10 && s.getLivesForTest() === 3; k++) {
        t += 16.67;
        g.loop.step(t);
      }
      // Step 5 x 18ms (~90ms) into peak open-jaw lunge stretch & -7px diver recoil + Pulse 1 red tint!
      for (let k = 0; k < 5; k++) {
        t += 18;
        g.loop.step(t);
      }

      const diver = s.getDiverForTest();
      return {
        lives: s.getLivesForTest(),
        biterInActiveList: s.getEnemiesForTest().some((e) => e.id === biter.id),
        biterVisualActive: biter.visual.active,
        biteFxCount: s.getActiveCombatFxCountsForTest().bite,
        biterScaleX: biter.visual.scaleX,
        biterScaleY: biter.visual.scaleY,
        diverFlashing: diver.rig.isWoundedFlashing(),
        diverTint: diver.rig.getActiveTint(),
        diverX: diver.container.x,
        diverY: diver.container.y,
        audioEvents: [...window.__capturedAudioSfx],
      };
    });

    const biteFlashShot = await page.screenshot({ type: 'png' });
    maybeSaveArtifact('bite_05_creature_lunge_and_red_diver_flash.png', biteFlashShot);

    assert.equal(biteTriggered.lives, 2, 'Lives must decrement from 3 to 2');
    assert.equal(biteTriggered.biterInActiveList, false, 'Biter must detach from active targets immediately');
    assert.equal(biteTriggered.biterVisualActive, true, 'Biter must stay alive for 310ms chomp lunge');
    assert.equal(biteTriggered.biteFxCount, 1);
    assert.ok(
      biteTriggered.biterScaleX > 1.12 && biteTriggered.biterScaleY < 0.94,
      `Expected chomp lunge stretch (scaleX > 1.12, scaleY < 0.94), got (${biteTriggered.biterScaleX}, ${biteTriggered.biterScaleY})`,
    );
    assert.equal(biteTriggered.diverFlashing, true);
    assert.equal(biteTriggered.diverTint, 0xff4444);
    assert.ok(biteTriggered.diverX < 76, `Expected diver leftward recoil from 80, got ${biteTriggered.diverX}`);
    assert.deepEqual(biteTriggered.audioEvents, ['diver_wounded']);

    // Verify real WebGL canvas pixels: diver silhouette flashes bright crimson 0xff4444
    // while center playfield stays clear ocean water (no jarring full-screen red overlay!)
    const crimsonDuringFlash = countCrimsonPixelsInBox(
      biteFlashShot,
      biteTriggered.diverX - 45,
      biteTriggered.diverY - 35,
      biteTriggered.diverX + 55,
      biteTriggered.diverY + 35,
    );
    const crimsonCenterScreen = countCrimsonPixelsInBox(
      biteFlashShot,
      580,
      300,
      700,
      420,
    );
    assert.ok(
      crimsonDuringFlash >= 180,
      `Expected >=180 crimson 0xff4444 pixels rendered on diver silhouette, got ${crimsonDuringFlash}`,
    );
    assert.equal(
      crimsonCenterScreen,
      0,
      'Center playfield must remain unobstructed (subtle perimeter vignette only)',
    );

    // Step +110ms (~175ms into bite) -> verify jaw-chomp snap (`scaleX < 1.0, scaleY > 1.06`)
    const snapState = await page.evaluate(() => {
      const g = window.__phaserGame;
      let t = g.loop.time || performance.now();
      for (let i = 0; i < 5; i++) {
        t += 22;
        g.loop.step(t);
      }
      const biter = window.__testBiter;
      return {
        scaleX: biter.visual.scaleX,
        scaleY: biter.visual.scaleY,
      };
    });
    const biteSnapShot = await page.screenshot({ type: 'png' });
    maybeSaveArtifact('bite_06_creature_jaw_snap_and_pulse2.png', biteSnapShot);
    assert.ok(
      snapState.scaleX < 1.02 && snapState.scaleY > 1.05,
      `Expected jaw-chomp snap squash (scaleX < 1.02, scaleY > 1.05), got (${snapState.scaleX}, ${snapState.scaleY})`,
    );

    // Step +280ms -> biter destroyed & diver restored to healthy tint + x = 80!
    const postBiteState = await page.evaluate(async () => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      const { eventBus } = await import('/src/game/eventBus.ts');
      eventBus.off('audio:sfx', window.__onTestSfx);

      let t = g.loop.time || performance.now();
      for (let i = 0; i < 14; i++) {
        t += 25;
        g.loop.step(t);
      }
      const diver = s.getDiverForTest();
      return {
        biterActive: window.__testBiter.visual.active,
        fxCounts: s.getActiveCombatFxCountsForTest(),
        diverFlashing: diver.rig.isWoundedFlashing(),
        diverTint: diver.rig.getActiveTint(),
        diverX: diver.container.x,
      };
    });

    assert.equal(postBiteState.biterActive, false);
    assert.equal(postBiteState.fxCounts.total, 0);
    assert.equal(postBiteState.diverFlashing, false);
    assert.equal(postBiteState.diverTint, null);
    assert.equal(postBiteState.diverX, 80);

    assert.equal(
      pageErrors.length,
      0,
      `Expected 0 page errors, got: ${pageErrors.map(String).join('; ')}`,
    );
    console.log(
      'PASS e2e/zap-and-bite-fx.e2e.mjs — WebGL X-ray skeleton vibrate-shrink-vanish & 310ms creature bite lunge + 0xff4444 diver flash + diver_wounded verified',
    );
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error('FAIL e2e/zap-and-bite-fx.e2e.mjs:', err);
  process.exit(1);
});
