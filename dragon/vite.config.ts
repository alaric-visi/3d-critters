import { defineConfig } from 'vite';

export default defineConfig({
  // relative asset paths, so dist/ can be hosted from any folder
  base: './',
  // three.js alone is over the default 500 kB warning limit
  build: { chunkSizeWarningLimit: 1000 },
});
