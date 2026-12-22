"""Fetch public Hacker News favorites into `SHELF_DATA_DIR/hn.jsonl`.

Scrapes `https://news.ycombinator.com/favorites?id=<user>` (newest favorited first), enriches
each item via the official HN Firebase API, and extracts clean domain + score + comment metadata.

Usage:
  python3 pipeline/sources/hacker_news.py --user <hn_username> [--refresh]
"""
from __future__ import annotations

import argparse
import html
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from config import CACHE_DIR, DATA_DIR, append_jsonl, load_jsonl, write_jsonl  # noqa: E402

UA = "Mozilla/5.0 (compatible; shelf-archiver/1.0)"


class _TextStripper(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.parts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in ("p", "br", "pre", "li"):
            self.parts.append("\n")

    def handle_data(self, data: str) -> None:
        self.parts.append(data)


def clean_html(raw: str) -> str:
    if not raw:
        return ""
    p = _TextStripper()
    p.feed(html.unescape(raw))
    return re.sub(r"\n{3,}", "\n\n", "".join(p.parts)).strip()


def scrape_favorites(user: str, max_pages: int = 30) -> list[str]:
    url: str | None = f"https://news.ycombinator.com/favorites?id={urllib.parse.quote(user)}"
    ids: list[str] = []
    seen: set[str] = set()
    page = 0
    while url and page < max_pages:
        page += 1
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        body = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", "replace")
        for iid in re.findall(r'<tr class="athing submission" id="(\d+)"', body):
            if iid not in seen:
                seen.add(iid)
                ids.append(iid)
        m = re.search(r"href='(favorites\?[^']+)' class='morelink'", body)
        url = ("https://news.ycombinator.com/" + html.unescape(m.group(1))) if m else None
        if url:
            time.sleep(0.5)
    return ids


def fetch_item(iid: str) -> dict[str, Any] | None:
    url = f"https://hacker-news.firebaseio.com/v0/item/{iid}.json"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=20) as r:
        data = json.loads(r.read().decode("utf-8"))
    if not isinstance(data, dict):
        return None
    data["id"] = str(data.get("id", iid))
    return data


def domain_of(url: str) -> str:
    host = urllib.parse.urlparse(url).netloc.lower()
    return host[4:] if host.startswith("www.") else host


def main() -> None:
    ap = argparse.ArgumentParser(description="Fetch public Hacker News favorites into data/hn.jsonl.")
    ap.add_argument("--user", default=os.environ.get("HN_USER", ""), help="Public Hacker News username (or set HN_USER)")
    ap.add_argument("--data", type=Path, default=DATA_DIR)
    ap.add_argument("--refresh", action="store_true", help="Re-fetch HN Firebase API JSON for existing items")
    args = ap.parse_args()

    if not args.user:
        sys.exit("Pass --user <hn_username> or set HN_USER in .env")

    ids = scrape_favorites(args.user)
    print(f"hacker_news: scraped {len(ids)} favorites for {args.user}", flush=True)

    cache_path = CACHE_DIR / "hn-items.jsonl"
    cached = {str(r["id"]): r for r in load_jsonl(cache_path) if r.get("id")}
    todo = [iid for iid in ids if args.refresh or iid not in cached]
    if todo:
        fetched: list[dict[str, Any]] = []
        with ThreadPoolExecutor(max_workers=8) as ex:
            futs = {ex.submit(fetch_item, iid): iid for iid in todo}
            for fut in as_completed(futs):
                d = fut.result()
                if d:
                    cached[str(d["id"])] = d
                    fetched.append(d)
        append_jsonl(cache_path, fetched)

    rows: list[dict[str, Any]] = []
    for iid in ids:
        it = cached.get(iid)
        if not it:
            continue
        hn_url = f"https://news.ycombinator.com/item?id={iid}"
        ext_url = (it.get("url") or "").strip() or hn_url
        dom = domain_of(ext_url) or "news.ycombinator.com"
        ts = it.get("time")
        date = datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%d") if ts else ""
        row: dict[str, Any] = {
            "id": f"hn:{iid}",
            "author": dom,
            "handle": dom,
            "title": html.unescape(str(it.get("title") or dom)),
            "url": ext_url,
            "hn": hn_url,
            "date": date,
            "text": clean_html(str(it.get("text") or "")),
        }
        if it.get("score") is not None:
            row["pts"] = int(it["score"])
        if it.get("descendants") is not None:
            row["cmts"] = int(it["descendants"])
        rows.append(row)

    out_path = args.data / "hn.jsonl"
    write_jsonl(out_path, rows)
    print(f"hacker_news: wrote {len(rows)} favorites to {out_path}")


if __name__ == "__main__":
    main()
