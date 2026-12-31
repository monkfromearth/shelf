# Shelf Data Pipeline

Shelf is a **static web app** backed by four generated artifacts in `public/` (or any static host directory):

| File | Purpose |
|---|---|
| `data.json` | Primary index (`updatedAt`, `taxonomy`, `months`, trimmed `posts[]` with texts cut at 300 chars) |
| `text.json` | `{ [id]: fullText }` for long posts & Instagram transcripts (`more: 1`), lazy-loaded after first paint |
| `articles.json` | `{ [id]: markdown }` for X Article bodies and GitHub README excerpts, lazy-loaded |
| `media/nl/*.txt` | Full plain text for newsletter issues (`src: "nl"`), lazy-loaded when opened |
| `media/vec/index.json` + `vectors-*.i8` | Optional int8 embeddings + CSLS-corrected `Related` graph for local in-browser semantic search |

## Pipeline stages

```text
sources/*.py  -->  data/<source>.jsonl  -->  enrich_links.py  -->  categorise.py  -->  export.py  -->  embed.mjs  -->  public/
```

1. **Ingest** one or more sources into `data/<source>.jsonl`:
   - GitHub stars: `python3 pipeline/sources/github_stars.py` (requires authenticated `gh` CLI)
   - Hacker News favorites: `python3 pipeline/sources/hacker_news.py --user <hn_username>`
   - Chrome bookmarks: `python3 pipeline/sources/chrome_bookmarks.py` (auto-detects local Chrome profile or pass `--file`)
   - YouTube playlists: `python3 pipeline/sources/youtube_playlists.py --input data/yt-playlists-raw.json` (downloads cover thumbnails from `i.ytimg.com`)
   - Reddit saves: `python3 pipeline/sources/reddit_saved.py --input data/reddit-saved-raw.json` (normalizes saved posts & comments with `r/<subreddit>`, `▲` scores, discussion links, and post images)
   - Newsletters: `python3 pipeline/sources/import_jsonl.py --source nl --input newsletters.jsonl` (`export.py` writes full bodies to `public/media/nl/<id>.txt` and keeps a 280-char preview in `data.json`)
   - X / LinkedIn / Instagram / custom JSON or CSV: `python3 pipeline/sources/import_jsonl.py --source x --input export.json` (for X tweet/quote/article enrichment, `api.fxtwitter.com` is a reliable public fallback when X syndication returns HTTP 403; for local CPU transcription + 4-frame silent-reel visual grids on saved Instagram reels, see `python3 pipeline/sources/instagram_transcribe.py`)
2. **Enrich external links** *(optional)*:
   - Run `python3 pipeline/enrich_links.py` to fetch titles, descriptions, and excerpts for external links inside posts (arXiv API + HTML fallback, YouTube oEmbed, general HTML pages). Cached in `data/cache/links-url.jsonl` and written to `data/links.jsonl`.
3. **Categorize** *(optional)*:
   - Uses file-batched Claude Code CLI (`claude -p`, auto-detected when installed; defaults to `opus` with `effort=medium` in isolated temp dirs), or set `GEMINI_API_KEY` or `OPENAI_API_KEY` in `.env` (or pass `--provider claude|gemini|openai`).
   - Customize `data/taxonomy.json` (start from `schemas/taxonomy.example.json`).
   - Run `python3 pipeline/categorise.py`. Labels are cached incrementally in `data/categories.jsonl`.
4. **Export** static JSON bundle:
   - `python3 pipeline/export.py` (attaches link cards from `data/links.jsonl`, normalizes canonical umbrella tags unless `--no-umbrella-tags` is passed; add `--embed` to also rebuild local semantic vectors).
   - Pictures are stored as WebP quality 80, at most 1,600 px wide ([`imgstore.py`](./imgstore.py)). To convert a `data/` folder made by an older version: `python3 pipeline/shrink_media.py --dry-run`, then without `--dry-run`.
5. **Validate**:
   - `python3 pipeline/validate.py --dir public`
6. **Embed** *(optional, enables local semantic search + Related items)*:
   - `pnpm embed` (runs `node pipeline/embed.mjs`, downloads `Snowflake/snowflake-arctic-embed-s` once into `data/cache/hf-models`, builds multi-chunk int8 vectors + CSLS Related graph, and copies the browser ONNX runtime into `public/media/`).
