import path from "node:path"
import { fileURLToPath } from "node:url"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { defineConfig, type Plugin } from "vite"

const ROOT = path.dirname(fileURLToPath(import.meta.url))

// Semantic search runs in an ES module Web Worker pointing onnxruntime-web at `media/ort/`
// (populated by `pipeline/embed.mjs`). Drop the duplicate ~26 MB fallback WASM that Vite would
// otherwise copy into `dist/assets/`.
const dropOrtWasm: Plugin = {
  name: "drop-ort-wasm",
  generateBundle(_, bundle) {
    for (const k of Object.keys(bundle)) {
      if (/ort-wasm.*\.wasm$/.test(k)) delete bundle[k]
    }
  },
}

export default defineConfig({
  base: process.env.SHELF_BASE_PATH ?? "/",
  plugins: [react(), tailwindcss(), dropOrtWasm],
  resolve: {
    alias: { "@": path.join(ROOT, "src") },
  },
  worker: {
    format: "es",
    plugins: () => [dropOrtWasm],
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
  },
  server: {
    host: "127.0.0.1",
  },
})
