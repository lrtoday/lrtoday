#!/usr/bin/env python3
"""
ROI Calibration Helper for YouTube Live Stream OCR.

Grabs a 720p frame from a YouTube video/live stream or local image/video,
saves `calibration_frame.jpg` with a 100px coordinate grid overlay, and
saves `calibration_preview.jpg` with the bounding boxes from `roi_config.json`.
"""

import argparse
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np
import yt_dlp


ROI_COLORS: Dict[str, Tuple[int, int, int]] = {
    "BADGE_2D": (255, 255, 0),        # Cyan-yellow
    "BADGE_3D": (255, 220, 0),        # Sky-yellow
    "BADGE_4D": (0, 220, 255),        # Gold
    "BADGE_6": (0, 255, 255),         # Yellow
    "ACTIVE_GAME": (255, 255, 0),     # Cyan-yellow badge
    "3D": (0, 255, 128),              # Bright green
    "2D": (255, 200, 0),              # Cyan-blue
    "4D": (0, 165, 255),              # Orange
    "6D": (255, 100, 255),            # Magenta
    "JACKPOT_GAME": (0, 255, 255),    # Yellow
    "JACKPOT_NUMBERS": (60, 60, 255), # Red
    "JACKPOT_PRIZE": (255, 255, 255)  # White
}


def parse_timestamp(ts: Optional[str]) -> Optional[float]:
    """Convert '90' or '01:30' or '00:01:30' to seconds."""
    if not ts:
        return None
    ts = ts.strip()
    if ":" not in ts:
        return float(ts)
    parts = [float(p) for p in ts.split(":")]
    if len(parts) == 2:
        return parts[0] * 60 + parts[1]
    if len(parts) == 3:
        return parts[0] * 3600 + parts[1] * 60 + parts[2]
    raise ValueError(f"Invalid timestamp format: {ts}")


def _score_format(fmt: Dict) -> Optional[Tuple]:
    """Score a yt-dlp format by OpenCV compatibility (H.264/m3u8 <=720p first, AV1 last)."""
    url = fmt.get("url")
    vcodec = fmt.get("vcodec") or ""
    ext = fmt.get("ext") or ""
    proto = fmt.get("protocol") or ""
    if not url or vcodec in ("", "none") or ext == "mhtml":
        return None

    height = fmt.get("height") or 0
    acodec = fmt.get("acodec") or "none"
    vcodec_lower = vcodec.lower()

    is_avc1 = 1 if ("avc1" in vcodec_lower or "h264" in vcodec_lower) else 0
    not_av1 = 0 if "av01" in vcodec_lower else 1
    is_m3u8 = 1 if "m3u8" in proto else 0
    is_progressive = 1 if (ext == "mp4" and acodec != "none") else 0
    under_720 = 1 if 0 < height <= 720 else 0
    usable_proto = 1 if proto in ("https", "http", "m3u8", "m3u8_native") else 0
    is_mp4 = 1 if ext == "mp4" else 0
    res_score = height if height <= 720 else -height
    return (not_av1, is_avc1, under_720, is_m3u8, is_progressive, usable_proto, is_mp4, res_score)


def _pick_video_stream_candidates(info: Dict) -> List[Tuple[str, Dict[str, str]]]:
    """Return ranked (stream_url, http_headers) candidates from yt-dlp info."""
    default_headers = info.get("http_headers") or {}
    scored: List[Tuple[Tuple, str, Dict[str, str]]] = []
    seen: set[str] = set()

    for fmt in info.get("formats") or []:
        score = _score_format(fmt)
        url = fmt.get("url")
        if score is None or not url or url in seen:
            continue
        seen.add(url)
        headers = fmt.get("http_headers") or default_headers
        scored.append((score, url, headers))

    scored.sort(key=lambda item: item[0], reverse=True)
    candidates: List[Tuple[str, Dict[str, str]]] = [(u, h) for _, u, h in scored]

    for req in info.get("requested_formats") or []:
        url = req.get("url")
        vcodec = (req.get("vcodec") or "").lower()
        if url and url not in seen and vcodec not in ("", "none") and "av01" not in vcodec:
            seen.add(url)
            candidates.append((url, req.get("http_headers") or default_headers))

    direct = info.get("url")
    if direct and direct not in seen and info.get("vcodec") not in (None, "none") and info.get("ext") != "mhtml":
        seen.add(direct)
        candidates.append((direct, default_headers))

    return candidates


