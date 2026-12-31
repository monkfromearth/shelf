"""Convert pictures already in the data folder to the storage rule in imgstore.py.

Walks every `*-media/` and `*-avatars/` folder under SHELF_DATA_DIR and rewrites each
JPG/PNG (and each WebP wider than 1,600 px) as WebP quality 80, then deletes the original.
A file is left alone when it is animated or when the WebP would not be smaller.
JSONL `media_paths` keep working unchanged: export.py and the connectors look up the
same stem with any image suffix.

Usage:
  python3 pipeline/shrink_media.py [--data ./data] [--dry-run]
"""
from __future__ import annotations

import argparse
import os
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from config import DATA_DIR  # noqa: E402
import imgstore  # noqa: E402

CONVERT = (".jpg", ".jpeg", ".png", ".webp")


def shrink(path_str: str, dry_run: bool) -> int:
    """Bytes saved for one file (0 when it was left alone)."""
    src = Path(path_str)
    before = src.stat().st_size
    if src.suffix.lower() == ".webp":
        with imgstore.Image.open(src) as im:
            if im.width <= imgstore.MAX_W and im.height <= imgstore.MAX_H:
                return 0
    dst = src.with_suffix(".webp")
    tmp = src.with_name(src.stem + ".shrink.webp")
    if not imgstore.encode_file(src, tmp):
        return 0
    after = tmp.stat().st_size
    if after >= before or (dst.exists() and dst != src):
        tmp.unlink()
        return 0
    if dry_run:
        tmp.unlink()
        return before - after
    tmp.replace(dst)
    if dst != src:
        src.unlink()
    return before - after


def main() -> None:
    ap = argparse.ArgumentParser(description="Shrink pictures in the data folder to WebP q80, at most 1600 px wide.")
    ap.add_argument("--data", type=Path, default=DATA_DIR)
    ap.add_argument("--dry-run", action="store_true", help="Report the savings without changing files")
    args = ap.parse_args()
    if imgstore.Image is None:
        sys.exit("Pillow is required: pip install -r pipeline/requirements.txt")

    files = [
        str(p)
        for folder in sorted(args.data.iterdir()) if folder.is_dir() and folder.name.endswith(("-media", "-avatars"))
        for p in sorted(folder.rglob("*")) if p.is_file() and p.suffix.lower() in CONVERT
    ]
    before = sum(os.path.getsize(f) for f in files)
    with ProcessPoolExecutor() as ex:
        saved = list(ex.map(shrink, files, [args.dry_run] * len(files), chunksize=16))
    changed = sum(1 for s in saved if s)
    verb = "would shrink" if args.dry_run else "shrank"
    print(f"{verb} {changed} of {len(files)} pictures: {before / 1e6:.1f} MB -> {(before - sum(saved)) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
