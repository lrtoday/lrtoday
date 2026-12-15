import { useCallback, useEffect, useState } from "react";
import { ADSTERRA_ZONES, AdBanner, useIsDesktop } from "./components/AdSlot";
import { CardModal } from "./components/CardModal";
import { DrawBoard } from "./components/DrawBoard";
import { GameSeoPage } from "./components/GameSeoPage";
import { Header } from "./components/Header";
import { HistoryTable } from "./components/HistoryTable";
import { InfoPages } from "./components/InfoPages";
import { NumberChecker } from "./components/NumberChecker";
import { SeoContentSection } from "./components/SeoContentSection";
import { DrawRecord, PageView, SnapshotPayload } from "./types/lotto";
import { SeoRouteMeta, findSeoRouteByPath } from "./types/seoRoutes";

interface RouteState {
  page: PageView;
  path: string;
  seoRoute?: SeoRouteMeta;
}

function routeFromLocation(): RouteState {
  const path = window.location.pathname.replace(/\/+$/, "").toLowerCase() || "/";
  const matched = findSeoRouteByPath(path);
  if (matched) {
    return { page: matched.page, path: matched.path, seoRoute: matched };
  }
  if (path === "/about") return { page: "about", path: "/about" };
  if (path === "/contact") return { page: "contact", path: "/contact" };
  if (path === "/privacy-policy" || path === "/privacy") {
    return { page: "privacy", path: "/privacy-policy" };
  }
  if (path === "/terms" || path === "/disclaimer") {
    return { page: "terms", path: "/terms" };
  }

  const cleanHash = window.location.hash.replace(/^#/, "").toLowerCase();
  if (cleanHash === "about") return { page: "about", path: "/about" };
  if (cleanHash === "contact") return { page: "contact", path: "/contact" };
  if (cleanHash === "privacy-policy" || cleanHash === "privacy") {
    return { page: "privacy", path: "/privacy-policy" };
  }
  if (cleanHash === "terms" || cleanHash === "disclaimer") {
    return { page: "terms", path: "/terms" };
  }
  return { page: "home", path: "/" };
}

const STATIC_PAGE_SEO: Record<
  "home" | "about" | "contact" | "privacy" | "terms",
  { title: string; description: string; path: string }
> = {
  home: {
    title: "Lotto Result Today – PCSO Swertres, EZ2, 6/58, 6/55, 6/49 Live Results",
    description:
      "Check the latest lotto result today in the Philippines for 2PM, 5PM, and 9PM draws: Swertres 3D, EZ2 2D, 4D, 6D, 6/58, 6/55, 6/49, 6/45, and 6/42.",
    path: "/",
  },
  about: {
    title: "About Us – Lotto Result Today",
    description:
      "Learn about Lotto Result Today, our mission to publish accurate Philippine PCSO 2PM, 5PM, and 9PM draw results, and important verification notices.",
    path: "/about",
  },
  contact: {
    title: "Contact Us – Lotto Result Today",
    description:
      "Contact the Lotto Result Today editorial team for questions, draw corrections, or feedback.",
    path: "/contact",
  },
  privacy: {
    title: "Privacy Policy – Lotto Result Today",
    description:
      "Read the Privacy Policy for Lotto Result Today (https://lottoresulttoday.online).",
    path: "/privacy-policy",
  },
  terms: {
    title: "Terms of Use & Disclaimer – Lotto Result Today",
    description:
      "Terms of Use and PCSO verification disclaimer for Lotto Result Today.",
    path: "/terms",
  },
};

export default function App() {
  const [routeState, setRouteState] = useState<RouteState>(() =>
    routeFromLocation()
  );
  const [snapshot, setSnapshot] = useState<SnapshotPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCardDraw, setSelectedCardDraw] = useState<DrawRecord | null>(null);
  const isWideMobile = useIsDesktop(520);
  const isTabletOrDesktop = useIsDesktop(768);
  const isLargeDesktop = useIsDesktop(1024);

  const activePage = routeState.page;

  const fetchResults = useCallback(async (manual = false) => {
    if (manual) {
      setIsRefreshing(true);
    }
    setError(null);
    try {
      const resp = await fetch("/api/results", {
        headers: { Accept: "application/json" },
        cache: manual ? "no-store" : "default",
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const data = (await resp.json()) as SnapshotPayload;
      setSnapshot(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load draw results"
      );
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchResults(false);
  }, [fetchResults]);

  useEffect(() => {
    const seo = routeState.seoRoute
      ? {
          title: routeState.seoRoute.title,
          description: routeState.seoRoute.description,
          path: routeState.seoRoute.path,
        }
      : STATIC_PAGE_SEO[
          activePage === "game" || activePage === "yesterday" ? "home" : activePage
        ];

    document.title = seo.title;
    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) {
      descMeta.setAttribute("content", seo.description);
    }
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      canonical.setAttribute("href", `https://lottoresulttoday.online${seo.path}`);
    }
  }, [activePage, routeState]);

  useEffect(() => {
    const onLocationChange = () => {
      const next = routeFromLocation();
      setRouteState(next);
      if (next.page !== "home") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    };
    window.addEventListener("popstate", onLocationChange);
    window.addEventListener("hashchange", onLocationChange);
    return () => {
      window.removeEventListener("popstate", onLocationChange);
      window.removeEventListener("hashchange", onLocationChange);
    };
  }, []);

  const handleNavigatePath = (targetPath: string) => {
    const clean = targetPath.replace(/\/+$/, "").toLowerCase() || "/";
    window.history.pushState(null, "", clean);
    setRouteState(routeFromLocation());
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleNavigate = (page: PageView, anchor?: string) => {
    if (page === "home") {
      if (anchor) {
        window.history.pushState(null, "", `/#${anchor}`);
        setRouteState({ page: "home", path: "/" });
        setTimeout(() => {
          document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth" });
        }, 50);
      } else {
        handleNavigatePath("/");
      }
      return;
    }

    if (page === "yesterday") {
      handleNavigatePath("/lotto-result-yesterday");
      return;
    }

    if (page === "game") {
      handleNavigatePath("/");
      return;
    }

    const pathMap: Record<"about" | "contact" | "privacy" | "terms", string> = {
      about: "/about",
      contact: "/contact",
      privacy: "/privacy-policy",
      terms: "/terms",
    };
    handleNavigatePath(pathMap[page]);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] text-slate-900">
      <Header
        activePage={activePage}
        activePath={routeState.path}
        onNavigate={handleNavigate}
        onNavigatePath={handleNavigatePath}
        onRefresh={() => void fetchResults(true)}
        isRefreshing={isRefreshing}
      />

      <main className="flex-1">
        {activePage === "home" ? (
          <>
            {error && (
              <div className="mx-auto max-w-6xl px-6 pt-6">
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                  Failed to load latest draw results ({error}). Please click Refresh Results.
                </div>
              </div>
            )}

            <DrawBoard
              latestByGame={snapshot?.latest_by_game ?? {}}
              recentDraws={snapshot?.recent_draws ?? []}
              loading={loading}
              onSelectCard={(draw) => setSelectedCardDraw(draw)}
              onNavigatePath={handleNavigatePath}
              heroAd={
                isLargeDesktop ? (
                  <AdBanner
                    key="banner-300x250-hero"
                    adKey={ADSTERRA_ZONES.RECT_300x250.adKey}
                    width={ADSTERRA_ZONES.RECT_300x250.width}
                    height={ADSTERRA_ZONES.RECT_300x250.height}
                    scriptSrc={ADSTERRA_ZONES.RECT_300x250.scriptSrc}
                    bare
                  />
                ) : undefined
              }
            />

            {isTabletOrDesktop ? (
              <AdBanner
                key="banner-728x90"
                adKey={ADSTERRA_ZONES.LEADER_728x90.adKey}
                width={ADSTERRA_ZONES.LEADER_728x90.width}
                height={ADSTERRA_ZONES.LEADER_728x90.height}
                scriptSrc={ADSTERRA_ZONES.LEADER_728x90.scriptSrc}
                className="pt-2 pb-4"
              />
            ) : (
              <AdBanner
                key="banner-300x250-mobile"
                adKey={ADSTERRA_ZONES.RECT_300x250.adKey}
                width={ADSTERRA_ZONES.RECT_300x250.width}
                height={ADSTERRA_ZONES.RECT_300x250.height}
                scriptSrc={ADSTERRA_ZONES.RECT_300x250.scriptSrc}
                className="pt-2 pb-4"
              />
            )}

            <NumberChecker latestByGame={snapshot?.latest_by_game ?? {}} />

            {isWideMobile && (
              <AdBanner
                key="banner-468x60"
                adKey={ADSTERRA_ZONES.BANNER_468x60.adKey}
                width={ADSTERRA_ZONES.BANNER_468x60.width}
                height={ADSTERRA_ZONES.BANNER_468x60.height}
                scriptSrc={ADSTERRA_ZONES.BANNER_468x60.scriptSrc}
                className="py-4"
              />
            )}

            <HistoryTable
              draws={snapshot?.recent_draws ?? []}
              snapshotVersion={snapshot?.generated_at ?? ""}
              loading={loading}
              onSelectCard={(draw) => setSelectedCardDraw(draw)}
            />

            {isTabletOrDesktop && !isLargeDesktop && (
              <AdBanner
                key="banner-300x250-tablet"
                adKey={ADSTERRA_ZONES.RECT_300x250.adKey}
                width={ADSTERRA_ZONES.RECT_300x250.width}
                height={ADSTERRA_ZONES.RECT_300x250.height}
                scriptSrc={ADSTERRA_ZONES.RECT_300x250.scriptSrc}
                className="pb-6"
              />
            )}

            <SeoContentSection />
          </>
        ) : routeState.seoRoute ? (
          <GameSeoPage
            route={routeState.seoRoute}
            latestByGame={snapshot?.latest_by_game ?? {}}
            recentDraws={snapshot?.recent_draws ?? []}
            snapshotVersion={snapshot?.generated_at ?? ""}
            loading={loading}
            onSelectCard={(draw) => setSelectedCardDraw(draw)}
            onNavigatePath={handleNavigatePath}
          />
        ) : (
          <InfoPages
            page={
              activePage === "about" ||
              activePage === "contact" ||
              activePage === "privacy" ||
              activePage === "terms"
                ? activePage
                : "about"
            }
            onBack={() => handleNavigate("home")}
            onNavigate={(p) => handleNavigate(p)}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-[#002366] text-blue-100">
        <div className="mx-auto max-w-6xl px-6 py-10">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            <div>
              <p className="text-base font-extrabold text-white">Lotto Result Today</p>
              <p className="mt-2 text-xs text-blue-200 leading-relaxed">
                Fast, reliable Philippine lotto result today coverage for 2:00 PM, 5:00 PM, and 9:00 PM PCSO draws. Verify winning tickets at authorized PCSO outlets.
              </p>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#FCD116]">
                Popular Draws
              </p>
              <ul className="mt-3 space-y-1.5 text-xs">
                <li>
                  <a
                    href="/swertres-result-today"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNavigatePath("/swertres-result-today");
                    }}
                    className="hover:text-white hover:underline"
                  >
                    Swertres 3D Result Today (2PM, 5PM, 9PM)
                  </a>
                </li>
                <li>
                  <a
                    href="/ez2-result-today"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNavigatePath("/ez2-result-today");
                    }}
                    className="hover:text-white hover:underline"
                  >
                    EZ2 2D Result Today (2PM, 5PM, 9PM)
                  </a>
                </li>
                <li>
                  <a
                    href="/lotto-result-yesterday"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNavigatePath("/lotto-result-yesterday");
                    }}
                    className="hover:text-white hover:underline"
                  >
                    Lotto Result Yesterday (All Draws)
                  </a>
                </li>
                <li>
                  <a
                    href="/6-58-lotto-result"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNavigatePath("/6-58-lotto-result");
                    }}
                    className="hover:text-white hover:underline"
                  >
                    Ultra Lotto 6/58 &amp; Major Jackpots
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#FCD116]">
                Information &amp; Policies
              </p>
              <ul className="mt-3 space-y-1.5 text-xs">
                <li>
                  <a
                    href="/about"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNavigate("about");
                    }}
                    className="hover:text-white hover:underline"
                  >
                    About Us
                  </a>
                </li>
                <li>
                  <a
                    href="/contact"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNavigate("contact");
                    }}
                    className="hover:text-white hover:underline"
                  >
                    Contact Us
                  </a>
                </li>
                <li>
                  <a
                    href="/privacy-policy"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNavigate("privacy");
                    }}
                    className="hover:text-white hover:underline"
                  >
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a
                    href="/terms"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNavigate("terms");
                    }}
                    className="hover:text-white hover:underline"
                  >
                    Terms &amp; Disclaimer
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 border-t border-blue-900 pt-5 flex flex-col gap-2 text-xs text-blue-300 sm:flex-row sm:items-center sm:justify-between">
            <span>&copy; {new Date().getFullYear()} Lotto Result Today (lottoresulttoday.online)</span>
            <span>Independent informational site · Not affiliated with PCSO</span>
          </div>
        </div>
      </footer>

      <CardModal
        draw={selectedCardDraw}
        onClose={() => setSelectedCardDraw(null)}
      />
    </div>
  );
}
