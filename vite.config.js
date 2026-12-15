import { defineConfig } from 'vite';
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  build: { outDir: 'dist', sourcemap: true },
  server: { host: '127.0.0.1', strictPort: true },
});
