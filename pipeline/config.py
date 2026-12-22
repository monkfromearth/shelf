"""Shared configuration and JSONL helpers for the Shelf data pipeline.

Reads optional environment variables from `.env` at the repo root (without overriding
already-set process environment variables). Uses Python standard library only.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent


def load_dotenv(path: Path | None = None) -> None:
    env_path = path or (ROOT / ".env")
    if not env_path.exists():
        return
    for raw in env_path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


load_dotenv()

DATA_DIR = Path(os.environ.get("SHELF_DATA_DIR", ROOT / "data")).expanduser().resolve()
OUT_DIR = Path(os.environ.get("SHELF_OUT_DIR", ROOT / "public")).expanduser().resolve()
CACHE_DIR = DATA_DIR / "cache"
TAXONOMY_PATH = Path(
    os.environ.get(
        "SHELF_TAXONOMY",
        DATA_DIR / "taxonomy.json" if (DATA_DIR / "taxonomy.json").exists() else ROOT / "schemas/taxonomy.example.json",
    )
).expanduser().resolve()


def load_jsonl(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    rows: list[dict[str, Any]] = []
    for line in path.read_text(encoding="utf-8").split("\n"):
        if line.strip():
            try:
                rows.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    return rows


def write_jsonl(path: Path, rows: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    with tmp.open("w", encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
    tmp.replace(path)


def append_jsonl(path: Path, rows: list[dict[str, Any]]) -> None:
    if not rows:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
