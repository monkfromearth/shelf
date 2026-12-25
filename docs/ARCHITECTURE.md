# Architecture

Shelf is intentionally built as a **static single-page application** backed by pre-generated JSON and binary vector files. Keeping all ingestion, categorization, and embedding offline makes runtime hosting trivial, private, and instantaneous.

## 1. Two-stage static payload

Loading 10,000+ full bookmark texts, READMEs, and transcripts on first paint would stall initial rendering. `pipeline/export.py` splits the archive into three co-located JSON files:

1. **`data.json`** (loaded immediately): trimmed metadata (`id`, `src`, `author`, `handle`, `date`, `cat`, `sub`, `gist`, `tags`, and up to 300 characters of `text`), plus precomputed `taxonomy` and `months` aggregates.
2. **`text.json`** (lazy-loaded after first paint): full text for items with `more: 1`, including full Instagram transcripts.
3. **`articles.json`** (lazy-loaded next): Markdown bodies for long-form X Articles and cleaned GitHub README excerpts.

Every `data.json` payload conforms to [`schemas/data.schema.json`](../schemas/data.schema.json).

### Why plain JSONL + static JSON instead of SQLite?
- **Source of truth (`data/*.jsonl`)**: append-only JSON Lines files are inspectable with standard Unix tools (`jq`, `grep`, `wc`), trivially resumable after crashes, and require zero schema migrations.
- **Runtime bundle (`public/*.json` + `vectors-*.i8`)**: works on any static CDN or file server (GitHub Pages, Cloudflare Pages, Caddy/Tailscale) with zero backend process and zero SQLite WASM cold-start. For a typical personal library of 1,000–25,000 items, gzipped `data.json` is ~1–4 MB and parses in tens of milliseconds.
- **When SQLite / DuckDB makes sense**: beyond ~30,000–50,000 items (or if multi-user live writes are needed), a chunked index or SQLite FTS5 / DuckDB-WASM backend becomes worthwhile — tracked in [`ROADMAP.md`](../ROADMAP.md).

## 2. Hybrid lexical + local semantic search

Search in `src/search.ts` combines two independent retrievers using **Reciprocal Rank Fusion (RRF, `k = 60`)**:

1. **Lexical half (instant, main thread)**:
   - Word-start regex matching (`lean` matches `Lean 4`, not `cleaner`).
   - Stopword filtering (`keyTerms`) + inverse document frequency weighting (`log(1 + N / df)`), doubled for matches in `title`, `gist`, `tags`, `card.t`, `author`, or `subtopic`.
   - Full query matches come first, followed by top partial matches weighted by `share^2` in fusion so partial single-word overlaps do not crowd out full semantic hits.
2. **Semantic half (lazy, Web Worker)**:
   - On the first search box focus or query (`>= 3` chars), `src/semantic.ts` spawns `src/semantic.worker.ts`.
   - The worker loads self-hosted `Snowflake/snowflake-arctic-embed-s` (q8 ONNX) + `onnxruntime-web` from `media/` and an int8-quantized matrix `media/vec/vectors-*.i8` (`384 bytes/vector`).
   - Long documents (X Articles, GitHub READMEs, Instagram transcripts) are split into up to 3 overlapping extra chunks (`chunkParent` in `index.json`). At query time, `meaningTop` max-pools chunk scores back to their parent item, and `meaningSelect` applies a dynamic cosine floor (`>= 0.44` and within `0.14` of the best hit) instead of a noisy fixed cutoff.
   - Queries are embedded with the model's asymmetric retrieval prefix (`QUERY_PREFIX`) and scored against every normalized int8 vector via dot product.
   - Because `src/search.ts` has zero browser globals, `tests/search.test.ts` and external evaluation harnesses run the exact same ranking code as the browser.

## 3. CSLS-corrected Related items

`pipeline/embed.mjs` precomputes up to 6 `Related` items per entry in `media/vec/index.json`:

- Naive top-k cosine similarity suffers from **hubness** in high-dimensional spaces (broad overview items appear in hundreds of Related lists).
- Each candidate `j` from the top-30 cosine pool is rescored with **Cross-Domain Similarity Local Scaling (CSLS)** plus a small metadata boost for shared topic, subtopic, and tags:
  ```text
  score(i, j) = cos(i, j) - mean_top10_cos(j) + label_boost(i, j)
  ```

## 4. State & navigation

- **URL hash router** (`src/lib.ts`): every view (`Browse`, `All`, `People`, source filter, topic/subtopic, kind, month, search query, sort order, view density, open item) lives in `location.hash`, so reloads, Back/Forward, and deep links work on any static host without server-side rewrite rules.
- **Responsive reader**:
  - Wide desktop (`>= 1280px`) in List, Compact, or Grid views opens a **docked split-pane reader** (`PostPane`) beside the live feed.
  - Mobile, tablet, and horizontal Browse shelves open a full-height slide-over **Sheet** (`PostSheet`).
