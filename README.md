<p align="center">
  <img src="./public/favicon.svg" alt="Shelf mark" width="76" height="76" />
</p>

<h1 align="center">Shelf</h1>

<p align="center">
  <strong>A local-first shelf for everything you save across the internet.</strong><br />
  Unifies X, LinkedIn, GitHub stars, Chrome bookmarks, Hacker News favorites, Instagram reels, YouTube playlists, Reddit saves, and Newsletters into a zero-backend static app with in-browser ONNX int8 semantic search (RRF), a CSLS similarity graph, LLM enrichment, and a stdio MCP server.
</p>

<p align="center">
  <a href="https://github.com/monkfromearth/shelf/actions/workflows/ci.yml"><img src="https://github.com/monkfromearth/shelf/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://monkfromearth.github.io/shelf/"><img src="https://img.shields.io/badge/Docs-GitHub%20Pages-181715?style=flat-square&logo=readthedocs&logoColor=white" alt="Documentation" /></a>
  <a href="https://monkfromearth.github.io/shelf/demo/"><img src="https://img.shields.io/badge/Live%20Demo-Open%20Shelf-d87528?style=flat-square&logo=sparkles&logoColor=white" alt="Live Demo" /></a>
  <a href="./mcp/server.mjs"><img src="https://img.shields.io/badge/MCP-Stdio%20Server-3b3759?style=flat-square" alt="MCP Server" /></a>
  <a href="./docs/ARCHITECTURE.md"><img src="https://img.shields.io/badge/Search-ONNX%20int8%20%C2%B7%20RRF-24292f?style=flat-square" alt="ONNX int8 RRF" /></a>
  <a href="./AGENTS.md"><img src="https://img.shields.io/badge/Agent--Native-AGENTS.md-66625b?style=flat-square" alt="AGENTS.md" /></a>
  <a href="./CHANGELOG.md"><img src="https://img.shields.io/badge/Version-v0.2.0-181715?style=flat-square" alt="v0.2.0 Changelog" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-181715?style=flat-square" alt="MIT License" /></a>
</p>

<p align="center">
  <img src="./docs/assets/browse-desktop.png" alt="Shelf Browse home with 9-source bento deck and recently saved cards" width="100%" />
</p>

---

## Don't just star this repo and add it to the pile

If you hoard thousands of great links, repos, posts, playlists, Reddit threads, reels, and newsletters across nine different apps, **you already know the problem**: saving takes one click, finding it again feels impossible.

Shelf turns that pile into a **calm, searchable static library** that takes minutes to stand up. Clone the repo, paste one prompt into your coding agent (Claude Code, Codex, Cursor, or Antigravity), and let it import your saves, build a custom topic taxonomy, compute local int8 embeddings, and connect the local MCP server.

> **Suggestions, ideas, and PRs are genuinely welcome!** Have a favorite source (Readwise, Raindrop, Pocket, Pinboard), a retrieval/ranking idea, or a UX improvement? Open an issue or send a PR (human-written or agent-assisted).

### What's new in `v0.2.0` ([full changelog](./CHANGELOG.md))

- **9 native sources**: added **Reddit saves** (`r/<subreddit>`, `▲` upvote & comment badges, `Reddit thread` links, `pipeline/sources/reddit_saved.py`) alongside **YouTube playlists** and **Newsletters**.
- **Visual + loop-free IG reel pipeline**: [`pipeline/sources/instagram_transcribe.py`](./pipeline/sources/instagram_transcribe.py) now saves 4-frame contact sheets for silent/music-only `.mp4` reels and uses a shared multi-worker Whisper pool with `condition_on_previous_text=False`.
- **Stronger in-browser search**: `Snowflake/snowflake-arctic-embed-s`, multi-chunk max-pooling for long articles/READMEs/transcripts/newsletters, dynamic cosine cutoff, and `share^2` partial-word RRF fusion.
- **Expanded live demo**: 185 curated public items across all 9 sources.

---

## AI & Retrieval Architecture

Shelf uses modern retrieval and agent engineering where it genuinely removes friction — with **zero cloud vector databases** and **zero inference API calls at query time**:

