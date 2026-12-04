import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: process.env.DEMO_BASE ?? '/url-filter-state/',
  plugins: [react()],
  resolve: {
    alias: [
      { find: 'url-filter-state/react', replacement: fileURLToPath(new URL('../src/react.ts', import.meta.url)) },
      { find: 'url-filter-state', replacement: fileURLToPath(new URL('../src/index.ts', import.meta.url)) },
    ],
  },
  build: { outDir: 'dist', emptyOutDir: true },
});
