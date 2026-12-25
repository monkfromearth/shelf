import assert from "node:assert/strict"
import test from "node:test"
import { fuse, haystack, headOf, keyTerms, meaningSelect, meaningTop, wordMatch, wordRank } from "../src/search.ts"
import type { Post } from "../src/types.ts"

const posts: Post[] = [
  {
    id: "1",
    author: "Alice",
    handle: "alice",
    date: "2026-12-01",
    text: "Fast SQLite write-ahead log tuning guide",
    cat: "engineering",
    gist: "SQLite WAL performance guide",
    tags: ["sqlite", "wal"],
  },
  {
    id: "2",
    author: "Bob",
    handle: "bob",
    date: "2026-12-02",
    text: "Lean 4 theorem proving tactics",
    cat: "science",
    gist: "Lean 4 intro",
    tags: ["lean"],
  },
  {
    id: "3",
    author: "Cara",
    handle: "cara",
    date: "2026-12-03",
    text: "A cleaner kitchen checklist",
    cat: "other",
    gist: "Kitchen checklist",
  },
  {
    id: "4",
    author: "Dan",
    handle: "dan",
    date: "2026-12-04",
    text: "Great read!",
    cat: "ml-learning",
    card: {
      t: "Inside vLLM: PagedAttention Architecture",
      s: "blog.example.com",
      u: "https://blog.example.com/vllm",
      d: "Deep dive into continuous batching and KV cache memory blocks",
    },
    gist: "Breakdown of vLLM PagedAttention architecture",
    tags: ["vllm", "inference engineering"],
  },
]

const hay = (p: Post) => haystack(p)

test("wordMatch matches word starts only (lean matches Lean 4, not cleaner)", () => {
  const hits = wordMatch(posts, hay, "lean")
  assert.deepEqual(hits.map((p) => p.id), ["2"])
})

test("haystack and headOf index enriched link card title and description", () => {
  assert.ok(haystack(posts[3]).includes("continuous batching"))
  assert.ok(headOf(posts[3]).includes("pagedattention"))
})

test("keyTerms drops stopwords and keeps meaningful tokens", () => {
  assert.deepEqual(keyTerms("how to tune sqlite and wal"), ["tune", "sqlite", "wal"])
})

test("meaningTop scores normalized int8 vectors in descending cosine order", () => {
  const vecs = new Int8Array([127, 0, 0, 127, 90, 90])
  const q = new Float32Array([1, 0])
  const top = meaningTop(vecs, 2, q, 2)
  assert.deepEqual(top.idx, [0, 2])
  assert.ok(top.score[0] > top.score[1])
})

test("meaningTop max-pools extra chunk vectors onto their parent item without duplicates", () => {
  // 2 primary items: item 0 = [0, 127] (0 sim), item 1 = [64, 100] (~0.5 sim)
  // 1 extra chunk belonging to item 0: [127, 0] (1.0 sim) -> item 0 must rank first!
  const vecs = new Int8Array([0, 127, 64, 100, 127, 0])
  const q = new Float32Array([1, 0])
  const top = meaningTop(vecs, 2, q, 2, [0])
  assert.deepEqual(top.idx, [0, 1])
  assert.ok(top.score[0] > 0.99)
})

test("meaningSelect keeps at least MEANING_K items and expands while similarity stays above cutoff", () => {
  const idx = Array.from({ length: 100 }, (_, i) => i)
  const score = idx.map((i) => (i < 75 ? 0.72 - i * 0.001 : 0.25))
  const picked = meaningSelect({ idx, score })
  assert.equal(picked.length, 75)
})

test("fuse combines lexical and semantic rankings via share^2 RRF", () => {
  const wr = wordRank(posts, hay, "sqlite")
  const fused = fuse(wr, [posts[1], posts[0]])
  assert.equal(fused[0].id, "1")
  assert.ok(fused.some((p) => p.id === "2"))
})
