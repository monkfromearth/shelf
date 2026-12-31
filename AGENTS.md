# AGENTS.md

Instructions for AI coding agents working on **Shelf**. Read this file first before making edits.

## What Shelf is

Shelf is a **zero-backend, local-first static web application** for browsing, searching, and rediscovering saved items across nine sources (`x`, `li`, `gh`, `cr`, `hn`, `ig`, `yt`, `rd`, `nl`). It ships with:
- A React 19 + TypeScript + Vite 8 + Tailwind CSS v4 frontend (`src/`)
- A resumable Python + Node static data pipeline (`pipeline/`)
- Local in-browser hybrid search (lexical ranking + `Snowflake/snowflake-arctic-embed-s` int8 ONNX Web Worker with multi-chunk max-pooling, dynamic cosine cutoff, and Reciprocal Rank Fusion)
- A curated public 9-source demo dataset (`demo/`) so the app boots with zero private data

## Verification commands

Always run these before finishing a task:

```bash
pnpm typecheck                       # TypeScript strict check (tsc --noEmit)
pnpm test                            # Node native test suite (search, order, transcripts, demo schema)
pnpm build                           # Static production build into dist/
python3 pipeline/validate.py --dir demo
```

Shortcut: `pnpm check` runs `typecheck`, `test`, and `build` in sequence.

## Repository map

| Path | Responsibility |
|---|---|
| `src/App.tsx` | Top-level router (URL hash state), search fusion, filters, docked split-pane (`>= 1280px`) vs Sheet reader, keyboard shortcuts |
| `src/browse.tsx` | Browse home: `ShelfHero`, 9-source `SourcesDeck`, `RediscoverBento`, horizontal source shelves (including YouTube, Reddit, and Newsletters), `TopicsDirectory` |
| `src/detail.tsx` | Shared reader body rendered inside `PostPane` (docked desktop) or `PostSheet` (mobile/tablet/Browse), reading progress bar, Related items |
| `src/post.tsx` | X & LinkedIn cards (`ListCard`, `CompactCard`), dense `CompactRow` scan view, `Clamped` measurement, `MediaGrid`, `RichText` |
| `src/repo.tsx` | GitHub starred repo cards & README detail body |
| `src/link.tsx` | Chrome, Hacker News, Instagram, YouTube playlist, Reddit, and Newsletter cards & detail body (including `splitTranscript` for IG reels and lazy `media/nl/*.txt` reader) |
| `src/icons.tsx` | Bespoke `ShelfMark`, 9 monochrome `SourceIcon` glyphs, `SOURCE_ACCENT`, GitHub `LangDot` colors |
| `src/order.ts` | `SOURCES` registry and `savedOrder()` date-interleaved merge (Node-safe: **no browser globals**) |
| `src/search.ts` | `haystack()`, `wordMatch()`, `wordRank()`, `meaningTop()`, `fuse()` RRF (Node-safe: **no browser globals**) |
| `src/semantic.ts` / `src/semantic.worker.ts` | Lazy Web Worker loading self-hosted ONNX model + `media/vec/vectors-*.i8` |
| `src/types.ts` | TypeScript contract matching `schemas/data.schema.json` |
| `schemas/data.schema.json` | Draft 2020-12 JSON Schema for `data.json` |
| `pipeline/enrich_links.py` | SSRF-safe external link fetcher (arXiv API + HTML fallback, YouTube oEmbed, HTML meta/excerpts) writing `data/links.jsonl` |
| `pipeline/export.py` | Normalizes `data/*.jsonl`, `links.jsonl`, and `categories.jsonl` into `{data,text,articles}.json` + umbrella tags + WebP thumbnails |
| `pipeline/imgstore.py` | One picture storage rule (WebP q80, at most 1600 px wide, animated GIFs kept) + `find` for any image suffix; `pipeline/shrink_media.py` converts an existing `data/` folder |
| `pipeline/categorise.py` | Resumable LLM categorizer: file-batched Claude Code CLI (`claude -p`), Gemini, or OpenAI-compatible APIs |
| `pipeline/embed.mjs` | Computes multi-chunk int8 vectors (`chunkParent`) + CSLS hubness-corrected 6-nearest `Related` graph + copies ONNX browser assets |
| `pipeline/validate.py` | Schema and referential-integrity validator for exported bundles |
| `pipeline/sources/` | Independent connectors (`github_stars.py`, `hacker_news.py`, `chrome_bookmarks.py`, `youtube_playlists.py`, `reddit_saved.py`, `instagram_transcribe.py`, `import_jsonl.py`) |
| `DESIGN.md` | Visual tokens, warm stone-and-ink palette, contrast rules, typography, and layout spec |
| `skills/*/SKILL.md` | Composable 2026 Agent Skills (`shelf-setup`, `shelf-add-source`) |
| `mcp/server.mjs` | Zero-dependency stdio MCP server (`search_shelf`, `get_shelf_item`, `list_shelf_topics`) |
| `docs-site/` | Static GitHub Pages documentation site + `llms.txt` (built via `pnpm build:pages`) |
| `demo/` | 100% synthetic demo dataset copied into `public/` automatically when `public/data.json` is absent |

