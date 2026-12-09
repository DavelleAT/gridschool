/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { serviceWorker } from './build/sw-plugin.ts';

// The new app is served at /gridschool/next/ (GitHub Pages, next to the live app at /gridschool/).
// Dev: http://localhost:5173/gridschool/next/  (tokens: ...?tokens)
export default defineConfig({
  base: '/gridschool/next/',
  plugins: [react(), serviceWorker()],
  build: { target: 'es2022', outDir: 'dist', emptyOutDir: true },
  server: { port: 5173 },
  preview: { port: 4173 },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
  },
});
