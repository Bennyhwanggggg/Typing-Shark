import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Default to relative asset paths (`./`) so a single static build runs cleanly
// on GitHub Pages subpaths (`/Typing-Shark/`), custom domains, Vercel, and
// local `vite preview` without special build-time flags.
const basePath = process.env.VITE_BASE_PATH ?? './';

export default defineConfig({
  base: basePath,
  plugins: [react()],
  server: {
    port: 5173,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
  },
});
