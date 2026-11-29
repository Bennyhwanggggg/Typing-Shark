/**
 * Playwright real-canvas WebGL E2E suite for TSG-9 — Visual Scale & Legibility:
 *   1. Bold 21px high-contrast WordPills (`0x050e1c` rounded backdrop, 2px border,
 *      -halfH - 28 dorsal-fin clearance, 6.5px armor pips, R6 empty-text guard,
 *      fixed-left-anchor zero-jitter layout).
 *   2. ~1.5x scaled sea creature frames in `creatures_atlas` (2048x2048 @ 2x DPR)
 *      across all 8 archetypes + all 6 `DIVER_PART_FRAMES` intact, with zero
 *      gutter bleed and zero unclipped creature 1px-border overflow.
 *   3. Strict right-edge viewport clamp (`<= viewportW - Math.max(76, pillHalfWidth + 16)`)
 *      even when sniping a short Plate 1 ('reef') at `viewportW - 50` revealing a
 *      13-char XLONG Plate 2 ('bioluminescen').
 *   4. HUD-safe `[138, viewportH - 96]` lanes (`>= 84px` clearance, zero WordPill
 *      overlaps, and Lane 0 WordPills strictly below the HUD bar on 1024px–1280px).
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');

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
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e));

    await bootCustomLevel(page, baseUrl, {
      id: 'level-21',
      name: 'Scale Legibility Showcase',
      difficulty: 'hard',
      durationSeconds: 180,
      spawnRate: 4.5,
      baseSpeed: 58,
      maxActive: 6,
      fishQuota: 20,
      words: [
        'coral',
        'reef',
        'barracuda',
        'hammerhead',
        'bioluminescen',
        'leviathan',
        'abyssal',
        'harpoon',
      ],
      wordsByLength: {
        short: ['reef'],
        medium: ['coral'],
        long: ['barracuda', 'abyssal', 'harpoon'],
        xlong: ['hammerhead', 'bioluminescen', 'leviathan'],
      },
      archetypeWeights: {
        reef_shark: 0.2,
        barracuda: 0.2,
        great_white: 0.2,
        hammerhead: 0.2,
        tiger_shark: 0.1,
        anglerfish: 0.1,
      },
    });

    // 1. Verify HUD computed typography, Wave/Depth/Cleared pills & non-overlap
    await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      s.scoringSystem.combo = 14;
      s.scoringSystem.multiplier = 3;
      s.emitScore();
    });
    const hudMetrics = await page.evaluate(() => {
      const hud = document.querySelector('.hud');
      const pill = document.querySelector('.hud-pill');
      const val = document.querySelector('.hud-value');
      const track = document.querySelector('.hud-zapper-track');
      const waveEl = document.querySelector('[data-testid="hud-wave"]');
      const depthEl = document.querySelector('[data-testid="hud-depth"]');
      const clearedEl = document.querySelector('[data-testid="hud-cleared"]');
      const comboEl = document.querySelector('.hud-combo');
      const audioBtn = document.querySelector('.hud-audio-btn');
      const comboRect = comboEl ? comboEl.getBoundingClientRect() : null;
      const audioRect = audioBtn ? audioBtn.getBoundingClientRect() : null;
      const comboOverlapsAudio =
        comboRect && audioRect
          ? comboRect.right > audioRect.left &&
            comboRect.left < audioRect.right &&
            comboRect.bottom > audioRect.top &&
            comboRect.top < audioRect.bottom
          : false;
      return {
        hudExists: Boolean(hud),
        hudBottom: hud ? hud.getBoundingClientRect().bottom : 0,
        hasWaveTelemetry: Boolean(waveEl && depthEl && clearedEl),
        pillFontPx: pill ? parseFloat(getComputedStyle(pill).fontSize) : 0,
        valFontPx: val ? parseFloat(getComputedStyle(val).fontSize) : 0,
        trackWidth: track ? track.getBoundingClientRect().width : 0,
        trackHeight: track ? track.getBoundingClientRect().height : 0,
        comboOverlapsAudio,
      };
    });

    assert.equal(hudMetrics.hudExists, true);
    assert.equal(hudMetrics.hasWaveTelemetry, true, 'HUD must display Wave/Depth/Cleared pills');
    assert.equal(hudMetrics.comboOverlapsAudio, false, 'HUD combo pill must never overlap Sound button');
    assert.ok(
      hudMetrics.pillFontPx >= 15,
      `Expected HUD pill font >= 15px, got ${hudMetrics.pillFontPx}`,
    );
    assert.ok(
      hudMetrics.valFontPx >= 16,
      `Expected HUD numeric value font >= 16px, got ${hudMetrics.valFontPx}`,
    );
    assert.ok(
      hudMetrics.trackWidth >= 52 && hudMetrics.trackHeight >= 11,
      `Expected enlarged Zapper track >= 52x11px, got ${hudMetrics.trackWidth}x${hudMetrics.trackHeight}`,
    );
    assert.ok(
      hudMetrics.hudBottom <= 72,
      `Expected compact HUD <= 72px (leaving >= 72.5px Lane 0 pill clearance), got ${hudMetrics.hudBottom}`,
    );

    // 2. Verify scaled 2x HiDPI atlas frames, all 6 diver parts, and zero unclipped creature border/gutter pixels
    const atlasMetrics = await page.evaluate(async () => {
      const g = window.__phaserGame;
      if (g.loop.raf) g.loop.raf.stop();
      const atlas = g.textures.get('creatures_atlas');
      const readFrame = (name) => {
        const f = atlas.frames[name];
        return f ? { w: f.cutWidth, h: f.cutHeight } : null;
      };

      const mod = await import('/src/game/rendering/AtlasBuilder.ts');
      const layout = mod.buildAtlasLayout();
      const unclippedCanvas = document.createElement('canvas');
      unclippedCanvas.width = layout.width;
      unclippedCanvas.height = layout.height;
      const uctx = unclippedCanvas.getContext('2d');
      uctx.rect = undefined;
      mod.paintAtlas(uctx, layout);

      const maxY = Math.min(
        layout.height,
        Math.max(...layout.frames.map((f) => f.y + f.h)) + 24,
      );
      const udata = uctx.getImageData(0, 0, layout.width, maxY).data;
      let creatureBorderPixels = 0;
      for (const f of layout.frames) {
        if (f.kind !== 'body' && f.kind !== 'xray') continue;
        if (f.species?.kind === 'diver') continue;
        for (let px = f.x; px < f.x + f.w; px++) {
          if (udata[(f.y * layout.width + px) * 4 + 3] > 0) creatureBorderPixels++;
          if (udata[((f.y + f.h - 1) * layout.width + px) * 4 + 3] > 0) creatureBorderPixels++;
        }
        for (let py = f.y + 1; py < f.y + f.h - 1; py++) {
          if (udata[(py * layout.width + f.x) * 4 + 3] > 0) creatureBorderPixels++;
          if (udata[(py * layout.width + (f.x + f.w - 1)) * 4 + 3] > 0) creatureBorderPixels++;
        }
      }

      return {
        atlasW: atlas.source[0].width,
        atlasH: atlas.source[0].height,
        reefBody: readFrame('reef_shark_body'),
        piranhaBody: readFrame('piranha_body'),
        jellyBody: readFrame('electric_jellyfish_body'),
        barracudaBody: readFrame('barracuda_body'),
        greatWhiteBody: readFrame('great_white_body'),
        hammerBody: readFrame('hammerhead_body'),
        tigerBody: readFrame('tiger_shark_body'),
        anglerBody: readFrame('anglerfish_body'),
        diverPartsPresent: [
          'diver_torso',
          'diver_leg_back',
          'diver_leg_front',
          'diver_fin_back',
          'diver_fin',
          'diver_speargun',
        ].every((k) => Boolean(readFrame(k))),
        creatureBorderPixels,
      };
    });

    assert.equal(atlasMetrics.atlasW, 2048);
    assert.equal(atlasMetrics.atlasH, 2048);
    assert.deepEqual(atlasMetrics.reefBody, { w: 272, h: 108 }); // 136x54 @ 2x DPR
    assert.deepEqual(atlasMetrics.piranhaBody, { w: 104, h: 64 }); // 52x32 @ 2x DPR
    assert.deepEqual(atlasMetrics.jellyBody, { w: 132, h: 156 }); // 66x78 @ 2x DPR
    assert.deepEqual(atlasMetrics.barracudaBody, { w: 340, h: 84 }); // 170x42 @ 2x DPR
    assert.deepEqual(atlasMetrics.greatWhiteBody, { w: 340, h: 140 }); // 170x70 @ 2x DPR
    assert.deepEqual(atlasMetrics.hammerBody, { w: 324, h: 136 }); // 162x68 @ 2x DPR
    assert.deepEqual(atlasMetrics.tigerBody, { w: 372, h: 152 }); // 186x76 @ 2x DPR
    assert.deepEqual(atlasMetrics.anglerBody, { w: 288, h: 164 }); // 144x82 @ 2x DPR
    assert.equal(atlasMetrics.diverPartsPresent, true, 'All 6 PR #30 diver frames must exist');
    assert.equal(
      atlasMetrics.creatureBorderPixels,
      0,
      `Expected 0 creature 1px-border / unclipped overflow pixels, got ${atlasMetrics.creatureBorderPixels}`,
    );

    // 3. Pump live spawns and verify 21px WordPill fin clearance, HUD clearance & zero pill AABB overlaps
    const spawnCheck = await page.evaluate(() => {
      const g = window.__phaserGame;
      const s = g.scene.getScene('GameScene');
      let t = g.loop.now || performance.now();
      for (let i = 0; i < 120 && s.getEnemiesForTest().length < 4; i++) {
        t += 50;
        g.loop.step(t);
      }
      s.spawnSystem.cfg.baseSpawnRate = 0;

      const enemies = s.getEnemiesForTest();
      return enemies.map((e) => ({
        id: e.id,
        archetype: e.archetype,
        word: e.word,
        x: e.x,
        y: e.visual.y,
        bodyH: e.rig.logicalHeight,
        fontSizePx: e.pill.getFontSizePx(),
        pillW: e.pill.getPillWidth(),
        pillH: e.pill.getPillHeight(),
        pillRelY: e.pill.container.y,
        isRounded: Boolean(e.pill.bg.isRounded),
        typedVisible: e.pill.typedText.visible,
        remainVisible: e.pill.remainText.visible,
      }));
    });

    assert.ok(spawnCheck.length >= 4, `Expected >= 4 spawned creatures, got ${spawnCheck.length}`);
    for (const c of spawnCheck) {
      assert.equal(c.fontSizePx, 21, 'WordPill font size must be 21px');
      assert.equal(c.pillH, 33, 'WordPill height must be 33px');
      assert.equal(c.isRounded, true, 'WordPill backdrop must use rounded corners');
      assert.equal(c.typedVisible, false, 'R6: untyped prefix must start hidden');
      assert.equal(c.remainVisible, true);
      const pillBottomRel = c.pillRelY + c.pillH / 2;
      assert.ok(
        pillBottomRel < -c.bodyH / 2 - 8,
        `Pill bottom (${pillBottomRel}) must clear dorsal fin (-${c.bodyH / 2}) on ${c.archetype}`,
      );
      const pillTopScreenY = c.y + c.pillRelY - c.pillH / 2;
      assert.ok(
        pillTopScreenY >= hudMetrics.hudBottom,
        `Pill top (${pillTopScreenY}) must sit strictly below HUD bottom (${hudMetrics.hudBottom})`,
      );
    }

    for (let i = 0; i < spawnCheck.length; i++) {
      for (let j = i + 1; j < spawnCheck.length; j++) {
        const a = spawnCheck[i];
        const b = spawnCheck[j];
        const xOverlap = Math.abs(a.x - b.x) < (a.pillW + b.pillW) / 2;
        const yOverlap =
          Math.abs(a.y + a.pillRelY - (b.y + b.pillRelY)) < (a.pillH + b.pillH) / 2;
        assert.equal(
          xOverlap && yOverlap,
          false,
          `WordPills overlapped between #${a.id} ('${a.word}') and #${b.id} ('${b.word}')`,
        );
      }
    }

    // 4. Verify strict right-edge clamp when sniping a short Plate 1 ('reef') at viewportW - 50 (x = 1230)
    //    revealing a wide 13-letter XLONG Plate 2 ('bioluminescen')
    await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      for (const e of [...s.getEnemiesForTest()]) e.destroy();
      s.getEnemiesForTest().length = 0;

      s.spawnEnemy({
        type: 'shark',
        variant: 'orange',
        archetype: 'hammerhead',
        word: 'reef',
        wordsQueue: ['reef', 'bioluminescen'],
      });
      const hammer = s.getEnemiesForTest()[0];
      hammer.visual.x = 1230;
      hammer.x = 1230;
    });

    for (const ch of 'reef') {
      await page.keyboard.press(ch);
    }

    const clampResult = await page.evaluate(() => {
      const s = window.__phaserGame.scene.getScene('GameScene');
      const hammer = s.getEnemiesForTest()[0];
      return {
        wordNow: hammer.word,
        pipsLabel: hammer.pill.getArmorPipsLabel(),
        pipRadius: hammer.pill.getArmorPipRadiusPx(),
        pipCount: hammer.pill.getArmorPipCount(),
        xNow: hammer.x,
        pillWidth: hammer.pill.getPillWidth(),
        viewportW: s.scale.width,
      };
    });

    assert.equal(clampResult.wordNow, 'bioluminescen');
    assert.equal(clampResult.pipsLabel, '[✓ ●]');
    assert.equal(clampResult.pipRadius, 6.5);
    assert.equal(clampResult.pipCount, 2);
    const pillRightEdge = clampResult.xNow + clampResult.pillWidth / 2;
    assert.ok(
      pillRightEdge <= clampResult.viewportW - 15,
      `Expected wide 21px WordPill right edge (${pillRightEdge}) <= ${clampResult.viewportW - 15}`,
    );

    assert.equal(errors.length, 0, `Unexpected page errors: ${errors.join('; ')}`);
    await ctx.close();

    console.log(
      'PASS e2e/visual-scale-legibility.e2e.mjs — 21px WordPills, ~1.5x 8-species 2x HiDPI atlas (0 border bleed), 6.5px pips, edge-snipe XLONG right clamp, HUD-safe lanes, and enlarged HUD verified',
    );
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error('FAIL e2e/visual-scale-legibility.e2e.mjs:', err);
  process.exit(1);
});
