// Build local int8 embeddings and CSLS-corrected "Related" lists for Shelf.
//
// Reads `{data,text,articles}.json` from `--in` (default: ./public), embeds only new or changed
// items (plus overlapping chunks for long articles, READMEs, and transcripts) with
// Snowflake/snowflake-arctic-embed-s (q8 ONNX, 384 dims, CLS pooling) using the same
// @huggingface/transformers package the browser worker loads, and writes:
//   <out>/index.json           {model, dims, n, chunks, vec, ids, chunkParent, rel}
//   <out>/vectors-<hash>.i8    (n + chunks) * dims int8 vectors (unit-normalised * 127)
//   <media>/models/<model>/    self-hosted model weights + tokenizer (unless --no-assets)
//   <media>/ort/               self-hosted onnxruntime-web CPU wasm + glue (unless --no-assets)
//
// Usage:
//   node pipeline/embed.mjs [--in public] [--out public/media/vec] [--cache data/cache] [--model Snowflake/snowflake-arctic-embed-s] [--no-assets]

import { createHash } from "node:crypto"
import { createRequire } from "node:module"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { env, pipeline } from "@huggingface/transformers"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const args = process.argv.slice(2)
const opt = (flag, fallback) => {
  const i = args.indexOf(flag)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}

const IN_DIR = path.resolve(ROOT, opt("--in", process.env.SHELF_OUT_DIR || "public"))
const OUT_DIR = path.resolve(ROOT, opt("--out", path.join(IN_DIR, "media/vec")))
const MEDIA_DIR = path.dirname(OUT_DIR)
const CACHE_DIR = path.resolve(ROOT, opt("--cache", path.join(process.env.SHELF_DATA_DIR || path.join(ROOT, "data"), "cache")))
const MODELS_DIR = path.join(CACHE_DIR, "hf-models")
const MODEL = opt("--model", "Snowflake/snowflake-arctic-embed-s")
const ASSETS = !args.includes("--no-assets")
const NEAR = 6
const CHARS = 1200
const CHUNK_STRIDE = 1000
const MAX_EXTRA_CHUNKS = 3
const BATCH = 32

env.cacheDir = MODELS_DIR
env.localModelPath = MODELS_DIR
env.allowRemoteModels = !fs.existsSync(path.join(MODELS_DIR, MODEL, "onnx/model_quantized.onnx"))

const readJson = (name, fallback = {}) => {
  const p = path.join(IN_DIR, name)
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : fallback
}

const data = readJson("data.json")
if (!data?.posts?.length) {
  console.error(`embed: no posts found in ${path.join(IN_DIR, "data.json")}`)
  process.exit(1)
}
const texts = readJson("text.json", {})
const arts = readJson("articles.json", {})
const topics = new Map((data.taxonomy ?? []).map((t) => [t.slug, t.label]))

const nlText = (p) => {
  try {
    return fs.readFileSync(path.join(IN_DIR, "media/nl", `${p.id.slice(3).replace(/[^A-Za-z0-9]/g, "")}.txt`), "utf8")
  } catch {
    return p.text ?? ""
  }
}

function itemDocs(p) {
  let body = texts[p.id] ?? p.text ?? ""
  if (p.src === "gh") body = [p.text, (p.topics ?? []).join(", "), p.lang, arts[p.id]].filter(Boolean).join("\n")
  if (p.art) body = [body, p.art.title, arts[p.id] ?? p.art.preview].filter(Boolean).join("\n")
  if (p.quote) body = [body, p.quote.text, p.quote.art?.title, arts[`${p.id}:q`]].filter(Boolean).join("\n")
  if (p.card) body = [body, p.card.t, p.card.d].filter(Boolean).join("\n")
  if (p.src === "cr" && p.folder) body = [body, p.folder].join("\n")
  if (p.src === "nl") body = nlText(p)
  const clean = body
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_^]{2,}/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim()
  const by =
    p.src === "li" || p.src === "nl" || p.src === "yt"
      ? p.author
      : p.src === "gh"
        ? `${p.handle}/${p.title}`
        : p.src === "cr" || p.src === "hn"
          ? p.author
          : p.src === "rd"
            ? `${p.handle} ${p.author}`
            : `${p.author} @${p.handle}`
  const maxExtra = p.src === "nl" ? 2 : MAX_EXTRA_CHUNKS
  const meta = [by, (p.tags ?? []).join(", "), [topics.get(p.cat), p.sub].filter(Boolean).join(" / ")].filter(Boolean).join("\n")
  const head = [p.title, p.gist].filter(Boolean).join("\n")
  const primary = [head, clean.slice(0, CHARS), meta].filter(Boolean).join("\n")

  const extras = []
  if (clean.length > CHARS + 150) {
    for (let pos = CHUNK_STRIDE; pos < clean.length && extras.length < maxExtra; pos += CHUNK_STRIDE) {
      const slice = clean.slice(pos, pos + CHARS).trim()
      if (slice.length < 150) break
      extras.push([head, slice, (p.tags ?? []).join(", ")].filter(Boolean).join("\n"))
    }
  }
  return { primary, extras }
}

