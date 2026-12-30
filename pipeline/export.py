"""Export normalized source JSONL files into the static bundle Shelf serves.

Reads from SHELF_DATA_DIR (default: ./data):
  x.jsonl             X bookmarks (optional)
  linkedin.jsonl      LinkedIn saved posts (optional)
  github.jsonl        GitHub starred repos (optional; produced by sources/github_stars.py)
  chrome.jsonl        Chrome bookmarks (optional; produced by sources/chrome_bookmarks.py)
  hn.jsonl            Hacker News favorites (optional; produced by sources/hacker_news.py)
  instagram.jsonl     Instagram saves/reels (optional)
  youtube.jsonl       YouTube playlists (optional; produced by sources/youtube_playlists.py)
  reddit.jsonl        Reddit saved posts & comments (optional; produced by sources/reddit_saved.py)
  newsletters.jsonl   Newsletter emails (optional)
  links.jsonl         Optional fetched external link metadata (produced by enrich_links.py)
  categories.jsonl    Optional LLM labels {"id","cat","sub","kind","gist","tags"}
  taxonomy.json       Optional custom topic taxonomy (falls back to schemas/taxonomy.example.json)

Writes to SHELF_OUT_DIR (default: ./public):
  data.json           Trimmed primary payload (long texts cut at 300 chars)
  text.json           Full texts for items marked `more: 1`
  articles.json       Long-form article bodies & GitHub README excerpts (markdown)
  media/t/*.webp      480px WebP thumbnails (when Pillow is installed and source images exist)
  media/f/*           Full-size copies, WebP q80 at most 1600 px wide (originals copied without Pillow)

Usage:
  python3 pipeline/export.py [--data ./data] [--out ./public] [--embed] [--no-umbrella-tags]
"""
from __future__ import annotations

import argparse
import json
import re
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
NL_PREVIEW = 280
SOURCE_FILES = [
    ("x", "x.jsonl"),
    ("li", "linkedin.jsonl"),
    ("gh", "github.jsonl"),
    ("cr", "chrome.jsonl"),
    ("hn", "hn.jsonl"),
    ("ig", "instagram.jsonl"),
    ("yt", "youtube.jsonl"),
    ("rd", "reddit.jsonl"),
    ("nl", "newsletters.jsonl"),
]
DEFAULT_KINDS = ["resource", "explainer", "insight", "news", "prompt", "quote", "visual", "meme"]

TAG_NORM = {
    "gpus": "gpu",
    "llms": "llm",
    "ai agent": "ai agents",
    "mcp server": "mcp",
    "mcp servers": "mcp",
    "kv-cache": "kv cache",
    "system-design": "system design",
    "claude-code": "claude code",
    "fine-tuning": "fine tuning",
    "post-training": "post training",
    "open-source": "open source",
}

UMBRELLA_RULES = [
    (
        "inference engineering",
        {"LLM inference and serving", "GPU architecture and CUDA"},
        re.compile(
            r"\b(vllm|sglang|tensorrt|kv cache|pagedattention|flashattention|speculative decoding|"
            r"llama\.cpp|gguf|mlx|triton kernel|cuda kernel|inference engine|inference engineering|"
            r"llm serving|llm inference|continuous batching|quantization|awq|gptq|fp8|int4|nvfp4)\b",
            re.I,
        ),
    ),
    ("gpu & cuda", {"GPU architecture and CUDA"}, re.compile(r"\b(cuda|triton|gpu kernel|ptx|blackwell|h100|b200|tensor core|rocm|webgpu)\b", re.I)),
    ("agent engineering", {"Agent architecture and harness", "Claude Code workflows", "MCP integrations", "Evals and memory systems"}, re.compile(r"\b(agent harness|coding agent|claude code|model context protocol|multi-agent|tool calling|agentic|agent evals)\b", re.I)),
    ("llm training", {"Training and fine tuning", "Reinforcement learning and RLHF", "Transformer architecture and attention"}, re.compile(r"\b(pretraining|fine tuning|fine-tuning|rlhf|grpo|dpo|ppo|lora|qlora|post training|post-training|scaling laws)\b", re.I)),
    ("rag & search", {"Vector search and RAG"}, re.compile(r"\b(rag|vector search|vector database|reranking|hybrid search|bm25|semantic search|knowledge graph)\b", re.I)),
    ("system design", {"System design and architecture", "System design interviews"}, re.compile(r"\b(system design|distributed systems|raft|kafka|load balancing|sharding|rate limiter)\b", re.I)),
    ("databases", {"Database internals and storage"}, re.compile(r"\b(postgres|postgresql|sqlite|duckdb|clickhouse|redis|b-tree|lsm|mvcc|query optimizer|database internals)\b", re.I)),
    ("evals", {"Evals and memory systems"}, re.compile(r"\b(llm eval|agent eval|evals|llm-as-a-judge|llm judge)\b", re.I)),
    ("security", {"Security and cryptography"}, re.compile(r"\b(cybersecurity|cryptography|csrf|xss|zero-day|vulnerability|pentest|prompt injection)\b", re.I)),
    ("interview prep", {"Coding interview prep", "System design interviews"}, re.compile(r"\b(leetcode|coding interview|system design interview|behavioral interview)\b", re.I)),
]


