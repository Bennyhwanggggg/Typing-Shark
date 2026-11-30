// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  CLIENT_DIR,
  REPO_ROOT,
  buildCleanChildEnv,
  buildTargetSteps,
  ensureClientInstalled,
  needsClientInstall,
  readPinnedYarnVersion,
  resolveYarnRunner,
  type FsLike,
  type SpawnSyncLikeResult,
} from '../../../scripts/run-client.mjs';

interface NodeFs {
  existsSync(p: string): boolean;
  readFileSync(p: string, encoding: 'utf8'): string;
}

interface NodePath {
  join(...parts: string[]): string;
  basename(p: string): string;
}

interface NodeChildProcess {
  spawnSync(
    cmd: string,
    args: string[],
    opts: { cwd?: string; input?: string; encoding: 'utf8' },
  ): { status: number | null; stdout: string; stderr: string };
}

async function loadNodeModule<T>(specifier: string): Promise<T> {
  return (await import(/* @vite-ignore */ specifier)) as T;
}

function createMemoryFs(files: Record<string, string>, dirs: string[] = []): FsLike {
  const dirSet = new Set(dirs);
  return {
    existsSync(p: string) {
      return dirSet.has(p) || Object.prototype.hasOwnProperty.call(files, p);
    },
    readFileSync(p: string) {
      if (!Object.prototype.hasOwnProperty.call(files, p)) {
        throw new Error(`ENOENT: ${p}`);
      }
      return files[p];
    },
  };
}