// ---- incremental cache ----
fs.mkdirSync(CACHE_DIR, { recursive: true })
const cacheFile = path.join(CACHE_DIR, `embed-${MODEL.replace(/\W+/g, "_")}.jsonl`)
const cache = new Map()
if (fs.existsSync(cacheFile)) {
  for (const line of fs.readFileSync(cacheFile, "utf8").split("\n")) {
    if (line.trim()) {
      const r = JSON.parse(line)
      cache.set(r.id, r)
    }
  }
}

const posts = data.posts
const docs = []
const chunkIds = []
const chunkTexts = []
const chunkParent = []
for (let i = 0; i < posts.length; i++) {
  const { primary, extras } = itemDocs(posts[i])
  docs.push(primary)
  extras.forEach((txt, k) => {
    chunkIds.push(`${posts[i].id}#c${k + 1}`)
    chunkTexts.push(txt)
    chunkParent.push(i)
  })
}

const allIds = [...posts.map((p) => p.id), ...chunkIds]
const allTexts = [...docs, ...chunkTexts]
const hashes = allTexts.map((d) => createHash("sha1").update(MODEL).update("\0").update(d).digest("hex").slice(0, 16))
const todo = allIds.map((_, i) => i).filter((i) => cache.get(allIds[i])?.h !== hashes[i])

const t0 = Date.now()
if (todo.length) {
  const extractor = await pipeline("feature-extraction", MODEL, { dtype: "q8" })
  for (let s = 0; s < todo.length; s += BATCH) {
    const idx = todo.slice(s, s + BATCH)
    const out = await extractor(
      idx.map((i) => allTexts[i]),
      { pooling: "cls", normalize: true },
    )
    const dims = out.dims[1]
    idx.forEach((i, k) => {
      const v = Float32Array.from(out.data.subarray(k * dims, (k + 1) * dims))
      cache.set(allIds[i], { id: allIds[i], h: hashes[i], v: Buffer.from(v.buffer).toString("base64") })
    })
    if ((s / BATCH) % 10 === 0) process.stdout.write(`\rembedded ${Math.min(s + BATCH, todo.length)}/${todo.length}`)
  }
  process.stdout.write("\n")
  const keep = new Set(allIds)
  const lines = [...cache.values()].filter((r) => keep.has(r.id)).map((r) => JSON.stringify(r))
  fs.writeFileSync(`${cacheFile}.tmp`, `${lines.join("\n")}\n`)
  fs.renameSync(`${cacheFile}.tmp`, cacheFile)
}
const embedMs = Date.now() - t0

// ---- int8 quantization (primary n items first, then extra chunk vectors) ----
const allVecs = allIds.map((id) => {
  const b = Buffer.from(cache.get(id).v, "base64")
  return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4)
})
const n = posts.length
const vecs = allVecs.slice(0, n)
const totalVecs = allVecs.length
const dims = vecs[0].length
const i8 = new Int8Array(totalVecs * dims)
for (let i = 0; i < totalVecs; i++) {
  const v = allVecs[i]
  let norm = 0
  for (let d = 0; d < dims; d++) norm += v[d] * v[d]
  norm = Math.sqrt(norm) || 1
  for (let d = 0; d < dims; d++) i8[i * dims + d] = Math.max(-127, Math.min(127, Math.round((v[d] / norm) * 127)))
}

