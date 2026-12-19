import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // caminhos relativos: funciona em qualquer hospedagem estática (GitHub Pages etc.)
  optimizeDeps: { exclude: ['manifold-3d'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 1000 },
});
