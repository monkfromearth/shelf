import assert from "node:assert/strict"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { getShelfItem, loadShelf, searchShelf } from "../mcp/server.mjs"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

test("MCP server searches demo Shelf items across sources and retrieves full transcripts", () => {
  const shelf = loadShelf(path.join(ROOT, "demo"))
  const cudaHits = searchShelf(shelf, { query: "cuda", source: "gh" })
  assert.ok(cudaHits.length >= 1)
  assert.equal(cudaHits[0].id, "gh:9002")

  const igItem = getShelfItem(shelf, "ig:reel-01")
  assert.ok(igItem)
  assert.ok(igItem.fullText.includes("Transcript:"))
  assert.ok(igItem.fullText.includes("three passes"))
})
