import assert from "node:assert/strict"
import test from "node:test"
import { savedOrder } from "../src/order.ts"
import type { Post } from "../src/types.ts"

const mk = (id: string, date: string, src?: Post["src"]): Post => ({
  id,
  src,
  author: "Author",
  handle: "handle",
  date,
  text: "body",
  cat: "engineering",
})

test("savedOrder interleaves sources by date and takes turns on ties", () => {
  const posts: Post[] = [
    mk("x1", "2026-12-20"),
    mk("x2", "2026-12-20"),
    mk("x3", "2026-12-18"),
    mk("gh:1", "2026-12-20", "gh"),
    mk("gh:2", "2026-12-19", "gh"),
    mk("hn:1", "2026-12-20", "hn"),
  ]
  const ordered = savedOrder(posts).map((p) => p.id)
  assert.deepEqual(ordered, ["x1", "gh:1", "hn:1", "x2", "gh:2", "x3"])
})

test("savedOrder preserves input order when only one source is present", () => {
  const posts = [mk("a", "2026-12-01"), mk("b", "2026-12-05"), mk("c", "2026-12-02")]
  assert.deepEqual(savedOrder(posts).map((p) => p.id), ["a", "b", "c"])
})
