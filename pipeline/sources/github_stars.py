"""Fetch GitHub starred repositories and clean README excerpts via the `gh` CLI.

Writes `SHELF_DATA_DIR/github.jsonl` (newest starred first) and caches READMEs in
`SHELF_DATA_DIR/cache/gh-readme.jsonl` so reruns only fetch newly starred repos.

Prerequisites:
  GitHub CLI (`gh`) installed and authenticated (`gh auth login`).

Usage:
  python3 pipeline/sources/github_stars.py [--no-readme] [--limit 0]
"""
from __future__ import annotations

import argparse
import html
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from config import CACHE_DIR, DATA_DIR, append_jsonl, load_jsonl, write_jsonl  # noqa: E402

STARRED_CMD = [
    "gh",
    "api",
    "-H",
    "Accept: application/vnd.github.star+json",
    "user/starred?per_page=100",
    "--paginate",
    "--slurp",
]
README_MAX = 2000

H_TAG = re.compile(r"<h([1-6])[^>]*>(.*?)</h\1>", re.S | re.I)
A_TAG = re.compile(r"<a\s[^>]*?href=[\"'](https?://[^\"']+)[\"'][^>]*>(.*?)</a>", re.S | re.I)
MD_IMG = re.compile(r"\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)|!\[[^\]]*\]\([^)]*\)")
TAG = re.compile(r"</?[A-Za-z][^>]*>")
BADGE = re.compile(r"\[[^\]\n]*\]\([^)\n]*(?:shields\.io|badge|style=flat)[^)\n]*\)")


def clean_readme(md: str, repo_name: str = "") -> str:
    md = md.replace("\r\n", "\n").replace("\r", "\n")
    md = re.sub(r"<!--.*?-->", "", md, flags=re.S)
    md = re.sub(r"<(picture|svg|video|script|style)\b.*?</\1>", "", md, flags=re.S | re.I)
    md = MD_IMG.sub("", md)
    md = BADGE.sub("", md)
    md = H_TAG.sub(lambda m: "\n" + "#" * int(m.group(1)) + " " + " ".join(TAG.sub("", m.group(2)).split()) + "\n", md)
    md = A_TAG.sub(lambda m: f"[{t}]({m.group(1)})" if (t := " ".join(TAG.sub("", m.group(2)).split())) else "", md)
    md = TAG.sub("", md)
    md = html.unescape(md)
    md = re.sub(r"\n{3,}", "\n\n", md).strip()
    first = md.split("\n", 1)[0]
    if repo_name and re.match(r"^#{1,6}\s+", first):
        norm = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())  # noqa: E731
        if norm(re.sub(r"^#{1,6}\s+", "", first)) == norm(repo_name):
            md = md.split("\n", 1)[1].strip() if "\n" in md else ""
    if len(md) <= README_MAX:
        return md
    out, total = [], 0
    for line in md.split("\n"):
        if total + len(line) > README_MAX and out:
            break
        out.append(line)
        total += len(line) + 1
    res = "\n".join(out).rstrip()
    if res.count("```") % 2 == 1:
        res += "\n```"
    return res


def fetch_readme(full_name: str, repo_name: str) -> str:
    r = subprocess.run(
        ["gh", "api", f"repos/{full_name}/readme", "-H", "Accept: application/vnd.github.raw"],
        capture_output=True,
        text=True,
        timeout=30,
    )
    if r.returncode != 0:
        return ""
    return clean_readme(r.stdout, repo_name)


def main() -> None:
    ap = argparse.ArgumentParser(description="Fetch authenticated user's GitHub stars into data/github.jsonl.")
    ap.add_argument("--data", type=Path, default=DATA_DIR)
    ap.add_argument("--no-readme", action="store_true", help="Skip fetching README excerpts")
    ap.add_argument("--limit", type=int, default=0, help="Only keep newest N stars (0 = all)")
    args = ap.parse_args()

    proc = subprocess.run(STARRED_CMD, capture_output=True, text=True, timeout=300)
    if proc.returncode != 0:
        sys.exit(f"gh api failed (run `gh auth login` first): {proc.stderr.strip()[:300]}")

    pages = json.loads(proc.stdout)
    items = [entry for page in pages for entry in page]
    if args.limit > 0:
        items = items[: args.limit]

    readme_cache_path = CACHE_DIR / "gh-readme.jsonl"
    cached = {str(r["id"]): r.get("readme", "") for r in load_jsonl(readme_cache_path) if r.get("id")}

    if not args.no_readme:
        todo = [e["repo"] for e in items if str(e["repo"]["id"]) not in cached]
        if todo:
            print(f"github_stars: fetching {len(todo)} README excerpts...", flush=True)
            new_entries: list[dict[str, Any]] = []
            with ThreadPoolExecutor(max_workers=4) as ex:
                futs = {ex.submit(fetch_readme, r["full_name"], r["name"]): r for r in todo}
                for fut in as_completed(futs):
                    repo = futs[fut]
                    rid = str(repo["id"])
                    md = fut.result()
                    cached[rid] = md
                    new_entries.append({"id": rid, "full_name": repo["full_name"], "readme": md})
            append_jsonl(readme_cache_path, new_entries)

    rows: list[dict[str, Any]] = []
    for entry in items:
        r = entry["repo"]
        rid = str(r["id"])
        owner = r["owner"]["login"]
        row: dict[str, Any] = {
            "id": f"gh:{rid}",
            "author": owner,
            "handle": owner,
            "title": r["name"],
            "url": r["html_url"],
            "date": (entry.get("starred_at") or "")[:10],
            "text": (r.get("description") or "").strip(),
            "stars": int(r.get("stargazers_count") or 0),
            "forks": int(r.get("forks_count") or 0),
            "kind": "resource",
        }
        if r.get("language"):
            row["lang"] = r["language"]
        if r.get("topics"):
            row["topics"] = r["topics"]
        if r.get("pushed_at"):
            row["pushed"] = r["pushed_at"][:10]
        if r.get("archived"):
            row["archived"] = 1
        if r.get("homepage"):
            row["home"] = r["homepage"]
        if r["owner"].get("type") == "Organization":
            row["org"] = 1
        if cached.get(rid):
            row["readme"] = cached[rid]
        rows.append(row)

    out_path = args.data / "github.jsonl"
    write_jsonl(out_path, rows)
    print(f"github_stars: wrote {len(rows)} repos to {out_path}")


if __name__ == "__main__":
    main()
