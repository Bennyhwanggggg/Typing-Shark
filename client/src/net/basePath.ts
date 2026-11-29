/**
 * Normalizes Vite's `base` configuration value (`VITE_BASE_PATH`).
 *
 * - Unset / whitespace-only -> `'./'` (portable relative paths for local/root previews)
 * - `'./'` or `'/'` -> preserved verbatim
 * - Subpath such as `'/Typing-Shark'` or `'Typing-Shark/'` -> `'/Typing-Shark/'`
 *   (Vite requires non-relative base paths to start and end with `'/'`)
 */
export function normalizeBasePath(raw?: string): string {
  const trimmed = raw?.trim() ?? '';
  if (trimmed === '' || trimmed === './') {
    return './';
  }
  if (trimmed === '/') {
    return '/';
  }
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}
