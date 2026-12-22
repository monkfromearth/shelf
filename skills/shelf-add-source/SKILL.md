---
name: shelf-add-source
description: Add a new bookmark source (such as Reddit, YouTube, Readwise, Raindrop, or Pocket) to Shelf end-to-end across TypeScript types, JSON Schema, source icons, UI cards, pipeline connector, synthetic demo data, and tests.
---

# Shelf Add-Source Skill

Use this checklist whenever adding a new bookmark source to Shelf. Also read `AGENTS.md` and `DESIGN.md`.

## 1. Schema & types
- Pick a unique lowercase 2-letter `src` code (e.g. `yt`, `rd`, `rw`).
- Update `src/types.ts` (`Src` union + optional fields on `Post`).
- Mirror changes in `schemas/data.schema.json` and `VALID_SRCS` in `pipeline/validate.py`.

## 2. Registry & icon
- Add `{ f, label, site }` to `SOURCES` in `src/order.ts` (keep `order.ts` free of browser globals).
- Add helper (`is<Src>`) and update `byLine()` in `src/lib.ts`.
- Add a clean `24x24` monochrome SVG glyph to `SourceIcon` and a whisper-quiet hover accent to `SOURCE_ACCENT` in `src/icons.tsx`.

## 3. Cards, detail reader, Browse
- Route rendering in `src/post.tsx` (`ListCard`, `CompactCard`, `CompactRow`, `itemTitle`), `src/link.tsx` (or a dedicated card file), and `src/detail.tsx`.
- Update `sourceNoun()` in `src/browse.tsx` and title/noun/shelf wiring in `src/App.tsx`.

## 4. Connector & export
- Add `pipeline/sources/<source>.py` outputting normalized JSONL to `SHELF_DATA_DIR/<source>.jsonl`.
- Register the source in `SOURCE_FILES` inside `pipeline/export.py` and `pipeline/categorise.py`.

## 5. Demo data & verification
- Add at least 2 realistic **synthetic** items in `demo/data.json` (plus `demo/text.json` if `more: 1`).
- Update `tests/demo-data.test.ts` and add unit tests for any new parsing logic.
- Run:
  ```bash
  pnpm demo:reset
  pnpm check
  python3 pipeline/validate.py --dir demo
  ```
