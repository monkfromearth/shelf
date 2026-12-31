# Changelog

All notable changes to Shelf are documented here.

## [0.2.1] - 2026-12-31

### Added
- **One picture storage rule**: new [`pipeline/imgstore.py`](./pipeline/imgstore.py) saves every picture as WebP quality 80, at most 1,600 px wide (height kept up to WebP's 16,383 px limit, so tall infographics stay readable), keeps animated GIFs as they are, applies EXIF rotation, and drops unused alpha. Without Pillow, files are saved unchanged.
- **Shrink an existing data folder**: [`pipeline/shrink_media.py`](./pipeline/shrink_media.py) converts the JPG/PNG files already in `data/*-media/` and `data/*-avatars/` to that rule in place (`--dry-run` reports the savings first). On the maintainer's own Shelf, the same rule took 16,063 pictures from 1,686 MB to 885 MB.
- **Gzipped inputs**: `load_jsonl` reads `x.jsonl.gz` when `x.jsonl` is missing, and `import_jsonl.py --input` accepts `.gz` files, so large sources such as newsletters can stay compressed on disk.

### Changed
- **Connectors save WebP**: [`reddit_saved.py`](./pipeline/sources/reddit_saved.py) and [`youtube_playlists.py`](./pipeline/sources/youtube_playlists.py) store downloaded pictures through `imgstore`, and their "already downloaded" check accepts any image suffix and WebPs from 500 bytes (small WebPs were being downloaded again).
- **Export finds converted files**: [`pipeline/export.py`](./pipeline/export.py) resolves a `media_paths` entry such as `x-media/1_0.jpg` to the `.webp` with the same name, and removes older copies of the same picture under another suffix in `media/f/`, so re-exports don't keep both.
- **Half-size full images**: [`pipeline/export.py`](./pipeline/export.py) now writes the full-size copies in `media/f/` as WebP quality 80, at most 1,600 px wide (height kept, so tall infographics stay readable). On 300 real X and Instagram pictures this halved the size (42.4 MB to 21.7 MB). Animated GIFs, and runs without Pillow, still copy the original.
- **Cheaper reloads**: the app fetches `data.json`, `text.json` and `articles.json` with `cache: "no-cache"`, so an unchanged file comes back as an empty 304 instead of a full download.

## [0.2.0] - 2026-12-29

### Added
- **Reddit (`rd`) as a native 9th source**: saved posts and comments with `r/<subreddit>` monospace labels, warm `#ff4500` upvote `▲` and comment badges, secondary `Reddit thread` links on external posts, dedicated Reddit shelf on Browse home, and stdlib connector [`pipeline/sources/reddit_saved.py`](./pipeline/sources/reddit_saved.py).
- **4-frame visual grids for silent Instagram reels**: [`pipeline/sources/instagram_transcribe.py`](./pipeline/sources/instagram_transcribe.py) now saves a 2x2 JPEG contact sheet into `data/cache/ig-frames/<id>.jpg` whenever an `.mp4` reel has `[no speech]` or under 40 chars of speech, so multimodal LLM taggers can read on-screen text and diagrams.
- **Refreshed 9-source public demo (185 items)**: added 14 curated public Reddit posts, comments, and infographics (`r/ClaudeAI`, `r/QuantumComputing`, `r/OMSCS`, `r/developersIndia`, `r/coolguides`, `r/explainlikeimfive`, etc.), rebuilt local int8 embeddings, and refreshed all screenshots and social preview card.

### Changed
- **Faster, loop-free local Whisper transcription**: [`pipeline/sources/instagram_transcribe.py`](./pipeline/sources/instagram_transcribe.py) now uses a single shared multi-worker `WhisperModel` (`num_workers`, `local_files_only` when cached, `beam_size=1`, `condition_on_previous_text=False`) to prevent repetition loops on music-only reels.
- **Balanced 3x3 Browse deck for 9 sources**: `SourcesDeck` automatically arranges 9 sources into a crisp 3x3 desktop grid with zero orphan tiles.
- **MCP, schema, and validation**: added `rd` across [`mcp/server.mjs`](./mcp/server.mjs) (`v0.2.0`), [`schemas/data.schema.json`](./schemas/data.schema.json), [`pipeline/export.py`](./pipeline/export.py), [`pipeline/embed.mjs`](./pipeline/embed.mjs), [`pipeline/validate.py`](./pipeline/validate.py), and [`pipeline/sources/import_jsonl.py`](./pipeline/sources/import_jsonl.py).

## [0.1.0] - 2026-12-28

### Added
- **YouTube playlists (`yt`) as a native source**: YouTube icon and `#cc0000` accent, `Course` / `Podcast` and video-count badges (`29 lessons`), cover thumbnails, dedicated YouTube shelf on Browse home, and stdlib connector [`pipeline/sources/youtube_playlists.py`](./pipeline/sources/youtube_playlists.py).
- **Newsletters (`nl`) as a native source**: dedicated Newsletters shelf and source filter kept separate from All, topics, tags, recent, a year ago, and shuffle so deliberate saves stay uncluttered, while staying fully searchable by keywords and meaning. Full email text lazy-loads from `media/nl/<id>.txt` with clickable link rendering (`NlText`) and optional Gmail thread deep links.
- **Local CPU Instagram reel transcription**: added [`pipeline/sources/instagram_transcribe.py`](./pipeline/sources/instagram_transcribe.py) with PyAV 19+ 16 kHz decoding and parallel int8 `faster-whisper` workers to turn saved reels into copyable Transcript cards without paid API calls.
- **External link enrichment**: added SSRF-safe [`pipeline/enrich_links.py`](./pipeline/enrich_links.py) (arXiv API + HTML fallback, YouTube oEmbed, and web page titles/excerpts) and clickable link cards (`card.u` / `card.d`) in list and reader views.
- **File-batched Claude Code categorization**: [`pipeline/categorise.py`](./pipeline/categorise.py) now supports resumable file-batched `claude -p` (default `opus` with `medium` effort in isolated temp directories) alongside Gemini, OpenAI, and Ollama, plus canonical umbrella tag enrichment in [`pipeline/export.py`](./pipeline/export.py).
- **MCP support for all 8 sources**: [`mcp/server.mjs`](./mcp/server.mjs) now filters `yt` and `nl` in `search_shelf` and loads full newsletter bodies from `media/nl/*.txt` in `get_shelf_item`.
- **Refreshed 8-source public demo (171 items)**: expanded `demo/` from 134 to 171 curated public items across all 8 sources (adding 16 public YouTube courses, 14 scrubbed technical newsletters, 3 public tech IG reels with transcripts, and 4 X link-card posts) and rebuilt local int8 embeddings (`171 items + 93 chunks`, 99 KB).

### Changed
- **Upgraded in-browser semantic retrieval**: switched default embedding model from `Snowflake/snowflake-arctic-embed-xs` to `Snowflake/snowflake-arctic-embed-s` (q8 ONNX, 384d), added multi-chunk max-pooling (`chunkParent`) for long articles, READMEs, transcripts, and newsletters, dynamic cosine cutoff (`meaningSelect`), and `share^2` partial-word scaling in Reciprocal Rank Fusion (`src/search.ts`).
- **Responsive 8-source Browse deck**: `SourcesDeck` adapts to a balanced 4-column grid when more than 6 sources are present, and `Related` list prevents mobile horizontal overflow on long sender names.
- **Data schema & validation**: updated [`schemas/data.schema.json`](./schemas/data.schema.json), [`pipeline/validate.py`](./pipeline/validate.py), [`pipeline/sources/import_jsonl.py`](./pipeline/sources/import_jsonl.py), and [`scripts/sync-demo.mjs`](./scripts/sync-demo.mjs) for `yt`, `nl`, `vids`, `pltype`, `gm`, and `media/nl/`.

## [0.0.1] - 2026-12-22

### Added
- Initial public release of Shelf across 6 native sources (X, LinkedIn, GitHub stars, Chrome bookmarks, Hacker News favorites, and Instagram reels).
- Warm stone-and-ink static web app (Browse home, List / Compact / Grid views, docked desktop split-pane reader, `Cmd/Ctrl+K` command palette, keyboard shortcuts).
- In-browser ONNX int8 semantic search Web Worker (`snowflake-arctic-embed-xs`), CSLS 6-nearest Related items graph, zero-dependency stdio MCP server, `AGENTS.md`, `DESIGN.md`, Agent Skills, and GitHub Pages docs + live demo.
