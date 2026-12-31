"""One storage rule for every picture the pipeline keeps.

Pictures are saved as WebP quality 80, at most 1,600 px wide (height kept, so tall
infographics stay readable). Animated GIFs are kept as they are. Without Pillow
installed, files are saved unchanged.

  write(path, data)  save downloaded bytes under path's stem, returns the saved path
  find(path)         the saved file for path: exact name, or the same stem as .webp or another image type
  encode_file(src, dst)  write src to dst as a full-size WebP (used by export.py)
"""
from __future__ import annotations

from pathlib import Path

try:
    from PIL import Image, ImageOps
except ImportError:
    Image = None  # type: ignore[assignment]
    ImageOps = None  # type: ignore[assignment]

MAX_W = 1600
MAX_H = 16383  # WebP's own size limit
QUALITY = 80
EXTS = (".webp", ".jpg", ".jpeg", ".png", ".gif")


def _animated(im) -> bool:
    return bool(getattr(im, "is_animated", False)) and getattr(im, "n_frames", 1) > 1


def _prepare(im):
    im = ImageOps.exif_transpose(im)
    if im.mode in ("P", "LA", "PA", "RGBA"):
        im = im.convert("RGBA")
        if im.getchannel("A").getextrema()[0] == 255:  # fully opaque: drop the unused alpha
            im = im.convert("RGB")
    else:
        im = im.convert("RGB")
    w, h = im.size
    scale = min(1.0, MAX_W / w, MAX_H / h)
    if scale < 1.0:
        im = im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.Resampling.LANCZOS)
    return im


def _save(im, dst: Path) -> None:
    tmp = dst.with_name(dst.name + ".part")
    im.save(tmp, "WEBP", quality=QUALITY, method=4)
    tmp.replace(dst)


def encode_file(src: Path, dst: Path) -> bool:
    """Write src to dst as WebP. Returns False (writes nothing) for animated images,
    unreadable files, or when Pillow is missing."""
    if Image is None:
        return False
    try:
        with Image.open(src) as im:
            if _animated(im):
                return False
            _save(_prepare(im), dst)
        return True
    except Exception:
        return False


def write(path: Path, data: bytes) -> Path:
    """Save downloaded picture bytes as <stem>.webp next to path. Animated GIFs, files Pillow
    cannot read, and runs without Pillow keep the bytes and the suffix of path."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    if Image is not None:
        import io

        try:
            with Image.open(io.BytesIO(data)) as im:
                if _animated(im):
                    path = path.with_suffix(".gif")
                else:
                    dst = path.with_suffix(".webp")
                    _save(_prepare(im), dst)
                    return dst
        except Exception:
            pass
    tmp = path.with_name(path.name + ".part")
    tmp.write_bytes(data)
    tmp.replace(path)
    return path


def find(path: Path, min_bytes: int = 1) -> Path | None:
    """The saved file for path, trying the exact name first, then the same stem with each image suffix."""
    path = Path(path)
    for p in (path, *(path.with_suffix(e) for e in EXTS)):
        if p.exists() and p.stat().st_size >= min_bytes:
            return p
    return None
