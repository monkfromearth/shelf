"""Resumable, provider-agnostic LLM categorizer for Shelf items.

Assigns each item in `SHELF_DATA_DIR/*.jsonl` a structured label:
  {"id": "...", "cat": "<slug>", "sub": "<subtopic>", "kind": "<kind>", "gist": "<=14 words>", "tags": [...]}

Supported providers (configured via environment variables or `.env`; stdlib only):
  - Gemini:            GEMINI_API_KEY (+ optional GEMINI_MODEL, default: gemini-2.5-flash)
  - OpenAI-compatible: OPENAI_API_KEY (+ optional OPENAI_BASE_URL, OPENAI_MODEL, default: gpt-4o-mini)

Output is appended to `SHELF_DATA_DIR/categories.jsonl` so reruns only label new items.

Usage:
  python3 pipeline/categorise.py [--data ./data] [--batch 25] [--limit 100] [--dry-run]
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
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


def build_system_prompt(taxonomy: list[dict[str, Any]]) -> str:
    topic_lines = []
    for t in taxonomy:
        subs = ", ".join(s["label"] for s in t.get("subs", []))
        desc = t.get("description", "")
        topic_lines.append(f"- {t['slug']} ({t['label']}): {desc}" + (f" | subtopics: {subs}" if subs else ""))
    return (
        "You categorize saved bookmarks (posts, GitHub repos, web pages, HN links, reels) into a fixed taxonomy.\n"
        "For every input item return JSON array elements with keys: id, cat, sub, kind, gist, tags.\n\n"
        "Topics:\n"
        + "\n".join(topic_lines)
        + "\n\nKinds: "
        + ", ".join(KINDS)
        + "\n\nRules:\n"
        "- cat must be one of the topic slugs above.\n"
        "- sub should be one of that topic's listed subtopics (or empty string if none fit).\n"
        "- gist: one concrete plain-English sentence (<= 14 words) stating what the item provides. Never start with 'This post' or 'An article'.\n"
        "- tags: 1 to 4 specific lowercase noun phrases (tools, papers, people, concepts).\n"
        "- Return ONLY valid JSON matching {\"items\": [...]}.\n"
    )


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
        except urllib.error.URLError as err:
            if attempt == attempts:
                raise
            wait = 2**attempt
            print(f"  network error ({err.reason}), retrying in {wait}s...", flush=True)
            time.sleep(wait)
    return []
def summarize_for_prompt(pid: str, src_key: str, raw: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": pid,
        "source": src_key,
        "author": raw.get("author") or raw.get("handle") or "",
        "title": raw.get("title") or "",
        "folder": raw.get("folder") or "",
        "text": str(raw.get("text") or "")[:600],
    }


def main() -> None:
    ap = argparse.ArgumentParser(description="Categorize unlabelled Shelf items using an LLM.")
    ap.add_argument("--data", type=Path, default=DATA_DIR)
    ap.add_argument("--taxonomy", type=Path, default=TAXONOMY_PATH)
    ap.add_argument("--batch", type=int, default=25)
    ap.add_argument("--limit", type=int, default=0, help="Max items to label in this run (0 = all)")
    ap.add_argument("--dry-run", action="store_true", help="Print unlabelled count without calling an API")
    args = ap.parse_args()

    taxonomy = json.loads(args.taxonomy.read_text(encoding="utf-8"))
    valid_slugs = {t["slug"] for t in taxonomy}
    valid_subs = {t["slug"]: {s["label"] for s in t.get("subs", [])} for t in taxonomy}

    out_path = args.data / "categories.jsonl"
    done = {str(r["id"]) for r in load_jsonl(out_path) if r.get("id")}

    todo: list[dict[str, Any]] = []
    for src_key, filename in SOURCE_FILES:
        for raw in load_jsonl(args.data / filename):
            raw_id = str(raw.get("id") or "")
            if not raw_id:
                continue
            pid = raw_id if (src_key == "x" or raw_id.startswith(f"{src_key}:")) else f"{src_key}:{raw_id}"
            if pid not in done and raw_id not in done:
                todo.append(summarize_for_prompt(pid, src_key, raw))

    if args.limit > 0:
        todo = todo[: args.limit]

    print(f"categorise: {len(todo)} unlabelled items ({len(done)} already labelled)")
    if not todo or args.dry_run:
        return

    if os.environ.get("GEMINI_API_KEY"):
        caller = call_gemini
    elif os.environ.get("OPENAI_API_KEY"):
        caller = call_openai
    else:
        sys.exit("Set GEMINI_API_KEY or OPENAI_API_KEY in your environment or .env file.")

    system = build_system_prompt(taxonomy)
    labelled = 0
    failed = 0
    for i in range(0, len(todo), args.batch):
        batch = todo[i : i + args.batch]
        want = {b["id"] for b in batch}
        prompt = "Items (JSON):\n" + json.dumps(batch, ensure_ascii=False)
        try:
            results = with_retries(caller, system, prompt)
        except Exception as err:  # noqa: BLE001
            failed += len(batch)
            print(f"  batch {i // args.batch + 1} failed ({err}); continuing", file=sys.stderr)
            continue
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
            tags = [str(t).strip().lower() for t in (r.get("tags") or []) if str(t).strip()][:4]
            good.append({"id": rid, "cat": cat, "sub": sub, "kind": kind, "gist": str(r.get("gist") or "").strip(), "tags": tags})
        append_jsonl(out_path, good)
        labelled += len(good)
        print(f"  batch {i // args.batch + 1}: +{len(good)}/{len(batch)} (total {labelled})")
    if failed:
        print(f"categorise: finished with {failed} unlabelled item(s) due to API errors; rerun to retry.", file=sys.stderr)


if __name__ == "__main__":
    main()
