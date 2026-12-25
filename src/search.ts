// Search ranking, shared by the page and tests/search.test.ts (Node), so the test set measures the
// exact code the page runs. No browser globals here.
//
// Two halves, merged by reciprocal rank fusion:
//   words   - every key word of the query found at the start of a word (v3's search), ranked by
//             how rare the words are and whether they sit in the title, gist, tags or author;
//             items with only some of the words follow, counted in the fusion by the share they have
//   meaning - cosine of the query's embedding (snowflake-arctic-embed-s, in a Web Worker) with every item's int8
//             vector (plus max-pooled extra chunks for long items), built offline by pipeline/embed.mjs
// The word half shows at once; the meaning half re-ranks the list when it arrives.
import type { Post } from "./types.ts"

/** Lower-case text the search runs over: post, quote, author, handle or headline, gist, tags; for a
 * GitHub repo also its name, topics, language and README excerpt (body, from articles.json); for a
 * Chrome bookmark its title, domain (handle), site name (author), description (text) and folder. */
export function haystack(p: Post, full?: string, body?: string, qbody?: string) {
  return [
    full ?? p.text,
    p.art?.title,
    body ?? p.art?.preview,
    p.quote?.art?.title,
    qbody ?? p.quote?.art?.preview,
    p.author,
    p.src === "li" ? p.headline : p.handle,
    p.title,
    p.folder,
    p.topics?.join(" "),
    p.lang,
    p.card?.t,
    p.card?.s,
    p.card?.d,
    p.gist,
    p.tags?.join(" "),
    p.sub,
    p.quote?.text,
    p.quote?.author,
    p.quote?.handle,
  ]
    .filter(Boolean)
    .join("\n")
    .toLowerCase()
}

/** Where a word counts double: the item's title, gist, tags, author and subtopic. */
export function headOf(p: Post) {
  return [p.title, p.card?.t, p.gist, p.tags?.join(" "), p.author, p.handle, p.sub].filter(Boolean).join("\n").toLowerCase()
}

export function terms(q: string) {
  return q.toLowerCase().split(/\s+/).filter(Boolean)
}