// ---- CSLS-corrected Related items (up to NEAR per item) ----
const POOL = Math.min(30, Math.max(0, n - 1))
const HUB_K = Math.min(10, POOL)
const HUB_W = 1
const t1 = Date.now()
const flat = new Float32Array(n * dims)
vecs.forEach((v, i) => flat.set(v, i * dims))
const labels = posts.map((p) => ({ cat: p.cat, sub: p.sub, tags: new Set((p.tags ?? []).map((t) => t.toLowerCase())) }))
const boost = (i, j) => {
  const a = labels[i]
  const b = labels[j]
  let shared = 0
  for (const t of b.tags) if (a.tags.has(t)) shared++
  return (a.cat && a.cat === b.cat ? 0.03 : 0) + (a.sub && a.sub === b.sub ? 0.03 : 0) + 0.02 * Math.min(shared, 2)
}

const pool = new Array(n)
const hubR = new Float32Array(n)
const sc = new Float32Array(n)
for (let i = 0; i < n; i++) {
  const a = i * dims
  for (let j = 0; j < n; j++) {
    let s = 0
    const b = j * dims
    for (let d = 0; d < dims; d++) s += flat[a + d] * flat[b + d]
    sc[j] = s
  }
  sc[i] = -2
  const top = []
  for (let j = 0; j < n; j++) {
    const s = sc[j]
    if (top.length < POOL || s > top[top.length - 1][1]) {
      top.push([j, s])
      top.sort((x, y) => y[1] - x[1])
      if (top.length > POOL) top.pop()
    }
  }
  pool[i] = top
  let r = 0
  for (let k = 0; k < HUB_K; k++) r += top[k][1]
  hubR[i] = HUB_K ? r / HUB_K : 0
}

const rel = new Array(n)
for (let i = 0; i < n; i++) {
  rel[i] = pool[i]
    .filter(([j, s]) => s < 0.985 || docs[j] !== docs[i])
    .map(([j, s]) => [j, s - HUB_W * hubR[j] + boost(i, j)])
    .sort((x, y) => y[1] - x[1])
    .slice(0, NEAR)
    .map(([j]) => j)
}
const relMs = Date.now() - t1

// ---- write outputs ----
fs.mkdirSync(OUT_DIR, { recursive: true })
const vh = createHash("sha1").update(Buffer.from(i8.buffer)).digest("hex").slice(0, 10)
const vecName = `vectors-${vh}.i8`
fs.writeFileSync(path.join(OUT_DIR, vecName), Buffer.from(i8.buffer))
const index = { model: MODEL, dims, n, chunks: chunkParent.length, vec: vecName, ids: posts.map((p) => p.id), chunkParent, rel }
fs.writeFileSync(path.join(OUT_DIR, "index.json.tmp"), JSON.stringify(index))
fs.renameSync(path.join(OUT_DIR, "index.json.tmp"), path.join(OUT_DIR, "index.json"))
for (const f of fs.readdirSync(OUT_DIR)) {
  if (/^vectors-\w+\.i8$/.test(f) && f !== vecName) fs.unlinkSync(path.join(OUT_DIR, f))
}

function copyIfNew(from, to) {
  if (!fs.existsSync(from)) return 0
  if (fs.existsSync(to) && fs.statSync(to).size === fs.statSync(from).size) return 0
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.copyFileSync(from, to)
  return 1
}

let copied = 0
if (ASSETS) {
  for (const f of ["config.json", "tokenizer.json", "tokenizer_config.json", "onnx/model_quantized.onnx"]) {
    copied += copyIfNew(path.join(MODELS_DIR, MODEL, f), path.join(MEDIA_DIR, "models", MODEL, f))
  }
  const require = createRequire(import.meta.url)
  const ortDir = path.join(path.dirname(require.resolve("@huggingface/transformers")), "..")
  const ortWeb = path.dirname(createRequire(path.join(ortDir, "package.json")).resolve("onnxruntime-web"))
  for (const f of ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"]) {
    copied += copyIfNew(path.join(ortWeb, f), path.join(MEDIA_DIR, "ort", f))
  }
}

const kb = (f) => Math.round(fs.statSync(path.join(OUT_DIR, f)).size / 1024)
console.log(
  `embed: ${MODEL}, ${n} items + ${chunkParent.length} chunks, ${todo.length} embedded (${(embedMs / 1000).toFixed(1)}s), ${allIds.length - todo.length} cached; ` +
    `related in ${(relMs / 1000).toFixed(1)}s; ${vecName} ${kb(vecName)} KB` +
    (ASSETS ? `; ${copied} runtime/model files copied` : ""),
)
