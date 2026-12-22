import assert from "node:assert/strict"
import test from "node:test"
import { fuse, haystack, keyTerms, meaningTop, wordMatch, wordRank } from "../src/search.ts"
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
]

const hay = (p: Post) => haystack(p)

test("wordMatch matches word starts only (lean matches Lean 4, not cleaner)", () => {
  const hits = wordMatch(posts, hay, "lean")
  assert.deepEqual(hits.map((p) => p.id), ["2"])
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

test("fuse combines lexical and semantic rankings via reciprocal rank fusion", () => {
  const wr = wordRank(posts, hay, "sqlite")
  const fused = fuse(wr, [posts[1], posts[0]])
  assert.equal(fused[0].id, "1")
  assert.ok(fused.some((p) => p.id === "2"))
})