describe('root local-dev bootstrap & repository onboarding invariants', () => {
  it('sanitizes parent npm lifecycle/config env vars and disables Corepack interactive prompt', () => {
    const cleaned = buildCleanChildEnv({
      PATH: '/usr/local/bin:/usr/bin',
      HOME: '/home/dev',
      INIT_CWD: '/repo',
      npm_execpath: '/usr/local/lib/node_modules/npm/bin/npm-cli.js',
      npm_node_execpath: '/usr/local/bin/node',
      npm_lifecycle_event: 'start',
      npm_lifecycle_script: 'node scripts/run-client.mjs dev',
      npm_package_name: 'typing-shark',
      npm_config_cache: '/home/dev/.npm',
      npm_config_user_agent: 'npm/10.9.9 node/v22.0.0',
      npm_config_local_prefix: '/repo',
      npm_config_registry: 'https://registry.npmjs.org/',
      COREPACK_ENABLE_DOWNLOAD_PROMPT: '1',
      VITE_BASE_PATH: '/custom/',
    });

    expect(cleaned).toEqual({
      PATH: '/usr/local/bin:/usr/bin',
      HOME: '/home/dev',
      npm_config_registry: 'https://registry.npmjs.org/',
      COREPACK_ENABLE_DOWNLOAD_PROMPT: '0',
      VITE_BASE_PATH: '/custom/',
    });
  });

  it('resolves Yarn 1 across PATH yarn -> corepack yarn -> npx yarn@1.22.22 (including Windows .cmd)', () => {
    // 1. Direct Yarn 1 on PATH
    const pathRunner = resolveYarnRunner({
      clientDir: '/repo/client',
      pinnedVersion: '1.22.22',
      platform: 'linux',
      spawnSyncImpl: (cmd, args) => {
        expect(cmd).toBe('yarn');
        expect(args).toEqual(['--version']);
        return { status: 0, stdout: '1.22.22\n' };
      },
    });
    expect(pathRunner).toEqual({
      command: 'yarn',
      prefixArgs: [],
      source: 'path-yarn',
      version: '1.22.22',
    });

    // 2. Fresh Node 20/22/24 without `corepack enable` (or non-1.x global yarn): falls back to `corepack yarn`
    const corepackCalls: Array<[string, string[]]> = [];
    const corepackRunner = resolveYarnRunner({
      clientDir: '/repo/client',
      pinnedVersion: '1.22.22',
      platform: 'darwin',
      spawnSyncImpl: (cmd, args) => {
        corepackCalls.push([cmd, args]);
        if (cmd === 'yarn') return { status: 127, stdout: '' };
        if (cmd === 'corepack') return { status: 0, stdout: '1.22.22\n' };
        return { status: 127, stdout: '' };
      },
    });
    expect(corepackCalls).toEqual([
      ['yarn', ['--version']],
      ['corepack', ['yarn', '--version']],
    ]);
    expect(corepackRunner).toEqual({
      command: 'corepack',
      prefixArgs: ['yarn'],
      source: 'corepack-yarn',
      version: '1.22.22',
    });

    // 3. Node 25+ where Corepack is unbundled (and global yarn is Berry 4.x): falls back to `npx --yes yarn@1.22.22`
    const npxRunner = resolveYarnRunner({
      clientDir: 'C:\\repo\\client',
      pinnedVersion: '1.22.22',
      platform: 'win32',
      spawnSyncImpl: (cmd): SpawnSyncLikeResult => {
        if (cmd === 'yarn.cmd') return { status: 0, stdout: '4.5.1\n' };
        if (cmd === 'corepack.cmd') return { status: 127, stdout: '' };
        if (cmd === 'npx.cmd') return { status: 0, stdout: '11.0.0\n' };
        return { status: 127, stdout: '' };
      },
    });
    expect(npxRunner).toEqual({
      command: 'npx.cmd',
      prefixArgs: ['--yes', 'yarn@1.22.22'],
      source: 'npx-yarn',
      version: '1.22.22',
    });

    // 4. Throws clear actionable error if all three are missing
    expect(() =>
      resolveYarnRunner({
        clientDir: '/repo/client',
        pinnedVersion: '1.22.22',
        platform: 'linux',
        spawnSyncImpl: () => ({ status: 127, stdout: '' }),
      }),
    ).toThrow(/Unable to locate Yarn 1, Corepack, or npx/);
  });

  it('detects missing client/node_modules or .yarn-integrity and runs frozen-lockfile install only when needed', () => {
    const emptyFs = createMemoryFs({
      '/repo/client/package.json': JSON.stringify({ packageManager: 'yarn@1.22.22' }),
    });
    expect(needsClientInstall('/repo/client', emptyFs)).toBe(true);

    const populatedFs = createMemoryFs(
      {
        '/repo/client/package.json': JSON.stringify({ packageManager: 'yarn@1.22.22' }),
        '/repo/client/node_modules/.yarn-integrity': '{}',
        '/repo/client/node_modules/vite/package.json': JSON.stringify({ bin: 'bin/vite.js' }),
      },
      ['/repo/client/node_modules'],
    );
    expect(needsClientInstall('/repo/client', populatedFs)).toBe(false);

    // Skips install when already populated
    let spawned = false;
    const skipped = ensureClientInstalled({
      clientDir: '/repo/client',
      fsImpl: populatedFs,
      spawnSyncImpl: () => {
        spawned = true;
        return { status: 0 };
      },
      logger: { log: () => undefined },
    });
    expect(skipped).toEqual({ installed: false });
    expect(spawned).toBe(false);

    // Bootstraps with --frozen-lockfile when missing
    const invocations: Array<{ cmd: string; args: string[]; opts: Record<string, unknown> }> = [];
    const installed = ensureClientInstalled({
      clientDir: '/repo/client',
      env: { PATH: '/usr/bin', COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' },
      fsImpl: emptyFs,
      platform: 'linux',
      logger: { log: () => undefined },
      spawnSyncImpl: (cmd, args, opts) => {
        invocations.push({ cmd, args, opts });
        if (args[0] === '--version') return { status: 127, stdout: '' };
        if (cmd === 'corepack' && args[1] === '--version') {
          return { status: 0, stdout: '1.22.22\n' };
        }
        return { status: 0, stdout: '' };
      },
    });
    expect(installed.installed).toBe(true);
    const installCall = invocations[invocations.length - 1];
    expect(installCall.cmd).toBe('corepack');
    expect(installCall.args).toEqual(['yarn', 'install', '--frozen-lockfile']);
    expect(installCall.opts.cwd).toBe('/repo/client');
    expect((installCall.opts.env as Record<string, string>).TYPING_SHARK_BOOTSTRAPPING).toBe('1');
  });

  it('builds deterministic direct Node steps for dev, test:unit, test:fuzz, build, build:pages, and check:bundle', async () => {
    const path = await loadNodeModule<NodePath>('node:path');
    const mockFs = createMemoryFs({
      '/repo/client/node_modules/vite/package.json': JSON.stringify({
        bin: { vite: 'bin/vite.js' },
      }),
      '/repo/client/node_modules/typescript/package.json': JSON.stringify({
        bin: { tsc: 'bin/tsc' },
      }),
      '/repo/client/node_modules/vitest/package.json': JSON.stringify({
        bin: { vitest: 'vitest.mjs' },
      }),
      '/repo/client/node_modules/eslint/package.json': JSON.stringify({
        bin: 'bin/eslint.js',
      }),
    });

    const devSteps = buildTargetSteps({
      target: 'dev',
      extraArgs: ['--port', '5174'],
      clientDir: '/repo/client',
      fsImpl: mockFs,
    });
    expect(devSteps).toEqual([
      {
        mode: 'node',
        scriptPath: path.join('/repo/client/node_modules/vite/bin/vite.js'),
        args: ['--port', '5174'],
        envOverrides: {},
      },
    ]);

    const unitSteps = buildTargetSteps({
      target: 'test:unit',
      clientDir: '/repo/client',
      fsImpl: mockFs,
    });
    expect(unitSteps[0]).toMatchObject({
      mode: 'node',
      args: ['run', '--exclude', 'src/fuzz/**'],
    });

    const pagesSteps = buildTargetSteps({
      target: 'build:pages',
      clientDir: '/repo/client',
      fsImpl: mockFs,
    });
    expect(pagesSteps).toHaveLength(2);
    expect(pagesSteps[0].envOverrides).toEqual({ VITE_BASE_PATH: '/Typing-Shark/' });
    expect(pagesSteps[1].envOverrides).toEqual({ VITE_BASE_PATH: '/Typing-Shark/' });

    const bundleSteps = buildTargetSteps({
      target: 'check:bundle',
      clientDir: '/repo/client',
      fsImpl: mockFs,
    });
    expect(bundleSteps[0]).toMatchObject({
      mode: 'node',
      args: ['dist'],
    });
  });

  it('keeps root and client .nvmrc, package.json manifests, .gitignore rules, and README onboarding aligned', async () => {
    const fs = await loadNodeModule<NodeFs>('node:fs');
    const path = await loadNodeModule<NodePath>('node:path');
    const cp = await loadNodeModule<NodeChildProcess>('node:child_process');

    const rootNvmrc = fs.readFileSync(path.join(REPO_ROOT, '.nvmrc'), 'utf8').trim();
    const clientNvmrc = fs.readFileSync(path.join(CLIENT_DIR, '.nvmrc'), 'utf8').trim();
    expect(rootNvmrc).toBe(clientNvmrc);
    expect(rootNvmrc).toBe('20.19.0');

    const rootPkg = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'),
    ) as Record<string, unknown>;
    const clientPkg = JSON.parse(
      fs.readFileSync(path.join(CLIENT_DIR, 'package.json'), 'utf8'),
    ) as Record<string, unknown>;

    expect(rootPkg.private).toBe(true);
    expect(rootPkg.workspaces).toBeUndefined();
    expect(rootPkg.packageManager).toBe(clientPkg.packageManager);
    expect(readPinnedYarnVersion(CLIENT_DIR)).toBe('1.22.22');
    expect(rootPkg.engines).toEqual(clientPkg.engines);

    const rootScripts = rootPkg.scripts as Record<string, string>;
    for (const requiredScript of [
      'start',
      'dev',
      'build',
      'build:pages',
      'check:bundle',
      'preview',
      'lint',
      'typecheck',
      'test',
      'test:unit',
      'test:fuzz',
      'test:e2e',
    ]) {
      expect(rootScripts[requiredScript]).toBeTruthy();
    }

    // Verify gitignore keeps client/yarn.lock tracked while ignoring root lockfiles, .env*, tsbuildinfo & stray logs
    const checkIgnore = (pathsToCheck: string[]) =>
      cp.spawnSync('git', ['check-ignore', '--stdin'], {
        cwd: REPO_ROOT,
        input: pathsToCheck.join('\n') + '\n',
        encoding: 'utf8',
      });

    const mustBeIgnored = [
      'node_modules/foo',
      'yarn.lock',
      'package-lock.json',
      'client/package-lock.json',
      '.env',
      '.env.local',
      'client/.env.local',
      'client/tsconfig.tsbuildinfo',
      'client/tmp_rovodev_smoke_log.txt',
    ];
    const ignoredRes = checkIgnore(mustBeIgnored);
    const ignoredLines = ignoredRes.stdout.trim().split('\n').filter(Boolean);
    expect(ignoredLines).toEqual(mustBeIgnored);

    const mustStayTrackable = ['client/yarn.lock', '.env.example', 'client/.env.example'];
    const trackableRes = checkIgnore(mustStayTrackable);
    expect(trackableRes.stdout.trim()).toBe('');

    // Verify zero forbidden build/debug/lock artifacts are tracked in git
    const trackedRes = cp.spawnSync('git', ['ls-files'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    const trackedFiles = trackedRes.stdout.trim().split('\n').filter(Boolean);
    expect(trackedFiles).toContain('client/yarn.lock');
    expect(trackedFiles).not.toContain('yarn.lock');
    for (const file of trackedFiles) {
      const base = path.basename(file);
      expect(base.endsWith('.tsbuildinfo')).toBe(false);
      expect(base.startsWith('tmp_rovodev_')).toBe(false);
      expect(base).not.toBe('package-lock.json');
      expect(base).not.toBe('pnpm-lock.yaml');
    }

    // Verify README documents one-command root run, updated multi-word controls, fuzz + Playwright setup, 6 zones, and links DEVELOPMENT.md
    const readme = fs.readFileSync(path.join(REPO_ROOT, 'README.md'), 'utf8');
    expect(readme).toContain('(./DEVELOPMENT.md)');
    expect(readme).toContain('npm start');
    expect(readme).toContain('nvm use');
    expect(readme).toContain('test:fuzz');
    expect(readme).toContain('playwright install --with-deps chromium');
    expect(readme).toContain('6 Depth Zones');
    expect(readme).toContain('Pearl Bonus');
    expect(readme).not.toContain('Cancel current word lock');
    expect(readme).not.toContain('Cycle targets sharing the same leading letter');
    expect(readme).not.toMatch(/localhost:8080|gradlew/i);

    // Verify DEVELOPMENT.md exists, stays indexed in AGENTS.md, and covers FE, BE/persistence, preview, E2E & troubleshooting
    const devGuidePath = path.join(REPO_ROOT, 'DEVELOPMENT.md');
    expect(fs.existsSync(devGuidePath)).toBe(true);
    const devGuide = fs.readFileSync(devGuidePath, 'utf8');
    for (const requiredTopic of [
      'npm start',
      'http://localhost:5173/',
      'http://localhost:4173/',
      'VITE_BASE_PATH',
      'localStorageLeaderboardRepository.ts',
      'typing_shark_leaderboard_v1',
      'typing_shark_stars_v1',
      'typing_shark_audio_v1',
      'server/',
      'Cloudflare Workers',
      'wrangler dev',
      'Durable Objects',
      'playwright install --with-deps chromium',
      'Troubleshooting',
    ]) {
      expect(devGuide).toContain(requiredTopic);
    }

    const agentsDoc = fs.readFileSync(path.join(REPO_ROOT, 'AGENTS.md'), 'utf8');
    expect(agentsDoc).toContain('DEVELOPMENT.md');
  });
});
