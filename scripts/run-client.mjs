#!/usr/bin/env node
/**
 * Zero-dependency root/client bootstrap & script runner for Typing Shark.
 *
 * Guarantees a true one-command developer experience (`npm start`, `npm run dev`,
 * `yarn start`, `yarn dev`, etc.) from a fresh `git clone` without:
 *   - requiring global `yarn` or `sudo corepack enable`,
 *   - hanging on Corepack's interactive `[Y/n]` first-download prompt,
 *   - mutating `client/yarn.lock` or generating `package-lock.json`.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const REPO_ROOT = path.resolve(__dirname, '..');
export const CLIENT_DIR = path.join(REPO_ROOT, 'client');
export const DEFAULT_YARN_VERSION = '1.22.22';

const PRESERVED_NPM_ENV_KEYS = new Set(['npm_config_registry']);

export function readPinnedYarnVersion(clientDir = CLIENT_DIR, fsImpl = fs) {
  try {
    const pkgPath = path.join(clientDir, 'package.json');
    const pkg = JSON.parse(fsImpl.readFileSync(pkgPath, 'utf8'));
    const match = /^yarn@(\d+\.\d+\.\d+)/.exec(pkg.packageManager ?? '');
    if (match) return match[1];
  } catch {
    // Fall back to default pinned Yarn Classic version.
  }
  return DEFAULT_YARN_VERSION;
}

/**
 * Strips parent `npm start` / `npm run` environment variables that otherwise
 * leak into child Yarn invocations (for example `npm_config_cache=~/.npm`,
 * `INIT_CWD`, and npm-only CLI flags) and forces non-interactive Corepack
 * downloads (`COREPACK_ENABLE_DOWNLOAD_PROMPT=0`).
 */
export function buildCleanChildEnv(baseEnv = process.env) {
  const clean = {};
  for (const [key, value] of Object.entries(baseEnv)) {
    if (value === undefined) continue;
    if (key === 'INIT_CWD' || key === 'npm_execpath' || key === 'npm_node_execpath') {
      continue;
    }
    if (key.startsWith('npm_package_') || key.startsWith('npm_lifecycle_')) {
      continue;
    }
    if (key.startsWith('npm_config_') && !PRESERVED_NPM_ENV_KEYS.has(key)) {
      continue;
    }
    clean[key] = value;
  }
  clean.COREPACK_ENABLE_DOWNLOAD_PROMPT = '0';
  return clean;
}

export function needsClientInstall(clientDir = CLIENT_DIR, fsImpl = fs) {
  const nodeModulesDir = path.join(clientDir, 'node_modules');
  const yarnIntegrity = path.join(nodeModulesDir, '.yarn-integrity');
  const vitePkg = path.join(nodeModulesDir, 'vite', 'package.json');
  return (
    !fsImpl.existsSync(nodeModulesDir) ||
    !fsImpl.existsSync(yarnIntegrity) ||
    !fsImpl.existsSync(vitePkg)
  );
}

/**
 * Resolves a working Yarn Classic (`1.x`) runner without requiring `sudo corepack enable`:
 *   1. `yarn` on `PATH` (global Yarn 1.x or an already-enabled Corepack shim)
 *   2. `corepack yarn` (stock Node 20 / 22 / 24 without `corepack enable`)
 *   3. `npx --yes yarn@<pinned>` (Node 25+ where Corepack is unbundled)
 */
export function resolveYarnRunner({
  clientDir = CLIENT_DIR,
  env = buildCleanChildEnv(process.env),
  spawnSyncImpl = spawnSync,
  platform = process.platform,
  pinnedVersion = readPinnedYarnVersion(clientDir),
} = {}) {
  const isWin = platform === 'win32';
  const bin = (name) => (isWin ? `${name}.cmd` : name);
  const probe = (cmd, args) =>
    spawnSyncImpl(cmd, args, {
      cwd: clientDir,
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 60_000,
      shell: isWin,
    });

  const yarnProbe = probe(bin('yarn'), ['--version']);
  if (yarnProbe.status === 0 && /^1\./.test((yarnProbe.stdout ?? '').trim())) {
    return {
      command: bin('yarn'),
      prefixArgs: [],
      source: 'path-yarn',
      version: yarnProbe.stdout.trim(),
    };
  }

  const corepackProbe = probe(bin('corepack'), ['yarn', '--version']);
  if (corepackProbe.status === 0 && /^1\./.test((corepackProbe.stdout ?? '').trim())) {
    return {
      command: bin('corepack'),
      prefixArgs: ['yarn'],
      source: 'corepack-yarn',
      version: corepackProbe.stdout.trim(),
    };
  }

  const npxProbe = probe(bin('npx'), ['--version']);
  if (npxProbe.status === 0) {
    return {
      command: bin('npx'),
      prefixArgs: ['--yes', `yarn@${pinnedVersion}`],
      source: 'npx-yarn',
      version: pinnedVersion,
    };
  }

  throw new Error(
    `Unable to locate Yarn 1, Corepack, or npx on PATH. Install Node.js 20 LTS+ (see .nvmrc) and re-run.`,
  );
}

