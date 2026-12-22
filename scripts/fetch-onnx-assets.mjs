// Stage self-hosted ONNX model weights and onnxruntime-web WASM files into a Shelf media/
// directory without committing ~36 MB of binaries to git.
//
// Used by `.github/workflows/pages.yml` so the live demo runs in-browser ONNX int8 semantic
// search directly from GitHub Pages with zero third-party requests at runtime.
//
// Usage:
//   node scripts/fetch-onnx-assets.mjs [--out public/media] [--model Snowflake/snowflake-arctic-embed-xs] [--cache data/cache/hf-models]

import { createRequire } from "node:module"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const args = process.argv.slice(2)
const opt = (flag, fallback) => {
  const i = args.indexOf(flag)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}

const OUT_DIR = path.resolve(ROOT, opt("--out", "public/media"))
const MODEL = opt("--model", "Snowflake/snowflake-arctic-embed-xs")
const CACHE_DIR = path.resolve(ROOT, opt("--cache", "data/cache/hf-models"))
const MODEL_FILES = ["config.json", "tokenizer.json", "tokenizer_config.json", "onnx/model_quantized.onnx"]

async function ensureModelFile(relPath) {
  const cached = path.join(CACHE_DIR, MODEL, relPath)
  if (!fs.existsSync(cached) || fs.statSync(cached).size === 0) {
    fs.mkdirSync(path.dirname(cached), { recursive: true })
    const url = `https://huggingface.co/${MODEL}/resolve/main/${relPath}`
    const res = await fetch(url, { redirect: "follow" })
    if (!res.ok) throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`)
    const buf = Buffer.from(await res.arrayBuffer())
    fs.writeFileSync(`${cached}.tmp`, buf)
    fs.renameSync(`${cached}.tmp`, cached)
  }
  const dest = path.join(OUT_DIR, "models", MODEL, relPath)
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.copyFileSync(cached, dest)
}

for (const file of MODEL_FILES) {
  await ensureModelFile(file)
}

const require = createRequire(import.meta.url)
const tfDir = path.join(path.dirname(require.resolve("@huggingface/transformers")), "..")
const ortWeb = path.dirname(createRequire(path.join(tfDir, "package.json")).resolve("onnxruntime-web"))
fs.mkdirSync(path.join(OUT_DIR, "ort"), { recursive: true })
for (const file of ["ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  fs.copyFileSync(path.join(ortWeb, file), path.join(OUT_DIR, "ort", file))
}

console.log(`onnx-assets: staged ${MODEL} + ort-wasm into ${path.relative(ROOT, OUT_DIR)}/`)