## Non-negotiable invariants

1. **Zero private data in git**: `data/`, `.env`, `public/data.json`, `public/text.json`, `public/articles.json`, and `public/media/` are gitignored. Never commit user exports, personal handles, API keys, or local paths.
2. **Zero backend / static-only**: Never introduce a required server, database, or third-party runtime CDN call. Fonts (`@fontsource-variable/inter`), ONNX runtime (`media/ort/`), and embedding weights (`media/models/`) are self-hosted.
3. **Node-safe pure modules**: Keep `src/order.ts` and `src/search.ts` free of `window`, `document`, and `import.meta.env` so `pnpm test` and external evaluation scripts can execute the exact ranking code the browser runs.
4. **Vector & worker alignment**: `pipeline/embed.mjs` and `src/semantic.worker.ts` MUST agree on pooling (`cls`), normalization (`true`), int8 scaling (`* 127`), `chunkParent` layout, and `QUERY_PREFIX` (`src/search.ts`).
5. **Hash URL contract**: All navigation state lives in `location.hash` (`a`, `f`, `t`, `s`, `k`, `m`, `q`, `o`, `v`, `p`, `u`, `g`, `w` in `src/lib.ts`). Do not break existing query keys.
6. **Accessibility & ergonomics**:
   - Preserve keyboard shortcuts: `Cmd/Ctrl+K`, `/`, `j`/`k`, `Enter`, `o`, `Esc`, `?`.
   - Maintain WCAG AA contrast (`#66625b` or darker on `#ffffff`, `#f6f5f0`, and `#efede6`).
   - Keep zero horizontal page overflow at `390px` mobile and `1440px` desktop widths.
   - Never point `aria-labelledby` at an element ID that might not render.

## Agent recipes

### Recipe 1: Help a user set up Shelf with their own bookmarks
Follow `docs/workflows/setup-for-your-data.md` step by step. Always validate exported bundles with `python3 pipeline/validate.py --dir public` before running `pnpm dev` or `pnpm build`.

### Recipe 2: Add a new bookmark source (e.g. Reddit, YouTube, Readwise, Raindrop)
Follow `docs/workflows/add-a-source.md`. Touch these exact files:
1. `src/types.ts` — add source code to `Src` union and any source-specific optional fields to `Post`
2. `schemas/data.schema.json` — mirror the schema update
3. `src/order.ts` — add `{ f, label, site }` entry to `SOURCES`
4. `src/icons.tsx` — add monochrome 24×24 SVG glyph in `SourceIcon` and hover accent in `SOURCE_ACCENT`
5. `src/post.tsx` / `src/link.tsx` / `src/detail.tsx` — route card & detail rendering
6. `src/browse.tsx` & `src/App.tsx` — add source noun, optional Browse shelf, and title label
7. `pipeline/sources/<source>.py` + `pipeline/export.py` + `tests/` — add connector, export wiring, and unit test

### Recipe 3: Update the demo dataset
Edit `demo/{data,text,articles}.json` using strictly synthetic examples, then run `pnpm demo:reset && pnpm check && python3 pipeline/validate.py --dir demo`.
