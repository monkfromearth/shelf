# Shelf Data Pipeline

Shelf is a **static web app** backed by four generated artifacts in `public/` (or any static host directory):

| File | Purpose |
|---|---|
| `data.json` | Primary index (`updatedAt`, `taxonomy`, `months`, trimmed `posts[]` with texts cut at 300 chars) |
| `text.json` | `{ [id]: fullText }` for long posts & Instagram transcripts (`more: 1`), lazy-loaded after first paint |
| `articles.json` | `{ [id]: markdown }` for X Article bodies and GitHub README excerpts, lazy-loaded |
| `media/vec/index.json` + `vectors-*.i8` | Optional int8 embeddings + CSLS-corrected `Related` graph for local in-browser semantic search |

## Pipeline stages

```text
sources/*.py  -->  data/<source>.jsonl  -->  categorise.py  -->  export.py  -->  embed.mjs  -->  public/
```

1. **Ingest** one or more sources into `data/<source>.jsonl`:
   - GitHub stars: `python3 pipeline/sources/github_stars.py` (requires authenticated `gh` CLI)
   - Hacker News favorites: `python3 pipeline/sources/hacker_news.py --user <hn_username>`
   - Chrome bookmarks: `python3 pipeline/sources/chrome_bookmarks.py` (auto-detects local Chrome profile or pass `--file`)
   - X / LinkedIn / Instagram / custom JSON or CSV: `python3 pipeline/sources/import_jsonl.py --source x --input export.json`
2. **Categorize** *(optional)*:
   - Copy `.env.example` to `.env` and set `GEMINI_API_KEY` or `OPENAI_API_KEY`.
   - Customize `data/taxonomy.json` (start from `schemas/taxonomy.example.json`).
   - Run `python3 pipeline/categorise.py`. Labels are cached incrementally in `data/categories.jsonl`.
3. **Export** static JSON bundle:
   - `python3 pipeline/export.py` (add `--embed` to also rebuild local semantic vectors).
4. **Validate**:
   - `python3 pipeline/validate.py --dir public`
5. **Embed** *(optional, enables local semantic search + Related items)*:
   - `pnpm embed` (runs `node pipeline/embed.mjs`, downloads `Snowflake/snowflake-arctic-embed-xs` once into `data/cache/hf-models`, and copies the browser ONNX runtime into `public/media/`).
