/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { serviceWorker } from './build/sw-plugin.ts';

// The app is served at /gridschool/ (GitHub Pages), where the old app was until the switch (plan step 8).
// Dev: http://localhost:5173/gridschool/  (tokens: ...?tokens)
export default defineConfig({
  base: '/gridschool/',
  plugins: [react(), serviceWorker()],
  build: { target: 'es2022', outDir: 'dist', emptyOutDir: true },
  server: { port: 5173 },
  preview: { port: 4173 },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    // many tests go through every board, and GitHub's machines are slow: the usual five seconds stops them midway
    testTimeout: 60_000,
  },
});
