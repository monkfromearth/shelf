<p align="center">
  <img src="./public/favicon.svg" alt="Shelf mark" width="76" height="76" />
</p>

<h1 align="center">Shelf</h1>

<p align="center">
  <strong>Stop losing the things you save across the internet.</strong><br />
  One calm, local-first static site for your bookmarks from X, LinkedIn, GitHub stars, Chrome, Hacker News, and Instagram — organized by AI, searchable by meaning right in your browser, and queryable by your coding agent via MCP.
</p>

<p align="center">
  <a href="https://github.com/monkfromearth/shelf/actions/workflows/ci.yml"><img src="https://github.com/monkfromearth/shelf/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://monkfromearth.github.io/shelf/"><img src="https://img.shields.io/badge/Docs-GitHub%20Pages-181715?style=flat-square&logo=readthedocs&logoColor=white" alt="Documentation" /></a>
  <a href="https://monkfromearth.github.io/shelf/demo/"><img src="https://img.shields.io/badge/Live%20Demo-Open%20Shelf-d87528?style=flat-square&logo=sparkles&logoColor=white" alt="Live Demo" /></a>
  <a href="./AGENTS.md"><img src="https://img.shields.io/badge/Agent--Native-AGENTS.md-3b3759?style=flat-square" alt="AGENTS.md" /></a>
  <a href="./DESIGN.md"><img src="https://img.shields.io/badge/Design%20Spec-DESIGN.md-66625b?style=flat-square" alt="DESIGN.md" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-181715?style=flat-square" alt="MIT License" /></a>
</p>

<p align="center">
  <img src="./docs/assets/browse-desktop.png" alt="Shelf Browse home with 6-source bento deck and recently saved cards" width="100%" />
</p>

---

## Don't just star this repo and add it to the pile

If you have thousands of bookmarks scattered across X, Chrome folders, GitHub stars, LinkedIn saves, Hacker News favorites, and Instagram reels — **you already know the problem**: you save great things every day and almost never find them again.

**Shelf is built to be set up by AI in minutes, not configured by hand for a weekend.**
Clone the repo, paste one prompt into your coding agent (Claude Code, Codex, Cursor, or Antigravity), and let it import your saves, build a clean topic list for your interests, generate local semantic search vectors, and launch your Shelf.

> **Suggestions, ideas, and PRs are genuinely welcome!** Have a favorite bookmark source (Reddit, YouTube, Readwise, Raindrop, Pocket), a better ranking trick, or a UX idea? Open an issue or send a PR — human-written or agent-assisted.

---

## How AI makes Shelf effortless

| Layer | What AI does for you | Runs where? |
|---|---|---|
| **Setup & extensions** | [`AGENTS.md`](./AGENTS.md), [`DESIGN.md`](./DESIGN.md), and composable [`skills/`](./skills/) let any coding agent import your data or add a new source connector cleanly | Your local coding agent |
| **Auto-organization** | `pipeline/categorise.py` sorts thousands of messy saves into clean topics, subtopics, 1-line summaries, and tags (resumable, cached) | Gemini or any OpenAI-compatible API *(optional)* |
| **Search by meaning** | A tiny 23 MB ONNX model (`snowflake-arctic-embed-xs`) runs right inside a browser Web Worker — type what you *remember*, not just exact words | **100% in your browser** (zero server / API calls) |
| **Related saves** | Precomputes 6 genuinely related items per save across all 6 sources using CSLS hubness correction | Offline during `pnpm embed` |
| **Agent memory (MCP)** | Built-in zero-dependency [`mcp/server.mjs`](./mcp/server.mjs) lets your coding agent search your bookmarks and read saved READMEs/transcripts while you work | Local stdio MCP |

---

## Try it in 60 seconds (zero setup)

Requires **Node.js ≥ 22.6** and **pnpm**.

```bash
git clone https://github.com/monkfromearth/shelf.git
cd shelf
pnpm install
pnpm dev
```