| Capability | Under the hood | Runs where? |
|---|---|---|
| **In-Browser Dense Retrieval** | Runs `Snowflake/snowflake-arctic-embed-s` (q8 ONNX, 384d CLS embeddings) via `onnxruntime-web` inside a lazy ES Web Worker over multi-chunk int8-quantized vectors (`384 bytes/vector`) with max-pooling across chunks and dynamic cosine cutoff | **100% client-side (WASM)** |
| **Hybrid RRF Search** | Fuses instant lexical word-start IDF ranking (title/gist/tag/card boosted, `share^2` partial-match scaling) with dense cosine scores via **Reciprocal Rank Fusion (`k = 60`)** | Browser main thread + Worker |
| **CSLS Similarity Graph** | Precomputes 6 `Related` items per save using **Cross-Domain Similarity Local Scaling** + metadata rescoring to suppress embedding hubness | Offline (`pnpm embed`) |
| **External Link Enrichment** | Stdlib-only SSRF-safe fetcher (`pipeline/enrich_links.py`) resolves arXiv papers, YouTube oEmbed, and HTML titles/excerpts for link-heavy posts into clickable cards and search text | Offline (`enrich_links.py`) |
| **LLM Enrichment Pipeline** | Resumable batch structured extraction (`pipeline/categorise.py`) producing constrained topics, subtopics, concise gists, and normalized tags (supports file-batched Claude Code CLI `claude -p`, Gemini, OpenAI, or local Ollama) | Offline (`categorise.py`) |
| **MCP Server** | Zero-dependency stdio **Model Context Protocol** server (`mcp/server.mjs`) exposing `search_shelf`, `get_shelf_item`, and `list_shelf_topics` so coding agents can look up your bookmarks | Local stdio MCP |
| **Agent-Native Repo Specs** | Ships [`AGENTS.md`](./AGENTS.md), [`DESIGN.md`](./DESIGN.md), composable [`skills/*/SKILL.md`](./skills/), Draft 2020-12 [`schemas/data.schema.json`](./schemas/data.schema.json), and [`llms.txt`](https://monkfromearth.github.io/shelf/llms.txt) | Any AI coding harness |

---

## Try it in 60 seconds (zero setup)

Requires **Node.js ≥ 22.6** and **pnpm**.

```bash
git clone https://github.com/monkfromearth/shelf.git
cd shelf
pnpm install
pnpm dev
```

On first run, `pnpm dev` loads a **curated 185-item public demo** (all 9 sources: X link cards & articles, LinkedIn, GitHub READMEs, Chrome, HN threads, Instagram reels with local transcripts, public YouTube courses, Reddit posts/comments/guides, and technical newsletters) into gitignored `public/`, so you can explore the full UI immediately, or jump straight into the [**Live Interactive Demo →**](https://monkfromearth.github.io/shelf/demo/).

---

## Set up with YOUR saves (1 prompt)

Don't want to configure pipeline flags by hand? Open this folder in **Claude Code, Codex, Cursor, or Antigravity** and paste:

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
python3 pipeline/sources/youtube_playlists.py --input /path/to/yt-playlists-raw.json
python3 pipeline/sources/reddit_saved.py --input /path/to/reddit-saved-raw.json
python3 pipeline/sources/import_jsonl.py --source ig --input /path/to/ig-export.jsonl
python3 pipeline/sources/instagram_transcribe.py --audio-dir data/cache/ig-audio  # optional local faster-whisper
python3 pipeline/sources/import_jsonl.py --source nl --input /path/to/newsletters.jsonl

# 2. Optional: fetch external link metadata (arXiv, YouTube, web pages) for link-heavy posts
python3 pipeline/enrich_links.py

# 3. Optional: structured LLM topic / gist / tag labeling (Claude Code CLI, Gemini, OpenAI, or Ollama)
python3 pipeline/categorise.py

# 4. Export static bundle & validate against JSON Schema
python3 pipeline/export.py
python3 pipeline/validate.py --dir public

# 5. Optional: build local multi-chunk int8 embeddings + CSLS Related graph + browser ONNX assets
pnpm embed

# 6. Launch locally or build static dist/
pnpm dev
pnpm build
```

</details>

---

## Interface

<table>
  <tr>
    <td width="65%" valign="top">
      <img src="./docs/assets/split-pane-desktop.png" alt="Compact scan view with docked split-pane reader showing a Reddit save" width="100%" />
      <br /><sub><strong>Compact scan view + docked split-pane reader</strong>: triage all 9 sources side-by-side with <code>j</code>/<code>k</code>, GitHub language dots, YouTube course badges, Reddit/HN <code>▲</code> scores, and copyable Instagram transcripts.</sub>
    </td>
    <td width="35%" valign="top">
      <img src="./docs/assets/mobile-browse.png" alt="Shelf mobile Browse view" width="100%" />
      <br /><sub><strong>Mobile-first ergonomics</strong>: responsive 9-source deck, swipeable shelves, and slide-over reader sheet.</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <img src="./docs/assets/cmdk-desktop.png" alt="Shelf Cmd+K command menu with source icons" width="100%" />
      <br /><sub><strong>Keyboard-first command palette (<code>⌘K</code> / <code>/</code>)</strong>: jump to any source, topic, subtopic, person, tag, or run hybrid keyword + local semantic search.</sub>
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
| ![Instagram](https://img.shields.io/badge/Instagram-C13584?style=flat-square&logo=instagram&logoColor=white) | `ig` | `pipeline/sources/import_jsonl.py --source ig` + `instagram_transcribe.py` | `@handle`, `Reel` badges, separated copyable `Transcript` cards (local CPU `faster-whisper`) |
| ![YouTube](https://img.shields.io/badge/YouTube-CC0000?style=flat-square&logo=youtube&logoColor=white) | `yt` | `pipeline/sources/youtube_playlists.py` | Channel name, `Course`/`Podcast` + video count badges, cover thumbnails, dedicated shelf |
| ![Reddit](https://img.shields.io/badge/Reddit-FF4500?style=flat-square&logo=reddit&logoColor=white) | `rd` | `pipeline/sources/reddit_saved.py` | `r/<subreddit>`, warm `▲` upvote & comment badges, `Reddit thread` links, saved comments & infographics |
| ![Newsletters](https://img.shields.io/badge/Newsletters-D93025?style=flat-square&logo=gmail&logoColor=white) | `nl` | `pipeline/sources/import_jsonl.py --source nl` | Dedicated shelf & source tab (kept out of All/topics so saves stay clean), lazy-loaded linkified full text in `media/nl/*.txt`, searchable everywhere |

Want to add **Readwise, Raindrop, Pocket, or Pinboard**? Point your agent at [`skills/shelf-add-source/SKILL.md`](./skills/shelf-add-source/SKILL.md) or [`docs/workflows/add-a-source.md`](./docs/workflows/add-a-source.md).

---

## Connect Your Coding Agent via MCP

Shelf includes a **zero-dependency local MCP server** ([`mcp/server.mjs`](./mcp/server.mjs)) exposing `search_shelf`, `get_shelf_item`, and `list_shelf_topics` over stdio — sharing the exact `src/search.ts` retrieval engine as the web app.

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

Ask your agent *"Search my Shelf for that CUDA kernel repo or SQLite WAL guide I saved"* and it retrieves the exact item, README excerpt, or reel transcript directly into context.

---

## System Pipeline (Zero Backend)

```mermaid
flowchart LR
  S["9 Sources<br/>(X · LI · GH · Chrome · HN · IG · YT · Reddit · Newsletters)"] --> J["data/*.jsonl<br/>(append-only store)"]
  J --> L["pipeline/enrich_links.py<br/>(External Link Metadata)"]
  L --> C["pipeline/categorise.py<br/>(Claude Code · Gemini · OpenAI)"]
  C --> E["pipeline/export.py<br/>(data · text · articles · WebP)"]
  E --> V["pipeline/embed.mjs<br/>(Multi-Chunk ONNX int8 + CSLS)"]
  V --> B["Static dist/<br/>(Web Worker RRF Retrieval)"]
  E --> M["mcp/server.mjs<br/>(Local Stdio MCP Server)"]
```

`pnpm build` outputs a plain static folder (`dist/`) — host it locally, over **Tailscale + Caddy** (recommended for private bookmarks), or on GitHub Pages / Cloudflare Pages (`SHELF_BASE_PATH=/shelf/ pnpm build`).

### Storage (Plain JSONL + Static JSON, no database required)
- **Source of truth**: append-only `data/*.jsonl` files (one JSON object per line, human-inspectable, crash-safe, zero schema migrations).
- **Runtime bundle**: split static `data.json` (trimmed 300-char previews) + lazy `text.json` + lazy `articles.json` + lazy `media/nl/*.txt` newsletter bodies + compact binary `vectors-*.i8` (`384 bytes/item`). Loads ~15,000 saves in tens of milliseconds with zero vector DB or SQLite WASM cold-start.

---

## Roadmap, Ideas & Bugs

See the full **[ROADMAP.md](./ROADMAP.md)** for what's next (hybrid semantic MCP search, Reddit/YouTube/Readwise/Raindrop connectors, Quick Capture, and scale-up storage options).

- **[Request a feature →](https://github.com/monkfromearth/shelf/issues/new?template=feature_request.yml)**
- **[Suggest a new source connector →](https://github.com/monkfromearth/shelf/issues/new?template=new_source.yml)**
- **[Report a bug →](https://github.com/monkfromearth/shelf/issues/new?template=bug_report.yml)**

---

## Docs, Skills & Contributing

- **Documentation & Live Demo**: [monkfromearth.github.io/shelf](https://monkfromearth.github.io/shelf/) (`llms.txt` at `/llms.txt`)
- **For AI agents**: [`AGENTS.md`](./AGENTS.md) · [`DESIGN.md`](./DESIGN.md) · [`skills/shelf-setup/SKILL.md`](./skills/shelf-setup/SKILL.md) · [`skills/shelf-add-source/SKILL.md`](./skills/shelf-add-source/SKILL.md)
- **Deep dives**: [`CHANGELOG.md`](./CHANGELOG.md) · [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) · [`pipeline/README.md`](./pipeline/README.md) · [`schemas/data.schema.json`](./schemas/data.schema.json)
- **Verify locally**: `pnpm check` (TypeScript + native Node tests + Vite build) & `python3 pipeline/validate.py --dir demo`
- **Contributing**: see [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`SECURITY.md`](./SECURITY.md)

## License

[MIT](./LICENSE)
