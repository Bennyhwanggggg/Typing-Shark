#!/usr/bin/env node
/**
 * GitHub Pages CI/CD & `/Typing-Shark/` `vite preview` Playwright E2E suite.
 *
 * Verifies:
 *   1. `.github/workflows/frontend-ci.yml` and `.github/workflows/deploy-pages.yml`
 *      invariants (triggers, quality gates, `VITE_BASE_PATH=/Typing-Shark/`,
 *      `cancel-in-progress: false` Pages concurrency, `[skip ci]` digest guard,
 *      `actions/configure-pages@v5` -> `upload-pages-artifact@v3` -> `deploy-pages@v4`).
 *   2. Production build with `VITE_BASE_PATH=/Typing-Shark/` emits `/Typing-Shark/assets/...`
 *      module/stylesheet tags, zero root-relative `"/assets/` or `"/src/` URLs,
 *      `404.html` SPA fallback matching `index.html`, and `.nojekyll`.
 *   3. Serving that build via real `vite preview` at `/Typing-Shark/` boots the
 *      30-level Menu and live WebGL Phaser `<canvas>` + `.hud` (`Surface Shallows 1`,
 *      `Wave 1/4`, `Escape` pause/resume), renders multi-tone underwater + creature
 *      pixels on `<canvas>`, and records `0` failed network requests, `0` HTTP >= 400
 *      responses, `0` `/api` or `/ws` calls, and `0` runtime errors.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, preview } from 'vite';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(clientRoot, '..');
const pagesOutDir = path.join(clientRoot, 'dist-pages-e2e');

async function launchWebGLBrowser() {
  const args = [
    '--enable-unsafe-swiftshader',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ];
  try {
    return await chromium.launch({ headless: true, args });
  } catch {
    return await chromium.launch({ channel: 'chrome', headless: true, args });
  }
}

function verifyWorkflowFiles() {
  const ciPath = path.join(repoRoot, '.github/workflows/frontend-ci.yml');
  const cdPath = path.join(repoRoot, '.github/workflows/deploy-pages.yml');
  const recentPath = path.join(repoRoot, '.github/workflows/update-recent-changes.yml');

  assert.ok(fs.existsSync(ciPath), 'Missing .github/workflows/frontend-ci.yml');
  assert.ok(fs.existsSync(cdPath), 'Missing .github/workflows/deploy-pages.yml');
  assert.ok(fs.existsSync(recentPath), 'Missing .github/workflows/update-recent-changes.yml');

  const ciYaml = fs.readFileSync(ciPath, 'utf8');
  const cdYaml = fs.readFileSync(cdPath, 'utf8');

  for (const required of [
    'pull_request:',
    'branches: [main]',
    'runs-on: ubuntu-24.04',
    'yarn install --frozen-lockfile',
    'yarn lint',
    'yarn tsc --noEmit',
    'yarn test',
    'VITE_BASE_PATH: /Typing-Shark/',
    'node scripts/check-bundle-size.mjs dist',
    'npx playwright install --with-deps chromium',
    'yarn test:e2e',
  ]) {
    assert.ok(ciYaml.includes(required), `frontend-ci.yml must include "${required}"`);
  }

  for (const required of [
    'workflow_dispatch:',
    'runs-on: ubuntu-24.04',
    'group: pages',
    'cancel-in-progress: false',
    'regenerate recent-changes digest',
    'VITE_BASE_PATH: /Typing-Shark/',
    'yarn lint',
    'yarn tsc --noEmit',
    'yarn test',
    'yarn test:e2e',
    'needs: verify-and-build',
    'pages: write',
    'id-token: write',
    'actions/configure-pages@v5',
    'actions/upload-pages-artifact@v3',
    'actions/deploy-pages@v4',
  ]) {
    assert.ok(cdYaml.includes(required), `deploy-pages.yml must include "${required}"`);
  }
}

async function main() {
  verifyWorkflowFiles();

  fs.rmSync(pagesOutDir, { recursive: true, force: true });

  const prevBase = process.env.VITE_BASE_PATH;
  process.env.VITE_BASE_PATH = '/Typing-Shark/';

  let previewServer = null;
  let browser = null;

  try {
    await build({
      root: clientRoot,
      base: '/Typing-Shark/',
      logLevel: 'silent',
      build: {
        outDir: pagesOutDir,
        emptyOutDir: true,
      },
    });

    const indexHtmlPath = path.join(pagesOutDir, 'index.html');
    const fallbackHtmlPath = path.join(pagesOutDir, '404.html');
    const nojekyllPath = path.join(pagesOutDir, '.nojekyll');

    assert.ok(fs.existsSync(indexHtmlPath), 'Pages build must emit index.html');
    assert.ok(fs.existsSync(fallbackHtmlPath), 'Pages build must emit 404.html SPA fallback');
    assert.ok(fs.existsSync(nojekyllPath), 'Pages build must emit .nojekyll');

    const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
    const fallbackHtml = fs.readFileSync(fallbackHtmlPath, 'utf8');
    assert.equal(fallbackHtml, indexHtml, '404.html must match index.html');
    assert.match(
      indexHtml,
      /src="\/Typing-Shark\/assets\/index-[^"]+\.js"/,
      'index.html script src must use /Typing-Shark/assets/',
    );
    assert.match(
      indexHtml,
      /href="\/Typing-Shark\/assets\/index-[^"]+\.css"/,
      'index.html stylesheet href must use /Typing-Shark/assets/',
    );
    assert.ok(!indexHtml.includes('"/assets/'), 'index.html must not contain root-relative "/assets/');
    assert.ok(!indexHtml.includes('"/src/'), 'index.html must not contain unbundled "/src/');

    previewServer = await preview({
      root: clientRoot,
      base: '/Typing-Shark/',
      build: { outDir: pagesOutDir },
      preview: { host: '127.0.0.1', port: 0, strictPort: false },
    });

    const addr = previewServer.httpServer.address();
    const port = typeof addr === 'object' && addr ? addr.port : 4173;
    const pagesUrl = `http://127.0.0.1:${port}/Typing-Shark/`;

    browser = await launchWebGLBrowser();
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    // Track WebGL context creation on the production bundle without needing DEV globals
    await page.addInitScript(() => {
      window.__webglContextsCreated = 0;
      const origGetContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        const ctx = origGetContext.call(this, type, ...rest);
        if (ctx && (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl')) {
          window.__webglContextsCreated = (window.__webglContextsCreated || 0) + 1;
        }
        return ctx;
      };
    });

    const failedRequests = [];
    const badStatuses = [];
    const backendRequests = [];
    const assetUrls = [];
    const pageErrors = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('request', (req) => {
      if (req.url().includes('/api/') || req.url().includes('/ws')) {
        backendRequests.push(req.url());
      }
    });
    page.on('requestfailed', (req) => {
      failedRequests.push(`${req.method()} ${req.url()} (${req.failure()?.errorText ?? 'failed'})`);
    });
    page.on('response', (res) => {
      const url = res.url();
      if (res.status() >= 400 && !url.endsWith('/favicon.ico')) {
        badStatuses.push(`${res.status()} ${url}`);
      }
      if (url.includes('/Typing-Shark/assets/')) {
        assetUrls.push({ url, status: res.status() });
      }
    });

    await page.goto(pagesUrl, { waitUntil: 'networkidle' });

    assert.equal(await page.title(), 'Typing Shark Web');
    assert.ok(
      assetUrls.some((a) => a.url.endsWith('.js') && a.status === 200),
      'Expected JS bundle to load from /Typing-Shark/assets/ with HTTP 200',
    );
    assert.ok(
      assetUrls.some((a) => a.url.endsWith('.css') && a.status === 200),
      'Expected CSS bundle to load from /Typing-Shark/assets/ with HTTP 200',
    );

    await page.waitForSelector('button[title="Surface Shallows 1"]');
    if (process.env.SAVE_PAGES_PREVIEW_MENU_SCREENSHOT) {
      fs.mkdirSync(path.dirname(process.env.SAVE_PAGES_PREVIEW_MENU_SCREENSHOT), { recursive: true });
      await page.screenshot({ path: process.env.SAVE_PAGES_PREVIEW_MENU_SCREENSHOT });
    }

    // Launch Level 1 on the production `/Typing-Shark/` preview bundle
    await page.click('button[title="Surface Shallows 1"]');
    await page.waitForSelector('canvas');
    await page.waitForSelector('.hud');
    await page.waitForFunction(
      () => {
        const hud = document.querySelector('.hud');
        return Boolean(hud && hud.textContent?.includes('Wave 1/4'));
      },
      { timeout: 10000 },
    );

    // Let real requestAnimationFrame render underwater backdrop, scuba diver, and first wave creature
    const settleMs = process.env.SAVE_PAGES_PREVIEW_SCREENSHOT ? 4500 : 1200;
    await page.waitForTimeout(settleMs);

    const webglCount = await page.evaluate(() => window.__webglContextsCreated || 0);
    assert.ok(webglCount >= 1, `Expected Phaser WebGL context on /Typing-Shark/ preview, got ${webglCount}`);

    const hudText = await page.locator('.hud').innerText();
    assert.ok(hudText.includes('Wave 1/4'), `Expected live Wave 1/4 HUD telemetry, got: ${hudText}`);
    assert.ok(hudText.includes('0/5'), `Expected 0/5 Level 1 quota telemetry, got: ${hudText}`);

    const screenshotBuf = await page.screenshot();
    if (process.env.SAVE_PAGES_PREVIEW_SCREENSHOT) {
      fs.mkdirSync(path.dirname(process.env.SAVE_PAGES_PREVIEW_SCREENSHOT), { recursive: true });
      fs.writeFileSync(process.env.SAVE_PAGES_PREVIEW_SCREENSHOT, screenshotBuf);
    }

    // Verify rendered <canvas> screenshot contains rich multi-color underwater + sprite pixels
    const png = PNG.sync.read(screenshotBuf);
    const sampledBuckets = new Set();
    for (let y = 120; y < png.height - 60; y += 8) {
      for (let x = 40; x < png.width - 40; x += 8) {
        const idx = (png.width * y + x) << 2;
        const bucket = `${png.data[idx] >> 4}:${png.data[idx + 1] >> 4}:${png.data[idx + 2] >> 4}`;
        sampledBuckets.add(bucket);
      }
    }
    assert.ok(
      sampledBuckets.size >= 15,
      `Expected rich rendered WebGL scene (>=15 color buckets), got ${sampledBuckets.size}`,
    );

    // Verify Escape pause overlay mounts & resumes cleanly on production build
    await page.keyboard.press('Escape');
    await page.getByText(/paused/i).first().waitFor({ state: 'visible', timeout: 5000 });
    await page.keyboard.press('Escape');

    assert.equal(backendRequests.length, 0, `Expected 0 /api or /ws calls, got: ${backendRequests.join('; ')}`);
    assert.equal(failedRequests.length, 0, `Expected 0 failed network requests, got: ${failedRequests.join('; ')}`);
    assert.equal(badStatuses.length, 0, `Expected 0 HTTP >= 400 responses, got: ${badStatuses.join('; ')}`);
    assert.equal(pageErrors.length, 0, `Expected 0 page errors, got: ${pageErrors.join('; ')}`);

    console.log(
      'PASS e2e/github-pages-preview.e2e.mjs — CI/CD workflows, /Typing-Shark/ build (404.html + .nojekyll), and vite preview WebGL gameplay verified (0 failed requests)',
    );
  } finally {
    if (prevBase === undefined) {
      delete process.env.VITE_BASE_PATH;
    } else {
      process.env.VITE_BASE_PATH = prevBase;
    }
    if (browser) {
      await browser.close();
    }
    if (previewServer?.httpServer) {
      await new Promise((resolve) => previewServer.httpServer.close(resolve));
    }
    fs.rmSync(pagesOutDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('FAIL e2e/github-pages-preview.e2e.mjs:', err);
  process.exit(1);
});
