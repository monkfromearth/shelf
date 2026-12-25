// Meaning search, off the main thread. Loads on the first search (never on first paint): the
// embedding model named in media/vec/index.json, the ONNX runtime and the item vectors, all from this hub (media/), nothing
// from a CDN or Hugging Face. Then each query: embed it, score every item, send back the best ids.
import { env, pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers"
import { MEANING_MAX, QUERY_PREFIX, meaningSelect, meaningTop } from "./search.ts"

type In = { type: "init" } | { type: "query"; q: string }
export type Out =
  | { type: "ready"; ms: number }
  | { type: "unavailable" }
  | { type: "error"; message: string }
  | { type: "result"; q: string; ids: string[]; ms: number }

const media = new URL(`${import.meta.env.BASE_URL}media/`, self.location.origin).href
env.allowRemoteModels = false
env.allowLocalModels = true
// A path, not a full URL: transformers.js only looks for a local tokenizer_config.json when the
// model path is not a URL (with a URL and remote models off, it decides there is no tokenizer).
env.localModelPath = `${import.meta.env.BASE_URL}media/models/`
const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown; numThreads?: number } }
if (onnx.wasm) {
  // The plain CPU build (no threads: the hub is not cross-origin isolated).
  onnx.wasm.wasmPaths = { mjs: `${media}ort/ort-wasm-simd-threaded.mjs`, wasm: `${media}ort/ort-wasm-simd-threaded.wasm` }
  onnx.wasm.numThreads = 1
}

let model: FeatureExtractionPipeline
let vecs: Int8Array
let ids: string[]
let chunkParent: number[] = []
let dims = 384
let loading: Promise<void> | null = null
let pending: string | null = null
let busy = false

function load() {
  loading ??= (async () => {
    const t = performance.now()
    const res = await fetch(`${media}vec/index.json`)
    const ct = res.headers.get("content-type") ?? ""
    if (res.status === 404 || (res.ok && !ct.includes("json"))) {
      post({ type: "unavailable" })
      throw new Error("unavailable")
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const index = await res.json()
    ids = index.ids
    chunkParent = index.chunkParent ?? []
    dims = index.dims
    // Check that self-hosted ONNX weights are actually present before booting transformers.js
    // (fresh clones ship vec/ for CSLS Related items without committing the 22 MB model binary).
    const cfg = await fetch(`${media}models/${index.model}/config.json`)
    const cfgCt = cfg.headers.get("content-type") ?? ""
    if (cfg.status === 404 || (cfg.ok && !cfgCt.includes("json"))) {
      post({ type: "unavailable" })
      throw new Error("unavailable")
    }
    const [m, buf] = await Promise.all([
      pipeline("feature-extraction", index.model, { dtype: "q8", device: "wasm" }) as Promise<FeatureExtractionPipeline>,
      fetch(`${media}vec/${index.vec}`).then((r) => r.arrayBuffer()),
    ])
    model = m
    vecs = new Int8Array(buf)
    post({ type: "ready", ms: Math.round(performance.now() - t) })
  })().catch((e) => {
    const msg = String(e?.message ?? e)
    if (msg !== "unavailable") post({ type: "error", message: msg })
    throw e
  })
  return loading
}

/** Only the newest query matters: one runs at a time, and a newer one replaces any waiting. */
async function run() {
  if (busy) return
  busy = true
  try {
    await load()
    while (pending !== null) {
      const q = pending
      pending = null
      const t = performance.now()
      const out = await model(QUERY_PREFIX + q, { pooling: "cls", normalize: true })
      const top = meaningTop(vecs, dims, out.data as Float32Array, MEANING_MAX, chunkParent)
      const picked = meaningSelect(top)
      post({ type: "result", q, ids: picked.map((i) => ids[i]), ms: Math.round(performance.now() - t) })
    }
  } catch (e) {
    const err = e as { message?: string }
    const msg = String(err?.message ?? e)
    if (msg !== "unavailable") post({ type: "error", message: msg })
  } finally {
    busy = false
  }
}

const post = (m: Out) => self.postMessage(m)

self.onmessage = (e: MessageEvent<In>) => {
  if (e.data.type === "init") load().catch(() => {})
  else {
    pending = e.data.q
    run()
  }
}
