# Workflow: Add a New Bookmark Source

Use this checklist when adding a new source (for example: Reddit `rd`, YouTube `yt`, Readwise `rw`, Raindrop `rr`, or Pocket `pk`).

## 1. Choose a short source code & extend types
- Pick a unique lowercase 2-letter code (e.g. `"yt"`).
- **`src/types.ts`**: add `"yt"` to `export type Src = ...` and add any optional source-specific fields to `Post`.
- **`schemas/data.schema.json`**: add `"yt"` to `sources.properties` and `$defs.post.properties.src.enum`, plus any new optional properties.
- **`pipeline/validate.py`**: add `"yt"` to `VALID_SRCS`.

## 2. Register source metadata & icon
- **`src/order.ts`**: add `{ f: "yt", label: "YouTube", site: "YouTube" }` to `SOURCES`.
- **`src/lib.ts`**: add helper `export const isYt = (p: Post) => p.src === "yt"`, update `byLine()`, and update `avatarUrl()` if the source uses custom avatars.
- **`src/icons.tsx`**:
  - Add a clean, optically balanced `24×24` monochrome SVG case in `SourceIcon`.
  - Add a whisper-quiet hover accent entry in `SOURCE_ACCENT`.

## 3. Card, detail view, and Browse integration
- Decide whether the new source fits the existing `LinkListCard` / `LinkCompactCard` / `LinkBody` (`src/link.tsx`) or needs its own card module (like `src/repo.tsx` for GitHub).
- **`src/post.tsx`**: route `ListCard`, `CompactCard`, `CompactRow`, and `itemTitle` for the new source.
- **`src/detail.tsx`**: render source-specific header metadata, open-button label, and `fromLabel` / `relTitle`.
- **`src/browse.tsx`** & **`src/App.tsx`**:
  - Add noun mapping in `sourceNoun()` (`browse.tsx`) and `items()` (`App.tsx`).
  - Optionally add a dedicated Browse shelf and wire its `ctx` slice in `App.tsx` so `j`/`k` navigation works inside the reader.

## 4. Pipeline connector & export
- Add `pipeline/sources/<source>.py` writing normalized JSONL to `SHELF_DATA_DIR/<source>.jsonl`.
- Register `("<code", "<source>.jsonl")` in `SOURCE_FILES` in `pipeline/export.py` and `pipeline/categorise.py`.
- Document the connector in `pipeline/README.md` and `README.md`.

## 5. Tests & verification
- Add at least one synthetic item for the new source in `demo/data.json` (and update `tests/demo-data.test.ts`).
- Add unit tests in `tests/` for any new parsing/formatting logic.
- Run:
  ```bash
  pnpm demo:reset
  pnpm check
  python3 pipeline/validate.py --dir demo
  ```
