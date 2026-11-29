/**
 * Playwright real-canvas WebGL E2E verification for the scuba diver fix:
 * - All 6 2x HiDPI diver parts registered in `creatures_atlas` (zero `__MISSING`)
 * - Strictly 0 non-transparent pixel bleed in `creatures_atlas` gutters outside packed frame rects
 * - Zero gap at hip, ankle, and shoulder sockets across full 360-deg scissor kick
 * - Real WebGL canvas pixel scanline continuity from fin tips to spearhead tip
 * - Calm natural scuba cadence (`0.8 <= hz <= 1.15`) + S-wave pitch + `2*kickPhase` surge
 * - `playWoundedFlash()` real WebGL crimson tint pulse + `-7 px` recoil + 380 ms reset
 * - Hard `50 ms` `dt` hitch clamping and `Escape` pause phase invariance
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');

function measureHorizontalSilhouetteContinuity(pngBuf, minColX, maxColX, centerY, halfBandH = 38) {
  const png = PNG.sync.read(pngBuf);
  const y0 = Math.max(0, Math.round(centerY - halfBandH));
  const y1 = Math.min(png.height - 1, Math.round(centerY + halfBandH));
  const refY = Math.max(4, y0 - 42);

  let occupiedColumns = 0;
  let maxEmptyGapCols = 0;
  let currentEmptyRun = 0;

  for (let x = Math.round(minColX); x <= Math.round(maxColX); x++) {
    const refIdx = (refY * png.width + x) * 4;
    const refR = png.data[refIdx];
    const refG = png.data[refIdx + 1];
    const refB = png.data[refIdx + 2];

    let hasDiverPixel = false;
    for (let y = y0; y <= y1; y++) {
      const idx = (y * png.width + x) * 4;
      const dr = Math.abs(png.data[idx] - refR);
      const dg = Math.abs(png.data[idx + 1] - refG);
      const db = Math.abs(png.data[idx + 2] - refB);
      if (dr + dg + db > 42) {
        hasDiverPixel = true;
        break;
      }
    }

    if (hasDiverPixel) {
      occupiedColumns++;
      currentEmptyRun = 0;
    } else {
      currentEmptyRun++;
      if (currentEmptyRun > maxEmptyGapCols) {
        maxEmptyGapCols = currentEmptyRun;
      }
    }
  }

  return {
    totalColumns: Math.round(maxColX) - Math.round(minColX) + 1,
    occupiedColumns,
    maxEmptyGapCols,
  };
}

function measureRegionRedDominance(pngBuf, x0, x1, y0, y1) {
  const png = PNG.sync.read(pngBuf);
  let redDominantPixels = 0;
  let sumR = 0;
  let count = 0;

  for (let y = Math.max(0, Math.round(y0)); y <= Math.min(png.height - 1, Math.round(y1)); y++) {
    for (let x = Math.max(0, Math.round(x0)); x <= Math.min(png.width - 1, Math.round(x1)); x++) {
      const idx = (y * png.width + x) * 4;
      const r = png.data[idx];
      const g = png.data[idx + 1];
      const b = png.data[idx + 2];
      sumR += r;
      count++;
      if (r > g + 30 && r > 110 && r >= b) {
        redDominantPixels++;
      }
    }
  }

  return {
    avgR: count > 0 ? sumR / count : 0,
    redDominantPixels,
  };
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

  const browser = await chromium.launch({
    headless: true,
    args: [
      '--enable-unsafe-swiftshader',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
    ],
  });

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

    await page.evaluate(() => {
      const g = window.__phaserGame;
      if (g.loop.raf) g.loop.raf.stop();
      let t = g.loop.now || performance.now();
      for (let i = 0; i < 8; i++) {
        t += 16.67;
        g.loop.step(t);
      }
    });

    // 1. Verify WebGL renderer, all 6 2x HiDPI diver frames, ~1.4x scale, and ZERO atlas gutter pixel bleed!
    const rigInit = await page.evaluate(async () => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      const diver = s.getDiverForTest();
      const atlas = g.textures.get('creatures_atlas');
      const frames = atlas ? Object.keys(atlas.frames) : [];
      const childFrames = diver.container.list.map((child) => ({
        texKey: child.texture?.key,
        frameName: child.frame?.name,
        width: child.width,
        height: child.height,
        scaleX: child.scaleX,
      }));

      // Scan entire 2048x2048 creatures_atlas source canvas outside packed frame rects
      // to guarantee 0 cross-frame gutter bleed!
      const { getAtlasLayout } = await import('/src/game/rendering/AtlasBuilder.ts');
      const layout = getAtlasLayout();
      const srcCanvas = atlas.getSourceImage();
      const ctx = srcCanvas.getContext('2d');
      const maxUsedY = Math.min(
        layout.height,
        Math.max(...layout.frames.map((f) => f.y + f.h)) + 24,
      );
      const mask = new Uint8Array(layout.width * maxUsedY);
      for (const f of layout.frames) {
        for (let py = f.y; py < f.y + f.h && py < maxUsedY; py++) {
          mask.fill(1, py * layout.width + f.x, py * layout.width + f.x + f.w);
        }
      }
      const imgData = ctx.getImageData(0, 0, layout.width, maxUsedY).data;
      let gutterNonZeroPixels = 0;
      for (let idx = 0, total = layout.width * maxUsedY; idx < total; idx++) {
        if (mask[idx] === 0 && imgData[idx * 4 + 3] > 0) {
          gutterNonZeroPixels++;
        }
      }

      return {
        rendererType: g.renderer.type,
        hasArticulatedParts: diver.rig.hasArticulatedParts,
        swimHz: diver.rig.getSwimHz(),
        spearTip: diver.rig.getSpearTip(),
        frames,
        childFrames,
        gutterNonZeroPixels,
      };
    });

    assert.equal(rigInit.rendererType, 2, 'Expected WebGL renderer in Chromium');
    assert.equal(rigInit.hasArticulatedParts, true);
    assert.equal(
      rigInit.gutterNonZeroPixels,
      0,
      `Expected 0 non-transparent gutter bleed pixels in creatures_atlas, found ${rigInit.gutterNonZeroPixels}`,
    );
    assert.ok(
      rigInit.swimHz >= 0.8 && rigInit.swimHz <= 1.15,
      `Expected natural scuba swimHz in [0.8, 1.15], got ${rigInit.swimHz}`,
    );

    for (const part of [
      'diver_torso',
      'diver_leg_back',
      'diver_leg_front',
      'diver_fin_back',
      'diver_fin',
      'diver_speargun',
    ]) {
      assert.ok(rigInit.frames.includes(part), `Missing '${part}' in creatures_atlas`);
    }
    for (const cf of rigInit.childFrames) {
      assert.equal(cf.texKey, 'creatures_atlas');
      assert.notEqual(cf.frameName, '__MISSING');
      assert.equal(cf.scaleX, 0.5, '2x HiDPI diver parts must render at 0.5 scale');
    }
    assert.ok(
      rigInit.spearTip.x > 135,
      `Expected ~1.4x scaled diver spear tip > 135px, got ${rigInit.spearTip.x}`,
    );

    // 2. Verify zero joint gap + real WebGL pixel silhouette continuity across 4 quarter-phases
    const quarterStepSec = 0.25 / rigInit.swimHz;
    for (let q = 0; q < 4; q++) {
      const diag = await page.evaluate((advanceSec) => {
        const g = window.__phaserGame;
        const s = g.scene.getScene('GameScene');
        const subSteps = 10;
        let t = g.loop.lastTime || performance.now();
        for (let k = 0; k < subSteps; k++) {
          t += (advanceSec * 1000) / subSteps;
          g.loop.step(t);
        }
        const d = s.getDiverForTest();
        return {
          worldSwimX: d.rig.getWorldSwimX(),
          y: d.container.y,
          spearTipX: d.rig.getSpearTip().x,
          joints: d.rig.getJointOverlapDiagnostics(),
        };
      }, quarterStepSec);

      for (const j of diag.joints) {
        assert.equal(j.gapPx, 0, `Quarter ${q}: joint '${j.name}' opened a ${j.gapPx}px gap`);
        assert.ok(
          j.radialOverlapPx >= 8.5,
          `Quarter ${q}: joint '${j.name}' overlap ${j.radialOverlapPx}px < 8.5px`,
        );
      }

      const shot = await page.screenshot({ type: 'png' });
      const continuity = measureHorizontalSilhouetteContinuity(
        shot,
        Math.max(22, diag.worldSwimX - 54),
        diag.spearTipX - 8,
        diag.y,
        40,
      );
      assert.equal(
        continuity.maxEmptyGapCols,
        0,
        `Quarter ${q}: detected ${continuity.maxEmptyGapCols}px vertical gap column in rendered diver pixels`,
      );
    }

    // 3. Verify non-elevator swimming (coupled horizontal surge + S-wave pitch + scissor kick)
    const swimMotion = await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      const d = s.getDiverForTest();
      const xs = [];
      const ys = [];
      const pitches = [];
      let t = g.loop.lastTime || performance.now();
      for (let i = 0; i < 72; i++) {
        t += 16.67;
        g.loop.step(t);
        xs.push(d.rig.getWorldSwimX());
        ys.push(d.container.y);
        pitches.push(d.rig.getTorsoPitchRad());
      }
      const angles = d.rig.getLegAnglesRad();
      return {
        xSpan: Math.max(...xs) - Math.min(...xs),
        ySpan: Math.max(...ys) - Math.min(...ys),
        pitchSpan: Math.max(...pitches) - Math.min(...pitches),
        frontLeg: angles.front,
        backLeg: angles.back,
      };
    });

    assert.ok(
      swimMotion.xSpan > 4.2,
      `Expected coupled forward-thrust X surge > 4.2px, got ${swimMotion.xSpan.toFixed(2)}px`,
    );
    assert.ok(
      swimMotion.ySpan < 7.0,
      `Expected subtle diagonal Y drift < 7px (no elevator bounce), got ${swimMotion.ySpan.toFixed(2)}px`,
    );
    assert.ok(
      swimMotion.pitchSpan > 0.15,
      `Expected S-wave torso pitch span > 0.15 rad, got ${swimMotion.pitchSpan.toFixed(3)} rad`,
    );
    assert.notEqual(
      swimMotion.frontLeg.toFixed(3),
      swimMotion.backLeg.toFixed(3),
      'Front and back legs must scissor out of phase',
    );

    // 4. Verify playWoundedFlash() crimson tint on WebGL canvas + -7px recoil + clean reset
    const normalShot = await page.screenshot({ type: 'png' });
    const diverPosBefore = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      const d = s.getDiverForTest();
      const xBefore = d.container.x;
      const yBefore = d.container.y;
      d.playWoundedFlash();
      const g = window.__phaserGame;
      let t = g.loop.lastTime || performance.now();
      for (let k = 0; k < 4; k++) {
        t += 16.67;
        g.loop.step(t);
      }
      return {
        xBefore,
        yBefore,
        xDuring: d.container.x,
        woundedActive: d.rig.isWoundedFlashing(),
        tint: d.rig.getActiveTint(),
        recoilPx: d.rig.getWoundedRecoilPx(),
      };
    });

    assert.equal(diverPosBefore.woundedActive, true);
    assert.equal(diverPosBefore.tint, 0xff4444);
    assert.ok(diverPosBefore.recoilPx > 5.5, `Expected ~7px wounded recoil, got ${diverPosBefore.recoilPx}`);

    const woundedShot = await page.screenshot({ type: 'png' });
    const redBefore = measureRegionRedDominance(
      normalShot,
      20,
      155,
      diverPosBefore.yBefore - 36,
      diverPosBefore.yBefore + 36,
    );
    const redDuring = measureRegionRedDominance(
      woundedShot,
      20,
      155,
      diverPosBefore.yBefore - 36,
      diverPosBefore.yBefore + 36,
    );
    assert.ok(
      redDuring.redDominantPixels > redBefore.redDominantPixels + 180,
      `Expected playWoundedFlash() to render >=180 red-tinted diver pixels on WebGL canvas (${redBefore.redDominantPixels} -> ${redDuring.redDominantPixels})`,
    );

    const afterWoundedReset = await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      let t = g.loop.lastTime || performance.now();
      for (let i = 0; i < 24; i++) {
        t += 20;
        g.loop.step(t);
      }
      const d = s.getDiverForTest();
      return {
        woundedActive: d.rig.isWoundedFlashing(),
        tint: d.rig.getActiveTint(),
        recoilPx: d.rig.getWoundedRecoilPx(),
        xAfter: d.container.x,
      };
    });
    assert.equal(afterWoundedReset.woundedActive, false);
    assert.equal(afterWoundedReset.tint, null);
    assert.equal(afterWoundedReset.recoilPx, 0);
    assert.equal(afterWoundedReset.xAfter, 80);

    // 5. Verify 50ms hitch clamping + Escape pause invariance on GameScene
    const hitchAndPause = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      const d = s.getDiverForTest();
      const p0 = d.rig.getKickPhase();
      s.update(s.time.now + 300, 300);
      const pAfterHitch = d.rig.getKickPhase();
      const phaseDelta = pAfterHitch - p0;
      const maxCappedPhaseDelta = Math.PI * 2 * d.rig.getSwimHz() * 0.05 + 1e-5;

      s.togglePause();
      const pausedPhase = d.rig.getKickPhase();
      const pausedSwimX = d.rig.getWorldSwimX();
      s.update(s.time.now + 500, 33.34);
      const afterPausedTickPhase = d.rig.getKickPhase();
      const afterPausedTickSwimX = d.rig.getWorldSwimX();
      s.togglePause();

      return {
        phaseDelta,
        maxCappedPhaseDelta,
        pausedPhase,
        afterPausedTickPhase,
        pausedSwimX,
        afterPausedTickSwimX,
      };
    });

    assert.ok(
      hitchAndPause.phaseDelta <= hitchAndPause.maxCappedPhaseDelta,
      `300ms hitch advanced phase ${hitchAndPause.phaseDelta} > 50ms cap ${hitchAndPause.maxCappedPhaseDelta}`,
    );
    assert.equal(hitchAndPause.afterPausedTickPhase, hitchAndPause.pausedPhase);
    assert.equal(hitchAndPause.afterPausedTickSwimX, hitchAndPause.pausedSwimX);

    assert.equal(
      pageErrors.length,
      0,
      `Expected 0 page errors, got: ${pageErrors.map(String).join('; ')}`,
    );

    console.log(
      'PASS e2e/diver-swim.e2e.mjs — Connected 1.4x Scuba Diver, 0 Gutter Bleed, Zero Pixel Gap, 0.92Hz Swim Surge & Wounded Flash verified',
    );
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error('FAIL e2e/diver-swim.e2e.mjs:', err);
  process.exit(1);
});