def _detect_js_runtimes() -> Dict[str, Dict[str, str]]:
    """Detect installed JS runtimes (Deno or Node.js) for yt-dlp YouTube challenge solving."""
    runtimes: Dict[str, Dict[str, str]] = {}
    deno_path = shutil.which("deno")
    if deno_path:
        runtimes["deno"] = {"path": deno_path}
    node_path = shutil.which("node")
    if node_path:
        runtimes["node"] = {"path": node_path}
    return runtimes


def resolve_youtube_candidates(url: str) -> Tuple[List[Tuple[str, Dict[str, str]]], bool]:
    """Resolve ranked <=720p stream URLs using yt-dlp without downloading."""
    common_opts: Dict = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
    }
    js_runtimes = _detect_js_runtimes()
    if js_runtimes:
        common_opts["js_runtimes"] = js_runtimes

    attempts = [
        {
            **common_opts,
            "format": (
                "bv*[vcodec^=avc1][height<=720][protocol*=m3u8]/"
                "b[vcodec^=avc1][height<=720]/"
                "bv*[vcodec^=avc1][height<=720]/"
                "18/bv*[height<=720]/b[height<=720]/bv*/b"
            ),
        },
        {
            **common_opts,
            "ignore_no_formats_error": True,
        },
        {
            **common_opts,
            "ignore_no_formats_error": True,
            "extractor_args": {"youtube": {"player_client": ["android_vr", "tv", "web"]}},
        },
    ]

    last_err: Optional[Exception] = None
    for ydl_opts in attempts:
        try:
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(url, download=False)
                if not info:
                    continue
                candidates = _pick_video_stream_candidates(info)
                if candidates:
                    is_live = bool(info.get("is_live", False))
                    return candidates, is_live
        except Exception as exc:
            last_err = exc

    raise RuntimeError(
        f"Could not extract playable stream URL from yt-dlp ({last_err}). "
        "Make sure Node.js or Deno + yt-dlp[default] are installed, or pass a local video/screenshot to --source."
    )


def _read_frame_from_capture(
    video_source: str,
    timestamp_sec: Optional[float],
    is_live: bool,
    headers: Optional[Dict[str, str]] = None,
) -> Optional[np.ndarray]:
    """Try opening video_source via OpenCV FFmpeg and extracting one frame."""
    is_http = video_source.startswith(("http://", "https://"))
    if is_http and headers:
        ua = headers.get("User-Agent")
        if ua:
            os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = f"user_agent;{ua}"

    cap = cv2.VideoCapture(video_source, cv2.CAP_FFMPEG) if is_http else cv2.VideoCapture(video_source)
    if not cap.isOpened():
        cap.release()
        return None

    try:
        if timestamp_sec is not None and not is_live:
            cap.set(cv2.CAP_PROP_POS_MSEC, timestamp_sec * 1000.0)

        for _ in range(10):
            ok, candidate = cap.read()
            if ok and candidate is not None:
                return candidate
        return None
    finally:
        cap.release()


def _download_vod_temp_and_capture(url: str, timestamp_sec: Optional[float]) -> Optional[np.ndarray]:
    """Fallback for VOD URLs when OpenCV cannot open remote googlevideo streams directly."""
    print("[INFO] Direct stream open failed in OpenCV; downloading compact MP4 temporarily via yt-dlp...")
    with tempfile.TemporaryDirectory(prefix="pcso_cal_") as tmpdir:
        out_tpl = str(Path(tmpdir) / "calib.%(ext)s")
        ydl_opts: Dict = {
            "format": "18/b[ext=mp4][vcodec^=avc1][height<=720]/b[ext=mp4][height<=480]/b[height<=480]",
            "outtmpl": out_tpl,
            "quiet": True,
            "no_warnings": True,
            "noplaylist": True,
        }
        js_runtimes = _detect_js_runtimes()
        if js_runtimes:
            ydl_opts["js_runtimes"] = js_runtimes

        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=True)
            if not info:
                return None
            downloaded = Path(ydl.prepare_filename(info))
            if not downloaded.exists():
                files = list(Path(tmpdir).glob("calib.*"))
                if not files:
                    return None
                downloaded = files[0]

        return _read_frame_from_capture(str(downloaded), timestamp_sec, is_live=False)


