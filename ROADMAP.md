# Roadmap

Shelf is intentionally small, local-first, and static. This roadmap tracks what is shipped, what is planned next, and where contributions or ideas are especially welcome.

Have an idea that isn't listed here? [Request a feature](https://github.com/monkfromearth/shelf/issues/new?template=feature_request.yml) or [suggest a new source](https://github.com/monkfromearth/shelf/issues/new?template=new_source.yml).

---

## Shipped (`v0.2.1`)

- **9 native sources**: X (posts, quotes, X Articles, link cards), LinkedIn, GitHub stars (with README excerpts & language dots), Chrome bookmarks (with folder hierarchy), Hacker News favorites (`▲` scores & discussions), Instagram reels (with copyable transcripts, local CPU `faster-whisper`, and 4-frame silent-reel strips), YouTube playlists (with `Course`/`Podcast` and video-count badges), Reddit saves (saved posts, comments, `r/<subreddit>`, `▲` scores, and infographics), and Newsletters (kept on their own shelf and out of All/topics so deliberate saves stay clean, with lazy-loaded linkified full text in `media/nl/*.txt`).
- **Compact picture storage**: one rule for every saved picture ([`pipeline/imgstore.py`](./pipeline/imgstore.py)): WebP quality 80, at most 1,600 px wide, animated GIFs kept, plus [`pipeline/shrink_media.py`](./pipeline/shrink_media.py) to convert an existing `data/` folder in place.
- **Hybrid search & discovery**: instant lexical word-start IDF ranking + local `Snowflake/snowflake-arctic-embed-s` int8 ONNX Web Worker with multi-chunk max-pooling, dynamic cosine cutoff, and `share^2` Reciprocal Rank Fusion, plus CSLS-corrected 6-nearest `Related` items.
- **External link & LLM enrichment**: SSRF-safe link metadata fetcher (`pipeline/enrich_links.py` for arXiv, YouTube, and HTML pages), file-batched Claude Code CLI (`claude -p`) alongside Gemini/OpenAI/Ollama categorization, and canonical umbrella tags.
- **Editorial UI**: warm stone-and-ink design, Browse hero + 9-source bento + Rediscover spotlight + Topic directory, `List · Compact · Grid` density modes, docked desktop split-pane reader (`>= 1280px`), `⌘K` command palette, and full keyboard navigation (`j`/`k`/`o`/`Enter`/`Esc`/`?`).
- **Agent-native repo**: `AGENTS.md`, `DESIGN.md`, `skills/*/SKILL.md`, Draft 2020-12 `schemas/data.schema.json`, zero-dependency local MCP server (`mcp/server.mjs` supporting all 9 sources including full newsletter bodies), and GitHub Pages docs + live demo.

---

## Next (`v0.3`)

- **Hybrid semantic search inside `mcp/server.mjs`**: load `media/vec/vectors-*.i8` alongside lexical `wordRank` so AI coding agents get full RRF semantic retrieval over your Shelf.
- **More first-class source connectors**:
  - Individual YouTube videos & Watch Later (with transcript extraction)
  - Readwise / Kindle highlights
  - Raindrop / Pocket / Pinboard exports
- **Quick Capture ("Send to Shelf")**: lightweight browser bookmarklet / extension and local CLI command (`shelf add <url>`) to drop any link into `data/` in one step.
- **Search evaluation harness in-repo**: golden query regression template so users can benchmark new embedding models or ranking tweaks on their own saves.

---

## Exploring (`v0.3+`)

- **Scale beyond 30,000+ items**: optional chunked index or SQLite FTS5 / DuckDB-WASM backend while keeping zero-config JSONL + static JSON as the default for libraries under ~25,000 items.
- **Optional dark mode**: warm obsidian reading mode matching `DESIGN.md` contrast standards.
- **Saved collections / smart views**: custom pinned filter combinations in the sidebar (e.g. "Unread GitHub repos from this quarter").
- **Bidirectional Obsidian / Markdown sync**: optional export of highlighted saves or notes into a plain Markdown vault.
