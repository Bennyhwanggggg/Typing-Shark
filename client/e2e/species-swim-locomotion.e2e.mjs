/**
 * Playwright real-canvas WebGL E2E suite for Species-Accurate Multi-Frame
 * Sprite Sheets & Marine Locomotion Animations (`species-swim-locomotion.e2e.mjs`):
 *   1. Real Skia/Canvas2D pixel verification on `creatures_atlas` (`<= 4096x4096`):
 *      - All 9 core species (`reef_shark`, `great_white`, `hammerhead`, `tiger_shark`,
 *        `barracuda`, `piranha`, `electric_jellyfish`, `anglerfish`, `boss_shark`)
 *        have 6 pairwise non-identical RGBA swim frames (`_body_0` .. `_body_5`).
 *      - 0 cross-frame gutter bleed pixels & 0 1px cell-border pixels.
 *   2. Live WebGL `GameScene` frame cycling + zero cetacean vertical torso humping +
 *      `electric_jellyfish` asymmetric systole/diastole squash-and-stretch.
 *   3. Live Level 30 Megalodon `BossScene` thunniform frame cycling + 0 `__MISSING`
 *      textures + 0 console/page errors.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchHeadlessWebGLBrowser } from './launchBrowser.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const artifactDir = process.env.SPECIES_SWIM_ARTIFACT_DIR || '';

function saveArtifactIfRequested(filename, buffer) {
  if (!artifactDir) return;
  fs.mkdirSync(artifactDir, { recursive: true });
  fs.writeFileSync(path.join(artifactDir, filename), buffer);
}

async function bootLevel(page, baseUrl, level, targetScene = 'GameScene') {
  await page.addInitScript(
    ({ lvl }) => {
      window.__TYPING_SHARK_TEST_CATALOG__ = {
        summaries: [
          {
            id: lvl.id,
            name: lvl.name,
            difficulty: lvl.difficulty ?? 'medium',
            fishQuota: lvl.fishQuota ?? 20,
            isBoss: Boolean(lvl.isBoss),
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
    (sceneKey) => Boolean(window.__phaserGame?.scene?.isActive(sceneKey)),
    targetScene,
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

  const browser = await launchHeadlessWebGLBrowser();

  try {
    // ── Scenario 1: Real Skia RGBA Pixel Non-Identity + 0 Bleed + Live GameScene ──
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          errors.push(`console.error(${msg.location()?.url ?? ''}): ${msg.text()}`);
        }
      });
      await page.route('**/favicon.ico', (route) =>
        route.fulfill({ status: 204, body: '' }),
      );

      await bootLevel(page, baseUrl, {
        id: 'level-18',
        name: 'Pelagic Locomotion Showcase',
        difficulty: 'medium',
        durationSeconds: 240,
        spawnRate: 99,
        baseSpeed: 64,
        maxActive: 10,
        fishQuota: 20,
        words: ['shark', 'coral', 'abyss', 'trench', 'kelp', 'surge', 'reef', 'pearl'],
        archetypeWeights: { great_white: 1 },
      });

      const atlasAudit = await page.evaluate(async () => {
        const g = window.__phaserGame;
        if (g.loop.raf) g.loop.raf.stop();
        const atlas = g.textures.get('creatures_atlas');
        const srcCanvas = atlas.getSourceImage();
        const sctx = srcCanvas.getContext('2d');
        const mod = await import('/src/game/rendering/AtlasBuilder.ts');
        const layout = mod.getAtlasLayout();

        const maxUsedY = Math.min(
          layout.height,
          Math.max(...layout.frames.map((f) => f.y + f.h)) + 24,
        );
        const fullData = sctx.getImageData(0, 0, layout.width, maxUsedY).data;
        const mask = new Uint8Array(layout.width * maxUsedY);
        let borderPixels = 0;

        for (const f of layout.frames) {
          for (let py = f.y; py < f.y + f.h && py < maxUsedY; py++) {
            mask.fill(1, py * layout.width + f.x, py * layout.width + f.x + f.w);
          }
          if ((f.kind === 'body' || f.kind === 'xray') && f.species?.kind !== 'diver') {
            for (let px = f.x; px < f.x + f.w; px++) {
              if (fullData[(f.y * layout.width + px) * 4 + 3] > 0) borderPixels++;
              if (fullData[((f.y + f.h - 1) * layout.width + px) * 4 + 3] > 0) borderPixels++;
            }
            for (let py = f.y + 1; py < f.y + f.h - 1; py++) {
              if (fullData[(py * layout.width + f.x) * 4 + 3] > 0) borderPixels++;
              if (fullData[(py * layout.width + (f.x + f.w - 1)) * 4 + 3] > 0) borderPixels++;
            }
          }
        }

        let gutterBleedPixels = 0;
        for (let idx = 0, n = layout.width * maxUsedY; idx < n; idx++) {
          if (mask[idx] === 0 && fullData[idx * 4 + 3] > 0) gutterBleedPixels++;
        }

        const coreSpecies = [
          'great_white',
          'hammerhead',
          'boss_shark',
          'reef_shark',
          'tiger_shark',
          'barracuda',
          'piranha',
          'electric_jellyfish',
          'anglerfish',
        ];

        const speciesStats = {};
        for (const sp of coreSpecies) {
          const buffers = [];
          for (let f = 0; f < 6; f++) {
            const rect = layout.byName[`${sp}_body_${f}`];
            buffers.push(sctx.getImageData(rect.x, rect.y, rect.w, rect.h).data);
          }
          let minPairDiffPixels = Infinity;
          for (let i = 0; i < 6; i++) {
            for (let j = i + 1; j < 6; j++) {
              let diffPx = 0;
              const a = buffers[i];
              const b = buffers[j];
              for (let k = 0; k < a.length; k += 4) {
                if (
                  a[k] !== b[k] ||
                  a[k + 1] !== b[k + 1] ||
                  a[k + 2] !== b[k + 2] ||
                  a[k + 3] !== b[k + 3]
                ) {
                  diffPx++;
                }
              }
              if (diffPx < minPairDiffPixels) minPairDiffPixels = diffPx;
            }
          }
          speciesStats[sp] = { minPairDiffPixels };
        }

        return {
          rendererType: g.renderer.type,
          atlasW: srcCanvas.width,
          atlasH: srcCanvas.height,
          borderPixels,
          gutterBleedPixels,
          speciesStats,
        };
      });

      assert.equal(atlasAudit.rendererType, 2, 'Must run WebGL renderer');
      assert.ok(atlasAudit.atlasW <= 4096 && atlasAudit.atlasH <= 4096, 'Atlas must stay <= 4096x4096');
      assert.equal(atlasAudit.gutterBleedPixels, 0, 'Expected 0 gutter bleed pixels');
      assert.equal(atlasAudit.borderPixels, 0, 'Expected 0 creature 1px border bleed pixels');
      for (const [sp, st] of Object.entries(atlasAudit.speciesStats)) {
        assert.ok(
          st.minPairDiffPixels >= 25,
          `Expected all 6 frames of ${sp} to differ by >= 25 pixels, minPairDiffPixels=${st.minPairDiffPixels}`,
        );
      }

      if (artifactDir) {
        const sheetDataUrl = await page.evaluate(async () => {
          const atlas = window.__phaserGame.textures.get('creatures_atlas');
          const srcCanvas = atlas.getSourceImage();
          const mod = await import('/src/game/rendering/AtlasBuilder.ts');
          const layout = mod.getAtlasLayout();
          const rows = [
            ['great_white', 'Great White (thunniform)'],
            ['hammerhead', 'Hammerhead (thunniform + cephalofoil yaw)'],
            ['boss_shark', 'Megalodon Boss (thunniform + jaw ventilation)'],
            ['reef_shark', 'Reef Shark (carangiform)'],
            ['tiger_shark', 'Tiger Shark (carangiform + stripe flex)'],
            ['barracuda', 'Barracuda (dart + forked tail snap)'],
            ['piranha', 'Piranha (pectoral sculling + flutter)'],
            ['electric_jellyfish', 'Electric Jellyfish (systole/diastole jet)'],
            ['anglerfish', 'Anglerfish (fin-ray sculling + lure sway)'],
          ];
          const out = document.createElement('canvas');
          out.width = 1480;
          out.height = 1040;
          const c = out.getContext('2d');
          const bg = c.createLinearGradient(0, 0, 0, out.height);
          bg.addColorStop(0, '#061a33');
          bg.addColorStop(1, '#020814');
          c.fillStyle = bg;
          c.fillRect(0, 0, out.width, out.height);
          c.fillStyle = '#7ef9ff';
          c.font = 'bold 20px monospace';
          c.fillText('TYPING SHARK — 6-FRAME SPECIES-ACCURATE SPRITE SHEET VARIATIONS (2x HiDPI)', 28, 36);

          rows.forEach(([key, label], rIdx) => {
            const yTop = 56 + rIdx * 108;
            c.fillStyle = 'rgba(15, 32, 58, 0.78)';
            c.fillRect(20, yTop, 1440, 98);
            c.fillStyle = '#e2e8f0';
            c.font = 'bold 14px monospace';
            c.fillText(label, 32, yTop + 54);

            for (let f = 0; f < 6; f++) {
              const rect = layout.byName[`${key}_body_${f}`];
              const cellX = 370 + f * 180;
              c.strokeStyle = 'rgba(56, 189, 248, 0.25)';
              c.strokeRect(cellX, yTop + 8, 168, 82);
              const scale = Math.min(156 / rect.w, 72 / rect.h);
              const dw = rect.w * scale;
              const dh = rect.h * scale;
              c.drawImage(
                srcCanvas,
                rect.x,
                rect.y,
                rect.w,
                rect.h,
                cellX + (168 - dw) / 2,
                yTop + 8 + (82 - dh) / 2,
                dw,
                dh,
              );
              c.fillStyle = '#94a3b8';
              c.font = '11px monospace';
              c.fillText(`f${f}`, cellX + 6, yTop + 21);
            }
          });
          return out.toDataURL('image/png');
        });
        saveArtifactIfRequested(
          'species_swim_01_spritesheet_grid.png',
          Buffer.from(sheetDataUrl.split(',')[1], 'base64'),
        );
      }

      // Spawn all 8 non-boss sea creatures in GameScene and verify live frame cycling & kinematics
      const liveSwim = await page.evaluate(() => {
        const g = window.__phaserGame;
        const s = g.scene.getScene('GameScene');
        for (const e of [...s.getEnemiesForTest()]) {
          e.destroy?.();
        }
        s.getEnemiesForTest().length = 0;

        const roster = [
          { archetype: 'great_white', word: 'shark', x: 1020, y: 195 },
          { archetype: 'hammerhead', word: 'coral', x: 760, y: 235 },
          { archetype: 'tiger_shark', word: 'abyss', x: 1060, y: 345 },
          { archetype: 'reef_shark', word: 'trench', x: 790, y: 390 },
          { archetype: 'barracuda', word: 'surge', x: 1020, y: 495 },
          { archetype: 'piranha', word: 'k', x: 640, y: 515 },
          { archetype: 'electric_jellyfish', word: 'kelp', x: 520, y: 270 },
          { archetype: 'anglerfish', word: 'pearl', x: 540, y: 445 },
        ];

        for (const item of roster) {
          s.spawnEnemy({
            type: 'shark',
            variant: 'blue',
            archetype: item.archetype,
            word: item.word,
            wordsQueue: [item.word],
          });
          const spawned = s.getEnemiesForTest().at(-1);
          spawned.x = item.x;
          spawned.visual.x = item.x;
          spawned.visual.y = item.y;
        }

        const trackers = s.getEnemiesForTest().map((e) => ({
          archetype: e.archetype,
          mode: e.rig.mode,
          locomotion: e.rig.getLocomotionMode(),
          texKey: e.rig.view.texture?.key,
          seenFrames: new Set([e.rig.view.frame?.name]),
          maxAnteriorDy: 0,
          minScaleX: e.rig.view.scaleX,
          maxScaleX: e.rig.view.scaleX,
          minScaleY: e.rig.view.scaleY,
          maxScaleY: e.rig.view.scaleY,
        }));

        let now = g.loop.time || performance.now();
        for (let step = 0; step < 52; step++) {
          now += 20;
          g.loop.step(now);
          s.getEnemiesForTest().forEach((e, idx) => {
            const tr = trackers[idx];
            if (!tr || !e.rig) return;
            tr.seenFrames.add(e.rig.view.frame?.name);
            const slices = e.rig.getLogicalSpineDisplacements();
            for (let sIdx = 0; sIdx <= 6; sIdx++) {
              tr.maxAnteriorDy = Math.max(tr.maxAnteriorDy, Math.abs(slices[sIdx]));
            }
            tr.minScaleX = Math.min(tr.minScaleX, e.rig.view.scaleX);
            tr.maxScaleX = Math.max(tr.maxScaleX, e.rig.view.scaleX);
            tr.minScaleY = Math.min(tr.minScaleY, e.rig.view.scaleY);
            tr.maxScaleY = Math.max(tr.maxScaleY, e.rig.view.scaleY);
          });
        }

        return trackers.map((t) => ({
          archetype: t.archetype,
          mode: t.mode,
          locomotion: t.locomotion,
          texKey: t.texKey,
          seenFrameCount: t.seenFrames.size,
          seenFrames: [...t.seenFrames],
          maxAnteriorDy: t.maxAnteriorDy,
          scaleXRatio: t.maxScaleX / Math.max(0.01, t.minScaleX),
          scaleYRatio: t.maxScaleY / Math.max(0.01, t.minScaleY),
        }));
      });

      const shotA = await page.screenshot({ type: 'png' });
      saveArtifactIfRequested('species_swim_02_live_pelagic_and_abyssal_cast.png', shotA);

      await page.evaluate(() => {
        const g = window.__phaserGame;
        let now = g.loop.time || performance.now();
        for (let i = 0; i < 14; i++) {
          now += 20;
          g.loop.step(now);
        }
      });
      const shotB = await page.screenshot({ type: 'png' });
      saveArtifactIfRequested('species_swim_03_live_pose_step_later.png', shotB);

      for (const item of liveSwim) {
        assert.notEqual(item.texKey, '__MISSING', `${item.archetype} hit __MISSING texture`);
        assert.equal(item.mode, 'rope', `${item.archetype} must render via 16-slice WebGL Rope`);
        assert.ok(
          item.seenFrameCount >= 4,
          `Expected ${item.archetype} to cycle >= 4 distinct swim frames, got ${item.seenFrames.join(',')}`,
        );
        assert.equal(
          item.maxAnteriorDy,
          0,
          `${item.archetype} exhibited dolphin-like anterior vertical humping (${item.maxAnteriorDy})`,
        );
        if (item.archetype === 'electric_jellyfish') {
          assert.ok(item.scaleXRatio > 1.1 && item.scaleYRatio > 1.12, 'Jellyfish must squash & stretch radially');
        }
      }

      assert.equal(errors.length, 0, `Unexpected console/page errors: ${errors.join('; ')}`);
      await ctx.close();
    }

    // ── Scenario 2: Level 30 Megalodon Boss Thunniform Frame Cycling ─────────
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          errors.push(`console.error(${msg.location()?.url ?? ''}): ${msg.text()}`);
        }
      });
      await page.route('**/favicon.ico', (route) =>
        route.fulfill({ status: 204, body: '' }),
      );

      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      const bossBtn = page.locator('button[title="DEV only"]');
      await bossBtn.waitFor({ state: 'visible', timeout: 8000 });
      await bossBtn.click();
      await page.waitForFunction(
        () => Boolean(window.__phaserGame?.scene?.isActive('BossScene')),
        { timeout: 10000 },
      );

      const bossCheck = await page.evaluate(() => {
        const g = window.__phaserGame;
        if (g.loop.raf) g.loop.raf.stop();
        const bs = g.scene.getScene('BossScene');
        const rig = bs.getBossRigForTest();
        const seenFrames = new Set([rig.view.frame?.name]);
        let maxAnteriorDy = 0;

        let now = g.loop.time || performance.now();
        // Step past 3.0s intro into full battle stance and observe Megalodon swim frames
        for (let step = 0; step < 190; step++) {
          now += 22;
          g.loop.step(now);
          seenFrames.add(rig.view.frame?.name);
          const slices = rig.getLogicalSpineDisplacements();
          for (let i = 0; i <= 9; i++) {
            maxAnteriorDy = Math.max(maxAnteriorDy, Math.abs(slices[i]));
          }
        }

        return {
          texKey: rig.view.texture?.key,
          locomotion: rig.getLocomotionMode(),
          seenFrameCount: seenFrames.size,
          seenFrames: [...seenFrames],
          maxAnteriorDy,
        };
      });

      const bossShot = await page.screenshot({ type: 'png' });
      saveArtifactIfRequested('species_swim_04_megalodon_boss_thunniform.png', bossShot);

      assert.equal(bossCheck.texKey, 'creatures_atlas');
      assert.equal(bossCheck.locomotion, 'thunniform');
      assert.ok(
        bossCheck.seenFrameCount >= 5,
        `Expected Megalodon boss to cycle >= 5 swim frames, saw ${bossCheck.seenFrames.join(',')}`,
      );
      assert.equal(bossCheck.maxAnteriorDy, 0, 'Megalodon torso must stay free of cetacean vertical waves');
      assert.equal(errors.length, 0, `Unexpected BossScene errors: ${errors.join('; ')}`);
      await ctx.close();
    }

    console.log(
      'PASS e2e/species-swim-locomotion.e2e.mjs — 6-frame non-identical RGBA sprites, 0 border/gutter bleed, non-cetacean kinematics & Megalodon boss verified',
    );
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error('FAIL e2e/species-swim-locomotion.e2e.mjs:', err);
  process.exit(1);
});
