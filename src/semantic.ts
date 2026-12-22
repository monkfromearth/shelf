import { useCallback, useEffect, useRef, useState } from "react"
import type { Out } from "./semantic.worker"
import type { Post } from "./types"

export type MeaningState = "idle" | "loading" | "ready" | "unavailable" | "error"
type Timing = { loadMs?: number; firstMs?: number; lastMs?: number; lastQ?: string; asked?: number }
declare global {
  interface Window {
    __meaning?: Timing
  }
}

/**
 * The meaning half of the search, in a Web Worker made on the first call to warm() (search box
 * focus, or the first query), so the model never touches the first paint. ask(q) sends a query;
 * result holds the newest answer, as items, with the query it answers.
 */
export function useMeaning(byId: Map<string, Post>) {
  const [state, setState] = useState<MeaningState>("idle")
  const [result, setResult] = useState<{ q: string; posts: Post[] } | null>(null)
  const worker = useRef<Worker | null>(null)
  const byIdRef = useRef(byId)
  byIdRef.current = byId

  const warm = useCallback(() => {
    if (worker.current) return worker.current
    const t0 = performance.now()
    const timing: Timing = (window.__meaning = {})
    const w = new Worker(new URL("./semantic.worker.ts", import.meta.url), { type: "module", name: "meaning" })
    worker.current = w
    setState("loading")
    w.onmessage = (e: MessageEvent<Out>) => {
      const m = e.data
      if (m.type === "ready") {
        timing.loadMs = Math.round(performance.now() - t0)
        setState("ready")
      } else if (m.type === "unavailable") {
        setState("unavailable")
      } else if (m.type === "error") {
        setState("error")
      } else {
        const ms = Math.round(performance.now() - (timing.asked ?? performance.now()))
        if (timing.firstMs === undefined) timing.firstMs = Math.round(performance.now() - t0)
        timing.lastMs = ms
        timing.lastQ = m.q
        const map = byIdRef.current
        setResult({ q: m.q, posts: m.ids.map((id) => map.get(id)).filter((p): p is Post => !!p) })
      }
    }
    w.onerror = () => setState("error")
    w.postMessage({ type: "init" })
    return w
  }, [])

  const ask = useCallback(
    (q: string) => {
      const w = warm()
      if (window.__meaning) window.__meaning.asked = performance.now()
      w.postMessage({ type: "query", q })
    },
    [warm],
  )

  useEffect(() => () => worker.current?.terminate(), [])
  return { state, result, warm, ask }
}

/** "Related" for an open item: its 6 nearest items, precomputed on the box (media/vec/index.json). */
export function useRelated(byId: Map<string, Post>, want: boolean) {
  const [rel, setRel] = useState<{ ids: string[]; at: Map<string, number>; rel: number[][] } | null>(null)
  const started = useRef(false)
  useEffect(() => {
    if (!want || started.current) return
    started.current = true
    fetch(`${import.meta.env.BASE_URL}media/vec/index.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) =>
        setRel(
          d
            ? { ids: d.ids, at: new Map(d.ids.map((id: string, i: number) => [id, i])), rel: d.rel }
            : { ids: [], at: new Map(), rel: [] },
        ),
      )
      .catch(() => setRel({ ids: [], at: new Map(), rel: [] }))
  }, [want])
  return useCallback(
    (p: Post | null): Post[] | undefined => {
      if (!p || !rel) return undefined
      const i = rel.at.get(p.id)
      if (i === undefined) return []
      return rel.rel[i].map((j) => byId.get(rel.ids[j])).filter((x): x is Post => !!x)
    },
    [rel, byId],
  )
}
