"""Validate a Shelf static export (`data.json`, `text.json`, `articles.json`).

Checks structural fields, unique IDs, taxonomy references, `more: 1` -> `text.json` integrity,
and date formatting. Exits non-zero on any error so CI and agents can gate on it.

Usage:
  python3 pipeline/validate.py [--dir ./public]
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

DATE_RE = re.compile(r"^(|\d{4}-\d{2}-\d{2})$")
MONTH_RE = re.compile(r"^\d{4}-\d{2}$")
VALID_SRCS = {"li", "gh", "cr", "hn", "ig", "yt", "rd", "nl"}


def validate(bundle_dir: Path) -> list[str]:
    errors: list[str] = []
    data_path = bundle_dir / "data.json"
    if not data_path.exists():
        return [f"missing {data_path}"]

    data = json.loads(data_path.read_text(encoding="utf-8"))
    texts = json.loads((bundle_dir / "text.json").read_text(encoding="utf-8")) if (bundle_dir / "text.json").exists() else {}

    for key in ("updatedAt", "labelled", "kinds", "taxonomy", "months", "earlier", "posts"):
        if key not in data:
            errors.append(f"data.json missing required top-level key: {key}")

    slugs = {t["slug"] for t in data.get("taxonomy", []) if isinstance(t, dict) and t.get("slug")}
    for m in data.get("months", []):
        if not MONTH_RE.match(str(m.get("m", ""))):
            errors.append(f"invalid month entry: {m}")

    seen: set[str] = set()
    for i, p in enumerate(data.get("posts", [])):
        pid = p.get("id")
        if not pid or not isinstance(pid, str):
            errors.append(f"post[{i}] missing string id")
            continue
        if pid in seen:
            errors.append(f"duplicate post id: {pid}")
        seen.add(pid)
        if p.get("src") is not None and p["src"] not in VALID_SRCS:
            errors.append(f"post {pid} has unknown src: {p['src']}")
        if p.get("cat") not in slugs:
            errors.append(f"post {pid} references unknown taxonomy slug: {p.get('cat')}")
        if not DATE_RE.match(str(p.get("date", ""))):
            errors.append(f"post {pid} has invalid date: {p.get('date')}")
        if p.get("more") == 1 and pid not in texts:
            errors.append(f"post {pid} has more=1 but is missing from text.json")
    return errors


def main() -> None:
    ap = argparse.ArgumentParser(description="Validate exported Shelf JSON files.")
    ap.add_argument("--dir", type=Path, default=Path("public"))
    args = ap.parse_args()
    errs = validate(args.dir)
    if errs:
        for e in errs[:25]:
            print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(f"validate: failed with {len(errs)} error(s)")
    data = json.loads((args.dir / "data.json").read_text(encoding="utf-8"))
    print(f"validate: OK ({len(data['posts'])} items, {len(data['taxonomy'])} topics in {args.dir})")


if __name__ == "__main__":
    main()
