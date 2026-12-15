#!/usr/bin/env python3
"""
Backfill previous Philippine PCSO lotto results into Lotto Result Today (/api/publish).

Scrapes the official PCSO search results table (https://www.pcso.gov.ph/SearchLottoResult.aspx)
via ASP.NET WebForms POST, or imports a locally saved HTML/CSV file (--from-html / --from-csv)
if the PCSO site blocks automated requests in your region.
"""

import argparse
import csv
import os
import re
import sys
import time
from datetime import datetime, timedelta
from html.parser import HTMLParser
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import pytz
import requests

try:
    from curl_cffi import requests as cffi_requests  # type: ignore
except ImportError:
    cffi_requests = None

from stream_ocr import (
    generate_summary_card_b64,
    load_bot_env,
    parse_and_validate,
    publish_to_webhook,
)

PCSO_SEARCH_URL = "https://www.pcso.gov.ph/SearchLottoResult.aspx"
MANILA_TZ = pytz.timezone("Asia/Manila")

BROWSER_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}


class _WebFormsParser(HTMLParser):
    """Parse ASP.NET hidden inputs, <select> options, and result <table> rows."""

    def __init__(self) -> None:
        super().__init__()
        self.hidden_inputs: Dict[str, str] = {}
        self.submit_inputs: List[Tuple[str, str]] = []
        self.selects: Dict[str, List[Tuple[str, str]]] = {}
        self._current_select: Optional[str] = None
        self._current_option_val: Optional[str] = None
        self._current_option_text: List[str] = []

        self.tables: List[Tuple[str, List[List[str]]]] = []
        self._in_table = False
        self._table_id = ""
        self._current_rows: List[List[str]] = []
        self._current_row: List[str] = []
        self._in_cell = False
        self._cell_parts: List[str] = []

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        t = tag.lower()

        if t == "input":
            input_type = attr_map.get("type", "").lower()
            name = attr_map.get("name", "")
            if input_type == "hidden" and name:
                self.hidden_inputs[name] = attr_map.get("value", "")
            elif input_type == "submit" and name:
                self.submit_inputs.append((name, attr_map.get("value", "Search Lotto")))

        elif t == "select":
            name = attr_map.get("name") or attr_map.get("id") or ""
            if name:
                self._current_select = name
                self.selects.setdefault(name, [])

        elif t == "option" and self._current_select is not None:
            self._current_option_val = attr_map.get("value", "")
            self._current_option_text = []

        elif t == "table":
            self._in_table = True
            self._table_id = attr_map.get("id", "")
            self._current_rows = []

        elif t == "tr" and self._in_table:
            self._current_row = []

        elif t in ("td", "th") and self._in_table:
            self._in_cell = True
            self._cell_parts = []

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()

        if t == "option" and self._current_select is not None:
            text = "".join(self._current_option_text).strip()
            val = self._current_option_val if self._current_option_val is not None else text
            self.selects[self._current_select].append((val, text))
            self._current_option_val = None
            self._current_option_text = []

        elif t == "select":
            self._current_select = None

        elif t in ("td", "th") and self._in_cell:
            cell_text = re.sub(r"\s+", " ", "".join(self._cell_parts)).strip()
            self._current_row.append(cell_text)
            self._in_cell = False
            self._cell_parts = []

        elif t == "tr" and self._in_table:
            if self._current_row:
                self._current_rows.append(self._current_row)
            self._current_row = []

        elif t == "table" and self._in_table:
            if self._current_rows:
                self.tables.append((self._table_id, self._current_rows))
            self._in_table = False
            self._table_id = ""
            self._current_rows = []

    def handle_data(self, data: str) -> None:
        if self._current_option_val is not None:
            self._current_option_text.append(data)
        if self._in_cell:
            self._cell_parts.append(data)


def _match_option_value(
    options: List[Tuple[str, str]],
    candidates: List[str],
) -> str:
    """Find best matching <option value> for month/day/year candidates."""
    norm_candidates = [c.strip().lower() for c in candidates]
    for val, text in options:
        if val.strip().lower() in norm_candidates or text.strip().lower() in norm_candidates:
            return val
    return candidates[0]