def capture_reference_frame(source: str, timestamp_sec: Optional[float]) -> np.ndarray:
    """Capture a single 1280x720 BGR frame from a YouTube URL or local file."""
    if os.path.isfile(source):
        ext = Path(source).suffix.lower()
        if ext in {".jpg", ".jpeg", ".png", ".bmp", ".webp"}:
            frame = cv2.imread(source)
            if frame is None:
                raise RuntimeError(f"Failed to read image file: {source}")
            return normalize_frame_size(frame)
        frame = _read_frame_from_capture(source, timestamp_sec, is_live=False)
        if frame is None:
            raise RuntimeError(f"OpenCV failed to read a valid frame from local file: {source}")
        return normalize_frame_size(frame)

    print(f"[INFO] Resolving <=720p stream URL for: {source}")
    candidates, is_live = resolve_youtube_candidates(source)
    print(f"[INFO] Found {len(candidates)} candidate stream(s) (is_live={is_live}). Capturing frame...")

    for stream_url, headers in candidates[:6]:
        frame = _read_frame_from_capture(stream_url, timestamp_sec, is_live=is_live, headers=headers)
        if frame is not None:
            return normalize_frame_size(frame)

    if not is_live:
        frame = _download_vod_temp_and_capture(source, timestamp_sec)
        if frame is not None:
            return normalize_frame_size(frame)

    raise RuntimeError(
        "OpenCV could not decode any remote stream from YouTube. "
        "Workaround: pause the YouTube video at the draw graphic, save a screenshot (e.g. screenshot.png), "
        "and run: python calibrate_roi.py --source screenshot.png --save-crops"
    )


def normalize_frame_size(frame: np.ndarray, width: int = 1280, height: int = 720) -> np.ndarray:
    """Ensure the frame matches the 1280x720 coordinate space used by roi_config.json."""
    h, w = frame.shape[:2]
    if (w, h) != (width, height):
        print(f"[INFO] Resizing frame from {w}x{h} to {width}x{height} to match ROI coordinates.")
        return cv2.resize(frame, (width, height), interpolation=cv2.INTER_AREA)
    return frame


def draw_coordinate_grid(frame: np.ndarray, step: int = 100) -> np.ndarray:
    """Overlay a 100px coordinate grid with labels onto a copy of the frame."""
    canvas = frame.copy()
    h, w = canvas.shape[:2]

    for x in range(0, w, step):
        is_major = (x % 200 == 0)
        color = (0, 220, 220) if is_major else (160, 160, 160)
        thickness = 1
        cv2.line(canvas, (x, 0), (x, h), color, thickness, lineType=cv2.LINE_AA)
        cv2.rectangle(canvas, (x + 2, 2), (x + 50, 22), (0, 0, 0), -1)
        cv2.putText(
            canvas,
            str(x),
            (x + 5, 17),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.48,
            (0, 255, 255),
            1,
            cv2.LINE_AA,
        )

    for y in range(0, h, step):
        is_major = (y % 200 == 0)
        color = (0, 220, 220) if is_major else (160, 160, 160)
        thickness = 1
        cv2.line(canvas, (0, y), (w, y), color, thickness, lineType=cv2.LINE_AA)
        if y > 0:
            cv2.rectangle(canvas, (2, y + 2), (50, y + 22), (0, 0, 0), -1)
            cv2.putText(
                canvas,
                str(y),
                (5, y + 17),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.48,
                (0, 255, 255),
                1,
                cv2.LINE_AA,
            )

    return canvas


def draw_roi_boxes(frame: np.ndarray, rois: Dict[str, List[int]]) -> np.ndarray:
    """Draw configured ROI bounding boxes and labels onto a copy of the frame."""
    canvas = frame.copy()
    h, w = canvas.shape[:2]

    for idx, (label, coords) in enumerate(rois.items()):
        if len(coords) != 4:
            continue
        x1, y1, x2, y2 = [int(v) for v in coords]
        x1, y1 = max(0, x1), max(0, y1)
        x2, y2 = min(w - 1, x2), min(h - 1, y2)

        color = ROI_COLORS.get(label, ((idx * 70) % 255, (idx * 130 + 80) % 255, 255))
        cv2.rectangle(canvas, (x1, y1), (x2, y2), color, 2, lineType=cv2.LINE_AA)

        tag = f"{label} [{x1},{y1},{x2},{y2}]"
        (tw, th), _ = cv2.getTextSize(tag, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1)
        tag_y = max(th + 8, y1 - 4)
        cv2.rectangle(canvas, (x1, tag_y - th - 6), (x1 + tw + 8, tag_y + 2), color, -1)
        cv2.putText(
            canvas,
            tag,
            (x1 + 4, tag_y - 3),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            (0, 0, 0),
            1,
            cv2.LINE_AA,
        )

    return canvas


