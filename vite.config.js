import { defineConfig } from 'vite';

export default defineConfig({
  root: 'client',
  base: '/',
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
  build: {
    outDir: '../public/app',
    emptyOutDir: true,
  },
});
