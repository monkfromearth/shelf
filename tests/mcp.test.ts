import assert from "node:assert/strict"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { getShelfItem, loadShelf, searchShelf } from "../mcp/server.mjs"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

test("MCP server searches demo Shelf items across sources and retrieves full transcripts and newsletters", () => {
  const shelf = loadShelf(path.join(ROOT, "demo"))
  const cudaHits = searchShelf(shelf, { query: "cuda", source: "gh" })
  assert.ok(cudaHits.length >= 1, "expected at least one GitHub CUDA hit")
  assert.equal(cudaHits[0].source, "gh")

  const igHits = searchShelf(shelf, { source: "ig", limit: 5 })
  assert.ok(igHits.length >= 1, "expected Instagram items in demo")
  const igItem = getShelfItem(shelf, igHits[0].id)
  assert.ok(igItem)
  assert.ok(igItem.fullText.includes("Transcript:"), "expected full Instagram transcript in text.json")

  const ytHits = searchShelf(shelf, { query: "stanford", source: "yt", limit: 5 })
  assert.ok(ytHits.length >= 1, "expected YouTube playlist hits in demo")
  assert.equal(ytHits[0].source, "yt")

  const rdHits = searchShelf(shelf, { query: "quantum", source: "rd", limit: 5 })
  assert.ok(rdHits.length >= 1, "expected Reddit hits in demo")
  assert.equal(rdHits[0].source, "rd")

  const nlHits = searchShelf(shelf, { query: "inference", source: "nl", limit: 5 })
  assert.ok(nlHits.length >= 1, "expected Newsletter hits in demo")
  const nlItem = getShelfItem(shelf, nlHits[0].id)
  assert.ok(nlItem)
  assert.ok(nlItem.fullText.length > 500, "expected full newsletter body from media/nl/*.txt")
})
