"""Import Chrome / Chromium bookmarks into `SHELF_DATA_DIR/chrome.jsonl`.

Reads Chrome's local `Bookmarks` JSON file (auto-detected on macOS/Linux/Windows or via `--file`),
preserves folder hierarchy, filters optionally by `--since YYYY-MM-DD`, and optionally fetches
page meta descriptions (`--fetch-meta`).

Usage:
  python3 pipeline/sources/chrome_bookmarks.py [--file /path/to/Bookmarks] [--since 2025-01-01] [--fetch-meta]
"""
from __future__ import annotations

import argparse
import html
import json
import os
import platform
import re
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from config import DATA_DIR, write_jsonl  # noqa: E402

# Chrome timestamps are microseconds since 1601-01-01 UTC.
CHROME_EPOCH_OFFSET = 11644473600
META_DESC = re.compile(
    r'<meta[^>]+(?:name|property)=["\'](?:description|og:description)["\'][^>]+content=["\']([^"\']+)["\']',
    re.I,
)


def default_chrome_bookmarks_path() -> Path | None:
    sys_name = platform.system()
    home = Path.home()
    candidates: list[Path] = []
    if sys_name == "Darwin":
        candidates.append(home / "Library/Application Support/Google/Chrome/Default/Bookmarks")
    elif sys_name == "Windows":
        local = Path(os.environ.get("LOCALAPPDATA", home / "AppData/Local"))
        candidates.append(local / "Google/Chrome/User Data/Default/Bookmarks")
    else:
        candidates.extend([
            home / ".config/google-chrome/Default/Bookmarks",
            home / ".config/chromium/Default/Bookmarks",
        ])
    return next((p for p in candidates if p.exists()), None)


def chrome_ts_to_iso(raw: str | None) -> str:
    if not raw or not str(raw).isdigit():
        return ""
    sec = int(raw) / 1_000_000 - CHROME_EPOCH_OFFSET
    if sec <= 0:
        return ""
    return datetime.fromtimestamp(sec, tz=timezone.utc).strftime("%Y-%m-%d")


def walk(node: dict[str, Any], folder: list[str], out: list[dict[str, Any]]) -> None:
    ntype = node.get("type")
    if ntype == "url":
        url = str(node.get("url") or "").strip()
        if not url.startswith(("http://", "https://")):
            return
        host = urllib.parse.urlparse(url).netloc.lower()
        if host.startswith("www."):
            host = host[4:]
        guid = str(node.get("guid") or node.get("id") or "")
        out.append({
            "id": f"cr:{guid}",
            "author": host,
            "handle": host,
            "title": str(node.get("name") or host).strip(),
            "url": url,
            "date": chrome_ts_to_iso(node.get("date_added")),
            "folder": "/".join(folder),
            "text": "",
        })
    elif ntype == "folder":
        name = str(node.get("name") or "").strip()
        next_folder = folder + ([name] if name and name not in ("Bookmarks Bar", "Other Bookmarks", "Mobile Bookmarks") else [])
        for child in node.get("children") or []:
            walk(child, next_folder, out)


def fetch_description(url: str) -> str:
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; shelf-archiver/1.0)"})
        with urllib.request.urlopen(req, timeout=10) as resp:
            chunk = resp.read(65536).decode("utf-8", "replace")
        m = META_DESC.search(chunk)
        return html.unescape(m.group(1)).strip() if m else ""
    except Exception:
        return ""


def main() -> None:
    ap = argparse.ArgumentParser(description="Import Chrome Bookmarks JSON into data/chrome.jsonl.")
    ap.add_argument("--file", type=Path, default=None, help="Path to Chrome Bookmarks JSON file")
    ap.add_argument("--data", type=Path, default=DATA_DIR)
    ap.add_argument("--since", default="", help="Only include bookmarks added on/after YYYY-MM-DD")
    ap.add_argument("--fetch-meta", action="store_true", help="Fetch meta descriptions from bookmarked pages")
    args = ap.parse_args()

    src = args.file or default_chrome_bookmarks_path()
    if not src or not src.exists():
        sys.exit("Chrome Bookmarks file not found. Pass --file /path/to/Bookmarks.")

    raw = json.loads(src.read_text(encoding="utf-8"))
    rows: list[dict[str, Any]] = []
    for root in (raw.get("roots") or {}).values():
        if isinstance(root, dict):
            walk(root, [], rows)

    if args.since:
        rows = [r for r in rows if (r.get("date") or "") >= args.since]
    rows.sort(key=lambda r: r.get("date") or "", reverse=True)

    if args.fetch_meta and rows:
        print(f"chrome_bookmarks: fetching meta descriptions for {len(rows)} pages...", flush=True)
        with ThreadPoolExecutor(max_workers=8) as ex:
            futs = {ex.submit(fetch_description, r["url"]): r for r in rows}
            for fut in as_completed(futs):
                futs[fut]["text"] = fut.result()

    out_path = args.data / "chrome.jsonl"
    write_jsonl(out_path, rows)
    print(f"chrome_bookmarks: wrote {len(rows)} bookmarks to {out_path}")


if __name__ == "__main__":
    main()
