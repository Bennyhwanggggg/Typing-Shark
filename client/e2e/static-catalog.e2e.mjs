#!/usr/bin/env node
/**
 * Static-build Playwright E2E test (`client/dist/`).
 *
 * Serves `client/dist/` over a minimal zero-backend static HTTP server under a
 * GitHub Pages subpath (`/Typing-Shark/`) and verifies:
 *   1. Menu boots with all 30 deterministic levels across Easy/Medium/Hard and
 *      NO `Ping server` button,
 *   2. Clicking Surface Shallows 1 launches the Phaser canvas and HUD with zero
 *      `/api` or `/ws` network calls, and
 *   3. Local High-Score Leaderboard entries persist across page reloads.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runLevelingWavesE2E } from './leveling-waves.e2e.mjs';
import { launchHeadlessWebGLBrowser } from './launchBrowser.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      const cleanPath = reqUrl.pathname.replace(/^\/Typing-Shark/, '') || '/';
      const relPath = cleanPath === '/' ? 'index.html' : cleanPath.slice(1);
      const filePath = path.resolve(rootDir, relPath);

      if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function launchBrowser() {
  return launchHeadlessWebGLBrowser();
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`E2E assertion failed: ${message}`);
  }
}

async function main() {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error(`Missing ${DIST_DIR}/index.html — run 'yarn build' before 'yarn test:e2e'.`);
  }

  const { server, port } = await startStaticServer(DIST_DIR);
  const browser = await launchBrowser();

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    const pageErrors = [];
    const failedApiCalls = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('request', (req) => {
      if (req.url().includes('/api/') || req.url().includes('/ws')) {
        failedApiCalls.push(req.url());
      }
    });

    const baseUrl = `http://127.0.0.1:${port}/Typing-Shark/`;
    await page.goto(baseUrl, { waitUntil: 'networkidle' });

    // 1. Menu renders 30 levels, High Scores section, and NO Ping server or Bonus Stage button
    await page.waitForSelector('button[title="Surface Shallows 1"]');
    const pingButtons = await page.locator('button', { hasText: /ping server/i }).count();
    assert(pingButtons === 0, 'Obsolete "Ping server" button must not exist');
    const bonusButtons = await page.locator('button', { hasText: /bonus/i }).count();
    assert(bonusButtons === 0, 'Standalone "Bonus Stage" button must not exist on Menu');

    const levelButtons = await page.locator('button').all();
    // New Run + Sound toggle + Keyboard Assist toggle + 30 level tiles = 33 buttons on prod Menu
    assert(levelButtons.length === 33, `Expected 33 buttons on prod Menu, got ${levelButtons.length}`);

    const l11Title = await page.locator('button').nth(13).getAttribute('title');
    const l21Title = await page.locator('button').nth(23).getAttribute('title');
    assert(l11Title?.includes('Locked'), 'Level 11 should start locked');
    assert(l21Title?.includes('Locked'), 'Level 21 should start locked');

    const emptyLeaderboardVisible = await page.getByText(/no runs recorded yet/i).isVisible();
    assert(emptyLeaderboardVisible, 'Empty leaderboard message should be visible initially');

    // 2. Click Surface Shallows 1 and verify Phaser canvas & HUD mount with zero /api requests
    await page.click('button[title="Surface Shallows 1"]');
    await page.waitForSelector('canvas');
    await page.waitForSelector('.hud');
    const hudText = await page.locator('.hud').innerText();
    assert(hudText.includes('Run Score:'), `HUD should display Run Score during gameplay, got: ${hudText}`);
    assert(hudText.includes('Time:'), `HUD should display Time during gameplay, got: ${hudText}`);
    assert(!/\bwpm\b/i.test(hudText), `HUD must not display WPM, got: ${hudText}`);

    await page.click('button:has-text("Quit")');
    await page.waitForSelector('button[title="Surface Shallows 1"]');

    // 3. Seed both a legacy pre-Clear-Time localStorage entry and a new Clear-Time entry & verify persistence across reload
    await page.evaluate(() => {
      localStorage.setItem(
        'typing_shark_leaderboard_v1',
        JSON.stringify([
          {
            runId: 'e2e-legacy-run',
            playerName: 'Diver',
            score: 1850,
            wpm: 76.4,
            accuracy: 0.972,
            maxLevel: 12,
            defeatedBoss: false,
            date: '2026-11-28T00:00:00.000Z',
          },
          {
            runId: 'e2e-new-run',
            playerName: 'Diver',
            score: 2150,
            clearTimeSec: 142.3,
            accuracy: 0.985,
            maxLevel: 14,
            defeatedBoss: false,
            date: '2026-11-29T00:00:00.000Z',
          },
        ]),
      );
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('table[aria-label="High Scores"]');
    const tableText = await page.locator('table[aria-label="High Scores"]').innerText();
    assert(
      tableText.includes('2150') &&
        tableText.includes('2:22.3') &&
        tableText.includes('1850') &&
        tableText.includes('Lv 12') &&
        !/\bwpm\b/i.test(tableText),
      `Leaderboard rows (including legacy row) should render Clear Time & Acc without WPM, got: ${tableText}`,
    );

    assert(failedApiCalls.length === 0, `Expected zero /api or /ws requests, saw: ${failedApiCalls.join(', ')}`);
    assert(pageErrors.length === 0, `Unexpected page errors: ${pageErrors.join('; ')}`);

    console.log('PASS e2e/static-catalog.e2e.mjs — static 30-level GitHub Pages build & leaderboard verified');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }

  await runLevelingWavesE2E();
}

main().catch((err) => {
  console.error('FAIL e2e/static-catalog.e2e.mjs:', err);
  process.exit(1);
});
