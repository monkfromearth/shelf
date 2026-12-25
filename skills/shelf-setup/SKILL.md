---
name: shelf-setup
description: Import a user's personal bookmarks (GitHub stars, Chrome bookmarks, Hacker News favorites, X, LinkedIn, Instagram) into Shelf, customize their taxonomy, run optional LLM categorization and local semantic embeddings, and verify the build without leaking private data.
---

# Shelf Setup Skill

Follow this procedure when a user asks you to set up **Shelf** with their own saved items.

## 1. Safety checks first
- Confirm `data/`, `.env`, `public/data.json`, `public/text.json`, `public/articles.json`, and `public/media/` remain listed in `.gitignore`.
- Never print API keys or commit personal exports.

## 2. Install & configure
```bash
pnpm install
[ -f .env ] || cp .env.example .env
mkdir -p data
```
Ask the user (only if unknown) which sources they want to import and whether they want LLM categorization (file-batched Claude Code CLI `claude -p`, or Gemini/OpenAI-compatible key in `.env`).

## 3. Ingest requested sources
- **GitHub stars** (check `gh auth status` first):
  `python3 pipeline/sources/github_stars.py`
- **Hacker News favorites**:
  `python3 pipeline/sources/hacker_news.py --user <hn_username>`
- **Chrome bookmarks**:
  `python3 pipeline/sources/chrome_bookmarks.py --fetch-meta` (pass `--file` if Chrome profile is non-default, or `--since YYYY-MM-DD`)
- **X / LinkedIn / Instagram / CSV / JSON exports**:
  `python3 pipeline/sources/import_jsonl.py --source <x|li|ig> --input <file>`

## 4. Enrich links, tailor taxonomy & categorize (optional)
1. Optional: run `python3 pipeline/enrich_links.py` to fetch arXiv, YouTube, and HTML titles/excerpts for link-heavy posts.
2. Copy `schemas/taxonomy.example.json` to `data/taxonomy.json` and adapt topics/subtopics to match the user's saved content.
3. Run `python3 pipeline/categorise.py --dry-run` to report unlabelled counts, then `python3 pipeline/categorise.py`.

## 5. Export, validate, embed, verify
```bash
python3 pipeline/export.py
python3 pipeline/validate.py --dir public
pnpm embed        # optional: builds local int8 vectors + CSLS Related + browser ONNX assets
pnpm check
```
Confirm `git status` shows zero personal data files staged or untracked.
