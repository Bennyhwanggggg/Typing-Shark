#!/usr/bin/env node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const BUDGET_BYTES = 1.6 * 1024 * 1024;
const dir = join(process.argv[2] ?? 'dist', 'assets');
let maxName = '', maxBytes = 0;
for (const f of readdirSync(dir)) {
  if (!f.endsWith('.js')) continue;
  const gz = gzipSync(readFileSync(join(dir, f))).length;
  if (gz > maxBytes) { maxBytes = gz; maxName = f; }
}
const kb = (b) => (b / 1024).toFixed(1) + ' KB';
console.log(`Largest gzipped JS chunk: ${maxName} = ${kb(maxBytes)} (budget ${kb(BUDGET_BYTES)})`);
if (maxBytes > BUDGET_BYTES) {
  console.error(`❌ Bundle exceeds budget by ${kb(maxBytes - BUDGET_BYTES)}`);
  process.exit(1);
}
console.log('✅ Within budget');
