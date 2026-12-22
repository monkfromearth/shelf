"""Universal starter importer for X, LinkedIn, Instagram, or custom JSON / JSONL / CSV exports.

Normalizes arbitrary bookmark exports into Shelf's source JSONL contract (`data/<source>.jsonl`).
Supports Instagram reels with optional `transcript` fields (formatted as `Transcript:` blocks so
Shelf renders the dedicated copyable Transcript card automatically).

Usage:
  python3 pipeline/sources/import_jsonl.py --source x --input raw-x.json
  python3 pipeline/sources/import_jsonl.py --source ig --input reels.jsonl
  python3 pipeline/sources/import_jsonl.py --source li --input saved-posts.csv
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from config import DATA_DIR, write_jsonl  # noqa: E402

SOURCE_FILENAMES = {
    "x": "x.jsonl",
    "li": "linkedin.jsonl",
    "gh": "github.jsonl",
    "cr": "chrome.jsonl",
    "hn": "hn.jsonl",
    "ig": "instagram.jsonl",
}


def load_input(path: Path) -> list[dict[str, Any]]:
    ext = path.suffix.lower()
    if ext == ".csv":
        with path.open("r", encoding="utf-8", newline="") as f:
            return [dict(row) for row in csv.DictReader(f)]
    text = path.read_text(encoding="utf-8").strip()
    if not text:
        return []
    if text.startswith("["):
        return json.loads(text)
    if text.startswith("{") and "\n" not in text:
        obj = json.loads(text)
        return obj if isinstance(obj, list) else obj.get("items") or obj.get("bookmarks") or [obj]
    return [json.loads(line) for line in text.splitlines() if line.strip()]


def normalize_row(src: str, raw: dict[str, Any]) -> dict[str, Any]:
    url = str(raw.get("url") or raw.get("link") or "").strip()
    raw_id = str(raw.get("id") or "").strip() or hashlib.sha1((url or json.dumps(raw, sort_keys=True)).encode()).hexdigest()[:14]
    pid = raw_id if (src == "x" or raw_id.startswith(f"{src}:")) else f"{src}:{raw_id}"

    handle = str(raw.get("handle") or raw.get("username") or raw.get("domain") or raw.get("author") or "unknown").lstrip("@")
    author = str(raw.get("author") or raw.get("name") or handle)
    date = str(raw.get("date") or raw.get("created_at") or raw.get("saved_at") or "")[:10]
    text = str(raw.get("text") or raw.get("caption") or raw.get("description") or "").strip()
    transcript = str(raw.get("transcript") or "").strip()
    if src == "ig" and transcript and "Transcript:" not in text:
        text = f"{text}\n\nTranscript:\n{transcript}".strip()

    row: dict[str, Any] = {
        "id": pid,
        "author": author,
        "handle": handle,
        "date": date,
        "text": text,
    }
    if url:
        row["url"] = url
    if raw.get("title"):
        row["title"] = str(raw["title"]).strip()
    if raw.get("headline"):
        row["headline"] = str(raw["headline"]).strip()
    if raw.get("gist"):
        row["gist"] = str(raw["gist"]).strip()
    if raw.get("cat"):
        row["cat"] = str(raw["cat"]).strip()
    if raw.get("sub"):
        row["sub"] = str(raw["sub"]).strip()
    if raw.get("kind"):
        row["kind"] = str(raw["kind"]).strip()
    if raw.get("video") or (src == "ig" and "/reel/" in url):
        row["video"] = 1
    if isinstance(raw.get("tags"), list):
        row["tags"] = [str(t).strip().lower() for t in raw["tags"] if str(t).strip()]
    return row


def main() -> None:
    ap = argparse.ArgumentParser(description="Import JSON, JSONL, or CSV bookmarks into Shelf's data/ format.")
    ap.add_argument("--source", required=True, choices=sorted(SOURCE_FILENAMES.keys()))
    ap.add_argument("--input", required=True, type=Path, help="Path to source .json, .jsonl, or .csv file")
    ap.add_argument("--data", type=Path, default=DATA_DIR)
    args = ap.parse_args()

    raw_rows = load_input(args.input)
    rows = [normalize_row(args.source, r) for r in raw_rows]
    out_path = args.data / SOURCE_FILENAMES[args.source]
    write_jsonl(out_path, rows)
    print(f"import_jsonl: wrote {len(rows)} {args.source} items to {out_path}")


if __name__ == "__main__":
    main()