On first run, `pnpm dev` loads a **built-in synthetic demo** (all 6 sources, GitHub READMEs, HN threads, Instagram transcripts) into gitignored `public/`, so you can explore the full UI immediately — or jump straight into the [**Live Interactive Demo →**](https://monkfromearth.github.io/shelf/demo/).

---

## Set up with YOUR saves (1 prompt)

Don't want to read pipeline flags? Open this folder in **Claude Code, Codex, Cursor, or Antigravity** and paste:

> *"Read `AGENTS.md` and `skills/shelf-setup/SKILL.md`, then help me import my GitHub stars, Chrome bookmarks, and Hacker News favorites into Shelf, build a topic taxonomy tailored to my saves, run local embeddings, and verify with `pnpm check`."*

Your personal data (`data/`, `.env`, `public/data.json`, `public/media/`) is **gitignored by default**, so neither you nor your agent can accidentally commit private bookmarks or API keys.

<details>
<summary><strong>Prefer running the commands yourself?</strong> (click to expand)</summary>

```bash
cp .env.example .env

# 1. Import whichever sources you use (Python 3.10+ stdlib only)
python3 pipeline/sources/github_stars.py
python3 pipeline/sources/hacker_news.py --user <your-hn-username>
python3 pipeline/sources/chrome_bookmarks.py --since 2025-01-01 --fetch-meta
python3 pipeline/sources/import_jsonl.py --source ig --input /path/to/ig-export.jsonl

# 2. Optional: AI topic / gist / tag labeling (Gemini or OpenAI-compatible)
python3 pipeline/categorise.py

# 3. Export static bundle & validate
python3 pipeline/export.py
python3 pipeline/validate.py --dir public

# 4. Optional: build local semantic search vectors + Related graph
pnpm embed

# 5. Launch locally or build static dist/
pnpm dev
pnpm build
```

</details>

---

## Interface

<table>
  <tr>
    <td width="65%" valign="top">
      <img src="./docs/assets/split-pane-desktop.png" alt="Compact scan view with docked split-pane reader and Instagram transcript" width="100%" />
      <br /><sub><strong>Compact scan view + docked split-pane reader</strong> — triage all 6 sources side-by-side with <code>j</code>/<code>k</code>, GitHub language dots, HN <code>▲</code> badges, and copyable Instagram transcripts.</sub>
    </td>
    <td width="35%" valign="top">
      <img src="./docs/assets/mobile-browse.png" alt="Shelf mobile Browse view" width="100%" />
      <br /><sub><strong>Mobile-first ergonomics</strong> — responsive 2×3 source deck, swipeable shelves, and slide-over reader sheet.</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <img src="./docs/assets/cmdk-desktop.png" alt="Shelf Cmd+K command menu with source icons" width="100%" />
      <br /><sub><strong>Keyboard-first command palette (<code>⌘K</code> / <code>/</code>)</strong> — jump to any source, topic, subtopic, person, tag, or run hybrid keyword + local semantic search.</sub>
    </td>
  </tr>
</table>

---

## Supported Sources

| Source | Code | Connector | What Shelf renders |
|---|---|---|---|
| ![X](https://img.shields.io/badge/X-181715?style=flat-square&logo=x&logoColor=white) | `x` | `pipeline/sources/import_jsonl.py --source x` | Posts, quotes, media grids, X Article markdown, profiles |
| ![LinkedIn](https://img.shields.io/badge/LinkedIn-0A66C2?style=flat-square&logo=linkedin&logoColor=white) | `li` | `pipeline/sources/import_jsonl.py --source li` | Saved posts, author headlines, link/doc cards, profiles |
| ![GitHub](https://img.shields.io/badge/GitHub-24292F?style=flat-square&logo=github&logoColor=white) | `gh` | `pipeline/sources/github_stars.py` | `owner/repo`, language dots, stars/forks, topics, README excerpts |
| ![Chrome](https://img.shields.io/badge/Chrome-1A73E8?style=flat-square&logo=googlechrome&logoColor=white) | `cr` | `pipeline/sources/chrome_bookmarks.py` | Domain, title, meta description, preserved bookmark folder paths |
| ![Hacker News](https://img.shields.io/badge/Hacker%20News-D4550D?style=flat-square&logo=ycombinator&logoColor=white) | `hn` | `pipeline/sources/hacker_news.py` | Domain, warm `▲` score badge, direct HN discussion links, Ask/Show HN |
| ![Instagram](https://img.shields.io/badge/Instagram-C13584?style=flat-square&logo=instagram&logoColor=white) | `ig` | `pipeline/sources/import_jsonl.py --source ig` | `@handle`, `Reel` badges, separated copyable `Transcript` cards |

Want to add **Reddit, YouTube, Readwise, Raindrop, or Pocket**? Point your agent at [`skills/shelf-add-source/SKILL.md`](./skills/shelf-add-source/SKILL.md) or [`docs/workflows/add-a-source.md`](./docs/workflows/add-a-source.md).

---

## Give Your AI Coding Agent Access via MCP

Shelf includes a **zero-dependency local MCP server** ([`mcp/server.mjs`](./mcp/server.mjs)) exposing `search_shelf`, `get_shelf_item`, and `list_shelf_topics` over stdio using the exact same ranking engine as the web app.

Add it to Claude Code, Cursor, Codex, or any MCP client:

```json
{
  "mcpServers": {
    "shelf": {
      "command": "node",
      "args": ["--experimental-strip-types", "/absolute/path/to/shelf/mcp/server.mjs"]
    }
  }
}
```

Then ask your agent things like *"Check my Shelf for that CUDA kernel repo or SQLite WAL article I saved."*

---

## How It Works (Zero Backend)

```mermaid
flowchart LR
  S["6 Sources<br/>(X · LinkedIn · GitHub · Chrome · HN · IG)"] --> J["data/*.jsonl<br/>(gitignored)"]
  J --> C["pipeline/categorise.py<br/>(Optional AI labeling)"]
  C --> E["pipeline/export.py<br/>(data · text · articles · WebP)"]
  E --> V["pipeline/embed.mjs<br/>(arctic-embed-xs int8 + CSLS)"]
  V --> B["Static dist/<br/>(React 19 + Web Worker RRF)"]
  E --> M["mcp/server.mjs<br/>(Local AI Agent Memory)"]
```

`pnpm build` outputs a plain static folder (`dist/`) — host it locally, over **Tailscale + Caddy** (recommended for private bookmarks), or on GitHub Pages / Cloudflare Pages (`SHELF_BASE_PATH=/shelf/ pnpm build`).

### Storage (Plain JSONL + Static JSON, no database required)
- **Source of truth**: append-only `data/*.jsonl` files (one JSON object per line, human-inspectable, crash-safe, zero schema migrations).
- **Runtime bundle**: split static `data.json` (trimmed 300-char previews) + lazy `text.json` + lazy `articles.json` + compact binary `vectors-*.i8` (`384 bytes/item`). Loads ~10,000 saves in milliseconds with zero SQLite server or WASM cold-start.

---

## Roadmap, Ideas & Bugs

See the full **[ROADMAP.md](./ROADMAP.md)** for what's coming next (hybrid semantic MCP search, Reddit/YouTube/Readwise/Raindrop connectors, Quick Capture, and scale-up storage options).

- **[Request a feature →](https://github.com/monkfromearth/shelf/issues/new?template=feature_request.yml)**
- **[Suggest a new source connector →](https://github.com/monkfromearth/shelf/issues/new?template=new_source.yml)**
- **[Report a bug →](https://github.com/monkfromearth/shelf/issues/new?template=bug_report.yml)**

---

## Docs, Skills & Contributing

- **Documentation & Live Demo**: [monkfromearth.github.io/shelf](https://monkfromearth.github.io/shelf/) (`llms.txt` available at `/llms.txt`)
- **For AI agents**: [`AGENTS.md`](./AGENTS.md) · [`DESIGN.md`](./DESIGN.md) · [`skills/shelf-setup/SKILL.md`](./skills/shelf-setup/SKILL.md) · [`skills/shelf-add-source/SKILL.md`](./skills/shelf-add-source/SKILL.md)
- **Deep dives**: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) · [`pipeline/README.md`](./pipeline/README.md) · [`schemas/data.schema.json`](./schemas/data.schema.json)
- **Verify locally**: `pnpm check` (TypeScript + native Node tests + Vite build) & `python3 pipeline/validate.py --dir demo`
- **Contributing**: see [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`SECURITY.md`](./SECURITY.md)

## License

[MIT](./LICENSE)