def fetch_pcso_html(start_dt: datetime, end_dt: datetime, timeout: int = 25) -> str:
    """GET SearchLottoResult.aspx, read ASP.NET ViewState & dropdowns, then POST search."""
    if cffi_requests is not None:
        session: Any = cffi_requests.Session(impersonate="chrome")
    else:
        session = requests.Session()
        session.headers.update(BROWSER_HEADERS)

    resp_get = session.get(PCSO_SEARCH_URL, timeout=timeout)
    if resp_get.status_code == 403:
        raise RuntimeError(
            "pcso.gov.ph returned 403 (Cloudflare protection). "
            "Quick fix (15 sec): Open https://www.pcso.gov.ph/SearchLottoResult.aspx in your browser, "
            "select your Start/End dates, click 'Search Lotto', press Ctrl+S to save as pcso.html inside python_bot, "
            "then run: .\\.venv\\Scripts\\python.exe backfill_results.py --from-html pcso.html --dry-run"
        )
    resp_get.raise_for_status()

    parser = _WebFormsParser()
    parser.feed(resp_get.text)

    if "__VIEWSTATE" not in parser.hidden_inputs:
        raise RuntimeError(
            "PCSO page did not return ASP.NET __VIEWSTATE (possible anti-bot challenge). "
            "Open https://www.pcso.gov.ph/SearchLottoResult.aspx in your browser, search, "
            "save the page (Ctrl+S) as pcso.html, and run with --from-html pcso.html."
        )

    payload: Dict[str, str] = dict(parser.hidden_inputs)

    def pick(select_suffix: str, candidates: List[str]) -> Optional[Tuple[str, str]]:
        for name, opts in parser.selects.items():
            if select_suffix in name:
                return name, _match_option_value(opts, candidates)
        return None

    s_month_name = start_dt.strftime("%B")
    e_month_name = end_dt.strftime("%B")
    mappings = [
        ("ddlStartMonth", [s_month_name, str(start_dt.month), f"{start_dt.month:02d}"]),
        ("ddlStartDay", [str(start_dt.day), f"{start_dt.day:02d}"]),
        ("ddlStartYear", [str(start_dt.year)]),
        ("ddlEndMonth", [e_month_name, str(end_dt.month), f"{end_dt.month:02d}"]),
        ("ddlEndDay", [str(end_dt.day), f"{end_dt.day:02d}"]),
        ("ddlEndYear", [str(end_dt.year)]),
        ("ddlSelectGame", ["0", "All Games"]),
    ]

    for suffix, cands in mappings:
        resolved = pick(suffix, cands)
        if resolved:
            field_name, field_val = resolved
            payload[field_name] = field_val

    search_btn = next(
        ((n, v) for n, v in parser.submit_inputs if "btnSearch" in n or "Search" in v),
        ("ctl00$ctl00$cphContainer$cpContent$btnSearch", "Search Lotto"),
    )
    payload[search_btn[0]] = search_btn[1]
    payload.setdefault("__EVENTTARGET", "")
    payload.setdefault("__EVENTARGUMENT", "")

    resp_post = session.post(
        PCSO_SEARCH_URL,
        data=payload,
        headers={**BROWSER_HEADERS, "Referer": PCSO_SEARCH_URL},
        timeout=timeout,
    )
    if resp_post.status_code == 403:
        raise RuntimeError(
            "pcso.gov.ph blocked automated POST with 403. "
            "Open https://www.pcso.gov.ph/SearchLottoResult.aspx in your browser, click 'Search Lotto', "
            "save the page (Ctrl+S) as pcso.html inside python_bot, and run with --from-html pcso.html."
        )
    resp_post.raise_for_status()
    return resp_post.text


def normalize_game_and_time(raw_game: str) -> Optional[Tuple[str, str]]:
    """Map PCSO table game name to (game_code, draw_time)."""
    u = re.sub(r"\s+", " ", raw_game.upper()).strip()

    draw_time = "9PM"
    if "2PM" in u or "2:00" in u or "14:00" in u:
        draw_time = "2PM"
    elif "5PM" in u or "5:00" in u or "17:00" in u:
        draw_time = "5PM"
    elif "9PM" in u or "9:00" in u or "21:00" in u:
        draw_time = "9PM"

    if "6/58" in u or "ULTRA" in u:
        return "6/58", "9PM"
    if "6/55" in u or "GRAND" in u:
        return "6/55", "9PM"
    if "6/49" in u or "SUPER" in u:
        return "6/49", "9PM"
    if "6/45" in u or "MEGA" in u:
        return "6/45", "9PM"
    if "6/42" in u:
        return "6/42", "9PM"
    if "6D" in u or "6-DIGIT" in u:
        return "6D", "9PM"
    if "4D" in u or "4-DIGIT" in u:
        return "4D", "9PM"
    if "3D" in u or "SWERTRES" in u:
        return "3D", draw_time
    if "2D" in u or "EZ2" in u:
        return "2D", draw_time
    return None


