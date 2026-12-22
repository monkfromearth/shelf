import assert from "node:assert/strict"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { getShelfItem, loadShelf, searchShelf } from "../mcp/server.mjs"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

test("MCP server searches demo Shelf items across sources and retrieves full transcripts", () => {
  const shelf = loadShelf(path.join(ROOT, "demo"))
  const cudaHits = searchShelf(shelf, { query: "cuda", source: "gh" })
  assert.ok(cudaHits.length >= 1, "expected at least one GitHub CUDA hit")
  assert.equal(cudaHits[0].source, "gh")

  const igHits = searchShelf(shelf, { source: "ig", limit: 5 })
  assert.ok(igHits.length >= 1, "expected Instagram items in demo")
  const igItem = getShelfItem(shelf, igHits[0].id)
  assert.ok(igItem)
  assert.ok(igItem.fullText.includes("Transcript:"), "expected full Instagram transcript in text.json")
})
