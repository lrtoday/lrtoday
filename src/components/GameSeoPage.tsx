import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, Image as ImageIcon } from "lucide-react";
import { DrawRecord, DrawTime, PCSO_GAMES } from "../types/lotto";
import {
  ALL_DEDICATED_ROUTES,
  SeoRouteMeta,
  getSeoPathForGame,
} from "../types/seoRoutes";
import { ADSTERRA_ZONES, AdBanner, useIsDesktop } from "./AdSlot";
import { HistoryTable } from "./HistoryTable";
import { NumberChecker } from "./NumberChecker";

interface GameSeoPageProps {
  route: SeoRouteMeta;
  latestByGame: Record<string, DrawRecord>;
  recentDraws: DrawRecord[];
  snapshotVersion?: string;
  loading: boolean;
  onSelectCard: (draw: DrawRecord) => void;
  onNavigatePath: (path: string) => void;
}

const DAILY_SLOTS: Array<{ time: DrawTime; label: string }> = [
  { time: "2PM", label: "2:00 PM" },
  { time: "5PM", label: "5:00 PM" },
  { time: "9PM", label: "9:00 PM" },
];

function getManilaDateOffset(daysAgo = 0): string {
  const now = new Date();
  const target = new Date(now.getTime() - daysAgo * 86400 * 1000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(target);
}

export function GameSeoPage({
  route,
  latestByGame,
  recentDraws,
  snapshotVersion = "",
  loading,
  onSelectCard,
  onNavigatePath,
}: GameSeoPageProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [yesterdayApiDraws, setYesterdayApiDraws] = useState<DrawRecord[] | null>(
    null
  );
  const isWideMobile = useIsDesktop(520);
  const isTabletOrDesktop = useIsDesktop(768);
  const isLargeDesktop = useIsDesktop(1024);

  const todayManila = useMemo(() => getManilaDateOffset(0), []);
  const yesterdayManila = useMemo(() => getManilaDateOffset(1), []);

  const gameMeta = useMemo(
    () => PCSO_GAMES.find((g) => g.code === route.gameCode),
    [route.gameCode]
  );

  // For /lotto-result-yesterday, ensure we also pull yesterday's complete list via /api/history
  useEffect(() => {
    if (route.page !== "yesterday") {
      setYesterdayApiDraws(null);
      return;
    }
    const controller = new AbortController();
    fetch(`/api/history?page=1&days=3&q=${encodeURIComponent(yesterdayManila)}`, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { draws?: DrawRecord[] } | null) => {
        if (data && Array.isArray(data.draws)) {
          setYesterdayApiDraws(data.draws);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [route.page, yesterdayManila]);

  const yesterdayDraws = useMemo(() => {
    if (route.page !== "yesterday") return [];
    const pool = yesterdayApiDraws ?? recentDraws;
    return pool.filter((d) => d.draw_date === yesterdayManila);
  }, [route.page, yesterdayApiDraws, recentDraws, yesterdayManila]);

  const gameTodaySlots = useMemo(() => {
    if (!gameMeta) return [];
    return DAILY_SLOTS.map((slot) => ({
      ...slot,
      draw: recentDraws.find(
        (d) =>
          d.game_code === gameMeta.code &&
          d.draw_date === todayManila &&
          d.draw_time === slot.time
      ),
    }));
  }, [gameMeta, recentDraws, todayManila]);

  const latestSingleDraw = gameMeta ? latestByGame[gameMeta.code] : undefined;

  return (
    <div className="pb-12">
      {/* Breadcrumb & Back */}
      <section className="mx-auto max-w-6xl px-6 pt-6 pb-8">
        <nav
          aria-label="Breadcrumb"
          className="mb-4 flex items-center gap-2 text-xs font-semibold text-slate-500"
        >
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigatePath("/");
            }}
            className="inline-flex items-center gap-1.5 text-[#0038A8] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>All Today&apos;s Results</span>
          </a>
          <span>/</span>
          <span className="text-slate-700">{route.shortLabel}</span>
        </nav>

        {/* Dedicated SEO Hero Card */}
        <div className="rounded-2xl bg-gradient-to-r from-[#002366] via-[#0038A8] to-[#002B7F] p-6 md:p-8 text-white shadow-sm">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl flex-1">
              <p className="text-xs font-semibold tracking-wide text-[#FCD116]">
                {route.eyebrow}
              </p>
              <h1 className="mt-2 text-3xl md:text-4xl font-extrabold tracking-tight text-white text-balance">
                {route.h1}
              </h1>
              <p className="mt-3 text-sm md:text-base text-blue-100 leading-relaxed">
                {route.intro}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-mono text-blue-100">
                <span className="rounded-md bg-white/10 px-3 py-1.5 font-bold text-[#FCD116]">
                  Date:{" "}
                  {route.page === "yesterday" ? yesterdayManila : todayManila}
                </span>
                {gameMeta && (
                  <span className="rounded-md bg-white/10 px-3 py-1.5 font-semibold">
                    {gameMeta.minJackpotOrPrize}
                  </span>
                )}
              </div>
            </div>

            {isLargeDesktop && (
              <div className="shrink-0 flex justify-end">
                <AdBanner
                  key={`hero-300x250-${route.path}`}
                  adKey={ADSTERRA_ZONES.RECT_300x250.adKey}
                  width={ADSTERRA_ZONES.RECT_300x250.width}
                  height={ADSTERRA_ZONES.RECT_300x250.height}
                  scriptSrc={ADSTERRA_ZONES.RECT_300x250.scriptSrc}
                  bare
                />
              </div>
            )}
          </div>
        </div>

        {/* Dedicated Draw Result Board */}
        {route.page === "yesterday" ? (
          <div className="mt-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-extrabold text-slate-900">
                Complete Draws for {yesterdayManila}
              </h2>
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePath("/");
                }}
                className="text-xs font-bold text-[#0038A8] hover:underline"
              >
                View Today&apos;s Draws &rarr;
              </a>
            </div>

            {loading && yesterdayDraws.length === 0 ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-32 rounded-2xl border border-slate-200 bg-white animate-pulse"
                  />
                ))}
              </div>
            ) : yesterdayDraws.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
                No draws were recorded for {yesterdayManila} (major PCSO holiday break or pending update). Browse full draw history below.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {yesterdayDraws.map((draw) => {
                  const meta = PCSO_GAMES.find((g) => g.code === draw.game_code);
                  const balls = draw.numbers.split("-");
                  return (
                    <article
                      key={`${draw.game_code}-${draw.draw_date}-${draw.draw_time}`}
                      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
                    >
                      <div
                        className={`${
                          meta?.headerBg ?? "bg-[#0038A8]"
                        } px-5 py-3 text-white flex items-center justify-between`}
                      >
                        <a
                          href={getSeoPathForGame(draw.game_code)}
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigatePath(getSeoPathForGame(draw.game_code));
                          }}
                          className="font-extrabold text-base hover:underline"
                        >
                          {meta?.name ?? draw.game_code}
                        </a>
                        <span className="font-mono text-xs font-bold text-[#FCD116]">
                          {draw.draw_time} Draw
                        </span>
                      </div>
                      <div className="p-5 flex items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {balls.map((ball, i) => (
                            <span
                              key={`${draw.game_code}-${draw.draw_time}-${i}-${ball}`}
                              className={`inline-flex h-11 w-11 items-center justify-center rounded-full ${
                                meta?.ballBg ??
                                "bg-gradient-to-br from-[#FCD116] to-[#EAB308]"
                              } ${
                                meta?.ballText ?? "text-slate-950"
                              } font-mono text-lg font-extrabold tabular-nums shadow-sm`}
                            >
                              {ball}
                            </span>
                          ))}
                        </div>
                        {draw.card_key && (
                          <button
                            type="button"
                            onClick={() => onSelectCard(draw)}
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-[#0038A8] hover:bg-blue-100 cursor-pointer shrink-0"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            <span>Card</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : gameMeta && (gameMeta.code === "3D" || gameMeta.code === "2D") ? (
          <div className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div
              className={`${gameMeta.headerBg} px-6 py-4 text-white flex items-center justify-between`}
            >
              <div>
                <h2 className="text-lg font-extrabold">
                  {gameMeta.name} — {todayManila}
                </h2>
                <p className="text-xs text-white/85">{gameMeta.schedule}</p>
              </div>
              <span className="font-mono text-lg font-extrabold text-[#FCD116]">
                {gameMeta.code}
              </span>
            </div>
            <div className="divide-y divide-slate-100 px-6 py-4">
              {gameTodaySlots.map((slot) => {
                const balls = slot.draw ? slot.draw.numbers.split("-") : [];
                return (
                  <div
                    key={slot.time}
                    className="flex flex-wrap items-center justify-between gap-4 py-3.5"
                  >
                    <span className="w-24 rounded-md bg-slate-100 px-3 py-1.5 text-center font-mono text-xs font-bold text-slate-800">
                      {slot.label}
                    </span>

                    <div className="flex flex-1 flex-wrap items-center gap-3">
                      {slot.draw
                        ? balls.map((ball, i) => (
                            <span
                              key={`${slot.time}-${i}-${ball}`}
                              className={`inline-flex h-13 w-13 sm:h-14 sm:w-14 items-center justify-center rounded-full ${gameMeta.ballBg} ${gameMeta.ballText} font-mono text-2xl font-extrabold tabular-nums shadow-sm ring-2 ring-slate-900/10`}
                            >
                              {ball}
                            </span>
                          ))
                        : Array.from({ length: gameMeta.ballCount }).map(
                            (_, idx) => (
                              <span
                                key={`${slot.time}-empty-${idx}`}
                                className="inline-flex h-13 w-13 sm:h-14 sm:w-14 items-center justify-center rounded-full border-2 border-dashed border-slate-300 bg-slate-50 font-mono text-xl font-bold text-slate-400"
                              >
                                ?
                              </span>
                            )
                          )}
                    </div>

                    {slot.draw?.card_key ? (
                      <button
                        type="button"
                        onClick={() => onSelectCard(slot.draw!)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#0038A8] hover:bg-blue-100 cursor-pointer"
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>Result Card</span>
                      </button>
                    ) : (
                      <span className="text-xs font-medium text-slate-400">
                        {slot.draw ? "Posted" : "Waiting"}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : gameMeta ? (
          <div className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div
              className={`${gameMeta.headerBg} px-6 py-4 text-white flex items-center justify-between`}
            >
              <div>
                <h2 className="text-lg font-extrabold">{gameMeta.name} Latest Draw</h2>
                <p className="text-xs text-white/85 font-mono">
                  {latestSingleDraw
                    ? `${latestSingleDraw.draw_date} · ${latestSingleDraw.draw_time} Draw`
                    : gameMeta.schedule}
                </p>
              </div>
              <span className="font-mono text-lg font-extrabold text-[#FCD116]">
                {gameMeta.code}
              </span>
            </div>
            <div className="p-6">
              {latestSingleDraw ? (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    {latestSingleDraw.numbers.split("-").map((ball, i) => (
                      <span
                        key={`${gameMeta.code}-${i}-${ball}`}
                        className={`inline-flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full ${gameMeta.ballBg} ${gameMeta.ballText} font-mono text-2xl sm:text-3xl font-extrabold tabular-nums shadow-sm ring-2 ring-slate-900/10`}
                      >
                        {ball}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <span className="text-xs font-medium text-slate-500">
                        {gameMeta.category === "jackpot"
                          ? "Estimated Jackpot"
                          : "Prize Pool"}
                      </span>
                      <p className="font-mono text-lg font-extrabold text-[#CE1126]">
                        {latestSingleDraw.jackpot ?? gameMeta.minJackpotOrPrize}
                      </p>
                    </div>
                    {latestSingleDraw.card_key && (
                      <button
                        type="button"
                        onClick={() => onSelectCard(latestSingleDraw)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-[#0038A8] hover:bg-blue-100 cursor-pointer"
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>Result Card</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-600">
                  Loading latest {gameMeta.name} winning numbers...
                </p>
              )}
            </div>
          </div>
        ) : null}
      </section>

      {/* High-Viewability Ad Slot Below Today's/Yesterday's Numbers */}
      {isTabletOrDesktop ? (
        <AdBanner
          key={`seo-728x90-${route.path}`}
          adKey={ADSTERRA_ZONES.LEADER_728x90.adKey}
          width={ADSTERRA_ZONES.LEADER_728x90.width}
          height={ADSTERRA_ZONES.LEADER_728x90.height}
          scriptSrc={ADSTERRA_ZONES.LEADER_728x90.scriptSrc}
          className="pb-6"
        />
      ) : (
        <AdBanner
          key={`seo-300x250-mobile-${route.path}`}
          adKey={ADSTERRA_ZONES.RECT_300x250.adKey}
          width={ADSTERRA_ZONES.RECT_300x250.width}
          height={ADSTERRA_ZONES.RECT_300x250.height}
          scriptSrc={ADSTERRA_ZONES.RECT_300x250.scriptSrc}
          className="pb-6"
        />
      )}

      {/* Pre-selected Number Checker */}
      <NumberChecker
        latestByGame={latestByGame}
        initialGame={gameMeta?.code ?? "3D"}
      />

      {/* Mid-page 468x60 Ad Banner */}
      {isWideMobile && (
        <AdBanner
          key={`seo-468x60-${route.path}`}
          adKey={ADSTERRA_ZONES.BANNER_468x60.adKey}
          width={ADSTERRA_ZONES.BANNER_468x60.width}
          height={ADSTERRA_ZONES.BANNER_468x60.height}
          scriptSrc={ADSTERRA_ZONES.BANNER_468x60.scriptSrc}
          className="py-4"
        />
      )}

      {/* Pre-filtered Draw History */}
      <HistoryTable
        draws={recentDraws}
        snapshotVersion={snapshotVersion}
        loading={loading}
        onSelectCard={onSelectCard}
        initialGameFilter={gameMeta?.code ?? "ALL"}
      />

      {/* Tablet 300x250 fallback */}
      {isTabletOrDesktop && !isLargeDesktop && (
        <AdBanner
          key={`seo-300x250-tablet-${route.path}`}
          adKey={ADSTERRA_ZONES.RECT_300x250.adKey}
          width={ADSTERRA_ZONES.RECT_300x250.width}
          height={ADSTERRA_ZONES.RECT_300x250.height}
          scriptSrc={ADSTERRA_ZONES.RECT_300x250.scriptSrc}
          className="pb-6"
        />
      )}

      {/* Prize Structure, Game FAQ & Internal Links */}
      <section className="mx-auto max-w-6xl px-6 py-10 border-t border-slate-200 space-y-10">
        {route.prizeBreakdown.length > 0 && gameMeta && (
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="bg-[#0038A8] px-6 py-4 text-white">
              <h2 className="text-lg font-extrabold">
                {gameMeta.name} Prize Guide &amp; Schedule
              </h2>
              <p className="text-xs text-blue-100 mt-0.5">{gameMeta.schedule}</p>
            </div>
            <div className="divide-y divide-slate-100">
              {route.prizeBreakdown.map((tier) => (
                <div
                  key={tier.match}
                  className="flex items-center justify-between px-6 py-3.5 text-sm"
                >
                  <span className="font-semibold text-slate-800">{tier.match}</span>
                  <span className="font-mono font-bold text-[#CE1126]">
                    {tier.prize}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {route.faqs.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-xl font-extrabold text-slate-900">
              Frequently Asked Questions
            </h2>
            {route.faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-slate-900 hover:bg-slate-50 cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-sm text-slate-600 leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div>
          <h2 className="text-lg font-extrabold text-slate-900 mb-3">
            Check Other PCSO Lotto Results Today
          </h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
            {ALL_DEDICATED_ROUTES.filter((r) => r.path !== route.path).map((r) => (
              <a
                key={r.path}
                href={r.path}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePath(r.path);
                }}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 hover:border-[#0038A8] hover:text-[#0038A8] transition-colors"
              >
                <span>{r.shortLabel}</span>
                <ArrowRight className="h-3.5 w-3.5 opacity-60" />
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
