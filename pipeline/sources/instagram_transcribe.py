"""Transcribe local Instagram reel audio/video files on CPU with faster-whisper.

Optional helper for Instagram exports that include local `.mp4` / `.m4a` reel files (or cached audio
tracks). Decodes audio to mono 16 kHz float32 directly via PyAV (compatible with PyAV 19+), runs
parallel int8 faster-whisper workers with VAD enabled, caches results in
`data/cache/ig-transcripts.jsonl`, and merges `Transcript:` blocks into `data/instagram.jsonl` so
Shelf renders copyable Transcript cards automatically.

Requires optional packages:
  pip install faster-whisper av numpy

Usage:
  python3 pipeline/sources/instagram_transcribe.py --audio-dir data/cache/ig-audio --model small --workers 3
"""
from __future__ import annotations

import argparse
import json
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from config import DATA_DIR, load_jsonl, write_jsonl  # noqa: E402

_LOCK = threading.Lock()


def decode_audio_16k(path: Path) -> Any:
    """Decode an mp4/m4a/wav audio track to mono 16 kHz float32 via PyAV (av>=19 compatible)."""
    import av
    import numpy as np

    resampler = av.audio.resampler.AudioResampler(format="flt", layout="mono", rate=16000)
    chunks: list[Any] = []
    with av.open(str(path)) as container:
        audio_streams = [s for s in container.streams if s.type == "audio"]
        if not audio_streams:
            return np.zeros(0, dtype=np.float32)
        for frame in container.decode(audio_streams[0]):
            for rf in resampler.resample(frame):
                chunks.append(rf.to_ndarray().reshape(-1))
        for rf in resampler.resample(None):
            chunks.append(rf.to_ndarray().reshape(-1))
    return np.concatenate(chunks).astype(np.float32, copy=False) if chunks else np.zeros(0, dtype=np.float32)


def find_media_file(audio_dir: Path, raw_id: str) -> Path | None:
    stem = raw_id[3:] if raw_id.startswith("ig:") else raw_id
    for ext in (".m4a", ".mp4", ".mp3", ".wav", ".webm", ".opus"):
        p = audio_dir / f"{stem}{ext}"
        if p.exists():
            return p
    return None


def main() -> None:
    ap = argparse.ArgumentParser(description="Transcribe Instagram reels locally with faster-whisper.")
    ap.add_argument("--data", type=Path, default=DATA_DIR)
    ap.add_argument("--audio-dir", type=Path, default=None, help="Folder of <id>.m4a or <id>.mp4 files")
    ap.add_argument("--model", default="small", help="faster-whisper model (tiny, base, small, medium)")
    ap.add_argument("--workers", type=int, default=3, help="Parallel CPU workers (default: 3)")
    ap.add_argument("--threads", type=int, default=4, help="CPU threads per worker (default: 4)")
    ap.add_argument("--limit", type=int, default=0, help="Process at most N reels")
    args = ap.parse_args()

    try:
        from faster_whisper import WhisperModel
    except ImportError:
        sys.exit("instagram_transcribe: install optional deps first: pip install faster-whisper av numpy")

    ig_path = args.data / "instagram.jsonl"
    if not ig_path.exists():
        sys.exit(f"instagram_transcribe: missing {ig_path}")

    audio_dir = args.audio_dir or (args.data / "cache" / "ig-audio")
    cache_path = args.data / "cache" / "ig-transcripts.jsonl"
    whisper_dir = args.data / "cache" / "whisper"
    whisper_dir.mkdir(parents=True, exist_ok=True)

    rows = load_jsonl(ig_path)
    cache = {r["id"]: r for r in load_jsonl(cache_path) if r.get("id")}

    todo: list[tuple[dict[str, Any], Path]] = []
    for r in rows:
        pid = str(r.get("id") or "")
        if not pid or "Transcript:" in str(r.get("text") or ""):
            continue
        if pid in cache and cache[pid].get("transcript"):
            continue
        mf = find_media_file(audio_dir, pid)
        if mf is not None:
            todo.append((r, mf))

    if args.limit:
        todo = todo[: args.limit]
    print(f"instagram_transcribe: {len(todo)} reels to transcribe (model={args.model}, workers={args.workers})", flush=True)

    if todo:
        # Pre-warm model files on main thread before spinning up workers.
        _ = WhisperModel(args.model, device="cpu", compute_type="int8", cpu_threads=args.threads, download_root=str(whisper_dir))
        local = threading.local()

        def get_model() -> Any:
            if not hasattr(local, "m"):
                local.m = WhisperModel(args.model, device="cpu", compute_type="int8", cpu_threads=args.threads, download_root=str(whisper_dir))
            return local.m

        def run_one(item: tuple[dict[str, Any], Path]) -> dict[str, Any]:
            r, mf = item
            pid = str(r["id"])
            rec: dict[str, Any] = {"id": pid, "at": time.strftime("%Y-%m-%dT%H:%M:%S")}
            try:
                audio = decode_audio_16k(mf)
                if getattr(audio, "size", 0) < 1600:
                    rec["transcript"] = "[no speech]"
                else:
                    segs, info = get_model().transcribe(audio, vad_filter=True, beam_size=3)
                    txt = " ".join(s.text.strip() for s in segs if s.text and s.text.strip()).strip()
                    rec["transcript"] = txt or "[no speech]"
                    rec["lang"] = getattr(info, "language", "") or ""
            except Exception as e:
                rec["error"] = str(e)[:160]
            cache_path.parent.mkdir(parents=True, exist_ok=True)
            with _LOCK:
                with cache_path.open("a", encoding="utf-8") as f:
                    f.write(json.dumps(rec, ensure_ascii=False) + "\n")
            return rec

        workers = max(1, min(args.workers, len(todo)))
        with ThreadPoolExecutor(workers) as ex:
            futs = [ex.submit(run_one, it) for it in todo]
            for i, fut in enumerate(as_completed(futs), 1):
                rec = fut.result()
                if rec.get("transcript"):
                    cache[rec["id"]] = rec
                if i % 10 == 0 or i == len(todo):
                    print(f"  [{i}/{len(todo)}] {rec['id']} ({rec.get('lang', '')})", flush=True)

    merged = 0
    for r in rows:
        pid = str(r.get("id") or "")
        tr = str((cache.get(pid) or {}).get("transcript") or "").strip()
        if tr and tr != "[no speech]" and "Transcript:" not in str(r.get("text") or ""):
            base = str(r.get("text") or "").strip()
            r["text"] = f"{base}\n\nTranscript:\n{tr}".strip()
            merged += 1

    if merged:
        write_jsonl(ig_path, rows)
    print(f"instagram_transcribe: merged {merged} transcripts into {ig_path}")


if __name__ == "__main__":
    main()
