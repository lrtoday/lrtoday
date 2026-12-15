import { useCallback, useEffect, useState } from "react";
import { CardModal } from "./components/CardModal";
import { DrawBoard } from "./components/DrawBoard";
import { Header } from "./components/Header";
import { HistoryTable } from "./components/HistoryTable";
import { InfoPages } from "./components/InfoPages";
import { NumberChecker } from "./components/NumberChecker";
import { SeoContentSection } from "./components/SeoContentSection";
import { DrawRecord, PageView, SnapshotPayload } from "./types/lotto";

function pageFromLocation(): PageView {
  const path = window.location.pathname.replace(/\/+$/, "").toLowerCase();
  if (path === "/about") return "about";
  if (path === "/contact") return "contact";
  if (path === "/privacy-policy" || path === "/privacy") return "privacy";
  if (path === "/terms" || path === "/disclaimer") return "terms";

  const cleanHash = window.location.hash.replace(/^#/, "").toLowerCase();
  if (cleanHash === "about") return "about";
  if (cleanHash === "contact") return "contact";
  if (cleanHash === "privacy-policy" || cleanHash === "privacy") return "privacy";
  if (cleanHash === "terms" || cleanHash === "disclaimer") return "terms";
  return "home";
}

const PAGE_SEO: Record<PageView, { title: string; path: string }> = {
  home: {
    title: "Lotto Result Today – PCSO Swertres, EZ2, 6/58, 6/55, 6/49 Live Results",
    path: "/",
  },
  about: {
    title: "About Us – Lotto Result Today",
    path: "/about",
  },
  contact: {
    title: "Contact Us – Lotto Result Today",
    path: "/contact",
  },
  privacy: {
    title: "Privacy Policy – Lotto Result Today",
    path: "/privacy-policy",
  },
  terms: {
    title: "Terms of Use & Disclaimer – Lotto Result Today",
    path: "/terms",
  },
};

export default function App() {
  const [activePage, setActivePage] = useState<PageView>(() =>
    pageFromLocation()
  );
  const [snapshot, setSnapshot] = useState<SnapshotPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCardDraw, setSelectedCardDraw] = useState<DrawRecord | null>(null);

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
    const seo = PAGE_SEO[activePage];
    document.title = seo.title;
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      canonical.setAttribute("href", `https://lottoresulttoday.pages.dev${seo.path}`);
    }
  }, [activePage]);

  useEffect(() => {
    const onLocationChange = () => {
      const next = pageFromLocation();
      setActivePage(next);
      if (next !== "home") {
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

  const handleNavigate = (page: PageView, anchor?: string) => {
    setActivePage(page);
    if (page === "home") {
      if (anchor) {
        window.history.pushState(null, "", `/#${anchor}`);
        setTimeout(() => {
          document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth" });
        }, 50);
      } else {
        window.history.pushState(null, "", "/");
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }

    const pathMap: Record<Exclude<PageView, "home">, string> = {
      about: "/about",
      contact: "/contact",
      privacy: "/privacy-policy",
      terms: "/terms",
    };
    window.history.pushState(null, "", pathMap[page]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] text-slate-900">
      <Header
        activePage={activePage}
        onNavigate={handleNavigate}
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
            />

            <NumberChecker latestByGame={snapshot?.latest_by_game ?? {}} />

            <HistoryTable
              draws={snapshot?.recent_draws ?? []}
              snapshotVersion={snapshot?.generated_at ?? ""}
              loading={loading}
              onSelectCard={(draw) => setSelectedCardDraw(draw)}
            />

            <SeoContentSection />
          </>
        ) : (
          <InfoPages
            page={activePage}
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
                    href="#today-results"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNavigate("home", "today-results");
                    }}
                    className="hover:text-white hover:underline"
                  >
                    Swertres 3D &amp; EZ2 2D Result Today
                  </a>
                </li>
                <li>
                  <a
                    href="#today-results"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNavigate("home", "today-results");
                    }}
                    className="hover:text-white hover:underline"
                  >
                    6/58, 6/55, 6/49, 6/45 &amp; 6/42 Results
                  </a>
                </li>
                <li>
                  <a
                    href="#draw-history"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNavigate("home", "draw-history");
                    }}
                    className="hover:text-white hover:underline"
                  >
                    Lotto Result Yesterday &amp; History
                  </a>
                </li>
                <li>
                  <a
                    href="#number-checker"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNavigate("home", "number-checker");
                    }}
                    className="hover:text-white hover:underline"
                  >
                    Lotto Winning Number Checker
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
            <span>&copy; {new Date().getFullYear()} Lotto Result Today (lottoresulttoday.pages.dev)</span>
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
