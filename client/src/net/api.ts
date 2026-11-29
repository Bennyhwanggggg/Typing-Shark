import type { Level, LevelSummary } from '../types/dto';
import { levelCatalog } from '../catalog';

interface DevCatalogOverride {
  summaries?: LevelSummary[];
  levels?: Record<string, Level>;
}

declare global {
  interface Window {
    /** DEV-only E2E fixture hook (compiled out of production bundles). */
    __TYPING_SHARK_TEST_CATALOG__?: DevCatalogOverride;
  }
}

function getDevOverride(): DevCatalogOverride | undefined {
  if (import.meta.env.DEV && typeof window !== 'undefined') {
    return window.__TYPING_SHARK_TEST_CATALOG__;
  }
  return undefined;
}

/**
 * Pure client-side catalog accessors preserving the async `getLevels` / `getLevel`
 * contract with zero HTTP calls or `VITE_OFFLINE_DEMO` static JSON splits.
 */
export async function getLevel(id: string): Promise<Level> {
  const override = getDevOverride()?.levels?.[id];
  if (override) {
    return override;
  }
  const level = levelCatalog.findById(id);
  if (!level) {
    throw new Error(`Level not found: ${id}`);
  }
  return level;
}

export async function getLevels(): Promise<LevelSummary[]> {
  const override = getDevOverride()?.summaries;
  if (override) {
    return override;
  }
  return levelCatalog.findAllSummaries();
}
