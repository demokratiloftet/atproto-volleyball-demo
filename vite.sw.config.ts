import { defineConfig } from "vite";

// The service worker (src/sw/sw.ts), built after the page into the same
// folder, as /sw.js: a fixed name at the root, so it can control the whole
// app. A build of its own, so it is one file with no shared chunks to import.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: "dist/client",
    emptyOutDir: false,
    rollupOptions: {
      input: "src/sw/sw.ts",
      output: { format: "iife", entryFileNames: "sw.js" },
    },
  },
});
