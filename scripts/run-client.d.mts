export const REPO_ROOT: string;
export const CLIENT_DIR: string;
export const DEFAULT_YARN_VERSION: string;

export interface SpawnSyncLikeResult {
  status: number | null;
  stdout?: string;
  stderr?: string;
  error?: Error;
}

export type SpawnSyncLike = (
  command: string,
  args: string[],
  options: Record<string, unknown>,
) => SpawnSyncLikeResult;

export interface FsLike {
  existsSync(p: string): boolean;
  readFileSync(p: string, encoding: 'utf8'): string;
}

export interface YarnRunner {
  command: string;
  prefixArgs: string[];
  source: 'path-yarn' | 'corepack-yarn' | 'npx-yarn';
  version: string;
}

export function readPinnedYarnVersion(clientDir?: string, fsImpl?: FsLike): string;

export function buildCleanChildEnv(
  baseEnv?: Record<string, string | undefined>,
): Record<string, string>;

export function needsClientInstall(clientDir?: string, fsImpl?: FsLike): boolean;

export function resolveYarnRunner(options?: {
  clientDir?: string;
  env?: Record<string, string>;
  spawnSyncImpl?: SpawnSyncLike;
  platform?: string;
  pinnedVersion?: string;
}): YarnRunner;

export function resolvePackageBin(
  clientDir: string,
  pkgName: string,
  binName?: string,
  fsImpl?: FsLike,
): string;

export function ensureClientInstalled(options?: {
  clientDir?: string;
  env?: Record<string, string>;
  force?: boolean;
  extraInstallArgs?: string[];
  fsImpl?: FsLike;
  spawnSyncImpl?: SpawnSyncLike;
  platform?: string;
  logger?: { log(msg: string): void };
}): { installed: boolean; runner?: YarnRunner };

export type TargetStep =
  | {
      mode: 'node';
      scriptPath: string;
      args: string[];
      envOverrides: Record<string, string>;
    }
  | {
      mode: 'yarn';
      scriptName: string;
      args: string[];
      envOverrides: Record<string, string>;
    };

export function buildTargetSteps(options: {
  target: string;
  extraArgs?: string[];
  clientDir?: string;
  fsImpl?: FsLike;
}): TargetStep[];

export function runCli(
  argv?: string[],
  baseEnv?: Record<string, string | undefined>,
): Promise<number>;
