# Workflow: Set Up Shelf for Your Own Data

This playbook is written so either a human or an AI coding agent can execute it end to end.

## Step 1: Prepare local environment

1. Install Node dependencies:
   ```bash
   pnpm install
   ```
2. Copy `.env.example` to `.env` (`.env` is gitignored):
   ```bash
   cp .env.example .env
   ```
3. *(Optional)* If you want local WebP image thumbnails, install Pillow in a local virtual environment:
   ```bash
   python3 -m venv .venv
   .venv/bin/pip install -r pipeline/requirements.txt
   ```

## Step 2: Customize your topic taxonomy *(optional)*

Copy the starter taxonomy into `data/taxonomy.json` (gitignored) and tailor the slugs, labels, and subtopics to match your own interests:

```bash
mkdir -p data
cp schemas/taxonomy.example.json data/taxonomy.json
```

## Step 3: Ingest your sources into `data/`

Run whichever connectors apply to you:

- **GitHub stars** (requires `gh auth login`):
  ```bash
  python3 pipeline/sources/github_stars.py
  ```
- **Hacker News favorites**:
  ```bash
  python3 pipeline/sources/hacker_news.py --user <your-hn-username>
  ```
- **Chrome bookmarks** (auto-detects your local Chrome profile, or pass `--file`):
  ```bash
  python3 pipeline/sources/chrome_bookmarks.py --since 2025-01-01 --fetch-meta
  ```
- **X, LinkedIn, Instagram, or custom exports** (JSON / JSONL / CSV):
  ```bash
  python3 pipeline/sources/import_jsonl.py --source x --input /path/to/x-export.json
  python3 pipeline/sources/import_jsonl.py --source li --input /path/to/linkedin.csv
  python3 pipeline/sources/import_jsonl.py --source ig --input /path/to/ig-reels.jsonl
  ```

## Step 4: Enrich external links & categorize items *(optional)*

Fetch titles and excerpts for external links in posts (arXiv, YouTube, HTML pages):

```bash
python3 pipeline/enrich_links.py
```

Categorize with Claude Code CLI (`claude -p`, auto-detected when installed), or set `GEMINI_API_KEY` / `OPENAI_API_KEY` in `.env`:

```bash
python3 pipeline/categorise.py --dry-run   # preview unlabelled count
python3 pipeline/categorise.py             # resumable batch labeling -> data/categories.jsonl
```

## Step 5: Export, validate, and embed

```bash
python3 pipeline/export.py
python3 pipeline/validate.py --dir public
pnpm embed                                 # optional: enables local semantic search + Related
```

## Step 6: Verify & launch

```bash
pnpm check
pnpm dev
```

Confirm `git status` shows no tracked personal files (`data/`, `.env`, `public/data.json`, and `public/media/` are all gitignored).