def enrich_tags(post: dict[str, Any], full_text: str | None = None) -> None:
    """Normalize trivial tag variants and add canonical umbrella tags for high-recall topic search."""
    out: list[str] = []
    for t in post.get("tags") or []:
        t = TAG_NORM.get(str(t).strip().lower(), str(t).strip().lower())
        if t and t not in out:
            out.append(t)
    sub = str(post.get("sub") or "")
    card = post.get("card") or {}
    hay = " ".join(filter(None, [
        post.get("title"), post.get("gist"), full_text or post.get("text"),
        card.get("t"), card.get("d"), " ".join(out),
    ]))
    for tag, subs, pat in UMBRELLA_RULES:
        if tag in out:
            continue
        if sub in subs or pat.search(hay):
            out.append(tag)
    if out:
        post["tags"] = out[:6]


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
        "yt-categories.jsonl",
        "rd-categories.jsonl",
        "nl-categories.jsonl",
    ):
        for row in load_jsonl(data_dir / name):
            if row.get("id"):
                cats[str(row["id"])] = row
    return cats


FULL_MAX_W = 1600  # served full-size pictures: WebP quality 80, at most this wide (height kept for tall infographics)
FULL_QUALITY = 80


def save_full(src_img: Path, full_dir: Path, stem: str) -> str:
    """Write the full-size copy the reader opens. With Pillow: WebP q80, at most FULL_MAX_W wide
    (about half the size of the JPG/PNG originals). Animated GIFs, and runs without Pillow, copy the file."""
    if Image is not None:
        try:
            with Image.open(src_img) as im:
                if not (getattr(im, "is_animated", False) and getattr(im, "n_frames", 1) > 1):
                    dst = full_dir / f"{stem}.webp"
                    if dst.exists() and dst.stat().st_mtime >= src_img.stat().st_mtime:
                        return dst.name
                    im = im.convert("RGBA") if im.mode in ("P", "LA", "PA", "RGBA") else im.convert("RGB")
                    if im.width > FULL_MAX_W:
                        im = im.resize((FULL_MAX_W, max(1, round(im.height * FULL_MAX_W / im.width))), Image.Resampling.LANCZOS)
                    tmp = dst.with_name(dst.name + ".part")
                    im.save(tmp, "WEBP", quality=FULL_QUALITY, method=4)
                    tmp.replace(dst)
                    return dst.name
        except Exception:
            pass
    dst = full_dir / f"{stem}{src_img.suffix.lower()}"
    if not dst.exists() or src_img.stat().st_mtime > dst.stat().st_mtime:
        shutil.copy2(src_img, dst)
    return dst.name


def ensure_thumb(src_img: Path, out_media: Path, stem: str) -> str | None:
    if not src_img.exists():
        return None
    full_dir = out_media / "f"
    thumb_dir = out_media / "t"
    full_dir.mkdir(parents=True, exist_ok=True)
    thumb_dir.mkdir(parents=True, exist_ok=True)
    fname = save_full(src_img, full_dir, stem)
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
    if src_key == "nl":
        if text:
            nl_dir = out_media / "nl"
            nl_dir.mkdir(parents=True, exist_ok=True)
            nl_file = re.sub(r"[^A-Za-z0-9]", "", pid[3:])
            if nl_file:
                (nl_dir / f"{nl_file}.txt").write_text(text, encoding="utf-8")
            preview = re.sub(r"\s+", " ", text).strip()
            if len(preview) > NL_PREVIEW:
                preview = preview[:NL_PREVIEW].rstrip() + "..."
            text = preview
    elif len(text) > TEXT_CUT:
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

    for field in ("headline", "title", "lang", "pushed", "home", "folder", "hn", "gm", "vids", "pltype", "rd"):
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
        card: dict[str, str] = {"t": str(raw["card"]["t"])}
        for ck in ("s", "u", "d"):
            if raw["card"].get(ck):
                card[ck] = str(raw["card"][ck])
        post["card"] = card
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
    ap.add_argument("--no-umbrella-tags", action="store_true", help="Disable canonical domain umbrella tag enrichment")
    args = ap.parse_args()

    taxo_cfg = json.loads(args.taxonomy.read_text(encoding="utf-8"))
    valid_slugs = {t["slug"] for t in taxo_cfg}
    cat_map = load_categories(args.data)
    links_map = {str(r["id"]): r.get("links") or [] for r in load_jsonl(args.data / "links.jsonl") if r.get("id")}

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
            if "art" not in post and "card" not in post:
                links = links_map.get(post["id"]) or links_map.get(str(raw["id"])) or []
                for lk in links:
                    if isinstance(lk, dict) and lk.get("title"):
                        card: dict[str, str] = {"t": str(lk["title"])[:160]}
                        if lk.get("site"):
                            card["s"] = str(lk["site"])[:80]
                        if lk.get("url"):
                            card["u"] = str(lk["url"])
                        desc = str(lk.get("desc") or lk.get("excerpt") or "").strip()
                        if desc:
                            card["d"] = desc[:240]
                        post["card"] = card
                        break
            if not args.no_umbrella_tags:
                enrich_tags(post, texts.get(post["id"]))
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
