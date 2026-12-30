import { defineConfig } from 'vite'

export default defineConfig({
  // Every address inside the build is relative, so it runs from the root of a domain or from any folder of one.
  base: './',
  build: {
    target: 'es2022',
    // The game is one piece, three.js and all.
    chunkSizeWarningLimit: 2000,
  },
})
