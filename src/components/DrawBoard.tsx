import { type ReactNode, useMemo, useState } from "react";
import { ArrowRight, Image as ImageIcon } from "lucide-react";
import { DrawRecord, DrawTime, PCSO_GAMES } from "../types/lotto";
import { ALL_DEDICATED_ROUTES, getSeoPathForGame } from "../types/seoRoutes";

interface DrawBoardProps {
  latestByGame: Record<string, DrawRecord>;
  recentDraws: DrawRecord[];
  loading: boolean;
  onSelectCard: (draw: DrawRecord) => void;
  onNavigatePath?: (path: string) => void;
  heroAd?: ReactNode;
}

type TimeFilter = "ALL" | DrawTime;
type CategoryFilter = "all" | "digit" | "jackpot";

const DAILY_SLOTS: Array<{ time: DrawTime; label: string }> = [
  { time: "2PM", label: "2:00 PM" },
  { time: "5PM", label: "5:00 PM" },
  { time: "9PM", label: "9:00 PM" },
];

function getManilaTodayDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function DrawBoard({
  latestByGame,
  recentDraws,
  loading,
  onSelectCard,
  onNavigatePath,
  heroAd,
}: DrawBoardProps) {
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");

  const todayManila = useMemo(() => getManilaTodayDate(), []);

  const filteredGames = useMemo(() => {
    return PCSO_GAMES.filter((g) => {
      if (categoryFilter !== "all" && g.category !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [categoryFilter]);

  const resolveDrawForGame = (gameCode: string): DrawRecord | undefined => {
    if (timeFilter === "ALL") {
      return latestByGame[gameCode];
    }
    return recentDraws.find(
      (d) => d.game_code === gameCode && d.draw_time === timeFilter
    );
  };

  const resolveTodaySlotDraw = (
    gameCode: string,
    drawTime: DrawTime
  ): DrawRecord | undefined => {
    return recentDraws.find(
      (d) =>
        d.game_code === gameCode &&
        d.draw_date === todayManila &&
        d.draw_time === drawTime
    );
  };

  return (
    <section id="today-results" className="mx-auto max-w-6xl px-6 pt-8 pb-10">
      {/* Yoast-aligned H1 Hero Banner in PCSO Royal Blue + Crimson + Gold */}
      <div className="rounded-2xl bg-gradient-to-r from-[#002366] via-[#0038A8] to-[#002B7F] p-6 md:p-8 text-white shadow-sm">
        <div
          className={`flex flex-col gap-6 lg:flex-row lg:justify-between ${
            heroAd ? "lg:items-center" : "lg:items-end"
          }`}
        >
          <div className="max-w-2xl flex-1">
            <p className="text-xs font-semibold tracking-wide text-[#FCD116]">
              Philippines Official Draw Coverage · 2:00 PM · 5:00 PM · 9:00 PM
            </p>
            <h1 className="mt-2 text-3xl md:text-4xl font-extrabold tracking-tight text-white text-balance">
              Lotto Result Today – PCSO 2PM, 5PM &amp; 9PM Live Results
            </h1>
            <p className="mt-3 text-sm md:text-base text-blue-100 leading-relaxed">
              View the latest <strong>PCSO lotto result today</strong> including{" "}
              <strong>Swertres 3D result today</strong>, <strong>EZ2 2D result today</strong>,{" "}
              4D, 6D, Ultra Lotto 6/58, Grand Lotto 6/55, Super Lotto 6/49, Mega Lotto 6/45, and Lotto 6/42 winning numbers and jackpot prizes.
            </p>

            {heroAd && (
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1 rounded-lg bg-white/10 p-1">
                  {(["ALL", "2PM", "5PM", "9PM"] as TimeFilter[]).map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setTimeFilter(tf)}
                      className={`px-3.5 py-2 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        timeFilter === tf
                          ? "bg-[#FCD116] text-slate-950 shadow-sm"
                          : "text-white hover:bg-white/10"
                      }`}
                    >
                      {tf === "ALL" ? "All Draws" : tf}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 rounded-lg bg-white/10 p-1">
                  {(
                    [
                      { id: "all", label: "All Games" },
                      { id: "digit", label: "3D / 2D / 4D" },
                      { id: "jackpot", label: "Major 6/XX" },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={`px-3.5 py-2 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        categoryFilter === cat.id
                          ? "bg-[#CE1126] text-white shadow-sm"
                          : "text-white hover:bg-white/10"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {heroAd ? (
            <div className="shrink-0 flex justify-center lg:justify-end">
              {heroAd}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div className="flex items-center gap-1 rounded-lg bg-white/10 p-1">
                {(["ALL", "2PM", "5PM", "9PM"] as TimeFilter[]).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setTimeFilter(tf)}
                    className={`px-3.5 py-2 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      timeFilter === tf
                        ? "bg-[#FCD116] text-slate-950 shadow-sm"
                        : "text-white hover:bg-white/10"
                    }`}
                  >
                    {tf === "ALL" ? "All Draws" : tf}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-white/10 p-1">
                {(
                  [
                    { id: "all", label: "All Games" },
                    { id: "digit", label: "3D / 2D / 4D" },
                    { id: "jackpot", label: "Major 6/XX" },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`px-3.5 py-2 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      categoryFilter === cat.id
                        ? "bg-[#CE1126] text-white shadow-sm"
                        : "text-white hover:bg-white/10"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Dedicated SEO Game & Yesterday Quick Links */}
      <nav aria-label="PCSO Lotto Game Pages" className="mt-5 flex flex-wrap items-center gap-2">
        {ALL_DEDICATED_ROUTES.map((route) => (
          <a
            key={route.path}
            href={route.path}
            onClick={(e) => {
              if (onNavigatePath) {
                e.preventDefault();
                onNavigatePath(route.path);
              }
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#0038A8] hover:text-[#0038A8] transition-colors whitespace-nowrap"
          >
            <span>{route.shortLabel}</span>
            <ArrowRight className="h-3 w-3 opacity-60" />
          </a>
        ))}
      </nav>

      {/* Big Result Numbers Grid */}
      {loading ? (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-52 rounded-2xl border border-slate-200 bg-white overflow-hidden animate-pulse"
            >
              <div className="h-14 bg-slate-200" />
              <div className="p-6 flex gap-3">
                <div className="h-14 w-14 rounded-full bg-slate-200" />
                <div className="h-14 w-14 rounded-full bg-slate-200" />
                <div className="h-14 w-14 rounded-full bg-slate-200" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          {filteredGames.map((game) => {
            const isDaily3Slot = game.code === "3D" || game.code === "2D";

            if (isDaily3Slot) {
              const visibleSlots =
                timeFilter === "ALL"
                  ? DAILY_SLOTS
                  : DAILY_SLOTS.filter((s) => s.time === timeFilter);

              return (
                <article
                  key={game.code}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-shadow hover:shadow-md"
                >
                  <div className={`${game.headerBg} px-6 py-4 text-white flex items-center justify-between gap-4`}>
                    <div>
                      <h2 className="text-lg font-extrabold tracking-tight text-white">
                        <a
                          href={getSeoPathForGame(game.code)}
                          onClick={(e) => {
                            if (onNavigatePath) {
                              e.preventDefault();
                              onNavigatePath(getSeoPathForGame(game.code));
                            }
                          }}
                          className="hover:underline underline-offset-4"
                        >
                          {game.name}
                        </a>
                      </h2>
                      <p className="mt-0.5 text-xs text-white/85 font-mono tabular-nums">
                        {todayManila} · {timeFilter === "ALL" ? "2PM, 5PM & 9PM Draws" : `${timeFilter} Draw`}
                      </p>
                    </div>
                    <a
                      href={getSeoPathForGame(game.code)}
                      onClick={(e) => {
                        if (onNavigatePath) {
                          e.preventDefault();
                          onNavigatePath(getSeoPathForGame(game.code));
                        }
                      }}
                      className="font-mono text-base font-extrabold tracking-wide text-[#FCD116] tabular-nums shrink-0 hover:underline"
                    >
                      {game.code}
                    </a>
                  </div>

                  <div className="px-6 py-4 flex-1 flex flex-col justify-between">
                    <div className="divide-y divide-slate-100">
                      {visibleSlots.map((slot) => {
                        const slotDraw = resolveTodaySlotDraw(game.code, slot.time);
                        const slotBalls = slotDraw ? slotDraw.numbers.split("-") : [];

                        return (
                          <div
                            key={`${game.code}-${slot.time}`}
                            className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1"
                          >
                            <div className="w-20 shrink-0">
                              <span className="inline-block rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-700 tabular-nums">
                                {slot.label}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2.5 flex-1">
                              {slotDraw
                                ? slotBalls.map((ball, i) => (
                                    <span
                                      key={`${game.code}-${slot.time}-${i}-${ball}`}
                                      className={`inline-flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full ${game.ballBg} ${game.ballText} font-mono text-xl sm:text-2xl font-extrabold tabular-nums shadow-sm ring-2 ring-slate-900/10`}
                                    >
                                      {ball}
                                    </span>
                                  ))
                                : Array.from({ length: game.ballCount }).map((_, idx) => (
                                    <span
                                      key={`${game.code}-${slot.time}-empty-${idx}`}
                                      className="inline-flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border-2 border-dashed border-slate-300 bg-slate-50 font-mono text-lg font-bold text-slate-400"
                                    >
                                      ?
                                    </span>
                                  ))}
                            </div>

                            <div className="shrink-0 text-right">
                              {slotDraw && slotDraw.card_key ? (
                                <button
                                  type="button"
                                  onClick={() => onSelectCard(slotDraw)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-[#0038A8] hover:bg-blue-100 transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  <ImageIcon className="h-3.5 w-3.5" />
                                  <span>Card</span>
                                </button>
                              ) : (
                                <span className="text-xs font-medium text-slate-400">
                                  {slotDraw ? "Posted" : "Waiting"}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                      <span className="font-medium text-slate-500">Prize Info</span>
                      <span className="font-mono text-sm font-extrabold text-[#CE1126] tabular-nums">
                        {game.minJackpotOrPrize}
                      </span>
                    </div>
                  </div>
                </article>
              );
            }

            const draw = resolveDrawForGame(game.code);
            const balls = draw ? draw.numbers.split("-") : [];

            return (
              <article
                key={game.code}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-shadow hover:shadow-md"
              >
                {/* Recognizable PCSO Game Header Band */}
                <div className={`${game.headerBg} px-6 py-4 text-white flex items-center justify-between gap-4`}>
                  <div>
                    <h2 className="text-lg font-extrabold tracking-tight text-white">
                      <a
                        href={getSeoPathForGame(game.code)}
                        onClick={(e) => {
                          if (onNavigatePath) {
                            e.preventDefault();
                            onNavigatePath(getSeoPathForGame(game.code));
                          }
                        }}
                        className="hover:underline underline-offset-4"
                      >
                        {game.name}
                      </a>
                    </h2>
                    <p className="mt-0.5 text-xs text-white/85">
                      {draw ? (
                        <span className="font-mono tabular-nums">
                          {draw.draw_date} · {draw.draw_time} Draw
                        </span>
                      ) : (
                        <span>{game.schedule}</span>
                      )}
                    </p>
                  </div>
                  <a
                    href={getSeoPathForGame(game.code)}
                    onClick={(e) => {
                      if (onNavigatePath) {
                        e.preventDefault();
                        onNavigatePath(getSeoPathForGame(game.code));
                      }
                    }}
                    className="font-mono text-base font-extrabold tracking-wide text-[#FCD116] tabular-nums shrink-0 hover:underline"
                  >
                    {game.code}
                  </a>
                </div>

                {/* Big Catchy Winning Numbers */}
                <div className="px-6 py-6 flex-1 flex flex-col justify-center">
                  {draw ? (
                    <>
                      <div className="flex flex-wrap items-center gap-3">
                        {balls.map((ball, i) => (
                          <span
                            key={`${game.code}-${i}-${ball}`}
                            className={`inline-flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full ${game.ballBg} ${game.ballText} font-mono text-2xl sm:text-3xl font-extrabold tabular-nums shadow-sm ring-2 ring-slate-900/10`}
                          >
                            {ball}
                          </span>
                        ))}
                      </div>

                      <div className="mt-5 flex flex-wrap items-baseline justify-between gap-2 border-t border-slate-100 pt-4">
                        <div>
                          <span className="text-xs font-medium text-slate-500">
                            {game.category === "jackpot" ? "Estimated Jackpot Prize" : "Prize Info"}
                          </span>
                          <p className="font-mono text-base sm:text-lg font-extrabold text-[#CE1126] tabular-nums">
                            {draw.jackpot ?? game.minJackpotOrPrize}
                          </p>
                        </div>

                        {draw.card_key && (
                          <button
                            type="button"
                            onClick={() => onSelectCard(draw)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#0038A8] hover:bg-blue-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            <span>Result Card</span>
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="py-4">
                      <div className="flex flex-wrap items-center gap-3">
                        {Array.from({ length: game.ballCount }).map((_, idx) => (
                          <span
                            key={`${game.code}-empty-${idx}`}
                            className="inline-flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-slate-300 bg-slate-50 font-mono text-xl font-bold text-slate-400"
                          >
                            ?
                          </span>
                        ))}
                      </div>
                      <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                        <span>Waiting for official {game.schedule} draw result</span>
                        <span className="font-semibold text-slate-700">{game.minJackpotOrPrize}</span>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
