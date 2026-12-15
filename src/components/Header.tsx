import { RefreshCw } from "lucide-react";
import { PageView } from "../types/lotto";

interface HeaderProps {
  activePage: PageView;
  onNavigate: (page: PageView, anchor?: string) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export function Header({
  activePage,
  onNavigate,
  onRefresh,
  isRefreshing,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-blue-900/20 bg-[#0038A8] text-white shadow-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-3.5">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate("home");
          }}
          className="text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Lotto Result Today
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-blue-100">
          <a
            href="/#today-results"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("home", "today-results");
            }}
            className={`hover:text-[#FCD116] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
              activePage === "home" ? "text-white font-semibold" : ""
            }`}
          >
            Today&apos;s Results
          </a>
          <a
            href="/#number-checker"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("home", "number-checker");
            }}
            className="hover:text-[#FCD116] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Number Checker
          </a>
          <a
            href="/#draw-history"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("home", "draw-history");
            }}
            className="hover:text-[#FCD116] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Result History
          </a>
          <a
            href="/#draw-guide"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("home", "draw-guide");
            }}
            className="hover:text-[#FCD116] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Draw Schedule
          </a>
          <a
            href="/about"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("about");
            }}
            className={`hover:text-[#FCD116] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
              activePage === "about" ? "text-[#FCD116] font-semibold" : ""
            }`}
          >
            About
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 rounded-lg bg-[#FCD116] px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FCD116]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>{isRefreshing ? "Updating" : "Refresh Results"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