def normalize_draw_date(raw_date: str) -> Optional[str]:
    """Parse MM/DD/YYYY, YYYY-MM-DD, or Month DD, YYYY into YYYY-MM-DD."""
    cleaned = raw_date.strip()
    for fmt in ("%m/%d/%Y", "%Y-%m-%d", "%m-%d-%Y", "%b %d, %Y", "%B %d, %Y"):
        try:
            return datetime.strptime(cleaned, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return None


def normalize_jackpot(game_code: str, raw_jackpot: str) -> Optional[str]:
    """Return 'PHP X,XXX.XX' for jackpot/4D/6D games when positive, else None."""
    if game_code in ("2D", "3D"):
        return None
    cleaned = re.sub(r"[^0-9.]", "", raw_jackpot or "")
    if not cleaned:
        return None
    try:
        val = float(cleaned)
    except ValueError:
        return None
    if val <= 0:
        return None
    return f"PHP {val:,.2f}"


def parse_rows_from_html(html: str) -> List[Dict[str, Any]]:
    """Extract normalized draw records from PCSO HTML tables."""
    parser = _WebFormsParser()
    parser.feed(html)

    target_rows: List[List[str]] = []
    for table_id, rows in parser.tables:
        if "GridView1" in table_id:
            target_rows = rows
            break
        if rows and len(rows[0]) >= 3:
            header_joined = " ".join(rows[0]).upper()
            if "LOTTO GAME" in header_joined and "COMBINATION" in header_joined:
                target_rows = rows

    return _normalize_table_rows(target_rows)


def parse_rows_from_csv(csv_path: Path) -> List[Dict[str, Any]]:
    """Extract normalized draw records from a CSV export."""
    with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.reader(f)
        rows = [row for row in reader if row]
    return _normalize_table_rows(rows)


def _normalize_table_rows(rows: List[List[str]]) -> List[Dict[str, Any]]:
    records: List[Dict[str, Any]] = []
    seen_keys: set[Tuple[str, str, str]] = set()

    for row in rows:
        if len(row) < 3:
            continue
        first_cell = row[0].upper()
        if "LOTTO GAME" in first_cell or "GAME" == first_cell.strip():
            continue

        parsed_game = normalize_game_and_time(row[0])
        if not parsed_game:
            continue
        game_code, draw_time = parsed_game

        valid_nums = parse_and_validate(game_code, row[1])
        draw_date = normalize_draw_date(row[2])
        if not valid_nums or not draw_date:
            continue

        key = (game_code, draw_date, draw_time)
        if key in seen_keys:
            continue
        seen_keys.add(key)

        raw_prize = row[3] if len(row) > 3 else ""
        jackpot = normalize_jackpot(game_code, raw_prize)

        records.append(
            {
                "game_code": game_code,
                "draw_date": draw_date,
                "draw_time": draw_time,
                "numbers": valid_nums,
                "jackpot": jackpot,
            }
        )

    # Sort oldest -> newest so latest_by_game always finishes on the newest draw
    time_order = {"2PM": 1, "5PM": 2, "9PM": 3}
    records.sort(key=lambda r: (r["draw_date"], time_order.get(r["draw_time"], 0), r["game_code"]))
    return records


def post_backfill_batch(
    backfill_url: str,
    api_token: str,
    batch: List[Dict[str, Any]],
    rebuild_snapshot: bool,
    dry_run: bool = False,
) -> bool:
    """POST up to 100 draws at once to /api/backfill for ultra-fast multi-year imports."""
    if dry_run:
        first = batch[0]
        last = batch[-1]
        print(
            f"[DRY-RUN] Would batch POST {len(batch)} draws to {backfill_url} "
            f"({first['draw_date']} .. {last['draw_date']}, rebuild={rebuild_snapshot})"
        )
        return True

    headers = {
        "Authorization": f"Bearer {api_token}",
        "Content-Type": "application/json",
    }
    payload = {
        "draws": [{**r, "source": "pcso_backfill"} for r in batch],
        "rebuild_snapshot": rebuild_snapshot,
    }
    for attempt in range(1, 4):
        try:
            resp = requests.post(backfill_url, json=payload, headers=headers, timeout=30)
            if 200 <= resp.status_code < 300:
                return True
            print(
                f"[WARN] Backfill batch HTTP {resp.status_code} (attempt {attempt}/3): {resp.text[:200]}",
                file=sys.stderr,
            )
            if resp.status_code in (400, 401, 403, 404):
                return False
        except requests.RequestException as exc:
            print(f"[WARN] Backfill batch failed (attempt {attempt}/3): {exc}", file=sys.stderr)
        time.sleep(2 * attempt)
    return False


def _merge_and_sort_records(groups: List[List[Dict[str, Any]]]) -> List[Dict[str, Any]]:
    dedup: Dict[Tuple[str, str, str], Dict[str, Any]] = {}
    for recs in groups:
        for r in recs:
            key = (r["game_code"], r["draw_date"], r["draw_time"])
            dedup[key] = r
    merged = list(dedup.values())
    time_order = {"2PM": 1, "5PM": 2, "9PM": 3}
    merged.sort(key=lambda r: (r["draw_date"], time_order.get(r["draw_time"], 0), r["game_code"]))
    return merged


def main() -> int:
    load_bot_env()

    parser = argparse.ArgumentParser(
        description="Backfill previous PCSO draw results into Lotto Result Today (/api/publish & /api/backfill)."
    )
    parser.add_argument(
        "--days",
        type=int,
        default=14,
        help="Number of past days to scrape from pcso.gov.ph (default: 14).",
    )
    parser.add_argument(
        "--start-date",
        default=None,
        help="Optional start date YYYY-MM-DD (overrides --days).",
    )
    parser.add_argument(
        "--end-date",
        default=None,
        help="Optional end date YYYY-MM-DD (default: today Asia/Manila).",
    )
    parser.add_argument(
        "--from-html",
        nargs="+",
        default=None,
        help="Parse one or more locally saved SearchLottoResult.aspx HTML files (e.g. 2023.html 2024.html 2025.html 2026.html).",
    )
    parser.add_argument(
        "--from-csv",
        nargs="+",
        default=None,
        help="Parse one or more local CSV files with columns: Game, Combinations, Draw Date, Jackpot.",
    )
    parser.add_argument(
        "--from-dir",
        default=None,
        help="Parse all .html/.htm/.csv files inside a folder (ideal for multi-year PCSO exports).",
    )
    parser.add_argument(
        "--card-days",
        type=int,
        default=14,
        help="Generate 1200x630 PNG Result Cards for the most recent N days and fast-batch older draws (default: 14).",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=80,
        help="Batch size (max 100) for /api/backfill fast import (default: 80).",
    )
    parser.add_argument(
        "--no-cards",
        action="store_true",
        help="Skip all PNG card generation and upload every draw via fast /api/backfill batches.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print parsed draws without posting to WEBHOOK_URL.",
    )
    args = parser.parse_args()

    webhook_url = os.getenv("WEBHOOK_URL", "").strip()
    api_token = os.getenv("API_SECRET_TOKEN", "").strip()
    if not args.dry_run and (not webhook_url or not api_token):
        print(
            "[ERROR] WEBHOOK_URL and API_SECRET_TOKEN must be set in .env (or pass --dry-run).",
            file=sys.stderr,
        )
        return 1

    backfill_url = (
        webhook_url[:-len("/api/publish")] + "/api/backfill"
        if webhook_url.endswith("/api/publish")
        else webhook_url.rstrip("/") + "/api/backfill"
    )

    parsed_groups: List[List[Dict[str, Any]]] = []

    if args.from_dir:
        dir_path = Path(args.from_dir)
        if not dir_path.is_dir():
            print(f"[ERROR] Directory not found: {dir_path}", file=sys.stderr)
            return 1
        for p in sorted(dir_path.iterdir()):
            if p.is_file() and p.suffix.lower() in (".html", ".htm"):
                parsed_groups.append(parse_rows_from_html(p.read_text(encoding="utf-8", errors="ignore")))
            elif p.is_file() and p.suffix.lower() == ".csv":
                parsed_groups.append(parse_rows_from_csv(p))
    elif args.from_html:
        for raw_p in args.from_html:
            html_path = Path(raw_p)
            if not html_path.is_file():
                print(f"[ERROR] HTML file not found: {html_path}", file=sys.stderr)
                return 1
            parsed_groups.append(parse_rows_from_html(html_path.read_text(encoding="utf-8", errors="ignore")))
    elif args.from_csv:
        for raw_p in args.from_csv:
            csv_path = Path(raw_p)
            if not csv_path.is_file():
                print(f"[ERROR] CSV file not found: {csv_path}", file=sys.stderr)
                return 1
            parsed_groups.append(parse_rows_from_csv(csv_path))
    else:
        now_pht = datetime.now(MANILA_TZ)
        end_dt = (
            datetime.strptime(args.end_date, "%Y-%m-%d")
            if args.end_date
            else now_pht.replace(tzinfo=None)
        )
        start_dt = (
            datetime.strptime(args.start_date, "%Y-%m-%d")
            if args.start_date
            else end_dt - timedelta(days=max(1, args.days))
        )
        print(
            f"Fetching PCSO results ({start_dt.strftime('%Y-%m-%d')} to {end_dt.strftime('%Y-%m-%d')})..."
        )
        try:
            html = fetch_pcso_html(start_dt, end_dt)
        except Exception as exc:
            print(f"[ERROR] Failed to scrape pcso.gov.ph: {exc}", file=sys.stderr)
            return 1
        parsed_groups.append(parse_rows_from_html(html))

    records = _merge_and_sort_records(parsed_groups)
    if not records:
        print("[WARN] No valid PCSO draw rows found.")
        return 1

    print(
        f"Parsed {len(records)} unique valid draw(s) "
        f"({records[0]['draw_date']} .. {records[-1]['draw_date']})."
    )

    if args.no_cards or args.card_days <= 0:
        batch_records = records
        card_records: List[Dict[str, Any]] = []
    else:
        newest_dt = datetime.strptime(records[-1]["draw_date"], "%Y-%m-%d")
        card_cutoff = (newest_dt - timedelta(days=max(0, args.card_days - 1))).strftime("%Y-%m-%d")
        batch_records = [r for r in records if r["draw_date"] < card_cutoff]
        card_records = [r for r in records if r["draw_date"] >= card_cutoff]

    batch_size = max(1, min(100, args.batch_size))
    published_ok = 0

    if batch_records:
        total_batches = (len(batch_records) + batch_size - 1) // batch_size
        print(f"Fast batch uploading {len(batch_records)} historical draw(s) in {total_batches} batch(es)...")
        for b_idx in range(total_batches):
            chunk = batch_records[b_idx * batch_size : (b_idx + 1) * batch_size]
            is_final_batch = b_idx == total_batches - 1 and not card_records
            ok = post_backfill_batch(
                backfill_url=backfill_url,
                api_token=api_token,
                batch=chunk,
                rebuild_snapshot=is_final_batch,
                dry_run=args.dry_run,
            )
            if ok:
                published_ok += len(chunk)
                print(
                    f"[Batch {b_idx + 1}/{total_batches}] OK ({chunk[0]['draw_date']} .. {chunk[-1]['draw_date']}, {len(chunk)} draws)"
                )
            else:
                print(
                    f"[Batch {b_idx + 1}/{total_batches}] FAILED (check API_SECRET_TOKEN and deploy latest Cloudflare Pages).",
                    file=sys.stderr,
                )
                return 1
            if not args.dry_run:
                time.sleep(0.15)

    if card_records:
        print(f"Publishing {len(card_records)} recent draw(s) with 1200x630 Result Cards...")
        for idx, rec in enumerate(card_records, start=1):
            card_b64 = generate_summary_card_b64(
                game_code=rec["game_code"],
                combination=rec["numbers"],
                draw_date=rec["draw_date"],
                draw_time=rec["draw_time"],
                jackpot=rec["jackpot"],
            )
            payload: Dict[str, Any] = {
                "game_code": rec["game_code"],
                "draw_date": rec["draw_date"],
                "draw_time": rec["draw_time"],
                "numbers": rec["numbers"],
                "jackpot": rec["jackpot"],
                "source": "pcso_backfill",
                "card_image_base64": card_b64,
            }
            ok = publish_to_webhook(webhook_url, api_token, payload, dry_run=args.dry_run)
            if ok:
                published_ok += 1
                print(
                    f"[Card {idx}/{len(card_records)}] OK: {rec['draw_date']} {rec['draw_time']} {rec['game_code']} -> {rec['numbers']}"
                )
            else:
                print(
                    f"[Card {idx}/{len(card_records)}] FAILED: {rec['draw_date']} {rec['draw_time']} {rec['game_code']}",
                    file=sys.stderr,
                )
                if idx == 1:
                    return 1
            if not args.dry_run:
                time.sleep(0.15)

    print(f"Done. Successfully processed {published_ok}/{len(records)} draw(s).")
    return 0 if published_ok == len(records) else 1


if __name__ == "__main__":
    raise SystemExit(main())
