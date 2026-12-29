"""Import saved Reddit posts & comments exported from Reddit's saved JSON into Shelf's data/reddit.jsonl.

Reads a JSON array (or Reddit Listing JSON) of saved posts and comments, preserves save order,
optionally downloads post/infographic images into `data/rd-media/`, and writes `data/reddit.jsonl`
ready for `pipeline/categorise.py` and `pipeline/export.py`. Runs on Python 3.10+ stdlib alone
(optional Pillow resizes downloaded images).

Usage:
  python3 pipeline/sources/reddit_saved.py --input data/reddit-saved-raw.json
  python3 pipeline/sources/reddit_saved.py --input data/reddit-saved-raw.json --no-media
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from config import DATA_DIR, write_jsonl  # noqa: E402

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"


def clean_md(s: Any) -> str:
    if not s:
        return ""
    out = html.unescape(str(s)).replace("\u200b", "").replace("\r\n", "\n").replace("\r", "\n")
    return re.sub(r"\n{3,}", "\n\n", out).strip()


def best_image_url(r: dict[str, Any]) -> str:
    if r.get("over_18"):
        return ""
    url = html.unescape(str(r.get("url") or "")).strip()
    if re.search(r"\.(?:jpg|jpeg|png|webp)(?:\?|$)", url, re.I) and ("i.redd.it" in url or "i.imgur.com" in url):
        return url
    if r.get("is_gallery") and isinstance(r.get("media_metadata"), dict):
        order = [x.get("media_id") for x in ((r.get("gallery_data") or {}).get("items") or []) if x.get("media_id")]
        meta = r["media_metadata"]
        for mid in order or list(meta.keys()):
            src = ((meta.get(mid) or {}).get("s") or {}).get("u") or ""
            if src:
                return html.unescape(src)
    imgs = (r.get("preview") or {}).get("images") or []
    if imgs:
        src = ((imgs[0].get("source") or {}).get("url") or "").strip()
        if src:
            return html.unescape(src)
    thumb = str(r.get("thumbnail") or "").strip()
    return html.unescape(thumb) if thumb.startswith("http") else ""


def parse_row(r: dict[str, Any]) -> dict[str, Any] | None:
    if "data" in r and isinstance(r["data"], dict):
        r = r["data"]
    rid = str(r.get("id") or "").strip()
    if not rid:
        return None
    if rid.startswith("rd:"):
        rid = rid[3:]

    is_comment = "body" in r and not r.get("title")
    sub = str(r.get("subreddit") or "reddit").strip()
    author = str(r.get("author") or "[deleted]").strip()
    perm = str(r.get("permalink") or "").strip()
    permalink = f"https://www.reddit.com{perm}" if perm.startswith("/") else perm

    created = r.get("created_utc") or r.get("created") or 0
    date = ""
    if created:
        try:
            date = datetime.fromtimestamp(float(created), tz=timezone.utc).strftime("%Y-%m-%d")
        except Exception:
            date = ""

    if is_comment:
        link_title = clean_md(r.get("link_title") or "")
        title = f"Comment on: {link_title}" if link_title else f"Comment in r/{sub}"
        text = clean_md(r.get("body") or "")
        url = permalink
        is_video = False
        img_url = ""
    else:
        title = clean_md(r.get("title") or "")
        text = clean_md(r.get("selftext") or "")
        raw_url = html.unescape(str(r.get("url") or "")).strip()
        is_reddit_link = (
            not raw_url
            or bool(r.get("is_self"))
            or any(h in raw_url for h in ("reddit.com/", "redd.it/", "v.redd.it/", "i.redd.it/"))
        )
        url = permalink if is_reddit_link else raw_url
        is_video = bool(r.get("is_video") or "v.redd.it" in raw_url)
        img_url = best_image_url(r)

    row: dict[str, Any] = {
        "id": f"rd:{rid}",
        "author": f"u/{author}" if author and author != "[deleted]" else f"r/{sub}",
        "handle": f"r/{sub}",
        "title": title or f"r/{sub}",
        "date": date,
        "text": text,
        "url": url,
        "_img_url": img_url,
    }
    if permalink and permalink != url:
        row["rd"] = permalink
    score = int(r.get("score") or r.get("ups") or 0)
    if score:
        row["pts"] = score
    cmts = int(r.get("num_comments") or 0)
    if cmts:
        row["cmts"] = cmts
    if is_video:
        row["video"] = 1
    return row


def download_image(row: dict[str, Any], media_dir: Path) -> str | None:
    u = str(row.get("_img_url") or "")
    if not u:
        return None
    rid = row["id"][3:]
    dest = media_dir / f"{rid}.jpg"
    if dest.exists() and dest.stat().st_size > 1000:
        return str(dest)
    try:
        req = urllib.request.Request(u, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = resp.read()
        if len(data) < 500:
            return None
        tmp = dest.with_suffix(".tmp")
        tmp.write_bytes(data)
        tmp.replace(dest)
        return str(dest)
    except Exception:
        return None


def main() -> None:
    ap = argparse.ArgumentParser(description="Normalize saved Reddit posts/comments into data/reddit.jsonl.")
    ap.add_argument("--input", required=True, type=Path, help="Raw JSON export of saved Reddit posts/comments")
    ap.add_argument("--data", type=Path, default=DATA_DIR)
    ap.add_argument("--no-media", action="store_true", help="Skip downloading post images")
    args = ap.parse_args()

    raw = json.loads(args.input.read_text(encoding="utf-8"))
    if isinstance(raw, dict):
        raw = ((raw.get("data") or {}).get("children")) or raw.get("items") or []

    rows: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in raw:
        row = parse_row(item)
        if not row or row["id"] in seen:
            continue
        seen.add(row["id"])
        rows.append(row)

    media_dir = args.data / "rd-media"
    if not args.no_media and rows:
        media_dir.mkdir(parents=True, exist_ok=True)
        with ThreadPoolExecutor(10) as ex:
            results = list(ex.map(lambda r: download_image(r, media_dir), rows))
        for r, img_path in zip(rows, results):
            if img_path:
                r["media_paths"] = [str(Path(img_path).relative_to(args.data))]

    for r in rows:
        r.pop("_img_url", None)

    out_path = args.data / "reddit.jsonl"
    write_jsonl(out_path, rows)
    print(f"reddit_saved: wrote {len(rows)} saves to {out_path}")


if __name__ == "__main__":
    main()
