#!/usr/bin/env python3
"""
Real-time YouTube Live Stream OCR Module for Philippine PCSO Lotto Draws.

Monitors YouTube Live broadcasts at 2:00 PM, 5:00 PM, and 9:00 PM (Asia/Manila),
samples 1 frame every 0.5s without falling behind live real-time, preprocesses
lower-third ROIs, validates winning numbers with strict regex & temporal consensus
(3 of 5 consecutive samples), generates a 1200x630 summary card, and publishes
to the Cloudflare Pages webhook (/api/publish).
"""

import argparse
import base64
import io
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
from collections import Counter, deque
from datetime import datetime, time as dt_time, timedelta
from pathlib import Path
from typing import Any, Deque, Dict, List, Optional, Tuple

import cv2
import easyocr
import numpy as np
import pytz
import requests
import yt_dlp
from dotenv import load_dotenv
from PIL import Image, ImageDraw, ImageFont


MANILA_TZ = pytz.timezone("Asia/Manila")

# Draw windows in Asia/Manila time: (start_time, end_time)
DRAW_WINDOWS: Dict[str, Tuple[dt_time, dt_time]] = {
    "2PM": (dt_time(13, 50), dt_time(14, 30)),
    "5PM": (dt_time(16, 50), dt_time(17, 30)),
    "9PM": (dt_time(20, 50), dt_time(21, 45)),
}

# Official 9PM PCSO weekly schedule (0=Mon .. 6=Sun) for --exit-when-done
NINE_PM_WEEKLY_GAMES: Dict[int, List[str]] = {
    0: ["3D", "2D", "4D", "6/45", "6/55"],
    1: ["3D", "2D", "6D", "6/42", "6/49", "6/58"],
    2: ["3D", "2D", "4D", "6/45", "6/55"],
    3: ["3D", "2D", "6D", "6/42", "6/49"],
    4: ["3D", "2D", "4D", "6/45", "6/58"],
    5: ["3D", "2D", "6D", "6/42", "6/55"],
    6: ["3D", "2D", "6/49", "6/58"],
}

# Valid games and maximum ball number for 6/xx games
MAJOR_LOTTO_MAX_BALL: Dict[str, int] = {
    "6/42": 42,
    "6/45": 45,
    "6/49": 49,
    "6/55": 55,
    "6/58": 58,
}

GAME_DISPLAY_NAMES: Dict[str, str] = {
    "3D": "3D LOTTO (SWERTRES)",
    "2D": "2D LOTTO (EZ2)",
    "4D": "4D LOTTO",
    "6D": "6D LOTTO",
    "6/42": "LOTTO 6/42",
    "6/45": "MEGA LOTTO 6/45",
    "6/49": "SUPER LOTTO 6/49",
    "6/55": "GRAND LOTTO 6/55",
    "6/58": "ULTRA LOTTO 6/58",
}

TEMPLATE_FILE_GAME_MAP: Dict[str, str] = {
    "2D_2pm.png": "2D",
    "2D_9pm.png": "2D",
    "3D_2pm.png": "3D",
    "3D_9pm.png": "3D",
    "4D.png": "4D",
    "6D.png": "6D",
    "6_42.png": "6/42",
    "6_45.png": "6/45",
    "6_49.png": "6/49",
    "6_55.png": "6/55",
    "6_58.png": "6/58",
}

DIGIT_ALLOWLIST = "0123456789- "
HEADER_ALLOWLIST = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/ "
PRIZE_ALLOWLIST = "0123456789.,PHP "

REGEX_3D = re.compile(r"^\d-\d-\d$")
REGEX_2D = re.compile(r"^(0[1-9]|[12]\d|3[01])-(0[1-9]|[12]\d|3[01])$")
REGEX_4D = re.compile(r"^\d-\d-\d-\d$")
REGEX_6D = re.compile(r"^\d-\d-\d-\d-\d-\d$")
REGEX_JACKPOT_GAME = re.compile(r"6\s*/?\s*(42|45|49|55|58)")

_RUNNING = True


def _handle_signal(signum: int, _frame: Any) -> None:
    global _RUNNING
    print(f"\n[{manila_ts()}] Received signal {signum}. Shutting down gracefully...")
    _RUNNING = False


signal.signal(signal.SIGINT, _handle_signal)
signal.signal(signal.SIGTERM, _handle_signal)


def now_manila() -> datetime:
    return datetime.now(MANILA_TZ)


def manila_ts() -> str:
    return now_manila().strftime("%H:%M:%S PHT")


def log(msg: str) -> None:
    print(f"[{manila_ts()}] {msg}", flush=True)


def detect_active_draw_window(current_dt: datetime) -> Optional[str]:
    """Return '2PM', '5PM', or '9PM' if current Manila time is inside a draw window."""
    t = current_dt.time()
    for label, (start_t, end_t) in DRAW_WINDOWS.items():
        if start_t <= t <= end_t:
            return label
    return None


def seconds_until_next_window(current_dt: datetime) -> Tuple[str, float]:
    """Compute next draw label and seconds to wait."""
    today = current_dt.date()
    candidates: List[Tuple[datetime, str]] = []
    for label, (start_t, _) in DRAW_WINDOWS.items():
        dt_start = MANILA_TZ.localize(datetime.combine(today, start_t))
        if dt_start <= current_dt:
            dt_start = MANILA_TZ.localize(datetime.combine(today + timedelta(days=1), start_t))
        candidates.append((dt_start, label))
    next_dt, next_label = min(candidates, key=lambda x: x[0])
    return next_label, max(1.0, (next_dt - current_dt).total_seconds())


def _score_format(fmt: Dict[str, Any], prefer_progressive: bool = False) -> Optional[Tuple]:
    """Score a yt-dlp format by OpenCV compatibility (avoid unplayable mp4_dash fragments)."""
    url = fmt.get("url")
    vcodec = fmt.get("vcodec") or ""
    ext = fmt.get("ext") or ""
    proto = fmt.get("protocol") or ""
    container = (fmt.get("container") or "").lower()
    if not url or vcodec in ("", "none") or ext == "mhtml":
        return None

    height = fmt.get("height") or 0
    acodec = fmt.get("acodec") or "none"
    vcodec_lower = vcodec.lower()

    is_avc1 = 1 if ("avc1" in vcodec_lower or "h264" in vcodec_lower) else 0
    not_av1 = 0 if "av01" in vcodec_lower else 1
    is_m3u8 = 1 if "m3u8" in proto else 0
    is_dash = 1 if ("dash" in proto or container == "mp4_dash" or (bool(fmt.get("fragments")) and not is_m3u8)) else 0
    is_progressive = 1 if (ext == "mp4" and acodec != "none" and not is_dash) else 0
    under_720 = 1 if 0 < height <= 720 else 0
    usable_proto = 1 if proto in ("https", "http", "m3u8", "m3u8_native") else 0
    is_mp4 = 1 if ext == "mp4" else 0
    res_score = height if height <= 720 else -height
    if prefer_progressive:
        return (1 - is_dash, not_av1, is_avc1, under_720, is_progressive, is_m3u8, usable_proto, is_mp4, res_score)
    return (1 - is_dash, not_av1, is_avc1, under_720, is_m3u8, is_progressive, usable_proto, is_mp4, res_score)


def _pick_video_stream_candidates(
    info: Dict[str, Any], prefer_progressive: bool = False
) -> List[Tuple[str, Dict[str, str]]]:
    """Return ranked (stream_url, http_headers) candidates from yt-dlp info."""
    default_headers = info.get("http_headers") or {}
    scored: List[Tuple[Tuple, str, Dict[str, str]]] = []
    seen: set[str] = set()

    for fmt in info.get("formats") or []:
        score = _score_format(fmt, prefer_progressive=prefer_progressive)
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