def preprocess_roi_preview(crop: np.ndarray) -> np.ndarray:
    """Apply the same 2x upscale + LAB CLAHE + bilateral enhancement used by stream_ocr.py."""
    upscaled = cv2.resize(crop, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_CUBIC)
    lab = cv2.cvtColor(upscaled, cv2.COLOR_BGR2LAB)
    l_chan, _, _ = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
    l_clahe = clahe.apply(l_chan)
    return cv2.bilateralFilter(l_clahe, d=7, sigmaColor=50, sigmaSpace=50)


def preprocess_badge_preview(crop: np.ndarray) -> np.ndarray:
    """Enhance colored PCSO logo badges with 3x upscale + L-channel CLAHE in BGR."""
    upscaled = cv2.resize(crop, None, fx=3.0, fy=3.0, interpolation=cv2.INTER_CUBIC)
    lab = cv2.cvtColor(upscaled, cv2.COLOR_BGR2LAB)
    l_chan, a_chan, b_chan = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.2, tileGridSize=(8, 8))
    merged = cv2.merge((clahe.apply(l_chan), a_chan, b_chan))
    return cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Capture a 720p reference frame and preview ROI boxes from roi_config.json."
    )
    parser.add_argument(
        "--source",
        required=True,
        help="YouTube video/live URL or path to a local screenshot/video file.",
    )
    parser.add_argument(
        "--timestamp",
        default=None,
        help="Timestamp to seek to in a replay video (e.g., 145 or 02:25).",
    )
    parser.add_argument(
        "--config",
        default=str(Path(__file__).with_name("roi_config.json")),
        help="Path to roi_config.json.",
    )
    parser.add_argument(
        "--output-dir",
        default=str(Path(__file__).parent),
        help="Directory to write calibration_frame.jpg and calibration_preview.jpg.",
    )
    parser.add_argument(
        "--save-crops",
        action="store_true",
        help="Also save preprocessed binary crops for each ROI into output-dir/debug_crops/.",
    )
    args = parser.parse_args()

    config_path = Path(args.config)
    if not config_path.exists():
        print(f"[ERROR] Config file not found: {config_path}", file=sys.stderr)
        return 1

    with config_path.open("r", encoding="utf-8") as f:
        config = json.load(f)

    rois = config.get("rois", {})
    ts_sec = parse_timestamp(args.timestamp)

    frame = capture_reference_frame(args.source, ts_sec)

    out_dir = Path(args.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    grid_frame = draw_coordinate_grid(frame, step=100)
    preview_frame = draw_roi_boxes(grid_frame, rois)

    frame_out = out_dir / "calibration_frame.jpg"
    preview_out = out_dir / "calibration_preview.jpg"

    cv2.imwrite(str(frame_out), grid_frame, [cv2.IMWRITE_JPEG_QUALITY, 95])
    cv2.imwrite(str(preview_out), preview_frame, [cv2.IMWRITE_JPEG_QUALITY, 95])

    print(f"[OK] Saved coordinate grid frame: {frame_out}")
    print(f"[OK] Saved ROI bounding box preview: {preview_out}")

    if args.save_crops:
        crops_dir = out_dir / "debug_crops"
        crops_dir.mkdir(parents=True, exist_ok=True)
        h, w = frame.shape[:2]
        for label, coords in rois.items():
            if len(coords) != 4:
                continue
            x1, y1, x2, y2 = [int(v) for v in coords]
            x1, y1 = max(0, x1), max(0, y1)
            x2, y2 = min(w, x2), min(h, y2)
            if x2 <= x1 or y2 <= y1:
                continue
            crop = frame[y1:y2, x1:x2]
            proc = (
                preprocess_badge_preview(crop)
                if label.startswith("BADGE_") or label in ("ACTIVE_GAME", "JACKPOT_GAME")
                else preprocess_roi_preview(crop)
            )
            safe_name = label.replace("/", "_")
            cv2.imwrite(str(crops_dir / f"{safe_name}_raw.jpg"), crop)
            cv2.imwrite(str(crops_dir / f"{safe_name}_ocr.png"), proc)
        print(f"[OK] Saved raw + preprocessed ROI crops to: {crops_dir}")

    print("\nNext steps:")
    print("1. Open calibration_preview.jpg and check if each colored box tightly wraps the numbers.")
    print("2. Use the 100px coordinate grid on calibration_frame.jpg to refine [x1, y1, x2, y2] in roi_config.json.")
    print("3. Re-run this script until every box aligns cleanly with the TV lower-third graphics.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
