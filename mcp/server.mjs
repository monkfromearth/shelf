#!/usr/bin/env node
// Zero-dependency stdio MCP server exposing your local Shelf archive to AI coding agents
// (Claude Code, Codex, Cursor, Windsurf, Antigravity).
//
// Reads `{data,text,articles}.json` from SHELF_OUT_DIR (default: ./public, falling back to ./demo)
// and executes the exact same lexical ranking engine (`src/search.ts`) as the web app.
//
// Run:
//   node --experimental-strip-types mcp/server.mjs

import fs from "node:fs"
import path from "node:path"
import readline from "node:readline"
import { fileURLToPath } from "node:url"
import { haystack, wordRank, wordResults } from "../src/search.ts"
import { srcOf } from "../src/order.ts"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

function resolveBundleDir(argv = process.argv.slice(2)) {
  const idx = argv.indexOf("--dir")
  if (idx >= 0 && argv[idx + 1]) return path.resolve(ROOT, argv[idx + 1])
  const envDir = process.env.SHELF_OUT_DIR ? path.resolve(ROOT, process.env.SHELF_OUT_DIR) : path.join(ROOT, "public")
  if (fs.existsSync(path.join(envDir, "data.json"))) return envDir
  return path.join(ROOT, "demo")
}

export function loadShelf(dir = resolveBundleDir()) {
  const read = (f, fallback) => {
    const p = path.join(dir, f)
    return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : fallback
  }
  const data = read("data.json", { posts: [], taxonomy: [], updatedAt: "" })
  const texts = read("text.json", {})
  const arts = read("articles.json", {})
  const byId = new Map(data.posts.map((p) => [p.id, p]))
  const hay = new Map(data.posts.map((p) => [p, haystack(p, texts[p.id], arts[p.id], arts[`${p.id}:q`])]))
  return { dir, data, texts, arts, byId, hay }
}

export function searchShelf(shelf, { query = "", source = "", topic = "", limit = 10 } = {}) {
  let pool = shelf.data.posts
  if (source) pool = pool.filter((p) => srcOf(p) === source)
  if (topic) pool = pool.filter((p) => p.cat === topic)
  const q = String(query || "").trim()
  const ranked = q ? wordResults(wordRank(pool, (p) => shelf.hay.get(p) ?? "", q)) : pool
  const cap = Math.max(1, Math.min(50, Number(limit) || 10))
  return ranked.slice(0, cap).map((p) => ({
    id: p.id,
    source: srcOf(p),
    title: p.title || p.gist || p.text.slice(0, 100),
    author: p.author,
    handle: p.handle,
    date: p.date,
    topic: p.cat,
    subtopic: p.sub ?? "",
    gist: p.gist ?? "",
    tags: p.tags ?? [],
    url: p.url ?? (p.src ? "" : `https://x.com/${p.handle}/status/${p.id}`),
  }))
}

function readNewsletterText(dir, id) {
  const file = String(id).slice(3).replace(/[^A-Za-z0-9]/g, "")
  const p = path.join(dir, "media", "nl", `${file}.txt`)
  return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : ""
}

export function getShelfItem(shelf, id) {
  const p = shelf.byId.get(String(id))
  if (!p) return null
  const nlBody = p.src === "nl" ? readNewsletterText(shelf.dir, p.id) : ""
  const fallbackUrl = p.src === "nl" && p.gm ? `https://mail.google.com/mail/u/0/#all/${p.gm}` : p.src ? "" : `https://x.com/${p.handle}/status/${p.id}`
  return {
    ...p,
    source: srcOf(p),
    fullText: nlBody || shelf.texts[p.id] || p.text,
    articleMarkdown: shelf.arts[p.id] ?? null,
    url: p.url ?? fallbackUrl,
  }
}

const TOOLS = [
  {
    name: "search_shelf",
    description: "Search the user's saved Shelf bookmarks (X, LinkedIn, GitHub, Chrome, Hacker News, Instagram, YouTube playlists, Reddit, Newsletters) by keywords, source, or topic slug.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Keywords to search across titles, full text, transcripts, READMEs, authors, and tags." },
        source: { type: "string", enum: ["x", "li", "gh", "cr", "hn", "ig", "yt", "rd", "nl"], description: "Optional source filter." },
        topic: { type: "string", description: "Optional topic slug filter (call list_shelf_topics first if unsure)." },
        limit: { type: "integer", minimum: 1, maximum: 50, default: 10 },
      },
    },
  },
  {
    name: "get_shelf_item",
    description: "Fetch the complete record for a single Shelf item by id, including full text, newsletter body, Instagram transcript, or GitHub README / X Article markdown.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string", description: "Item id returned by search_shelf." },
      },
    },
  },
  {
    name: "list_shelf_topics",
    description: "List all topics, subtopics, and source counts currently in Shelf.",
    inputSchema: { type: "object", properties: {} },
  },
]

function reply(id, result) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, result })}\n`)
}

function fail(id, code, message) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } })}\n`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const shelf = loadShelf()
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })

  rl.on("line", (line) => {
    if (!line.trim()) return
    let msg
    try {
      msg = JSON.parse(line)
    } catch {
      return
    }
    const { id, method, params } = msg
    if (method?.startsWith("notifications/")) return
    if (method === "ping") return reply(id, {})
    if (method === "initialize") {
      return reply(id, {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "shelf-mcp", version: "0.2.1" },
      })
    }
    if (method === "tools/list") {
      return reply(id, { tools: TOOLS })
    }
    if (method === "tools/call") {
      const name = params?.name
      const args = params?.arguments ?? {}
      if (name === "search_shelf") {
        const items = searchShelf(shelf, args)
        return reply(id, { content: [{ type: "text", text: JSON.stringify(items, null, 2) }] })
      }
      if (name === "get_shelf_item") {
        const item = getShelfItem(shelf, args.id)
        if (!item) return reply(id, { isError: true, content: [{ type: "text", text: `Item not found: ${args.id}` }] })
        return reply(id, { content: [{ type: "text", text: JSON.stringify(item, null, 2) }] })
      }
      if (name === "list_shelf_topics") {
        const summary = {
          updatedAt: shelf.data.updatedAt,
          total: shelf.data.posts.length,
          sources: shelf.data.sources ?? {},
          taxonomy: shelf.data.taxonomy,
        }
        return reply(id, { content: [{ type: "text", text: JSON.stringify(summary, null, 2) }] })
      }
      return fail(id, -32601, `Unknown tool: ${name}`)
    }
    if (id !== undefined) fail(id, -32601, `Method not found: ${method}`)
  })
}
