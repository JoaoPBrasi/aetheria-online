import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: mode === 'art-study' ? 5180 : 5175,
    strictPort: false,
    open: mode === 'art-study' ? '/procedural-art.html' : false,
    proxy: {
      '/api': 'http://127.0.0.1:2567',
      '/health': 'http://127.0.0.1:2567',
      '/matchmake': 'http://127.0.0.1:2567',
      '/socket': {
        target: 'ws://127.0.0.1:2567',
        ws: true,
        rewrite: (p) => p.replace(/^\/socket/, ''),
      },
    },
  },
  build: {
    rollupOptions: {
      input: {
        combatArena: fileURLToPath(new URL('./combat-arena.html', import.meta.url)),
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        proceduralArt: fileURLToPath(
          new URL('./procedural-art.html', import.meta.url),
        ),
        brumavaleStudy: fileURLToPath(
          new URL('./brumavale-study.html', import.meta.url),
        ),
      },
      output: { manualChunks: { phaser: ['phaser'] } },
    },
  },
}));