export function resolvePackageBin(clientDir, pkgName, binName = pkgName, fsImpl = fs) {
  const pkgDir = path.join(clientDir, 'node_modules', pkgName);
  const pkgJsonPath = path.join(pkgDir, 'package.json');
  const pkgJson = JSON.parse(fsImpl.readFileSync(pkgJsonPath, 'utf8'));
  const relBin = typeof pkgJson.bin === 'string' ? pkgJson.bin : pkgJson.bin?.[binName];
  if (!relBin) {
    throw new Error(`Unable to resolve executable "${binName}" in ${pkgJsonPath}`);
  }
  return path.resolve(pkgDir, relBin);
}

export function ensureClientInstalled({
  clientDir = CLIENT_DIR,
  env = buildCleanChildEnv(process.env),
  force = false,
  extraInstallArgs = [],
  fsImpl = fs,
  spawnSyncImpl = spawnSync,
  platform = process.platform,
  logger = console,
} = {}) {
  if (!force && !needsClientInstall(clientDir, fsImpl)) {
    return { installed: false };
  }

  const runner = resolveYarnRunner({ clientDir, env, spawnSyncImpl, platform });
  const args = [...runner.prefixArgs, 'install', '--frozen-lockfile', ...extraInstallArgs];
  logger.log(
    `[typing-shark] Installing client dependencies via ${runner.source} (yarn@${runner.version}, --frozen-lockfile)...`,
  );

  const res = spawnSyncImpl(runner.command, args, {
    cwd: clientDir,
    env: { ...env, TYPING_SHARK_BOOTSTRAPPING: '1' },
    stdio: 'inherit',
    shell: platform === 'win32',
  });

  if (res.error) {
    throw res.error;
  }
  if (res.status !== 0) {
    const err = new Error(
      `Client dependency install failed with exit code ${res.status ?? 1}.`,
    );
    err.exitCode = res.status ?? 1;
    throw err;
  }

  return { installed: true, runner };
}

export function buildTargetSteps({
  target,
  extraArgs = [],
  clientDir = CLIENT_DIR,
  fsImpl = fs,
}) {
  switch (target) {
    case 'dev':
    case 'start':
      return [
        {
          mode: 'node',
          scriptPath: resolvePackageBin(clientDir, 'vite', 'vite', fsImpl),
          args: extraArgs,
          envOverrides: {},
        },
      ];
    case 'preview':
      return [
        {
          mode: 'node',
          scriptPath: resolvePackageBin(clientDir, 'vite', 'vite', fsImpl),
          args: ['preview', ...extraArgs],
          envOverrides: {},
        },
      ];
    case 'typecheck':
      return [
        {
          mode: 'node',
          scriptPath: resolvePackageBin(clientDir, 'typescript', 'tsc', fsImpl),
          args: ['--noEmit', ...extraArgs],
          envOverrides: {},
        },
      ];
    case 'lint':
      return [
        {
          mode: 'node',
          scriptPath: resolvePackageBin(clientDir, 'eslint', 'eslint', fsImpl),
          args: ['src', '--ext', '.ts,.tsx', ...extraArgs],
          envOverrides: {},
        },
      ];
    case 'test':
      return [
        {
          mode: 'node',
          scriptPath: resolvePackageBin(clientDir, 'vitest', 'vitest', fsImpl),
          args: ['run', ...extraArgs],
          envOverrides: {},
        },
      ];
    case 'test:unit':
      return [
        {
          mode: 'node',
          scriptPath: resolvePackageBin(clientDir, 'vitest', 'vitest', fsImpl),
          args: ['run', '--exclude', 'src/fuzz/**', ...extraArgs],
          envOverrides: {},
        },
      ];
    case 'test:fuzz':
      return [
        {
          mode: 'node',
          scriptPath: resolvePackageBin(clientDir, 'vitest', 'vitest', fsImpl),
          args: ['run', 'src/fuzz', ...extraArgs],
          envOverrides: {},
        },
      ];
    case 'test:watch':
      return [
        {
          mode: 'node',
          scriptPath: resolvePackageBin(clientDir, 'vitest', 'vitest', fsImpl),
          args: extraArgs,
          envOverrides: {},
        },
      ];
    case 'build':
      return [
        {
          mode: 'node',
          scriptPath: resolvePackageBin(clientDir, 'typescript', 'tsc', fsImpl),
          args: ['--noEmit'],
          envOverrides: {},
        },
        {
          mode: 'node',
          scriptPath: resolvePackageBin(clientDir, 'vite', 'vite', fsImpl),
          args: ['build', ...extraArgs],
          envOverrides: {},
        },
      ];
    case 'build:pages':
      return [
        {
          mode: 'node',
          scriptPath: resolvePackageBin(clientDir, 'typescript', 'tsc', fsImpl),
          args: ['--noEmit'],
          envOverrides: { VITE_BASE_PATH: '/Typing-Shark/' },
        },
        {
          mode: 'node',
          scriptPath: resolvePackageBin(clientDir, 'vite', 'vite', fsImpl),
          args: ['build', ...extraArgs],
          envOverrides: { VITE_BASE_PATH: '/Typing-Shark/' },
        },
      ];
    case 'test:e2e':
      return [
        {
          mode: 'node',
          scriptPath: path.join(clientDir, 'scripts', 'run-e2e.mjs'),
          args: extraArgs,
          envOverrides: {},
        },
      ];
    case 'test:e2e:journeys':
      return [
        {
          mode: 'node',
          scriptPath: path.join(clientDir, 'e2e', 'user-journeys-and-fuzz.e2e.mjs'),
          args: extraArgs,
          envOverrides: {},
        },
      ];
    case 'check:bundle':
      return [
        {
          mode: 'node',
          scriptPath: path.join(clientDir, 'scripts', 'check-bundle-size.mjs'),
          args: extraArgs.length > 0 ? extraArgs : ['dist'],
          envOverrides: {},
        },
      ];
    default:
      return [
        {
          mode: 'yarn',
          scriptName: target,
          args: extraArgs,
          envOverrides: {},
        },
      ];
  }
}