def resolve_live_stream_candidates(
    youtube_url: str,
    cookies_file: Optional[str] = None,
    prefer_progressive: bool = False,
) -> Tuple[List[Tuple[str, Dict[str, str]]], bool, float]:
    """Resolve ranked <=720p stream URLs via yt-dlp. Returns (candidates, is_live, duration_sec)."""
    base_opts: Dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
    }
    js_runtimes = _detect_js_runtimes()
    if js_runtimes:
        base_opts["js_runtimes"] = js_runtimes
    if cookies_file and os.path.isfile(cookies_file):
        base_opts["cookiefile"] = cookies_file

    live_fmt = (
        "bv*[vcodec^=avc1][height<=720][protocol*=m3u8]/"
        "b[vcodec^=avc1][height<=720]/"
        "18/bv*[height<=720][protocol*=m3u8]/b[height<=720]/bv*/b"
    )
    vod_fmt = (
        "b[vcodec^=avc1][height<=720][ext=mp4]/"
        "bv*[vcodec^=avc1][height<=720][protocol*=m3u8]/"
        "18/b[height<=720]/bv*[height<=720]/bv*/b"
    )
    attempts: List[Dict[str, Any]] = [
        {**base_opts, "format": vod_fmt if prefer_progressive else live_fmt},
        {**base_opts, "ignore_no_formats_error": True},
        {
            **base_opts,
            "ignore_no_formats_error": True,
            "extractor_args": {"youtube": {"player_client": ["android_vr", "tv", "web"]}},
        },
    ]

    last_err: Optional[Exception] = None
    for ydl_opts in attempts:
        try:
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(youtube_url, download=False)
                if not info:
                    continue
                candidates = _pick_video_stream_candidates(info, prefer_progressive=prefer_progressive)
                if candidates:
                    is_live = bool(info.get("is_live"))
                    duration = float(info.get("duration") or 0.0)
                    return candidates, is_live, duration
        except Exception as exc:
            last_err = exc

    raise RuntimeError(f"yt-dlp returned no playable stream URL for {youtube_url}: {last_err}")


def _ensure_tls_ca_env() -> None:
    """Point OpenSSL/FFmpeg at certifi's CA bundle when system paths differ (e.g. manylinux wheels on Ubuntu)."""
    if os.environ.get("SSL_CERT_FILE"):
        return
    for candidate in ("/etc/ssl/certs/ca-certificates.crt", "/etc/pki/tls/certs/ca-bundle.crt"):
        if os.path.isfile(candidate):
            os.environ["SSL_CERT_FILE"] = candidate
            return
    try:
        import certifi

        ca_path = certifi.where()
        if ca_path and os.path.isfile(ca_path):
            os.environ["SSL_CERT_FILE"] = ca_path
    except Exception:
        pass


def open_capture(candidates: List[Tuple[str, Dict[str, str]]]) -> cv2.VideoCapture:
    """Try opening ranked candidate stream URLs with OpenCV FFmpeg and HTTP reconnect enabled."""
    _ensure_tls_ca_env()
    for tls_verify in ("1", "0"):
        for stream_url, headers in candidates[:6]:
            opts: List[str] = [
                "reconnect;1",
                "reconnect_streamed;1",
                "reconnect_delay_max;5",
            ]
            if headers and headers.get("User-Agent"):
                opts.append(f"user_agent;{headers['User-Agent']}")
            if tls_verify == "0":
                opts.append("tls_verify;0")
            os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "|".join(opts)
            cap = cv2.VideoCapture(stream_url, cv2.CAP_FFMPEG)
            cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
            if cap.isOpened() and cap.grab():
                return cap
            cap.release()
    raise RuntimeError("cv2.VideoCapture failed to open any resolved stream URL.")


def download_vod_file(
    youtube_url: str,
    target_dir: Path,
    cookies_file: Optional[str] = None,
) -> Path:
    """Download a completed VOD replay to local disk via yt-dlp so OpenCV reads without HTTP drops."""
    base_opts: Dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "noplaylist": True,
        "nopart": True,
        "socket_timeout": 15,
        "retries": 5,
        "fragment_retries": 5,
        "concurrent_fragment_downloads": 8,
        "outtmpl": str(target_dir / "replay.%(ext)s"),
        "format": (
            "bv*[vcodec^=avc1][height<=720][ext=mp4]/"
            "b[vcodec^=avc1][height<=720][ext=mp4]/"
            "18/b[height<=720]/bv*[height<=720]/b"
        ),
    }
    js_runtimes = _detect_js_runtimes()
    if js_runtimes:
        base_opts["js_runtimes"] = js_runtimes
    if cookies_file and os.path.isfile(cookies_file):
        base_opts["cookiefile"] = cookies_file

    attempts = [
        base_opts,
        {
            **base_opts,
            "extractor_args": {"youtube": {"player_client": ["android_vr", "tv", "web"]}},
        },
    ]
    last_err: Optional[Exception] = None
    for ydl_opts in attempts:
        try:
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                ydl.download([youtube_url])
            files = [p for p in target_dir.iterdir() if p.is_file() and p.stat().st_size > 0]
            if files:
                return files[0]
        except Exception as exc:
            last_err = exc
    raise RuntimeError(f"Failed to download VOD replay for {youtube_url}: {last_err}")


class LivePipeCapture:
    """Stream live YouTube video through yt-dlp -> ffmpeg raw BGR24 frames with a latest-frame reader thread."""

    def __init__(
        self,
        youtube_url: str,
        width: int,
        height: int,
        interval: float,
        cookies_file: Optional[str] = None,
    ) -> None:
        self.width = width
        self.height = height
        self.frame_bytes = width * height * 3
        self._lock = threading.Lock()
        self._latest_frame: Optional[np.ndarray] = None
        self._frame_seq = 0
        self._eof = False
        self._closed = False

        yt_cmd = [
            sys.executable,
            "-m",
            "yt_dlp",
            "--quiet",
            "--no-warnings",
            "--no-part",
            "--noplaylist",
            "--socket-timeout",
            "15",
            "--retries",
            "5",
            "--fragment-retries",
            "5",
            "-f",
            "b[vcodec^=avc1][height<=720]/bv*[vcodec^=avc1][height<=720]/95/94/93/18/b[height<=720]/bv*",
            "-o",
            "-",
        ]
        deno_path = shutil.which("deno")
        if deno_path:
            yt_cmd.extend(["--js-runtimes", f"deno:{deno_path}"])
        if cookies_file and os.path.isfile(cookies_file):
            yt_cmd.extend(["--cookies", cookies_file])
        yt_cmd.append(youtube_url)

        fps = 1.0 / max(0.2, interval)
        ff_cmd = [
            "ffmpeg",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            "pipe:0",
            "-vf",
            f"scale={width}:{height},fps={fps:.3f}",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "bgr24",
            "pipe:1",
        ]

        self._yt_proc = subprocess.Popen(yt_cmd, stdout=subprocess.PIPE)
        self._ff_proc = subprocess.Popen(
            ff_cmd,
            stdin=self._yt_proc.stdout,
            stdout=subprocess.PIPE,
        )
        if self._yt_proc.stdout is not None:
            self._yt_proc.stdout.close()

        self._thread = threading.Thread(target=self._reader_loop, daemon=True)
        self._thread.start()

    def _reader_loop(self) -> None:
        stdout = self._ff_proc.stdout
        if stdout is None:
            with self._lock:
                self._eof = True
            return
        try:
            while not self._closed:
                buf = bytearray()
                while len(buf) < self.frame_bytes:
                    chunk = stdout.read(self.frame_bytes - len(buf))
                    if not chunk:
                        with self._lock:
                            self._eof = True
                        return
                    buf.extend(chunk)
                arr = np.frombuffer(bytes(buf), dtype=np.uint8).reshape((self.height, self.width, 3)).copy()
                with self._lock:
                    self._latest_frame = arr
                    self._frame_seq += 1
        except Exception:
            with self._lock:
                self._eof = True

    def wait_first_frame(self, timeout_sec: float = 20.0) -> bool:
        deadline = time.monotonic() + timeout_sec
        while time.monotonic() < deadline and _RUNNING:
            with self._lock:
                if self._latest_frame is not None:
                    return True
                if self._eof:
                    return False
            time.sleep(0.1)
        return False

    def read_latest(self, last_seq: int) -> Tuple[bool, Optional[np.ndarray], int, bool]:
        with self._lock:
            return (
                self._latest_frame is not None and self._frame_seq != last_seq,
                self._latest_frame,
                self._frame_seq,
                self._eof,
            )

    def close(self) -> None:
        self._closed = True
        for proc in (self._ff_proc, self._yt_proc):
            try:
                if proc.poll() is None:
                    proc.terminate()
                    proc.wait(timeout=2)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass


