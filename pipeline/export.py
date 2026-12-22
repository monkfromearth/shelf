"""Export normalized source JSONL files into the static bundle Shelf serves.

Reads from SHELF_DATA_DIR (default: ./data):
  x.jsonl             X bookmarks (optional)
  linkedin.jsonl      LinkedIn saved posts (optional)
  github.jsonl        GitHub starred repos (optional; produced by sources/github_stars.py)
  chrome.jsonl        Chrome bookmarks (optional; produced by sources/chrome_bookmarks.py)
  hn.jsonl            Hacker News favorites (optional; produced by sources/hacker_news.py)
  instagram.jsonl     Instagram saves/reels (optional)
  categories.jsonl    Optional LLM labels {"id","cat","sub","kind","gist","tags"}
  taxonomy.json       Optional custom topic taxonomy (falls back to schemas/taxonomy.example.json)

Writes to SHELF_OUT_DIR (default: ./public):
  data.json           Trimmed primary payload (long texts cut at 300 chars)
  text.json           Full texts for items marked `more: 1`
  articles.json       Long-form article bodies & GitHub README excerpts (markdown)
  media/t/*.webp      480px WebP thumbnails (when Pillow is installed and source images exist)
  media/f/*           Full-size image copies (when source images exist)

Usage:
  python3 pipeline/export.py [--data ./data] [--out ./public] [--embed]
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from config import DATA_DIR, OUT_DIR, ROOT, TAXONOMY_PATH, load_jsonl  # noqa: E402

try:
    from PIL import Image
except ImportError:
    Image = None  # type: ignore[assignment]

TEXT_CUT = 300
SOURCE_FILES = [
    ("x", "x.jsonl"),
    ("li", "linkedin.jsonl"),
    ("gh", "github.jsonl"),
    ("cr", "chrome.jsonl"),
    ("hn", "hn.jsonl"),
    ("ig", "instagram.jsonl"),
]
DEFAULT_KINDS = ["resource", "explainer", "insight", "news", "prompt", "quote", "visual", "meme"]


def load_categories(data_dir: Path) -> dict[str, dict[str, Any]]:
    cats: dict[str, dict[str, Any]] = {}
    for name in (
        "categories.jsonl",
        "x-categories.jsonl",
        "li-categories.jsonl",
        "gh-categories.jsonl",
        "chrome-categories.jsonl",
        "hn-categories.jsonl",
        "ig-categories.jsonl",
    ):
        for row in load_jsonl(data_dir / name):
            if row.get("id"):
                cats[str(row["id"])] = row
    return cats


def ensure_thumb(src_img: Path, out_media: Path, stem: str) -> str | None:
    if not src_img.exists():
        return None
    full_dir = out_media / "f"
    thumb_dir = out_media / "t"
    full_dir.mkdir(parents=True, exist_ok=True)
    thumb_dir.mkdir(parents=True, exist_ok=True)
    fname = f"{stem}{src_img.suffix.lower()}"
    dst_full = full_dir / fname
    if not dst_full.exists() or src_img.stat().st_mtime > dst_full.stat().st_mtime:
        shutil.copy2(src_img, dst_full)
    dst_thumb = thumb_dir / f"{stem}.webp"
    if Image is not None and (not dst_thumb.exists() or src_img.stat().st_mtime > dst_thumb.stat().st_mtime):
        try:
            with Image.open(src_img) as im:
                im = im.convert("RGB")
                if im.width > 480:
                    h = max(1, round(im.height * (480 / im.width)))
                    im = im.resize((480, h), Image.Resampling.LANCZOS)
                im.save(dst_thumb, "WEBP", quality=82, method=4)
        except Exception:
            pass
    return fname


def normalize_post(
    src_key: str,
    raw: dict[str, Any],
    cat_map: dict[str, dict[str, Any]],
    valid_slugs: set[str],
    texts: dict[str, str],
    articles: dict[str, str],
    data_dir: Path,
    out_media: Path,
) -> dict[str, Any]:
    raw_id = str(raw["id"])
    pid = raw_id if (src_key == "x" or raw_id.startswith(f"{src_key}:")) else f"{src_key}:{raw_id}"
    label = cat_map.get(pid) or cat_map.get(raw_id) or {}

    cat = label.get("cat") or raw.get("cat") or "other"
    if cat not in valid_slugs:
        cat = "other" if "other" in valid_slugs else next(iter(valid_slugs))

    text = str(raw.get("text") or "").strip()
    more = 0
    if len(text) > TEXT_CUT:
        texts[pid] = text
        text = text[:TEXT_CUT].rstrip() + "..."
        more = 1

    post: dict[str, Any] = {
        "id": pid,
        "author": str(raw.get("author") or raw.get("handle") or ""),
        "handle": str(raw.get("handle") or raw.get("author") or ""),
        "date": str(raw.get("date") or "")[:10],
        "text": text,
        "cat": cat,
    }
    if src_key != "x":
        post["src"] = src_key
    if raw.get("url"):
        post["url"] = str(raw["url"])
    if more:
        post["more"] = 1

    sub = label.get("sub") or raw.get("sub")
    if sub:
        post["sub"] = str(sub)
    kind = label.get("kind") or raw.get("kind") or ("resource" if src_key == "gh" else None)
    if kind:
        post["kind"] = str(kind)
    gist = label.get("gist") or raw.get("gist")
    if gist:
        post["gist"] = str(gist)
    tags = label.get("tags") or raw.get("tags")
    if isinstance(tags, list) and tags:
        post["tags"] = [str(t).strip().lower() for t in tags if str(t).strip()][:6]

    for field in ("headline", "title", "lang", "pushed", "home", "folder", "hn"):
        if raw.get(field):
            post[field] = str(raw[field])
    for int_field in ("stars", "forks", "pts", "cmts"):
        if raw.get(int_field) is not None:
            post[int_field] = int(raw[int_field])
    for flag in ("video", "archived", "org", "av"):
        if raw.get(flag):
            post[flag] = 1
    if isinstance(raw.get("topics"), list) and raw["topics"]:
        post["topics"] = [str(t) for t in raw["topics"]]
    if isinstance(raw.get("card"), dict) and raw["card"].get("t"):
        post["card"] = {"t": str(raw["card"]["t"]), **({"s": str(raw["card"]["s"])} if raw["card"].get("s") else {})}
    if isinstance(raw.get("quote"), dict):
        post["quote"] = raw["quote"]
    if isinstance(raw.get("art"), dict):
        post["art"] = raw["art"]

    if raw.get("readme"):
        articles[pid] = str(raw["readme"])
    elif raw.get("article_body"):
        articles[pid] = str(raw["article_body"])

    if isinstance(raw.get("media_paths"), list):
        exported_imgs = []
        for idx, rel_path in enumerate(raw["media_paths"]):
            p = Path(rel_path)
            if not p.is_absolute():
                p = data_dir / rel_path
            fname = ensure_thumb(p, out_media, f"{src_key}_{raw_id.replace(':', '_')}_{idx}")
            if fname:
                exported_imgs.append(fname)
        if exported_imgs:
            post["imgs"] = exported_imgs
    elif isinstance(raw.get("imgs"), list) and raw["imgs"]:
        post["imgs"] = [str(x) for x in raw["imgs"]]

    return post


def build_taxonomy(posts: list[dict[str, Any]], taxo_cfg: list[dict[str, Any]]) -> list[dict[str, Any]]:
    cat_counts: Counter[str] = Counter(p["cat"] for p in posts)
    sub_counts: dict[str, Counter[str]] = defaultdict(Counter)
    for p in posts:
        if p.get("sub"):
            sub_counts[p["cat"]][p["sub"]] += 1

    out = []
    for t in taxo_cfg:
        slug = t["slug"]
        configured_subs = [s["label"] for s in t.get("subs", [])]
        seen = set()
        subs = []
        for lbl in configured_subs:
            n = sub_counts[slug].get(lbl, 0)
            if n:
                subs.append({"label": lbl, "count": n})
                seen.add(lbl)
        for lbl, n in sub_counts[slug].most_common():
            if lbl not in seen:
                subs.append({"label": lbl, "count": n})
        out.append({"slug": slug, "label": t["label"], "count": cat_counts.get(slug, 0), "subs": subs})
    return [t for t in out if t["count"] > 0] or out


def build_months(posts: list[dict[str, Any]], keep_months: int = 18) -> tuple[list[dict[str, Any]], int]:
    counts: Counter[str] = Counter()
    undated = 0
    for p in posts:
        d = p.get("date") or ""
        if len(d) >= 7 and d[:4].isdigit() and d[4] == "-" and d[5:7].isdigit():
            counts[d[:7]] += 1
        else:
            undated += 1
    if not counts:
        return [], undated
    all_m = sorted(counts.keys())
    recent = all_m[-keep_months:]
    cutoff = recent[0]
    earlier = undated + sum(n for m, n in counts.items() if m < cutoff)
    return [{"m": m, "n": counts[m]} for m in recent], earlier


def write_json_atomic(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    tmp.replace(path)


def main() -> None:
    ap = argparse.ArgumentParser(description="Export Shelf source JSONL files into static JSON bundles.")
    ap.add_argument("--data", type=Path, default=DATA_DIR, help="Directory containing source *.jsonl files")
    ap.add_argument("--out", type=Path, default=OUT_DIR, help="Output directory (e.g. ./public)")
    ap.add_argument("--taxonomy", type=Path, default=TAXONOMY_PATH, help="Taxonomy JSON file")
    ap.add_argument("--embed", action="store_true", help="Also run pipeline/embed.mjs after export")
    args = ap.parse_args()

    taxo_cfg = json.loads(args.taxonomy.read_text(encoding="utf-8"))
    valid_slugs = {t["slug"] for t in taxo_cfg}
    cat_map = load_categories(args.data)

    posts: list[dict[str, Any]] = []
    texts: dict[str, str] = {}
    articles: dict[str, str] = {}
    source_counts: dict[str, int] = {}
    seen_ids: set[str] = set()
    out_media = args.out / "media"

    for src_key, filename in SOURCE_FILES:
        rows = load_jsonl(args.data / filename)
        if not rows:
            continue
        count = 0
        for raw in rows:
            if not raw.get("id"):
                continue
            post = normalize_post(src_key, raw, cat_map, valid_slugs, texts, articles, args.data, out_media)
            if post["id"] in seen_ids:
                continue
            seen_ids.add(post["id"])
            posts.append(post)
            count += 1
        if count:
            source_counts[src_key] = count

    if not posts:
        sys.exit(f"No source JSONL files found in {args.data}. See pipeline/README.md to import data.")

    kind_counts = Counter(p["kind"] for p in posts if p.get("kind"))
    kinds = [k for k in DEFAULT_KINDS if kind_counts.get(k)] + [k for k, _ in kind_counts.most_common() if k not in DEFAULT_KINDS]
    months, earlier = build_months(posts)
    data = {
        "updatedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "labelled": sum(1 for p in posts if p.get("gist") or p.get("cat") != "other"),
        "sources": source_counts,
        "kinds": kinds,
        "taxonomy": build_taxonomy(posts, taxo_cfg),
        "months": months,
        "earlier": earlier,
        "posts": posts,
    }

    write_json_atomic(args.out / "data.json", data)
    write_json_atomic(args.out / "text.json", texts)
    write_json_atomic(args.out / "articles.json", articles)
    print(f"export: wrote {len(posts)} items ({source_counts}) to {args.out}")

    if args.embed:
        subprocess.run(
            ["node", str(ROOT / "pipeline/embed.mjs"), "--in", str(args.out), "--out", str(args.out / "media/vec")],
            check=True,
        )


if __name__ == "__main__":
    main()
