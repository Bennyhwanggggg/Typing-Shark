import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { normalizeBasePath } from './src/net/basePath';

// Default to relative asset paths (`./`) locally, while allowing CI/CD to set
// `VITE_BASE_PATH=/Typing-Shark/` so deep-linked `404.html` SPA fallbacks on
// GitHub Pages always resolve `/Typing-Shark/assets/...` cleanly.
const basePath = normalizeBasePath(process.env.VITE_BASE_PATH);

function githubPagesSpaFallbackPlugin(): Plugin {
  let outDirAbs = '';

  return {
    name: 'github-pages-spa-fallback',
    apply: 'build',
    configResolved(resolved) {
      outDirAbs = path.resolve(resolved.root, resolved.build.outDir);
    },
    closeBundle() {
      if (!outDirAbs) return;
      const indexHtml = path.join(outDirAbs, 'index.html');
      if (fs.existsSync(indexHtml)) {
        fs.copyFileSync(indexHtml, path.join(outDirAbs, '404.html'));
      }
      fs.writeFileSync(path.join(outDirAbs, '.nojekyll'), '');
    },
  };
}

export default defineConfig({
  base: basePath,
  plugins: [react(), githubPagesSpaFallbackPlugin()],
  server: {
    port: 5173,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
  },
});