def preprocess_roi(frame: np.ndarray, bbox: List[int]) -> Optional[np.ndarray]:
    """
    Crop ROI, upscale 2x (INTER_CUBIC), and enhance L-channel local contrast (CLAHE)
    so dark digits remain sharp across both colored (green/red/blue) and white balls.
    """
    h, w = frame.shape[:2]
    x1, y1, x2, y2 = [int(v) for v in bbox]
    x1, y1 = max(0, x1), max(0, y1)
    x2, y2 = min(w, x2), min(h, y2)
    if x2 <= x1 or y2 <= y1:
        return None

    crop = frame[y1:y2, x1:x2]
    # Ball ROIs (~150px tall) already have 40-50px digits; upscaling 2x makes EasyOCR CPU 4x-10x slower.
    # Only upscale compact text ROIs such as JACKPOT_PRIZE (~66px tall).
    if crop.shape[0] < 100:
        crop = cv2.resize(crop, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_CUBIC)
    lab = cv2.cvtColor(crop, cv2.COLOR_BGR2LAB)
    l_chan, _, _ = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
    return clahe.apply(l_chan)


def preprocess_badge(frame: np.ndarray, bbox: List[int]) -> Optional[np.ndarray]:
    """
    Enhance colored PCSO game badges (red 4 on yellow circle, blue 3D, yellow D, ULTRA/GRAND)
    by 3x upscaling and applying L-channel CLAHE while preserving full BGR color contrast.
    """
    h, w = frame.shape[:2]
    x1, y1, x2, y2 = [int(v) for v in bbox]
    x1, y1 = max(0, x1), max(0, y1)
    x2, y2 = min(w, x2), min(h, y2)
    if x2 <= x1 or y2 <= y1:
        return None

    crop = frame[y1:y2, x1:x2]
    upscaled = cv2.resize(crop, None, fx=3.0, fy=3.0, interpolation=cv2.INTER_CUBIC)
    lab = cv2.cvtColor(upscaled, cv2.COLOR_BGR2LAB)
    l_chan, a_chan, b_chan = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.2, tileGridSize=(8, 8))
    merged = cv2.merge((clahe.apply(l_chan), a_chan, b_chan))
    return cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)


def run_ocr(
    reader: easyocr.Reader,
    processed_img: np.ndarray,
    allowlist: str,
    text_threshold: float = 0.65,
    low_text: float = 0.4,
    mag_ratio: float = 1.0,
    min_size: int = 20,
) -> str:
    """Run EasyOCR on preprocessed image and return joined uppercase text."""
    results = reader.readtext(
        processed_img,
        detail=0,
        paragraph=False,
        allowlist=allowlist,
        text_threshold=text_threshold,
        low_text=low_text,
        mag_ratio=mag_ratio,
        min_size=min_size,
    )
    if not results:
        return ""
    return " ".join(str(r).strip().upper() for r in results if str(r).strip())


def load_badge_templates(templates_dir: Path) -> Dict[str, List[Tuple[np.ndarray, float]]]:
    """
    Load PCSO game logo badge templates from badge_templates/.
    Stores (template_img, min_score) pairs: full badge (0.60) plus an inner-core crop (0.68)
    with outer decorative rims trimmed so seasonal borders (e.g. Christmas parols) still match.
    """
    loaded: Dict[str, List[Tuple[np.ndarray, float]]] = {}
    if not templates_dir.is_dir():
        return loaded
    for filename, game_code in TEMPLATE_FILE_GAME_MAP.items():
        path = templates_dir / filename
        if not path.is_file():
            continue
        tpl = cv2.imread(str(path), cv2.IMREAD_COLOR)
        if tpl is not None and tpl.size > 0:
            entries = loaded.setdefault(game_code, [])
            entries.append((tpl, 0.60))
            th, tw = tpl.shape[:2]
            if th >= 80 and tw >= 80:
                if filename == "6_49.png":
                    core = tpl[int(th * 0.08) : int(th * 0.76), int(tw * 0.16) : int(tw * 0.96)]
                else:
                    core = tpl[int(th * 0.15) : int(th * 0.85), int(tw * 0.16) : int(tw * 0.90)]
                if core.shape[0] >= 40 and core.shape[1] >= 40:
                    entries.append((core, 0.68))
    return loaded


def match_badge_template(
    frame: np.ndarray,
    bbox: List[int],
    templates: Dict[str, List[Tuple[np.ndarray, float]]],
    allowed_games: Optional[set[str]] = None,
    min_score: float = 0.60,
) -> Tuple[Optional[str], float]:
    """
    Match known PCSO game logo templates inside `bbox` (+18px search margin).
    Supports both full badges and inner-core crops (border-resilient). Returns (matched_game, best_score).
    """
    if not templates:
        return None, 0.0

    h, w = frame.shape[:2]
    margin = 18
    x1 = max(0, int(bbox[0]) - margin)
    y1 = max(0, int(bbox[1]) - margin)
    x2 = min(w, int(bbox[2]) + margin)
    y2 = min(h, int(bbox[3]) + margin)
    search_patch = frame[y1:y2, x1:x2]
    sh, sw = search_patch.shape[:2]
    if sh < 40 or sw < 40:
        return None, 0.0

    best_by_game: Dict[str, Tuple[float, float]] = {}
    for game_code, tpl_list in templates.items():
        if allowed_games is not None and game_code not in allowed_games:
            continue
        for tpl, tpl_min_score in tpl_list:
            req_score = max(min_score, tpl_min_score)
            th, tw = tpl.shape[:2]
            if tw < 20 or th < 20 or tw >= sw or th >= sh:
                continue
            res = cv2.matchTemplate(search_patch, tpl, cv2.TM_CCOEFF_NORMED)
            _, max_1x, _, _ = cv2.minMaxLoc(res)
            best_score = float(max_1x)
            # Only test slight zoom scales if 1.0x already shows a plausible badge match
            if 0.45 <= best_score < req_score:
                for scale in (0.92, 1.08):
                    nw, nh = int(tw * scale), int(th * scale)
                    if nw < 20 or nh < 20 or nw >= sw or nh >= sh:
                        continue
                    resized_tpl = cv2.resize(tpl, (nw, nh), interpolation=cv2.INTER_AREA)
                    res_s = cv2.matchTemplate(search_patch, resized_tpl, cv2.TM_CCOEFF_NORMED)
                    _, max_s, _, _ = cv2.minMaxLoc(res_s)
                    if max_s > best_score:
                        best_score = float(max_s)
            prev_score, prev_req = best_by_game.get(game_code, (0.0, req_score))
            if best_score > prev_score:
                best_by_game[game_code] = (best_score, req_score)

    if not best_by_game:
        return None, 0.0

    ranked = sorted(best_by_game.items(), key=lambda item: item[1][0], reverse=True)
    top_game, (top_score, top_req) = ranked[0]
    second_score = ranked[1][1][0] if len(ranked) > 1 else 0.0
    if top_score >= top_req and (top_score - second_score >= 0.04 or len(ranked) == 1):
        return top_game, top_score
    return None, top_score


