"""Resumable, provider-agnostic LLM categorizer for Shelf items.

Assigns each item in `SHELF_DATA_DIR/*.jsonl` a structured single-pass label:
  {"id": "...", "cat": "<slug>", "sub": "<subtopic>", "kind": "<kind>", "gist": "<=14 words>", "tags": [...]}

Supported providers (stdlib only; auto-selected in this order or via --provider):
  - Claude Code CLI:   `claude -p` (file-batched: writes instructions/schema/input files in an isolated
                       batch dir with empty MCP config and Read/Write tools; default model: opus,
                       effort: medium; override via SHELF_CLAUDE_MODEL / SHELF_CLAUDE_EFFORT or flags)
  - Gemini API:        GEMINI_API_KEY (+ optional GEMINI_MODEL, default: gemini-2.5-flash)
  - OpenAI-compatible: OPENAI_API_KEY (+ optional OPENAI_BASE_URL, OPENAI_MODEL, default: gpt-4o-mini)

Automatically includes enriched linked-page metadata from `data/links.jsonl` (produced by
`pipeline/enrich_links.py`) when present, so link-only posts are labelled from the actual linked page.

Output is appended to `SHELF_DATA_DIR/categories.jsonl` so reruns only label new items.

Usage:
  python3 pipeline/categorise.py [--provider auto|claude|gemini|openai] [--model opus] [--effort medium]
                                 [--batch 40] [--workers 4] [--limit 0] [--dry-run]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from config import DATA_DIR, TAXONOMY_PATH, append_jsonl, load_jsonl  # noqa: E402

KINDS = ["resource", "explainer", "insight", "news", "prompt", "quote", "visual", "meme"]
SOURCE_FILES = [
    ("x", "x.jsonl"),
    ("li", "linkedin.jsonl"),
    ("gh", "github.jsonl"),
    ("cr", "chrome.jsonl"),
    ("hn", "hn.jsonl"),
    ("ig", "instagram.jsonl"),
]
DASHES = re.compile(r"[—–]")
_write_lock = threading.Lock()


def build_system_prompt(taxonomy: list[dict[str, Any]]) -> str:
    topic_lines = []
    for t in taxonomy:
        subs = json.dumps([s["label"] for s in t.get("subs", [])], ensure_ascii=False)
        desc = t.get("description", "")
        topic_lines.append(f"- {t['slug']} ({t['label']}): {desc}" + (f" | allowed subs: {subs}" if subs != "[]" else ""))
    return (
        "You categorize saved bookmarks (posts, GitHub repos, web pages, HN links, reels) into a fixed taxonomy.\n"
        "For every input item return JSON array elements with keys: id, cat, sub, kind, gist, tags.\n\n"
        "Topics:\n"
        + "\n".join(topic_lines)
        + "\n\nKinds: "
        + ", ".join(KINDS)
        + "\n\nRules:\n"
        "- cat must be one of the topic slugs above.\n"
        "- sub must be an exact label from that topic's allowed subs list (or empty string if none are listed).\n"
        "- When `linked` page metadata or `card` is present, prioritize what the linked page/paper/repo provides.\n"
        "- gist: one concrete plain-English line (<= 14 words) stating what the item provides. Never start with "
        "'This post', 'A post', or 'An article'. Never use em-dashes or en-dashes.\n"
        "- tags: 2 to 5 specific lowercase noun phrases (tools, papers, people, concepts) plus, when relevant, "
        "a broad domain tag (e.g. 'inference engineering', 'agent engineering', 'system design', 'databases', 'rag & search').\n"
        "- Return ONLY valid JSON matching the schema.\n"
    )


def build_schema(taxonomy: list[dict[str, Any]]) -> dict[str, Any]:
    slugs = [t["slug"] for t in taxonomy]
    all_subs = sorted({s["label"] for t in taxonomy for s in t.get("subs", [])})
    sub_prop: dict[str, Any] = {"type": "string"}
    if all_subs:
        sub_prop["enum"] = [""] + all_subs
    return {
        "type": "array",
        "items": {
            "type": "object",
            "properties": {
                "id": {"type": "string"},
                "cat": {"type": "string", "enum": slugs},
                "sub": sub_prop,
                "kind": {"type": "string", "enum": KINDS},
                "gist": {"type": "string"},
                "tags": {"type": "array", "items": {"type": "string"}},
            },
            "required": ["id", "cat", "sub", "kind", "gist", "tags"],
        },
    }


def _parse_json_lenient(text: str) -> Any:
    text = text.strip()
    if text.startswith("```"):
        m = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", text)
        if m:
            text = m.group(1).strip()
    return json.loads(text)


def call_claude_file_batch(
    system: str,
    batch: list[dict[str, Any]],
    schema: dict[str, Any],
    batch_root: Path,
    tag: str,
    model: str,
    effort: str,
) -> list[dict[str, Any]]:
    """Run one batch via file-batched `claude -p` in an isolated scratch directory."""
    run_dir = batch_root / f"{tag}-{os.getpid()}-{int(time.time() * 1000) % 100000}"
    run_dir.mkdir(parents=True, exist_ok=True)
    try:
        (run_dir / "instructions.txt").write_text(system, encoding="utf-8")
        (run_dir / "schema.json").write_text(json.dumps(schema, ensure_ascii=False, indent=2), encoding="utf-8")
        (run_dir / "input.json").write_text(json.dumps(batch, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        mcp_file = run_dir / "empty-mcp.json"
        mcp_file.write_text('{"mcpServers":{}}', encoding="utf-8")
        out_file = run_dir / "output.json"

        prompt = (
            "Read instructions.txt, schema.json, and input.json in the current directory. "
            "Write ONLY a raw JSON array matching schema.json to output.json (one entry per input id, "
            "exact enum values, no em-dashes). After writing output.json, reply with 'OK'."
        )
        cmd = [
            "claude", "-p",
            "--model", model,
            "--effort", effort,
            "--no-session-persistence",
            "--disable-slash-commands",
            "--strict-mcp-config", "--mcp-config", str(mcp_file),
            "--tools", "Read,Write",
            "--allowedTools", "Read,Write",
            "--output-format", "json",
            "--", prompt,
        ]
        proc = subprocess.run(cmd, cwd=str(run_dir), capture_output=True, text=True, timeout=360)
        if proc.returncode != 0:
            raise RuntimeError(f"claude rc={proc.returncode}: {(proc.stderr or proc.stdout)[:240]}")
        if out_file.exists():
            parsed = _parse_json_lenient(out_file.read_text(encoding="utf-8"))
        else:
            meta = json.loads(proc.stdout)
            parsed = _parse_json_lenient(str(meta.get("result") or ""))
        return parsed["items"] if isinstance(parsed, dict) and "items" in parsed else parsed
    finally:
        shutil.rmtree(run_dir, ignore_errors=True)


def call_gemini(system: str, user_text: str) -> list[dict[str, Any]]:
    api_key = os.environ["GEMINI_API_KEY"]
    model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    payload = {
        "systemInstruction": {"parts": [{"text": system}]},
        "contents": [{"role": "user", "parts": [{"text": user_text}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.1},
    }
    req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        body = json.loads(resp.read().decode("utf-8"))
    raw = body["candidates"][0]["content"]["parts"][0]["text"]
    parsed = json.loads(raw)
    return parsed["items"] if isinstance(parsed, dict) and "items" in parsed else parsed


def call_openai(system: str, user_text: str) -> list[dict[str, Any]]:
    api_key = os.environ["OPENAI_API_KEY"]
    base_url = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    model = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")
    payload = {
        "model": model,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user_text},
        ],
    }
    req = urllib.request.Request(
        f"{base_url}/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        body = json.loads(resp.read().decode("utf-8"))
    raw = body["choices"][0]["message"]["content"]
    parsed = json.loads(raw)
    return parsed["items"] if isinstance(parsed, dict) and "items" in parsed else parsed


def with_retries(fn, *args, attempts: int = 3):
    for attempt in range(1, attempts + 1):
        try:
            return fn(*args)
        except urllib.error.HTTPError as err:
            if err.code not in (429, 500, 502, 503, 504) or attempt == attempts:
                raise
            wait = 2**attempt
            print(f"  HTTP {err.code}, retrying in {wait}s (attempt {attempt}/{attempts})...", flush=True)
            time.sleep(wait)
        except Exception as err:  # noqa: BLE001
            if attempt == attempts:
                raise
            wait = 2**attempt
            print(f"  transient error ({type(err).__name__}: {str(err)[:100]}), retrying in {wait}s...", flush=True)
            time.sleep(wait)
    return []


def clean_gist(g: str) -> str:
    g = DASHES.sub(",", str(g or "")).replace(" ,", ",").strip()
    g = re.sub(r"\s[-‐‑]\s", ", ", g)
    g = re.sub(r"\s+", " ", g).strip().rstrip(".")
    w = g.split()
    return " ".join(w[:14]).rstrip(",;:") if len(w) > 14 else g


def summarize_for_prompt(pid: str, src_key: str, raw: dict[str, Any], links: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    item: dict[str, Any] = {
        "id": pid,
        "source": src_key,
        "author": raw.get("author") or raw.get("handle") or "",
        "title": raw.get("title") or "",
        "folder": raw.get("folder") or "",
        "text": str(raw.get("text") or "")[:900],
    }
    if isinstance(raw.get("card"), dict) and raw["card"].get("t"):
        item["card"] = raw["card"]
    if links:
        item["linked"] = [
            {k: v for k, v in {
                "domain": lk.get("domain"),
                "title": lk.get("title"),
                "description": (lk.get("description") or "")[:260],
                "excerpt": (lk.get("text") or "")[:350],
            }.items() if v}
            for lk in links[:2]
        ]
    return item


def pick_provider(requested: str) -> str:
    if requested != "auto":
        return requested
    if shutil.which("claude"):
        return "claude"
    if os.environ.get("GEMINI_API_KEY"):
        return "gemini"
    if os.environ.get("OPENAI_API_KEY"):
        return "openai"
    sys.exit("No provider found: install Claude Code CLI (`claude`), or set GEMINI_API_KEY / OPENAI_API_KEY.")


def main() -> None:
    ap = argparse.ArgumentParser(description="Categorize unlabelled Shelf items using Claude Code CLI or an LLM API.")
    ap.add_argument("--data", type=Path, default=DATA_DIR)
    ap.add_argument("--taxonomy", type=Path, default=TAXONOMY_PATH)
    ap.add_argument("--provider", choices=("auto", "claude", "gemini", "openai"), default="auto")
    ap.add_argument("--model", default=os.environ.get("SHELF_CLAUDE_MODEL", "opus"), help="Claude Code model alias (default: opus)")
    ap.add_argument("--effort", default=os.environ.get("SHELF_CLAUDE_EFFORT", "medium"), help="Claude Code effort (default: medium)")
    ap.add_argument("--batch", type=int, default=40)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--limit", type=int, default=0, help="Max items to label in this run (0 = all)")
    ap.add_argument("--dry-run", action="store_true", help="Print unlabelled count without calling an LLM")
    args = ap.parse_args()

    taxonomy = json.loads(args.taxonomy.read_text(encoding="utf-8"))
    valid_slugs = {t["slug"] for t in taxonomy}
    valid_subs = {t["slug"]: {s["label"] for s in t.get("subs", [])} for t in taxonomy}

    out_path = args.data / "categories.jsonl"
    done = {str(r["id"]) for r in load_jsonl(out_path) if r.get("id")}
    links_by_id = {str(r["id"]): r.get("links") or [] for r in load_jsonl(args.data / "links.jsonl") if r.get("id")}

    todo: list[dict[str, Any]] = []
    for src_key, filename in SOURCE_FILES:
        for raw in load_jsonl(args.data / filename):
            raw_id = str(raw.get("id") or "")
            if not raw_id:
                continue
            pid = raw_id if (src_key == "x" or raw_id.startswith(f"{src_key}:")) else f"{src_key}:{raw_id}"
            if pid not in done and raw_id not in done:
                lk = links_by_id.get(pid) or links_by_id.get(raw_id)
                todo.append(summarize_for_prompt(pid, src_key, raw, lk))

    if args.limit > 0:
        todo = todo[: args.limit]

    print(f"categorise: {len(todo)} unlabelled items ({len(done)} already labelled)")
    if not todo or args.dry_run:
        return

    provider = pick_provider(args.provider)
    system = build_system_prompt(taxonomy)
    schema = build_schema(taxonomy)
    batch_root = args.data / "cache" / "claude-batches"
    batches = [todo[i : i + args.batch] for i in range(0, len(todo), args.batch)]
    print(f"categorise: provider={provider}" + (f" ({args.model}, effort={args.effort})" if provider == "claude" else "") + f", {len(batches)} batches, workers={args.workers}", flush=True)

    def run_one(bno: int, batch: list[dict[str, Any]]) -> tuple[int, int]:
        want = {b["id"] for b in batch}
        if provider == "claude":
            results = with_retries(call_claude_file_batch, system, batch, schema, batch_root, f"b{bno:03d}", args.model, args.effort)
        elif provider == "gemini":
            prompt = "Items (JSON):\n" + json.dumps(batch, ensure_ascii=False)
            results = with_retries(call_gemini, system, prompt)
        else:
            prompt = "Items (JSON):\n" + json.dumps(batch, ensure_ascii=False)
            results = with_retries(call_openai, system, prompt)

        good = []
        for r in results:
            rid = str(r.get("id") or "")
            cat = str(r.get("cat") or "other")
            if rid not in want or cat not in valid_slugs:
                continue
            want.discard(rid)
            sub = str(r.get("sub") or "")
            if sub and sub not in valid_subs.get(cat, set()):
                sub = ""
            kind = str(r.get("kind") or "resource")
            if kind not in KINDS:
                kind = "resource"
            tags = [DASHES.sub(" ", str(t)).strip().lower().lstrip("#") for t in (r.get("tags") or []) if str(t).strip()]
            tags = list(dict.fromkeys(tags))[:6]
            good.append({"id": rid, "cat": cat, "sub": sub, "kind": kind, "gist": clean_gist(r.get("gist") or ""), "tags": tags})
        with _write_lock:
            append_jsonl(out_path, good)
        return len(good), len(batch)

    labelled = 0
    failed = 0
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as ex:
        futs = {ex.submit(run_one, idx + 1, b): (idx + 1, len(b)) for idx, b in enumerate(batches)}
        for fut in as_completed(futs):
            bno, size = futs[fut]
            try:
                got, _ = fut.result()
                labelled += got
                print(f"  batch {bno}/{len(batches)}: +{got}/{size} (total {labelled})", flush=True)
            except Exception as err:  # noqa: BLE001
                failed += size
                print(f"  batch {bno} failed ({err}); continuing", file=sys.stderr)

    if failed:
        print(f"categorise: finished with {failed} unlabelled item(s); rerun to retry.", file=sys.stderr)


if __name__ == "__main__":
    main()
