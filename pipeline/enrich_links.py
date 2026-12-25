"""Fetch metadata for external links inside saved posts (arXiv papers, YouTube videos, blogs, repos).

So link-only and short-text posts get the linked page's real title, description, and excerpt before
categorizing, exporting link cards, searching, and embedding.

Stdlib only, SSRF-safe (blocks loopback/private/link-local hosts), polite 3s rate limit on arXiv API
with HTML `/abs/` fallback, and incremental URL caching in `data/cache/links-url.jsonl`.

Writes `data/links.jsonl` (merged automatically by `pipeline/categorise.py` and `pipeline/export.py`).

Usage:
  python3 pipeline/enrich_links.py [--data ./data] [--sources x] [--retry] [--limit 0]
"""
from __future__ import annotations

import argparse
import html
import ipaddress
import json
import re
import socket
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from config import DATA_DIR, load_jsonl  # noqa: E402

SOURCE_FILES = {
    "x": "x.jsonl",
    "li": "linkedin.jsonl",
    "hn": "hn.jsonl",
    "ig": "instagram.jsonl",
}
URL_RE = re.compile(r'https?://[^\s<>")\]\']+')
ARXIV_RE = re.compile(r"arxiv\.org/(?:abs|pdf|html)/(\d{4}\.\d{4,5}(?:v\d+)?)", re.I)
SKIP_HOSTS = {
    "x.com", "twitter.com", "mobile.twitter.com", "t.co",
    "pic.twitter.com", "pbs.twimg.com", "video.twimg.com",
}
SKIP_EXTS = (".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".mp4", ".mov", ".mp3", ".zip", ".gz", ".tar")
PRIVATE_TLDS = (".local", ".internal", ".lan", ".home", ".corp", ".localhost")
UA = "Mozilla/5.0 (compatible; ShelfBot/1.0; +https://github.com/monkfromearth/shelf)"
HTML_MAX = 512 * 1024
WORKERS = 10

_domain_sems: dict[str, threading.Semaphore] = defaultdict(lambda: threading.Semaphore(2))
_sem_lock = threading.Lock()
_arxiv_lock = threading.Lock()
_arxiv_last = 0.0


def domain_sem(host: str) -> threading.Semaphore:
    with _sem_lock:
        return _domain_sems[host]


def host_of(url: str) -> str:
    try:
        return (urllib.parse.urlparse(url).hostname or "").lower()
    except ValueError:
        return ""


def is_private_url(url: str) -> bool:
    host = host_of(url)
    if not host or host in ("localhost", "0.0.0.0") or host.endswith(PRIVATE_TLDS):
        return True
    try:
        ip = ipaddress.ip_address(host)
        return not ip.is_global
    except ValueError:
        pass
    try:
        for info in socket.getaddrinfo(host, None, proto=socket.IPPROTO_TCP):
            ip = ipaddress.ip_address(info[4][0])
            if not ip.is_global:
                return True
    except OSError:
        return False
    return False


class _MetaParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.meta: dict[str, str] = {}
        self.title = ""
        self._in_title = False
        self._skip = 0
        self.text: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        if t == "title":
            self._in_title = True
        elif t in ("script", "style", "noscript", "svg"):
            self._skip += 1
        elif t == "meta":
            d = {k.lower(): (v or "") for k, v in attrs}
            key = (d.get("property") or d.get("name") or "").lower().strip()
            val = d.get("content", "").strip()
            if key and val and key not in self.meta:
                self.meta[key] = val

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t == "title":
            self._in_title = False
        elif t in ("script", "style", "noscript", "svg") and self._skip > 0:
            self._skip -= 1

    def handle_data(self, data: str) -> None:
        if self._in_title and not self.title:
            self.title = data.strip()
        elif self._skip == 0 and len(self.text) < 400:
            s = data.strip()
            if s:
                self.text.append(s)


def tidy(s: str | None, limit: int = 400) -> str:
    return re.sub(r"\s+", " ", html.unescape(s or "")).strip()[:limit]


def http_get(url: str, timeout: int = 20) -> tuple[str, dict[str, str], bytes]:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,application/xhtml+xml,*/*;q=0.8"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = resp.read(HTML_MAX)
        headers = {k.lower(): v for k, v in resp.headers.items()}
        return resp.geturl(), headers, data


def fetch_arxiv(url: str, aid: str) -> dict[str, Any]:
    global _arxiv_last
    aid_clean = re.sub(r"v\d+$", "", aid)
    with _arxiv_lock:
        wait = 3.1 - (time.time() - _arxiv_last)
        if wait > 0:
            time.sleep(wait)
        _arxiv_last = time.time()
        try:
            api_url = f"https://export.arxiv.org/api/query?id_list={aid_clean}"
            req = urllib.request.Request(api_url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=25) as r:
                xml_text = r.read().decode("utf-8", "replace")
            root = ET.fromstring(xml_text)
            ns = {"a": "http://www.w3.org/2005/Atom"}
            entry = root.find("a:entry", ns)
            if entry is not None:
                title = tidy(entry.findtext("a:title", "", ns), 300)
                summary = tidy(entry.findtext("a:summary", "", ns), 1000)
                authors = [tidy(a.findtext("a:name", "", ns), 80) for a in entry.findall("a:author", ns)[:5]]
                if title and title.lower() != "error":
                    return {
                        "url": url,
                        "status": "ok",
                        "domain": "arxiv.org",
                        "title": title,
                        "site": "arXiv",
                        "description": summary[:600],
                        "text": ((("Authors: " + ", ".join(authors) + ". ") if authors else "") + summary)[:1000],
                        "at": time.strftime("%Y-%m-%dT%H:%M:%S"),
                    }
        except Exception:
            pass
        _, _, data = http_get(f"https://arxiv.org/abs/{aid_clean}", timeout=20)
        p = _MetaParser()
        p.feed(data.decode("utf-8", "replace"))
        m = p.meta
        title = tidy(m.get("citation_title") or m.get("og:title") or p.title, 300)
        desc = tidy(m.get("citation_abstract") or m.get("og:description") or m.get("description"), 600)
        return {
            "url": url,
            "status": "ok" if title else "err arxiv empty",
            "domain": "arxiv.org",
            "title": title,
            "site": "arXiv",
            "description": desc,
            "text": desc[:1000],
            "at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        }


def fetch_youtube(url: str) -> dict[str, Any]:
    oembed = "https://www.youtube.com/oembed?url=" + urllib.parse.quote(url, safe="") + "&format=json"
    req = urllib.request.Request(oembed, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=15) as r:
        d = json.loads(r.read().decode("utf-8", "replace"))
    title = tidy(d.get("title"), 300)
    author = tidy(d.get("author_name"), 80)
    return {
        "url": url,
        "status": "ok",
        "domain": "youtube.com",
        "title": title,
        "site": f"YouTube ({author})" if author else "YouTube",
        "description": f"YouTube video by {author}: {title}" if author else title,
        "text": "",
        "at": time.strftime("%Y-%m-%dT%H:%M:%S"),
    }


def fetch_url(url: str) -> dict[str, Any]:
    host = host_of(url).removeprefix("www.")
    rec: dict[str, Any] = {"url": url, "domain": host, "at": time.strftime("%Y-%m-%dT%H:%M:%S")}
    if is_private_url(url):
        return {**rec, "status": "private"}

    with domain_sem(host):
        am = ARXIV_RE.search(url)
        if am:
            try:
                return fetch_arxiv(url, am.group(1))
            except Exception as e:  # noqa: BLE001
                return {**rec, "status": f"err arxiv {type(e).__name__}: {str(e)[:80]}"}

        if host in ("youtube.com", "youtu.be", "m.youtube.com"):
            try:
                return fetch_youtube(url)
            except urllib.error.HTTPError as e:
                return {**rec, "status": f"http {e.code}"}
            except Exception as e:  # noqa: BLE001
                return {**rec, "status": f"err yt {type(e).__name__}: {str(e)[:80]}"}

        try:
            final, headers, data = http_get(url)
        except urllib.error.HTTPError as e:
            return {**rec, "status": f"http {e.code}"}
        except Exception as e:  # noqa: BLE001
            return {**rec, "status": f"err {type(e).__name__}: {str(e)[:100]}"}

        if is_private_url(final):
            return {**rec, "status": "private"}

        ctype = headers.get("content-type", "").lower()
        if "html" not in ctype and "xml" not in ctype:
            return {**rec, "status": "non-html"}

        p = _MetaParser()
        try:
            p.feed(data.decode("utf-8", "replace"))
        except Exception:  # noqa: BLE001
            pass
        m = p.meta
        title = tidy(m.get("og:title") or p.title or m.get("twitter:title"), 300)
        desc = tidy(m.get("og:description") or m.get("description") or m.get("twitter:description"), 600)
        site = tidy(m.get("og:site_name") or m.get("application-name"), 80)
        text = tidy(" ".join(p.text), 1000)
        low_t = title.lower()
        if any(x in low_t for x in ("just a moment", "attention required", "access denied", "sign in to", "log in to", "page not found", "404 not found")):
            return {**rec, "status": "blocked"}
        return {**rec, "status": "ok", "title": title, "site": site, "description": desc, "text": text}


def extract_urls(raw: dict[str, Any]) -> list[str]:
    found: list[str] = []
    for src in (raw, raw.get("quote") or {}):
        if not isinstance(src, dict):
            continue
        for u in src.get("links") or []:
            found.append(str(u))
        for u in URL_RE.findall(str(src.get("text") or "")):
            found.append(u)
    out, seen = [], set()
    for u in found:
        u = u.strip().rstrip(".,;:!?)\"'")
        if not u.startswith(("http://", "https://")):
            continue
        h = host_of(u).removeprefix("www.")
        if not h or h in SKIP_HOSTS or h.endswith(".twimg.com"):
            continue
        if urllib.parse.urlparse(u).path.lower().endswith(SKIP_EXTS):
            continue
        if u not in seen:
            seen.add(u)
            out.append(u)
    return out[:3]


def main() -> None:
    ap = argparse.ArgumentParser(description="Fetch external link metadata for Shelf posts.")
    ap.add_argument("--data", type=Path, default=DATA_DIR)
    ap.add_argument("--sources", default="x", help="Comma-separated source codes to scan (default: x)")
    ap.add_argument("--retry", action="store_true", help="Retry URLs that previously returned 4xx")
    ap.add_argument("--limit", type=int, default=0, help="Max new URLs to fetch (0 = all)")
    args = ap.parse_args()

    cache_path = args.data / "cache" / "links-url.jsonl"
    out_path = args.data / "links.jsonl"
    cache = {str(r["url"]): r for r in load_jsonl(cache_path) if r.get("url")}

    item_urls: dict[str, list[str]] = {}
    all_urls: list[str] = []
    seen: set[str] = set()
    for code in [c.strip() for c in args.sources.split(",") if c.strip()]:
        fn = SOURCE_FILES.get(code)
        if not fn:
            continue
        for raw in load_jsonl(args.data / fn):
            raw_id = str(raw.get("id") or "")
            if not raw_id:
                continue
            pid = raw_id if (code == "x" or raw_id.startswith(f"{code}:")) else f"{code}:{raw_id}"
            us = extract_urls(raw)
            if us:
                item_urls[pid] = us
                for u in us:
                    if u not in seen:
                        seen.add(u)
                        all_urls.append(u)

    def is_done(c: dict[str, Any] | None) -> bool:
        if not c:
            return False
        st = str(c.get("status") or "")
        if st in ("ok", "private", "non-html", "blocked"):
            return True
        return (not args.retry) and st.startswith("http 4") and st != "http 429"

    todo = [u for u in all_urls if not is_done(cache.get(u))]
    if args.limit > 0:
        todo = todo[: args.limit]

    print(f"enrich_links: {len(all_urls)} unique URLs across {len(item_urls)} items; {len(todo)} to fetch", flush=True)
    if todo:
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        counts: Counter[str] = Counter()
        with cache_path.open("a", encoding="utf-8") as f, ThreadPoolExecutor(WORKERS) as ex:
            futs = {ex.submit(fetch_url, u): u for u in todo}
            for n, fut in enumerate(as_completed(futs), 1):
                u = futs[fut]
                try:
                    rec = fut.result()
                except Exception as e:  # noqa: BLE001
                    rec = {"url": u, "status": f"err {type(e).__name__}: {str(e)[:80]}"}
                cache[u] = rec
                f.write(json.dumps(rec, ensure_ascii=False) + "\n")
                f.flush()
                counts[str(rec.get("status", "err")).split()[0]] += 1
                if n % 50 == 0 or n == len(todo):
                    print(f"  {n}/{len(todo)} fetched: {dict(counts)}", flush=True)

    rows = []
    for pid, us in item_urls.items():
        good = []
        for u in us:
            c = cache.get(u)
            if c and c.get("status") == "ok" and (c.get("title") or c.get("description") or c.get("text")):
                good.append({
                    "url": u,
                    "domain": c.get("domain") or host_of(u).removeprefix("www."),
                    "title": tidy(c.get("title"), 300),
                    "site": tidy(c.get("site"), 80),
                    "description": tidy(c.get("description"), 600),
                    "text": tidy(c.get("text"), 800),
                })
        if good:
            rows.append({"id": pid, "links": good})

    tmp = out_path.with_suffix(".tmp")
    tmp.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
    tmp.replace(out_path)
    print(f"enrich_links: wrote {len(rows)} enriched items to {out_path}")


if __name__ == "__main__":
    main()
