#!/usr/bin/env node
/**
 * Deterministic bounded-concurrency runner for Playwright E2E suites (`client/e2e/`).
 *
 * Every E2E suite binds an ephemeral OS port (`port: 0`) with isolated browser
 * contexts, so running up to `E2E_CONCURRENCY` (default: min(4, CPU cores))
 * keeps CI fast (~35-45s on 4-vCPU runners) while printing buffered per-suite
 * logs cleanly without interleaving.
 */
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');

const SUITES = [
  'e2e/user-journeys-and-fuzz.e2e.mjs',
  'e2e/progress-persistence.e2e.mjs',
  'e2e/static-catalog.e2e.mjs',
  'e2e/github-pages-preview.e2e.mjs',
  'e2e/multi-word-prefix.e2e.mjs',
  'e2e/pause-button-shortcut.e2e.mjs',
  'e2e/animation-backdrop.e2e.mjs',
  'e2e/sea-creatures.e2e.mjs',
  'e2e/audio-system.e2e.mjs',
  'e2e/diving-progression.e2e.mjs',
  'e2e/zap-and-bite-fx.e2e.mjs',
  'e2e/diver-swim.e2e.mjs',
  'e2e/boss-intro-helpers.e2e.mjs',
  'e2e/visual-scale-legibility.e2e.mjs',
  'e2e/creature-vertical-bounds.e2e.mjs',
  'e2e/clam-bonus.e2e.mjs',
  'e2e/species-swim-locomotion.e2e.mjs',
  'e2e/keyboard-assist-mode.e2e.mjs',
];

const cpuCount = os.availableParallelism?.() ?? os.cpus().length;
// Allocate ~2 vCPUs per headless Chromium SwiftShader + Vite worker so software
// WebGL rasterization never starves Playwright click/actionability timers:
// 1 on 2-vCPU VMs, 2 on 4-vCPU GitHub Actions runners, up to 4 on 8+ vCPU hosts.
const defaultConcurrency = Math.max(1, Math.min(4, Math.floor(cpuCount / 2)));
const concurrency = Math.max(
  1,
  Number.parseInt(process.env.E2E_CONCURRENCY ?? String(defaultConcurrency), 10) || defaultConcurrency,
);

function runSuite(relScript) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const child = spawn(process.execPath, [relScript], {
      cwd: clientRoot,
      env: { ...process.env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const chunks = [];
    child.stdout.on('data', (d) => chunks.push(d));
    child.stderr.on('data', (d) => chunks.push(d));
    child.on('error', (err) => {
      chunks.push(Buffer.from(`\nProcess spawn error: ${err.message}\n`));
      resolve({ relScript, code: 1, durationMs: Date.now() - startedAt, output: Buffer.concat(chunks).toString('utf8') });
    });
    child.on('close', (code) => {
      resolve({
        relScript,
        code: code ?? 1,
        durationMs: Date.now() - startedAt,
        output: Buffer.concat(chunks).toString('utf8'),
      });
    });
  });
}

async function main() {
  const wallStart = Date.now();
  console.log(`Running ${SUITES.length} Playwright E2E suites (concurrency=${concurrency})...`);

  let nextIdx = 0;
  const results = new Array(SUITES.length);

  async function worker() {
    while (nextIdx < SUITES.length) {
      const idx = nextIdx++;
      const suite = SUITES[idx];
      const res = await runSuite(suite);
      results[idx] = res;
      const secs = (res.durationMs / 1000).toFixed(1);
      const trimmed = res.output.trim();
      if (trimmed) {
        console.log(trimmed);
      }
      if (res.code !== 0) {
        console.error(`FAIL ${suite} (exit ${res.code} in ${secs}s)`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, SUITES.length) }, () => worker()));

  const failed = results.filter((r) => r.code !== 0);
  const wallSecs = ((Date.now() - wallStart) / 1000).toFixed(1);
  if (failed.length > 0) {
    console.error(`\n${failed.length}/${SUITES.length} E2E suite(s) failed in ${wallSecs}s:`);
    for (const f of failed) {
      console.error(`  - ${f.relScript} (exit ${f.code})`);
    }
    process.exit(1);
  }

  console.log(`All ${SUITES.length} Playwright E2E suites passed in ${wallSecs}s.`);
}

main().catch((err) => {
  console.error('E2E runner fatal error:', err);
  process.exit(1);
});