function runChildProcess(command, args, { cwd, env, shell = false }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: 'inherit',
      shell,
    });

    const forwardSignal = (sig) => {
      if (!child.killed) {
        child.kill(sig);
      }
    };

    process.on('SIGINT', forwardSignal);
    process.on('SIGTERM', forwardSignal);

    child.on('error', (err) => {
      process.off('SIGINT', forwardSignal);
      process.off('SIGTERM', forwardSignal);
      reject(err);
    });

    child.on('close', (code, signal) => {
      process.off('SIGINT', forwardSignal);
      process.off('SIGTERM', forwardSignal);
      if (signal) {
        resolve(1);
        return;
      }
      resolve(code ?? 0);
    });
  });
}

export async function runCli(argv = process.argv.slice(2), baseEnv = process.env) {
  const [rawTarget = 'dev', ...extraArgs] = argv;
  const cleanEnv = buildCleanChildEnv(baseEnv);

  if (rawTarget === 'install') {
    if (baseEnv.TYPING_SHARK_BOOTSTRAPPING === '1') {
      return 0;
    }
    ensureClientInstalled({
      clientDir: CLIENT_DIR,
      env: cleanEnv,
      force: true,
      extraInstallArgs: extraArgs,
    });
    return 0;
  }

  ensureClientInstalled({
    clientDir: CLIENT_DIR,
    env: cleanEnv,
    force: false,
  });

  const steps = buildTargetSteps({
    target: rawTarget,
    extraArgs,
    clientDir: CLIENT_DIR,
  });

  for (const step of steps) {
    const stepEnv = { ...cleanEnv, ...step.envOverrides };
    let exitCode = 0;

    if (step.mode === 'node') {
      exitCode = await runChildProcess(
        process.execPath,
        [step.scriptPath, ...step.args],
        { cwd: CLIENT_DIR, env: stepEnv, shell: false },
      );
    } else {
      const runner = resolveYarnRunner({ clientDir: CLIENT_DIR, env: stepEnv });
      exitCode = await runChildProcess(
        runner.command,
        [...runner.prefixArgs, step.scriptName, ...step.args],
        {
          cwd: CLIENT_DIR,
          env: stepEnv,
          shell: process.platform === 'win32',
        },
      );
    }

    if (exitCode !== 0) {
      return exitCode;
    }
  }

  return 0;
}

function isExecutedDirectly() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(__filename);
  } catch {
    return path.resolve(process.argv[1]) === __filename;
  }
}

if (isExecutedDirectly()) {
  runCli()
    .then((code) => {
      process.exit(code);
    })
    .catch((err) => {
      console.error(`[typing-shark] ${err.message || err}`);
      process.exit(typeof err.exitCode === 'number' ? err.exitCode : 1);
    });
}