export function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/** A word found at the start of a word ("lean" finds "Lean 4", not "cleaner"). */
export const wordStart = (w: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(w)}`, "u")

/** v3's search: every word of the query at the start of a word, in the order given. */
export function wordMatch(list: Post[], hay: (p: Post) => string, q: string): Post[] {
  const words = terms(q)
  if (!words.length) return list
  const starts = words.map(wordStart)
  return list.filter((p) => {
    const h = hay(p)
    return words.every((w, j) => h.includes(w) && starts[j].test(h))
  })
}

const STOP = new Set(
  "a an the and or but of to in on at by for from with without about into over under is are was were be been being it its this that these those i me my we our you your he she they them their what which who whom how why when where there here do does did done have has had not no so if then than as just very can could should would will shall may might must also more most some any all each every one two up down out off again too only own same such like via vs get got make made".split(
    " ",
  ),
)

/** The words that rank: stopwords and edge punctuation dropped (all words kept when nothing is left). */
export function keyTerms(q: string) {
  const w = terms(q)
    .map((x) => x.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean)
  const k = [...new Set(w.filter((x) => !STOP.has(x) && (x.length > 1 || /\d/.test(x))))]
  return k.length ? k : [...new Set(w)]
}

/** The word half. strict: v3's matches (every word). ranked: strict first, then partial matches. */
export type WordRank = { strict: Set<Post>; ranked: Post[]; share: Map<Post, number> }

export const PARTIAL = 30 // items with only some of the words that show in the results
export const WORD_K = 250 // word-ranked items that count in the fusion
export const MEANING_K = 60 // minimum meaning matches that join the results
export const MEANING_MAX = 250 // upper cap for dynamic thresholded meaning search
export const MEANING_FLOOR = 0.44 // minimum cosine similarity beyond MEANING_K
export const MEANING_DROP = 0.14 // max cosine drop from top-1 match beyond MEANING_K
export const RRF_K = 60

/**
 * Score = sum over the key words an item has of log(1 + N/df), doubled when the word is in its
 * title, gist, tags or author; v3's full matches come first. Ties keep the list's own order.
 */
export function wordRank(list: Post[], hay: (p: Post) => string, q: string): WordRank {
  const keys = keyTerms(q)
  const res = keys.map(wordStart)
  const strictIn = wordMatch(list, hay, q)
  const strict = new Set(strictIn)
  const masks = new Uint32Array(list.length)
  const df = new Array(keys.length).fill(0)
  list.forEach((p, i) => {
    const h = hay(p)
    let m = 0
    keys.forEach((w, j) => {
      if (j < 32 && h.includes(w) && res[j].test(h)) {
        m |= 1 << j
        df[j]++
      }
    })
    masks[i] = m
  })
  const N = list.length
  const idf = df.map((d) => Math.log(1 + N / (d || 1)))
  const scored: [Post, number, number][] = []
  const share = new Map<Post, number>()
  list.forEach((p, i) => {
    const m = masks[i]
    if (!m && !strict.has(p)) return
    const head = headOf(p)
    let s = 0
    let k = 0
    keys.forEach((w, j) => {
      if (m & (1 << j)) {
        k++
        s += idf[j] * (head.includes(w) && res[j].test(head) ? 2 : 1)
      }
    })
    share.set(p, strict.has(p) ? 1 : k / keys.length)
    scored.push([p, s + (strict.has(p) ? 1e4 : 0), i])
  })
  scored.sort((a, b) => b[1] - a[1] || a[2] - b[2])
  return { strict, ranked: scored.map((x) => x[0]), share }
}

/** What the word half shows on its own: v3's matches ranked, plus the best partial matches. */
export function wordResults(w: WordRank): Post[] {
  return w.ranked.filter((p, i) => w.strict.has(p) || i < PARTIAL)
}

/** The query instruction for bge and arctic-embed (items are embedded without it). */
export const QUERY_PREFIX = "Represent this sentence for searching relevant passages: "

/** Cosine of a normalised float query with int8 vectors (x127): the k best unique items, max-pooling extra chunks. */
export function meaningTop(vecs: Int8Array, dims: number, q: Float32Array, k: number, chunkParent?: number[]): { idx: number[]; score: number[] } {
  const total = vecs.length / dims
  const extra = chunkParent?.length ?? 0
  const n = total - extra
  const sc = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let s = 0
    const o = i * dims
    for (let d = 0; d < dims; d++) s += vecs[o + d] * q[d]
    sc[i] = s / 127
  }
  if (chunkParent && extra > 0) {
    for (let c = 0; c < extra; c++) {
      let s = 0
      const o = (n + c) * dims
      for (let d = 0; d < dims; d++) s += vecs[o + d] * q[d]
      const sim = s / 127
      const parent = chunkParent[c]
      if (parent >= 0 && parent < n && sim > sc[parent]) sc[parent] = sim
    }
  }
  const order = Array.from({ length: n }, (_, i) => i)
    .sort((a, b) => sc[b] - sc[a])
    .slice(0, k)
  return { idx: order, score: order.map((i) => sc[i]) }
}

/** Dynamic slice of meaning results: at least MEANING_K, expanding up to MEANING_MAX while cosine stays strong. */
export function meaningSelect(top: { idx: number[]; score: number[] }): number[] {
  if (!top.idx.length) return []
  const cutoff = Math.max(MEANING_FLOOR, top.score[0] - MEANING_DROP)
  const out: number[] = []
  for (let i = 0; i < top.idx.length && i < MEANING_MAX; i++) {
    if (i < MEANING_K || top.score[i] >= cutoff) out.push(top.idx[i])
    else break
  }
  return out
}

/**
 * Words + meaning by reciprocal rank fusion: each list adds 1/(RRF_K + rank); a word match scales
 * by share^2 so full matches stay at 1.0 while noisy partial hits cannot displace top semantic matches.
 */
export function fuse(w: WordRank, meaning: Post[]): Post[] {
  const score = new Map<Post, number>()
  w.ranked.slice(0, WORD_K).forEach((p, r) => {
    const sh = w.share.get(p) ?? 0
    score.set(p, (score.get(p) ?? 0) + (sh * sh) / (RRF_K + r + 1))
  })
  meaning.slice(0, MEANING_MAX).forEach((p, r) => score.set(p, (score.get(p) ?? 0) + 1 / (RRF_K + r + 1)))
  const shown = new Set<Post>([...w.strict, ...meaning.slice(0, MEANING_MAX), ...w.ranked.slice(0, PARTIAL)])
  const pos = new Map(w.ranked.map((p, i) => [p, i]))
  return [...shown].sort((a, b) => (score.get(b) ?? 0) - (score.get(a) ?? 0) || (pos.get(a) ?? 1e9) - (pos.get(b) ?? 1e9))
}