def read_badge(
    reader: easyocr.Reader,
    frame: np.ndarray,
    bbox: List[int],
    allowed_games: Optional[set[str]] = None,
) -> Tuple[str, Optional[str]]:
    """
    Lightweight EasyOCR fallback for badges without visual templates (e.g. 6/45, 6/49).
    Uses 2x Otsu grayscale and 1x original BGR to keep CPU latency low.
    """
    def accept(text: str) -> Optional[str]:
        g = detect_active_game(text)
        if g and (allowed_games is None or g in allowed_games):
            return g
        return None

    h, w = frame.shape[:2]
    x1, y1, x2, y2 = [max(0, int(v)) for v in bbox]
    x2, y2 = min(w, x2), min(h, y2)
    raw_crop = frame[y1:y2, x1:x2]
    if raw_crop.size == 0:
        return "", None

    raw_1x = run_ocr(reader, raw_crop, HEADER_ALLOWLIST, text_threshold=0.4, low_text=0.25)
    game_1x = accept(raw_1x)
    if game_1x:
        return raw_1x, game_1x

    up_2x = cv2.resize(raw_crop, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_CUBIC)
    gray_2x = cv2.cvtColor(up_2x, cv2.COLOR_BGR2GRAY)
    _, otsu_2x = cv2.threshold(gray_2x, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    raw_otsu = run_ocr(reader, otsu_2x, HEADER_ALLOWLIST, text_threshold=0.4, low_text=0.25, min_size=8)
    game_otsu = accept(raw_otsu)
    if game_otsu:
        return raw_otsu, game_otsu

    combined_raw = " | ".join(part for part in (raw_1x, raw_otsu) if part)
    return combined_raw, None


def parse_and_validate(game_code: str, raw_text: str) -> Optional[str]:
    """
    Normalize OCR text and apply strict game-specific regex & range validation.
    Returns normalized combination string (e.g., '4-8-2' or '04-12-19-28-35-42') or None.
    """
    if not raw_text:
        return None

    # Clean noise and extract tokens
    cleaned = raw_text.replace("—", "-").replace("–", "-").strip()

    if game_code == "3D":
        # Support either "4-8-2" or "4 8 2" or "482" from 3 single-digit balls
        digits = re.findall(r"\d", cleaned)
        if len(digits) != 3:
            return None
        candidate = "-".join(digits)
        return candidate if REGEX_3D.match(candidate) else None

    if game_code == "4D":
        digits = re.findall(r"\d", cleaned)
        if len(digits) != 4:
            return None
        candidate = "-".join(digits)
        return candidate if REGEX_4D.match(candidate) else None

    if game_code == "6D":
        digits = re.findall(r"\d", cleaned)
        if len(digits) != 6:
            return None
        candidate = "-".join(digits)
        return candidate if REGEX_6D.match(candidate) else None

    if game_code == "2D":
        # Extract 1-2 digit groups, zero-pad to 2 digits, validate 01-31
        tokens = re.findall(r"\d{1,2}", cleaned)
        if len(tokens) != 2:
            # Handle concatenated 4 digits like "0824"
            compact = re.sub(r"\D", "", cleaned)
            if len(compact) == 4:
                tokens = [compact[:2], compact[2:]]
            else:
                return None
        padded = [t.zfill(2) for t in tokens]
        candidate = "-".join(padded)
        return candidate if REGEX_2D.match(candidate) else None

    if game_code in MAJOR_LOTTO_MAX_BALL:
        max_ball = MAJOR_LOTTO_MAX_BALL[game_code]
        tokens = re.findall(r"\d{1,2}", cleaned)
        if len(tokens) != 6:
            return None
        nums = [int(t) for t in tokens]
        if any(n < 1 or n > max_ball for n in nums):
            return None
        if len(set(nums)) != 6:
            return None
        return "-".join(f"{n:02d}" for n in nums)

    return None


def detect_jackpot_game(raw_header: str) -> Optional[str]:
    """Identify which 6/xx game is shown in the lower-third header."""
    if not raw_header:
        return None
    m = REGEX_JACKPOT_GAME.search(raw_header.upper())
    if m:
        return f"6/{m.group(1)}"
    # Fallback keyword matching if slash was dropped by OCR
    upper = raw_header.upper()
    if "ULTRA" in upper or "658" in upper:
        return "6/58"
    if "GRAND" in upper or "655" in upper:
        return "6/55"
    if "SUPER" in upper or "649" in upper:
        return "6/49"
    if "MEGA" in upper or "645" in upper:
        return "6/45"
    if "642" in upper or "NATIONAL" in upper or "LOTTERY" in upper:
        return "6/42"
    return None


def detect_active_game(raw_badge: str) -> Optional[str]:
    """Identify which PCSO game logo is currently active in the lower-third badge."""
    if not raw_badge:
        return None
    jackpot_game = detect_jackpot_game(raw_badge)
    if jackpot_game:
        return jackpot_game

    upper = raw_badge.upper()
    if "6D" in upper or re.search(r"\b6\s*[D0O]\b", upper):
        return "6D"
    if "4D" in upper or re.search(r"\b4\s*D\b", upper):
        return "4D"
    if "3D" in upper or re.search(r"\b3\s*D\b", upper) or "SWERTRES" in upper:
        return "3D"
    if "2D" in upper or re.search(r"\b2\s*D\b", upper) or "EZ2" in upper:
        return "2D"
    return None


def generate_summary_card_b64(
    game_code: str,
    combination: str,
    draw_date: str,
    draw_time: str,
    jackpot: Optional[str] = None,
) -> str:
    """
    Generate a 1200x630 PNG summary card and return it as a base64 string.
    Reuses `card_generator.generate_result_card` if available in python_bot/.
    """
    try:
        from card_generator import generate_result_card  # type: ignore

        card_result = generate_result_card(
            game_code=game_code,
            combination=combination,
            draw_date=draw_date,
            draw_time=draw_time,
            jackpot=jackpot,
        )
        if isinstance(card_result, bytes):
            return base64.b64encode(card_result).decode("ascii")
        if isinstance(card_result, str):
            if os.path.isfile(card_result):
                with open(card_result, "rb") as f:
                    return base64.b64encode(f.read()).decode("ascii")
            return card_result
    except ImportError:
        pass
    except Exception as exc:
        log(f"[WARN] Existing card_generator failed ({exc}); using built-in Pillow card fallback.")

    # Built-in 1200x630 Pillow card generator
    width, height = 1200, 630
    img = Image.new("RGB", (width, height), (12, 22, 44))
    draw = ImageDraw.Draw(img)

    # Subtle layered background bands
    draw.rectangle([0, 0, width, 120], fill=(18, 36, 72))
    draw.rectangle([0, 560, width, height], fill=(10, 18, 36))
    draw.rectangle([48, 155, width - 48, 520], fill=(19, 32, 62), outline=(56, 189, 248), width=3)

    def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
        for candidate in (
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
            "C:/Windows/Fonts/segoeuib.ttf",
            "C:/Windows/Fonts/arialbd.ttf",
        ):
            if os.path.exists(candidate):
                return ImageFont.truetype(candidate, size)
        try:
            return ImageFont.load_default(size=size)
        except TypeError:
            return ImageFont.load_default()

    font_title = load_font(44)
    font_sub = load_font(28)
    font_ball = load_font(54)
    font_footer = load_font(24)

    title_text = GAME_DISPLAY_NAMES.get(game_code, f"PCSO {game_code}")
    draw.text((64, 38), title_text, fill=(255, 255, 255), font=font_title)
    draw.text((width - 360, 46), f"{draw_date}  |  {draw_time}", fill=(148, 163, 184), font=font_sub)

    balls = combination.split("-")
    num_balls = len(balls)
    ball_radius = 56 if num_balls <= 4 else 48
    gap = 36 if num_balls <= 4 else 24
    total_w = num_balls * (ball_radius * 2) + (num_balls - 1) * gap
    start_x = (width - total_w) // 2
    center_y = 335

    for idx, val in enumerate(balls):
        cx = start_x + ball_radius + idx * (ball_radius * 2 + gap)
        draw.ellipse(
            [cx - ball_radius, center_y - ball_radius, cx + ball_radius, center_y + ball_radius],
            fill=(250, 204, 21),
            outline=(255, 255, 255),
            width=4,
        )
        bbox = draw.textbbox((0, 0), val, font=font_ball)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]
        draw.text((cx - tw // 2, center_y - th // 2 - 6), val, fill=(15, 23, 42), font=font_ball)

    if jackpot:
        draw.text((70, 465), f"JACKPOT: {jackpot}", fill=(52, 211, 153), font=font_sub)

    draw.text((64, 582), "Lotto Result Today  |  lottoresulttoday.pages.dev", fill=(148, 163, 184), font=font_footer)

    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return base64.b64encode(buf.getvalue()).decode("ascii")


def publish_to_webhook(
    webhook_url: str,
    api_token: str,
    payload: Dict[str, Any],
    dry_run: bool = False,
) -> bool:
    """POST validated result and base64 summary card to /api/publish."""
    if dry_run:
        safe_preview = {k: (v[:40] + "..." if k == "card_image_base64" and isinstance(v, str) else v) for k, v in payload.items()}
        log(f"[DRY-RUN] Would POST to {webhook_url}: {json.dumps(safe_preview)}")
        return True

    headers = {
        "Authorization": f"Bearer {api_token}",
        "Content-Type": "application/json",
    }

    for attempt in range(1, 4):
        try:
            resp = requests.post(webhook_url, json=payload, headers=headers, timeout=15)
            if 200 <= resp.status_code < 300:
                return True
            log(f"[WARN] Webhook returned HTTP {resp.status_code} (attempt {attempt}/3): {resp.text[:200]}")
            if resp.status_code in (400, 401, 403):
                return False
        except requests.RequestException as exc:
            log(f"[WARN] Webhook request failed (attempt {attempt}/3): {exc}")
        time.sleep(2 * attempt)

    return False


class ConsensusTracker:
    """
    Maintains a rolling 5-sample deque per game and locks when the exact same
    valid number combination appears >= 3 times out of 5 consecutive samples.
    """

    def __init__(
        self,
        state_file: Path,
        window_size: int = 5,
        threshold: int = 3,
        persist: bool = True,
    ) -> None:
        self.state_file = state_file
        self.window_size = window_size
        self.threshold = threshold
        self.persist = persist
        self.buffers: Dict[str, Deque[Optional[str]]] = {}
        self.candidate_started_at: Dict[Tuple[str, str], float] = {}
        self.published_keys: set[str] = self._load_state() if persist else set()

    def _load_state(self) -> set[str]:
        if self.state_file.exists():
            try:
                data = json.loads(self.state_file.read_text(encoding="utf-8"))
                if isinstance(data, list):
                    return set(data)
            except Exception:
                pass
        return set()

    def _save_state(self) -> None:
        if not self.persist:
            return
        # Keep only the most recent 200 keys to prevent unbounded growth
        recent = sorted(self.published_keys)[-200:]
        self.state_file.write_text(json.dumps(recent, indent=2), encoding="utf-8")

    @staticmethod
    def make_key(game_code: str, draw_date: str, draw_time: str) -> str:
        return f"{game_code}|{draw_date}|{draw_time}"

    def is_published(self, game_code: str, draw_date: str, draw_time: str) -> bool:
        return self.make_key(game_code, draw_date, draw_time) in self.published_keys

    def mark_published(self, game_code: str, draw_date: str, draw_time: str) -> None:
        self.published_keys.add(self.make_key(game_code, draw_date, draw_time))
        self._save_state()

    def push(
        self,
        game_code: str,
        value: Optional[str],
        draw_date: str,
        draw_time: str,
    ) -> Optional[Tuple[str, float]]:
        """
        Record a sample for `game_code`.
        Returns `(locked_value, elapsed_seconds)` if consensus >= threshold is reached.
        """
        if self.is_published(game_code, draw_date, draw_time):
            return None

        buf = self.buffers.setdefault(game_code, deque(maxlen=self.window_size))
        buf.append(value)

        if value is None:
            return None

        key = (game_code, value)
        if key not in self.candidate_started_at:
            self.candidate_started_at[key] = time.monotonic()

        counts = Counter(v for v in buf if v is not None)
        best_val, best_count = counts.most_common(1)[0]

        if best_val == value:
            log(f"{game_code} Candidate: {value} ({best_count}/{self.threshold})")

        if best_count >= self.threshold:
            elapsed = time.monotonic() - self.candidate_started_at.get(
                (game_code, best_val), time.monotonic()
            )
            return best_val, max(0.5, elapsed)

        return None


def games_for_draw_time(draw_time: str, rois: Dict[str, Any]) -> List[str]:
    """Return digit games expected during the given draw window."""
    candidates = ["3D", "2D"]
    if draw_time == "9PM":
        candidates.extend(["4D", "6D"])
    return [g for g in candidates if g in rois]


def expected_games_for_session(
    draw_time: str,
    current_dt: datetime,
    rois: Dict[str, Any],
) -> List[str]:
    """Return all games expected to be published during this scheduled session."""
    if draw_time in ("2PM", "5PM"):
        return [g for g in ("3D", "2D") if g in rois]

    weekday_games = NINE_PM_WEEKLY_GAMES.get(current_dt.weekday(), ["3D", "2D"])
    has_jackpot_rois = "JACKPOT_GAME" in rois and "JACKPOT_NUMBERS" in rois
    expected: List[str] = []
    for g in weekday_games:
        if g in MAJOR_LOTTO_MAX_BALL:
            if has_jackpot_rois:
                expected.append(g)
        elif g in rois:
            expected.append(g)
    return expected


def process_frame(
    frame: np.ndarray,
    config: Dict[str, Any],
    reader: easyocr.Reader,
    tracker: ConsensusTracker,
    draw_date: str,
    draw_time: str,
    webhook_url: str,
    api_token: str,
    dry_run: bool,
    debug_dir: Optional[Path] = None,
    verbose: bool = False,
    badge_templates: Optional[Dict[str, List[Tuple[np.ndarray, float]]]] = None,
    allow_ocr_badge_fallback: bool = True,
    diag: Optional[Dict[str, Any]] = None,
) -> None:
    """Run ROI crop -> preprocess -> EasyOCR -> validate -> consensus -> publish."""
    rois: Dict[str, List[int]] = config.get("rois", {})
    target_res = config.get("target_resolution", [1280, 720])
    h, w = frame.shape[:2]
    if diag is not None:
        diag["input_res"] = f"{w}x{h}"
    if verbose:
        log(f"[TEST] Input frame dimensions: {w}x{h} (target: {target_res[0]}x{target_res[1]})")
        log(f"[TEST] Loaded ROI keys: {list(rois.keys())}")
    if (w, h) != (target_res[0], target_res[1]):
        frame = cv2.resize(frame, (target_res[0], target_res[1]), interpolation=cv2.INTER_AREA)

    def handle_lock(game_code: str, numbers: str, elapsed: float, jackpot: Optional[str] = None) -> None:
        card_b64 = generate_summary_card_b64(
            game_code=game_code,
            combination=numbers,
            draw_date=draw_date,
            draw_time=draw_time,
            jackpot=jackpot,
        )
        payload = {
            "game_code": game_code,
            "draw_date": draw_date,
            "draw_time": draw_time,
            "numbers": numbers,
            "jackpot": jackpot,
            "source": "youtube_ocr",
            "card_image_base64": card_b64,
        }
        if publish_to_webhook(webhook_url, api_token, payload, dry_run=dry_run):
            tracker.mark_published(game_code, draw_date, draw_time)
            log(f"{game_code} Candidate: {numbers} -> LOCKED & PUBLISHED in {elapsed:.1f}s")
        else:
            log(f"[ERROR] {game_code} locked ({numbers}) but webhook publish failed; will retry on next consensus.")

    # Tight per-layout badge ROIs (BADGE_6 / BADGE_4D / BADGE_3D / BADGE_2D) or single ACTIVE_GAME:
    # confirm the exact game logo first so balls from one game never trigger another game.
    has_tight_badges = any(k in rois for k in ("BADGE_6", "BADGE_4D", "BADGE_3D", "BADGE_2D"))
    if has_tight_badges or "ACTIVE_GAME" in rois:
        active_game: Optional[str] = None
        if has_tight_badges:
            zone_specs: List[Tuple[str, set[str]]] = []
            if draw_time == "9PM":
                if "BADGE_6" in rois:
                    zone_specs.append(("BADGE_6", {"6D", "6/42", "6/45", "6/49", "6/55", "6/58"}))
                if "BADGE_4D" in rois and not tracker.is_published("4D", draw_date, draw_time):
                    zone_specs.append(("BADGE_4D", {"4D"}))
            if "BADGE_3D" in rois and not tracker.is_published("3D", draw_date, draw_time):
                zone_specs.append(("BADGE_3D", {"3D"}))
            if "BADGE_2D" in rois and not tracker.is_published("2D", draw_date, draw_time):
                zone_specs.append(("BADGE_2D", {"2D"}))

            # Fast pass (<5ms): visual template matching against PCSO badge logos
            best_tpl_score = 0.0
            best_tpl_zone = ""
            if badge_templates:
                for badge_key, allowed_set in zone_specs:
                    matched_tpl, tpl_score = match_badge_template(
                        frame, rois[badge_key], badge_templates, allowed_games=allowed_set
                    )
                    if tpl_score > best_tpl_score:
                        best_tpl_score = tpl_score
                        best_tpl_zone = badge_key
                    if verbose:
                        log(f"[TEST] {badge_key} Template -> matched={matched_tpl} (score={tpl_score:.3f})")
                    if matched_tpl:
                        active_game = matched_tpl
                        break
            if diag is not None and best_tpl_zone:
                diag["best_tpl"] = f"{best_tpl_zone}:{best_tpl_score:.2f}"

            # Fallback: EasyOCR only when templates are incomplete or on periodic fallback ticks
            if not active_game and (allow_ocr_badge_fallback or not badge_templates):
                for badge_key, allowed_set in zone_specs:
                    if debug_dir:
                        bp = preprocess_badge(frame, rois[badge_key])
                        if bp is not None:
                            cv2.imwrite(str(debug_dir / f"latest_{badge_key}.png"), bp)
                    badge_raw, matched = read_badge(reader, frame, rois[badge_key], allowed_games=allowed_set)
                    if verbose:
                        log(f"[TEST] {badge_key} OCR -> raw='{badge_raw}' | matched={matched}")
                    if matched:
                        active_game = matched
                        break
        else:
            if debug_dir:
                badge_proc = preprocess_badge(frame, rois["ACTIVE_GAME"])
                if badge_proc is not None:
                    cv2.imwrite(str(debug_dir / "latest_ACTIVE_GAME.png"), badge_proc)
            badge_raw, active_game = read_badge(reader, frame, rois["ACTIVE_GAME"])
            if verbose:
                log(f"[TEST] Badge OCR -> raw='{badge_raw}' | active_game={active_game}")

        if diag is not None and active_game:
            diag["active_game"] = active_game

        if not active_game:
            if verbose and draw_time == "9PM" and "JACKPOT_NUMBERS" in rois:
                probe_nums = preprocess_roi(frame, rois["JACKPOT_NUMBERS"])
                if probe_nums is not None:
                    log(f"[TEST] Probe JACKPOT_NUMBERS -> '{run_ocr(reader, probe_nums, DIGIT_ALLOWLIST)}'")
                if "JACKPOT_PRIZE" in rois:
                    probe_prize = preprocess_roi(frame, rois["JACKPOT_PRIZE"])
                    if probe_prize is not None:
                        log(f"[TEST] Probe JACKPOT_PRIZE -> '{run_ocr(reader, probe_prize, PRIZE_ALLOWLIST)}'")
            return
        if tracker.is_published(active_game, draw_date, draw_time):
            return

        if active_game in MAJOR_LOTTO_MAX_BALL:
            if draw_time != "9PM":
                if verbose:
                    log(f"[TEST] Skipping {active_game} because draw_time={draw_time} (pass --force-draw-time 9PM).")
                return
            num_bbox = rois.get("JACKPOT_NUMBERS")
        else:
            if active_game not in games_for_draw_time(draw_time, rois):
                if verbose:
                    log(f"[TEST] Skipping {active_game} because it is not scheduled for {draw_time}.")
                return
            num_bbox = rois.get(active_game)

        if not num_bbox:
            return
        nums_proc = preprocess_roi(frame, num_bbox)
        if nums_proc is None:
            return
        if debug_dir:
            cv2.imwrite(str(debug_dir / f"latest_{active_game.replace('/', '_')}.png"), nums_proc)

        nums_raw = run_ocr(reader, nums_proc, DIGIT_ALLOWLIST)
        valid_nums = parse_and_validate(active_game, nums_raw)
        if verbose:
            log(f"[TEST] Numbers OCR -> raw='{nums_raw}' | valid={valid_nums}")
        locked = tracker.push(active_game, valid_nums, draw_date, draw_time)
        if locked:
            val, elapsed = locked
            jackpot_text: Optional[str] = None
            if active_game in MAJOR_LOTTO_MAX_BALL and "JACKPOT_PRIZE" in rois:
                prize_proc = preprocess_roi(frame, rois["JACKPOT_PRIZE"])
                if prize_proc is not None:
                    jackpot_text = run_ocr(reader, prize_proc, PRIZE_ALLOWLIST) or None
            handle_lock(active_game, val, elapsed, jackpot=jackpot_text)
        return

    # Legacy / full-screen multi-game layout (no ACTIVE_GAME badge):
    if verbose:
        log("[TEST] WARNING: 'ACTIVE_GAME' missing in roi_config.json; using legacy mode (update roi_config.json!).")
    # 1. Digit games (3D, 2D, and 4D/6D at 9PM)
    for game_code in games_for_draw_time(draw_time, rois):
        if tracker.is_published(game_code, draw_date, draw_time):
            continue
        proc = preprocess_roi(frame, rois[game_code])
        if proc is None:
            continue
        if debug_dir:
            cv2.imwrite(str(debug_dir / f"latest_{game_code}.png"), proc)

        raw = run_ocr(reader, proc, DIGIT_ALLOWLIST)
        valid = parse_and_validate(game_code, raw)
        if verbose:
            log(f"[TEST] Legacy {game_code} -> raw='{raw}' | valid={valid}")
        locked = tracker.push(game_code, valid, draw_date, draw_time)
        if locked:
            val, elapsed = locked
            handle_lock(game_code, val, elapsed)

    # 2. Major 6/xx Jackpot games (primarily 9PM draw)
    if draw_time == "9PM" and "JACKPOT_GAME" in rois and "JACKPOT_NUMBERS" in rois:
        header_proc = preprocess_badge(frame, rois["JACKPOT_GAME"])
        nums_proc = preprocess_roi(frame, rois["JACKPOT_NUMBERS"])
        if header_proc is not None and nums_proc is not None:
            header_raw = run_ocr(reader, header_proc, HEADER_ALLOWLIST)
            detected_game = detect_jackpot_game(header_raw)
            if verbose:
                log(f"[TEST] Legacy JACKPOT_GAME -> raw='{header_raw}' | detected={detected_game}")
            if detected_game and not tracker.is_published(detected_game, draw_date, draw_time):
                nums_raw = run_ocr(reader, nums_proc, DIGIT_ALLOWLIST)
                valid_nums = parse_and_validate(detected_game, nums_raw)
                if verbose:
                    log(f"[TEST] Legacy JACKPOT_NUMBERS -> raw='{nums_raw}' | valid={valid_nums}")
                locked = tracker.push(detected_game, valid_nums, draw_date, draw_time)
                if locked:
                    val, elapsed = locked
                    jackpot_text = None
                    if "JACKPOT_PRIZE" in rois:
                        prize_proc = preprocess_roi(frame, rois["JACKPOT_PRIZE"])
                        if prize_proc is not None:
                            jackpot_text = run_ocr(reader, prize_proc, PRIZE_ALLOWLIST) or None
                    handle_lock(detected_game, val, elapsed, jackpot=jackpot_text)


def load_bot_env() -> None:
    """Load python_bot/.env (and strip UTF-8 BOM if saved via Windows PowerShell)."""
    env_path = Path(__file__).with_name(".env")
    if env_path.is_file():
        raw = env_path.read_text(encoding="utf-8-sig", errors="ignore")
        if env_path.read_bytes().startswith(b"\xef\xbb\xbf"):
            env_path.write_text(raw, encoding="utf-8")
        load_dotenv(dotenv_path=env_path, override=True)
    else:
        load_dotenv()


def main() -> int:
    load_bot_env()

    parser = argparse.ArgumentParser(
        description="Real-time YouTube Live Stream OCR watcher for Philippine lotto draws."
    )
    parser.add_argument(
        "--url",
        default=os.getenv("YOUTUBE_LIVE_URL", ""),
        help="YouTube Live stream URL or channel /live URL (or set YOUTUBE_LIVE_URL in .env).",
    )
    parser.add_argument(
        "--config",
        default=str(Path(__file__).with_name("roi_config.json")),
        help="Path to roi_config.json.",
    )
    parser.add_argument(
        "--force-draw-time",
        choices=["2PM", "5PM", "9PM"],
        default=None,
        help="Bypass Asia/Manila schedule guard and force a draw window (for testing).",
    )
    parser.add_argument(
        "--force-date",
        default=None,
        help="Override draw_date (YYYY-MM-DD) for replay testing.",
    )
    parser.add_argument(
        "--start-at",
        default=None,
        help="Optional timestamp (e.g. 08:42 or 522) to seek to when testing a VOD replay.",
    )
    parser.add_argument(
        "--test-image",
        default=None,
        help="Run OCR consensus test directly on a local 16:9 screenshot image and exit.",
    )
    parser.add_argument(
        "--interval",
        type=float,
        default=0.5,
        help="Frame sampling interval in seconds (default: 0.5).",
    )
    parser.add_argument(
        "--gpu",
        action="store_true",
        help="Enable GPU acceleration for EasyOCR (default: CPU).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Run OCR and generate cards without sending HTTP POST to WEBHOOK_URL.",
    )
    parser.add_argument(
        "--save-debug",
        default=None,
        help="Optional directory to save latest preprocessed ROI images.",
    )
    parser.add_argument(
        "--cookies",
        default=os.getenv("YOUTUBE_COOKIES_FILE", ""),
        help="Optional path to Netscape cookies.txt file for yt-dlp.",
    )
    parser.add_argument(
        "--max-minutes",
        type=float,
        default=0.0,
        help="Stop automatically after N minutes (useful for GitHub Actions / scheduled jobs; 0 = unlimited).",
    )
    parser.add_argument(
        "--exit-when-done",
        action="store_true",
        help="Exit cleanly as soon as all expected games for the active draw window are published.",
    )
    args = parser.parse_args()

    if not args.url and not args.test_image:
        print("[ERROR] Provide --url (or set YOUTUBE_LIVE_URL in .env) or pass --test-image.", file=sys.stderr)
        return 1

    webhook_url = os.getenv("WEBHOOK_URL", "").strip()
    api_token = os.getenv("API_SECRET_TOKEN", "").strip()

    if not args.dry_run and (not webhook_url or not api_token):
        print(
            "[ERROR] WEBHOOK_URL and API_SECRET_TOKEN must be set in .env (or pass --dry-run).",
            file=sys.stderr,
        )
        return 1

    config_path = Path(args.config)
    if not config_path.exists():
        print(f"[ERROR] ROI config not found: {config_path}", file=sys.stderr)
        return 1

    with config_path.open("r", encoding="utf-8") as f:
        config = json.load(f)

    debug_dir = Path(args.save_debug) if args.save_debug else None
    if debug_dir:
        debug_dir.mkdir(parents=True, exist_ok=True)

    log("Initializing EasyOCR engine...")
    reader = easyocr.Reader(["en"], gpu=args.gpu)
    tracker = ConsensusTracker(
        state_file=Path(__file__).with_name(".published_state.json"),
        persist=not args.dry_run,
    )
    badge_templates = load_badge_templates(Path(__file__).with_name("badge_templates"))
    tpl_count = sum(len(v) for v in badge_templates.values())
    log(f"EasyOCR ready ({tpl_count} badge template(s) loaded). Starting stream monitor...")

    if args.test_image:
        img = cv2.imread(args.test_image)
        if img is None:
            print(f"[ERROR] Failed to read test image: {args.test_image}", file=sys.stderr)
            return 1
        current_dt = now_manila()
        draw_time = args.force_draw_time or "9PM"
        draw_date = args.force_date or current_dt.strftime("%Y-%m-%d")
        log(f"Running 3-sample OCR consensus test on {args.test_image} ({draw_time}, {draw_date})...")
        for sample_idx in range(3):
            process_frame(
                frame=img,
                config=config,
                reader=reader,
                tracker=tracker,
                draw_date=draw_date,
                draw_time=draw_time,
                webhook_url=webhook_url,
                api_token=api_token,
                dry_run=args.dry_run,
                debug_dir=debug_dir,
                verbose=(sample_idx == 0),
                badge_templates=badge_templates,
            )
        return 0

    reconnect_backoff = 2.0
    cap: Optional[cv2.VideoCapture] = None
    live_pipe: Optional[LivePipeCapture] = None
    live_pipe_seq = -1
    vod_tmp_dir: Optional[tempfile.TemporaryDirectory[str]] = None
    last_wait_log = 0.0
    session_started_at = time.monotonic()
    max_seconds = args.max_minutes * 60.0 if args.max_minutes > 0 else None
    cookies_file = args.cookies.strip() or None
    rois = config.get("rois", {})
    target_res = config.get("target_resolution", [1280, 720])
    target_w, target_h = int(target_res[0]), int(target_res[1])
    start_at_sec: Optional[float] = None
    if args.start_at:
        parts = [float(p) for p in args.start_at.strip().split(":")]
        if len(parts) == 1:
            start_at_sec = parts[0]
        elif len(parts) == 2:
            start_at_sec = parts[0] * 60 + parts[1]
        elif len(parts) == 3:
            start_at_sec = parts[0] * 3600 + parts[1] * 60 + parts[2]
    is_replay = start_at_sec is not None
    replay_seek_sec = start_at_sec or 0.0
    vod_duration_sec = 0.0
    frame_idx = 0
    last_heartbeat_at = time.monotonic()
    frames_since_heartbeat = 0
    last_diag: Dict[str, Any] = {}

    def release_streams() -> None:
        nonlocal cap, live_pipe, live_pipe_seq
        if cap is not None:
            cap.release()
            cap = None
        if live_pipe is not None:
            live_pipe.close()
            live_pipe = None
            live_pipe_seq = -1

    try:
        while _RUNNING:
            if max_seconds is not None and (time.monotonic() - session_started_at) >= max_seconds:
                log(f"Reached --max-minutes ({args.max_minutes:.0f}m). Exiting cleanly.")
                break

            current_dt = now_manila()
            draw_time = args.force_draw_time or detect_active_draw_window(current_dt)
            draw_date = args.force_date or current_dt.strftime("%Y-%m-%d")

            if draw_time is None:
                release_streams()
                next_label, wait_sec = seconds_until_next_window(current_dt)
                now_mono = time.monotonic()
                if now_mono - last_wait_log >= 60.0:
                    mins = int(wait_sec // 60)
                    log(f"Outside draw schedule. Waiting for {next_label} window (~{mins}m remaining).")
                    last_wait_log = now_mono
                time.sleep(min(15.0, wait_sec))
                continue

            if args.exit_when_done:
                expected = expected_games_for_session(draw_time, current_dt, rois)
                if expected and all(tracker.is_published(g, draw_date, draw_time) for g in expected):
                    log(f"All expected {draw_time} games published ({', '.join(expected)}). Exiting cleanly.")
                    break

            # Ensure stream or downloaded VOD replay is open
            if cap is None and live_pipe is None:
                try:
                    log(f"Resolving <=720p stream for {draw_time} draw ({args.url})...")
                    candidates, stream_is_live, vod_duration_sec = resolve_live_stream_candidates(
                        args.url,
                        cookies_file=cookies_file,
                        prefer_progressive=is_replay,
                    )
                    if not stream_is_live:
                        is_replay = True
                        if vod_tmp_dir is not None:
                            vod_tmp_dir.cleanup()
                        vod_tmp_dir = tempfile.TemporaryDirectory(prefix="pcso_vod_")
                        log("Completed VOD detected; downloading local replay via yt-dlp for drop-free scanning...")
                        vod_path = download_vod_file(
                            args.url,
                            Path(vod_tmp_dir.name),
                            cookies_file=cookies_file,
                        )
                        cap = cv2.VideoCapture(str(vod_path))
                        if not cap.isOpened():
                            raise RuntimeError(f"Failed to open downloaded replay file: {vod_path}")
                        if replay_seek_sec > 0:
                            cap.set(cv2.CAP_PROP_POS_MSEC, replay_seek_sec * 1000.0)
                            log(f"Seeked local replay to {replay_seek_sec:.0f}s.")
                        size_mb = vod_path.stat().st_size / (1024 * 1024)
                        log(f"Scanning local replay ({size_mb:.1f} MB) at {args.interval}s video steps...")
                    elif shutil.which("ffmpeg"):
                        live_pipe = LivePipeCapture(
                            youtube_url=args.url,
                            width=target_w,
                            height=target_h,
                            interval=args.interval,
                            cookies_file=cookies_file,
                        )
                        if not live_pipe.wait_first_frame(timeout_sec=25.0):
                            live_pipe.close()
                            live_pipe = None
                            raise RuntimeError("yt-dlp/ffmpeg live pipe produced no frames within 25s.")
                        live_pipe_seq = -1
                        log(f"Connected to live yt-dlp+ffmpeg pipe ({target_w}x{target_h}, 1 frame/{args.interval}s).")
                    else:
                        cap = open_capture(candidates)
                        log(f"Connected to live HLS stream. Sampling 1 frame every {args.interval}s.")
                    reconnect_backoff = 2.0
                except Exception as exc:
                    log(f"[WARN] Stream connection failed: {exc}. Retrying in {reconnect_backoff:.0f}s...")
                    time.sleep(reconnect_backoff)
                    reconnect_backoff = min(30.0, reconnect_backoff * 2.0)
                    continue

            frame: Optional[np.ndarray] = None
            if live_pipe is not None:
                time.sleep(args.interval)
                if not _RUNNING:
                    break
                has_new, latest_frame, new_seq, pipe_eof = live_pipe.read_latest(live_pipe_seq)
                if pipe_eof and not has_new:
                    log("[WARN] Live pipe ended/dropped. Reconnecting...")
                    release_streams()
                    time.sleep(reconnect_backoff)
                    reconnect_backoff = min(30.0, reconnect_backoff * 2.0)
                    continue
                if not has_new or latest_frame is None:
                    continue
                live_pipe_seq = new_seq
                frame = latest_frame
            elif cap is not None:
                if is_replay:
                    raw_fps = cap.get(cv2.CAP_PROP_FPS)
                    stream_fps = raw_fps if 5.0 <= raw_fps <= 120.0 else 30.0
                    steps = max(1, int(round(stream_fps * args.interval)))
                    grab_ok = True
                    for _ in range(steps):
                        if not _RUNNING or not cap.grab():
                            grab_ok = False
                            break
                else:
                    next_sample_at = time.monotonic() + args.interval
                    grab_ok = True
                    while _RUNNING and time.monotonic() < next_sample_at:
                        if not cap.grab():
                            grab_ok = False
                            break
                        time.sleep(0.01)

                if not _RUNNING:
                    break

                if not grab_ok:
                    if is_replay:
                        log(f"Reached end of VOD replay ({replay_seek_sec:.0f}s / {vod_duration_sec:.0f}s). Exiting cleanly.")
                        break
                    log("[WARN] Stream frame grab failed (drop/EOF). Reconnecting...")
                    release_streams()
                    time.sleep(reconnect_backoff)
                    reconnect_backoff = min(30.0, reconnect_backoff * 2.0)
                    continue

                ok, retrieved = cap.retrieve()
                if not ok or retrieved is None:
                    if is_replay:
                        log(f"Reached end of VOD replay ({replay_seek_sec:.0f}s / {vod_duration_sec:.0f}s). Exiting cleanly.")
                        break
                    log("[WARN] Failed to retrieve decoded frame. Reconnecting...")
                    release_streams()
                    continue
                frame = retrieved

                if is_replay:
                    pos_msec = cap.get(cv2.CAP_PROP_POS_MSEC)
                    if pos_msec > 0:
                        replay_seek_sec = pos_msec / 1000.0
                    else:
                        replay_seek_sec += args.interval

            if frame is None:
                continue

            frame_idx += 1
            frames_since_heartbeat += 1
            # Skip periodic slow EasyOCR badge fallback whenever all 9 games have templates loaded
            allow_ocr_fallback = len(badge_templates) < 9

            diag_frame: Dict[str, Any] = {}
            process_frame(
                frame=frame,
                config=config,
                reader=reader,
                tracker=tracker,
                draw_date=draw_date,
                draw_time=draw_time,
                webhook_url=webhook_url,
                api_token=api_token,
                dry_run=args.dry_run,
                debug_dir=debug_dir,
                badge_templates=badge_templates,
                allow_ocr_badge_fallback=allow_ocr_fallback,
                diag=diag_frame,
            )
            last_diag = diag_frame

            now_mono = time.monotonic()
            if now_mono - last_heartbeat_at >= 15.0:
                pos_info = f" @ {int(replay_seek_sec // 60):02d}:{int(replay_seek_sec % 60):02d}" if is_replay else ""
                tpl_info = last_diag.get("best_tpl", "none")
                res_info = last_diag.get("input_res", "?")
                active_info = last_diag.get("active_game", "none")
                log(
                    f"Heartbeat: {frames_since_heartbeat} frames/15s ({res_info}{pos_info}) | "
                    f"top_badge={tpl_info} | active={active_info}"
                )
                frames_since_heartbeat = 0
                last_heartbeat_at = now_mono
    finally:
        release_streams()
        if vod_tmp_dir is not None:
            vod_tmp_dir.cleanup()
        log("Stream OCR watcher stopped.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
