import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Image as ImageIcon, Search } from "lucide-react";
import { DrawRecord, PCSO_GAMES } from "../types/lotto";

interface HistoryTableProps {
  draws: DrawRecord[];
  snapshotVersion?: string;
  loading: boolean;
  onSelectCard: (draw: DrawRecord) => void;
  initialGameFilter?: string;
}

interface HistoryApiResponse {
  draws: DrawRecord[];
  page: number;
  total_pages: number;
  total_dates: number;
  page_dates: string[];
}

const DAYS_PER_PAGE = 2;

export function HistoryTable({
  draws,
  snapshotVersion = "",
  loading,
  onSelectCard,
  initialGameFilter = "ALL",
}: HistoryTableProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [gameFilter, setGameFilter] = useState(initialGameFilter);
  const [currentPage, setCurrentPage] = useState(1);
  const [remoteData, setRemoteData] = useState<HistoryApiResponse | null>(null);
  const [remoteLoading, setRemoteLoading] = useState(false);

  useEffect(() => {
    setGameFilter(initialGameFilter);
    setCurrentPage(1);
  }, [initialGameFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const controller = new AbortController();
    setRemoteLoading(true);

    const params = new URLSearchParams({
      page: String(currentPage),
      days: String(DAYS_PER_PAGE),
      game: gameFilter,
      q: debouncedQuery,
    });
    if (snapshotVersion) {
      params.set("v", snapshotVersion);
    }

    fetch(`/api/history?${params.toString()}`, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    })
      .then((res) => (res.ok ? (res.json() as Promise<HistoryApiResponse>) : null))
      .then((data) => {
        if (data && Array.isArray(data.draws)) {
          setRemoteData(data);
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setRemoteLoading(false);
        }
      });

    return () => controller.abort();
  }, [currentPage, gameFilter, debouncedQuery, snapshotVersion]);

  // Fallback local 2-day slice from initial snapshot before /api/history resolves
  const localFallback = useMemo(() => {
    const q = debouncedQuery.toLowerCase();
    const filtered = draws.filter((row) => {
      if (gameFilter !== "ALL" && row.game_code !== gameFilter) return false;
      if (!q) return true;
      return (
        row.game_code.toLowerCase().includes(q) ||
        row.draw_date.toLowerCase().includes(q) ||
        row.numbers.toLowerCase().includes(q) ||
        row.draw_time.toLowerCase().includes(q)
      );
    });
    const dates = Array.from(new Set(filtered.map((r) => r.draw_date))).sort((a, b) =>
      b.localeCompare(a)
    );
    const totalPages = Math.max(1, Math.ceil(dates.length / DAYS_PER_PAGE));
    const safePage = Math.min(currentPage, totalPages);
    const pageDates = dates.slice((safePage - 1) * DAYS_PER_PAGE, safePage * DAYS_PER_PAGE);
    const allowed = new Set(pageDates);
    return {
      draws: filtered.filter((r) => allowed.has(r.draw_date)),
      page: safePage,
      total_pages: totalPages,
      total_dates: dates.length,
      page_dates: pageDates,
    };
  }, [draws, gameFilter, debouncedQuery, currentPage]);

  const activeData = remoteData ?? localFallback;
  const paginatedDraws = activeData.draws;
  const safePage = activeData.page;
  const totalPages = activeData.total_pages;
  const pageDates = activeData.page_dates;

  const pageRangeLabel = useMemo(() => {
    if (pageDates.length === 0) return "";
    if (pageDates.length === 1) return pageDates[0];
    return `${pageDates[0]} & ${pageDates[pageDates.length - 1]}`;
  }, [pageDates]);

  const visiblePageNumbers = useMemo(() => {
    const maxButtons = 5;
    if (totalPages <= maxButtons) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const half = Math.floor(maxButtons / 2);
    let start = Math.max(1, safePage - half);
    const end = Math.min(totalPages, start + maxButtons - 1);
    if (end - start + 1 < maxButtons) {
      start = Math.max(1, end - maxButtons + 1);
    }
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  }, [safePage, totalPages]);

  const showSkeleton = loading || (remoteLoading && !remoteData);

  return (
    <section id="draw-history" className="mx-auto max-w-6xl px-6 py-10 border-t border-slate-200">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            PCSO Lotto Result History (3D Swertres, EZ2, 6/58 &amp; 6/49)
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Browse yesterday&apos;s lotto results and past 2PM, 5PM, and 9PM winning combinations (2 days per page).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search date or numbers..."
              aria-label="Search lotto result history"
              className="w-56 rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none"
            />
          </div>

          <select
            value={gameFilter}
            onChange={(e) => {
              setGameFilter(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter history by game"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#0038A8] focus:outline-none"
          >
            <option value="ALL">All PCSO Games</option>
            {PCSO_GAMES.map((g) => (
              <option key={g.code} value={g.code}>
                {g.code} · {g.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-[#0038A8] text-xs font-semibold text-white">
              <th className="py-3.5 px-4">Draw Date</th>
              <th className="py-3.5 px-4">Time</th>
              <th className="py-3.5 px-4">Lotto Game</th>
              <th className="py-3.5 px-4">Winning Numbers</th>
              <th className="py-3.5 px-4">Jackpot Prize</th>
              <th className="py-3.5 px-4 text-right">Result Card</th>
            </tr>
          </thead>
          <tbody className={`divide-y divide-slate-100 text-sm transition-opacity ${remoteLoading ? "opacity-60" : ""}`}>
            {showSkeleton ? (
              Array.from({ length: 4 }).map((_, i) => (
                <tr key={i} className="h-12 animate-pulse">
                  <td className="px-4 py-2.5"><div className="h-3 w-20 rounded bg-slate-200" /></td>
                  <td className="px-4 py-2.5"><div className="h-3 w-10 rounded bg-slate-200" /></td>
                  <td className="px-4 py-2.5"><div className="h-3 w-12 rounded bg-slate-200" /></td>
                  <td className="px-4 py-2.5"><div className="h-3 w-36 rounded bg-slate-200" /></td>
                  <td className="px-4 py-2.5"><div className="h-3 w-24 rounded bg-slate-200" /></td>
                  <td className="px-4 py-2.5 text-right"><div className="ml-auto h-3 w-14 rounded bg-slate-200" /></td>
                </tr>
              ))
            ) : paginatedDraws.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 px-4 text-center text-sm text-slate-500">
                  No draw results found for the current filter.
                </td>
              </tr>
            ) : (
              paginatedDraws.map((row) => (
                <tr
                  key={`${row.game_code}-${row.draw_date}-${row.draw_time}`}
                  className="h-12 hover:bg-blue-50/50 transition-colors"
                >
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                    {row.draw_date}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                    {row.draw_time}
                  </td>
                  <td className="px-4 py-2.5 text-xs font-bold text-[#0038A8] whitespace-nowrap">
                    {row.game_code}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-base font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
                    {row.numbers}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs font-semibold text-[#CE1126] tabular-nums whitespace-nowrap">
                    {row.jackpot ?? "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    {row.card_key ? (
                      <button
                        type="button"
                        onClick={() => onSelectCard(row)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#0038A8] hover:text-[#CE1126] cursor-pointer"
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>View Card</span>
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {!showSkeleton && activeData.total_dates > 0 && (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-600 font-mono tabular-nums">
            Showing {pageRangeLabel} · Page {safePage} of {totalPages} ({paginatedDraws.length} draws)
          </p>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, Math.min(p, totalPages) - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </button>

            {visiblePageNumbers.map((pageNum) => (
              <button
                key={pageNum}
                type="button"
                onClick={() => setCurrentPage(pageNum)}
                className={`min-w-8 rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                  pageNum === safePage
                    ? "bg-[#0038A8] text-white"
                    : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {pageNum}
              </button>
            ))}

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, Math.min(p, totalPages) + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
