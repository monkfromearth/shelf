"""Transcribe local Instagram reel audio/video files on CPU with faster-whisper and capture 4-frame grids.

Optional helper for Instagram exports that include local `.mp4` / `.m4a` reel files (or cached audio
tracks). Decodes audio to mono 16 kHz float32 directly via PyAV (compatible with PyAV 19+), runs a
shared multi-worker int8 faster-whisper pool (`condition_on_previous_text=False`, VAD enabled) to
avoid repetition loops on music reels, saves a 2x2 4-frame JPEG contact sheet into
`data/cache/ig-frames/<id>.jpg` whenever an `.mp4` reel has `[no speech]` or under 40 chars of
speech (so multimodal LLM taggers can read on-screen text), caches results in
`data/cache/ig-transcripts.jsonl`, and merges `Transcript:` blocks into `data/instagram.jsonl`.

Requires optional packages:
  pip install faster-whisper av numpy Pillow

Usage:
  python3 pipeline/sources/instagram_transcribe.py --audio-dir data/cache/ig-audio --model base --workers 4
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


def extract_frame_grid(video_path: Path, out_path: Path, tile_max: int = 360) -> str | None:
    """Grab 4 evenly spaced video frames and stitch a 2x2 JPEG contact sheet for silent/music-only reels."""
    try:
        import av
        from PIL import Image
    except ImportError:
        return None
    imgs: list[Any] = []
    try:
        with av.open(str(video_path)) as container:
            vstreams = [s for s in container.streams if s.type == "video"]
            if not vstreams:
                return None
            vs = vstreams[0]
            dur_us = container.duration
            if not dur_us and vs.duration and vs.time_base:
                dur_us = int(vs.duration * vs.time_base * 1_000_000)
            if dur_us and dur_us > 500_000:
                for frac in (0.15, 0.40, 0.65, 0.85):
                    try:
                        container.seek(int(dur_us * frac), any_frame=False, backward=True)
                        for frame in container.decode(vs):
                            imgs.append(frame.to_image().convert("RGB"))
                            break
                    except Exception:
                        continue
            if len(imgs) < 2:
                imgs = []
                container.seek(0)
                sampled: list[Any] = []
                for idx, frame in enumerate(container.decode(vs)):
                    if idx % 15 == 0:
                        sampled.append(frame.to_image().convert("RGB"))
                        if len(sampled) >= 24:
                            break
                if sampled:
                    picks = [int(f * (len(sampled) - 1)) for f in (0.15, 0.40, 0.65, 0.85)]
                    imgs = [sampled[i] for i in picks]
    except Exception:
        return None
    if not imgs:
        return None
    while len(imgs) < 4:
        imgs.append(imgs[-1])
    imgs = imgs[:4]
    w0, h0 = imgs[0].size
    scale = min(1.0, tile_max / max(1, w0))
    tw, th = max(1, round(w0 * scale)), max(1, round(h0 * scale))
    grid = Image.new("RGB", (tw * 2, th * 2), (18, 18, 18))
    for i, im in enumerate(imgs):
        grid.paste(im.resize((tw, th), Image.Resampling.LANCZOS), ((i % 2) * tw, (i // 2) * th))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    grid.save(out_path, "JPEG", quality=82, optimize=True)
    return out_path.name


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
    ap.add_argument("--model", default="base", help="faster-whisper model (tiny, base, small, medium)")
    ap.add_argument("--workers", type=int, default=4, help="Parallel CPU workers (default: 4)")
    ap.add_argument("--threads", type=int, default=2, help="CPU threads per worker (default: 2)")
    ap.add_argument("--beam-size", type=int, default=1, help="Whisper beam size (default: 1)")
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
    frames_dir = args.data / "cache" / "ig-frames"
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
        workers = max(1, min(args.workers, len(todo)))
        cached_model = (whisper_dir / f"models--Systran--faster-whisper-{args.model}").exists()
        model = WhisperModel(
            args.model,
            device="cpu",
            compute_type="int8",
            cpu_threads=args.threads,
            num_workers=workers,
            download_root=str(whisper_dir),
            local_files_only=cached_model,
        )

        def run_one(item: tuple[dict[str, Any], Path]) -> dict[str, Any]:
            r, mf = item
            pid = str(r["id"])
            stem = pid[3:] if pid.startswith("ig:") else pid
            rec: dict[str, Any] = {"id": pid, "at": time.strftime("%Y-%m-%dT%H:%M:%S")}
            try:
                audio = decode_audio_16k(mf)
                if getattr(audio, "size", 0) < 1600:
                    rec["transcript"] = "[no speech]"
                else:
                    segs, info = model.transcribe(
                        audio,
                        vad_filter=True,
                        beam_size=args.beam_size,
                        condition_on_previous_text=False,
                    )
                    txt = " ".join(s.text.strip() for s in segs if s.text and s.text.strip()).strip()
                    rec["transcript"] = txt or "[no speech]"
                    rec["lang"] = getattr(info, "language", "") or ""
                if mf.suffix.lower() in (".mp4", ".webm", ".mov") and (
                    rec["transcript"] == "[no speech]" or len(rec["transcript"]) < 40
                ):
                    grid = extract_frame_grid(mf, frames_dir / f"{stem}.jpg")
                    if grid:
                        rec["frames"] = grid
            except Exception as e:
                rec["error"] = str(e)[:160]
            cache_path.parent.mkdir(parents=True, exist_ok=True)
            with _LOCK:
                with cache_path.open("a", encoding="utf-8") as f:
                    f.write(json.dumps(rec, ensure_ascii=False) + "\n")
            return rec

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
