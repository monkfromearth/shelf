"""Import YouTube playlists exported from youtube.com/feed/playlists into Shelf's data/youtube.jsonl.

Reads a JSON array exported from your browser (each entry: `{listId, lines, firstVid?, thumb?}`),
preserves `first_seen` dates across syncs, optionally downloads cover thumbnails from `i.ytimg.com`
into `data/yt-media/`, and writes `data/youtube.jsonl` ready for `pipeline/categorise.py` and
`pipeline/export.py`. Runs on Python 3.10+ stdlib alone.

Usage:
  python3 pipeline/sources/youtube_playlists.py --input data/yt-playlists-raw.json
  python3 pipeline/sources/youtube_playlists.py --input data/yt-playlists-raw.json --no-media
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from config import DATA_DIR, load_jsonl, write_jsonl  # noqa: E402

COUNT_RE = re.compile(r"^([\d,]+)\s+(videos?|lessons?|episodes?|songs?)$", re.I)
PRIVACY = {"private", "public", "unlisted"}
PL_TYPES = {"playlist", "course", "podcast", "album", "mix"}
VIEW_LINK = re.compile(r"^view full (playlist|course|podcast|album)$", re.I)
UPDATED_RE = re.compile(r"^updated\b", re.I)
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"


def safe_id(lid: str) -> str:
    return re.sub(r"[^A-Za-z0-9_-]", "", lid)[:64]


def parse_row(r: dict[str, Any], today: str) -> dict[str, Any] | None:
    lid = str(r.get("listId") or r.get("id") or "").strip()
    if not lid:
        return None
    if lid.startswith("yt:"):
        lid = lid[3:]

    lines = [ln.strip() for ln in (r.get("lines") or []) if ln and str(ln).strip()]
    count_label = str(r.get("vids") or r.get("count_label") or "").strip()
    unit = "videos"
    idx = 0
    if lines and COUNT_RE.match(lines[0]):
        m = COUNT_RE.match(lines[0])
        if m:
            unit = m.group(2).lower()
            count_label = lines[0]
            idx = 1

    title = str(r.get("title") or (lines[idx] if idx < len(lines) else lid)).strip()
    rest = [ln for ln in lines[idx + 1 :] if not VIEW_LINK.match(ln)]

    owned = bool(r.get("owned"))
    pl_type = str(r.get("pltype") or r.get("pl_type") or "Playlist").strip()
    channel = str(r.get("channel") or r.get("author") or "").strip()
    extra: list[str] = []

    for ln in rest:
        low = ln.lower()
        if low in PRIVACY:
            owned = True
        elif low in PL_TYPES:
            pl_type = ln
        elif UPDATED_RE.match(ln):
            continue
        elif not channel:
            channel = ln
        else:
            extra.append(ln)

    if any(VIEW_LINK.match(ln) and "podcast" in ln.lower() for ln in lines):
        pl_type = "Podcast"
    elif any(VIEW_LINK.match(ln) and "course" in ln.lower() for ln in lines):
        pl_type = "Course"
    elif unit.startswith("lesson"):
        pl_type = "Course"
    elif unit.startswith("song"):
        pl_type = "Album"

    if owned and not channel:
        channel = "Your playlist"
    channel = channel or "YouTube"

    first_vid = str(r.get("firstVid") or r.get("first_vid") or "").strip()
    thumb = str(r.get("thumb") or "").strip()
    if not first_vid and "/vi/" in thumb:
        m = re.search(r"/vi/([^/]+)/", thumb)
        if m:
            first_vid = m.group(1)

    text = str(r.get("text") or " ".join(extra)[:280]).strip()
    row: dict[str, Any] = {
        "id": f"yt:{lid}",
        "author": channel,
        "handle": channel,
        "title": title,
        "date": str(r.get("date") or today)[:10],
        "text": text,
        "url": str(r.get("url") or f"https://www.youtube.com/playlist?list={lid}"),
        "_first_vid": first_vid,
        "_thumb": thumb,
    }
    if count_label:
        row["vids"] = count_label
    if pl_type in ("Course", "Podcast"):
        row["pltype"] = pl_type
    return row


def download_thumb(row: dict[str, Any], media_dir: Path) -> str | None:
    lid = row["id"][3:]
    dest = media_dir / f"{safe_id(lid)}.jpg"
    if dest.exists() and dest.stat().st_size > 1000:
        return str(dest)
    urls: list[str] = []
    if row.get("_first_vid"):
        urls.append(f"https://i.ytimg.com/vi/{row['_first_vid']}/hqdefault.jpg")
    if row.get("_thumb"):
        urls.append(str(row["_thumb"]))
    for u in urls:
        try:
            req = urllib.request.Request(u, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = resp.read()
            if len(data) > 1000:
                tmp = dest.with_suffix(".tmp")
                tmp.write_bytes(data)
                tmp.replace(dest)
                return str(dest)
        except Exception:
            continue
    return None


def main() -> None:
    ap = argparse.ArgumentParser(description="Normalize YouTube playlists into data/youtube.jsonl.")
    ap.add_argument("--input", required=True, type=Path, help="Raw JSON export from youtube.com/feed/playlists")
    ap.add_argument("--data", type=Path, default=DATA_DIR)
    ap.add_argument("--no-media", action="store_true", help="Skip downloading playlist thumbnails from i.ytimg.com")
    args = ap.parse_args()

    out_path = args.data / "youtube.jsonl"
    prev = {r["id"]: r for r in load_jsonl(out_path) if r.get("id")}
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    raw = json.loads(args.input.read_text(encoding="utf-8"))
    if isinstance(raw, dict):
        raw = raw.get("items") or raw.get("playlists") or []

    rows: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in raw:
        row = parse_row(item, today)
        if not row or row["id"] in seen:
            continue
        seen.add(row["id"])
        if row["id"] in prev and prev[row["id"]].get("date"):
            row["date"] = prev[row["id"]]["date"]
        rows.append(row)

    media_dir = args.data / "yt-media"
    if not args.no_media and rows:
        media_dir.mkdir(parents=True, exist_ok=True)
        with ThreadPoolExecutor(10) as ex:
            results = list(ex.map(lambda r: download_thumb(r, media_dir), rows))
        for r, img_path in zip(rows, results):
            if img_path:
                r["media_paths"] = [str(Path(img_path).relative_to(args.data))]

    for r in rows:
        r.pop("_first_vid", None)
        r.pop("_thumb", None)

    write_jsonl(out_path, rows)
    print(f"youtube_playlists: wrote {len(rows)} playlists to {out_path}")


if __name__ == "__main__":
    main()
