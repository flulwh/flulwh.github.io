import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const here = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root: resolve(here, 'app'),
  base: '/',
  publicDir: resolve(here, 'public'),
  plugins: [react()],
  build: { outDir: resolve(here, 'dist'), emptyOutDir: true },
});