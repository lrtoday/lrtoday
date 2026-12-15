import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    atOptions?: {
      key: string;
      format: string;
      height: number;
      width: number;
      params: Record<string, unknown>;
    };
  }
}

let atOptionsQueue: Promise<void> = Promise.resolve();

function enqueueAtOptionsScript(task: () => Promise<void>): void {
  atOptionsQueue = atOptionsQueue.then(task, task);
}

export function useIsDesktop(breakpointPx = 768): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= breakpointPx : true
  );

  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${breakpointPx}px)`);
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [breakpointPx]);

  return isDesktop;
}

export const ADSTERRA_ZONES = {
  RECT_300x250: {
    adKey: "2b3f19f2520979c88fc417e17a58a6bd",
    width: 300,
    height: 250,
    scriptSrc: "https://bicea.org/22/2b3f19f2520979c88fc417e17a58a6bd",
  },
  LEADER_728x90: {
    adKey: "c9df4b52038afc5f339e9b47233b1569",
    width: 728,
    height: 90,
    scriptSrc: "https://bicea.org/22/c9df4b52038afc5f339e9b47233b1569",
  },
  BANNER_468x60: {
    adKey: "b772120f93b5f49d83da1ff6d5ce59a2",
    width: 468,
    height: 60,
    scriptSrc: "https://bicea.org/22/b772120f93b5f49d83da1ff6d5ce59a2",
  },
} as const;

interface AdBannerProps {
  adKey: string;
  width: number;
  height: number;
  scriptSrc: string;
  className?: string;
  bare?: boolean;
}

export function AdBanner({
  adKey,
  width,
  height,
  scriptSrc,
  className = "",
  bare = false,
}: AdBannerProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const host = hostRef.current;
    if (!host) return;

    enqueueAtOptionsScript(
      () =>
        new Promise<void>((resolve) => {
          if (cancelled || !hostRef.current) {
            resolve();
            return;
          }

          hostRef.current.innerHTML = "";
          window.atOptions = {
            key: adKey,
            format: "iframe",
            height,
            width,
            params: {},
          };

          const script = document.createElement("script");
          script.setAttribute("data-cfasync", "false");
          script.src = scriptSrc;

          const finish = () => {
            window.clearTimeout(timeoutId);
            resolve();
          };
          const timeoutId = window.setTimeout(finish, 4000);

          script.onload = finish;
          script.onerror = finish;

          hostRef.current.appendChild(script);
        })
    );

    return () => {
      cancelled = true;
      if (host) {
        host.innerHTML = "";
      }
    };
  }, [adKey, width, height, scriptSrc]);

  const sizeClass =
    width === 728 && height === 90
      ? "w-[728px] min-h-[90px]"
      : width === 468 && height === 60
      ? "w-[468px] min-h-[60px]"
      : "w-[300px] min-h-[250px]";

  const card = (
    <div
      className={`flex flex-col items-center justify-center rounded-xl ${
        bare
          ? "border border-white/15 bg-white/95 p-2 shadow-md"
          : "border border-slate-200/80 bg-white/80 py-3 px-2 shadow-2xs"
      }`}
    >
      <span className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
        Advertisement
      </span>
      <div
        ref={hostRef}
        className={`flex max-w-full items-center justify-center overflow-hidden ${sizeClass}`}
      />
    </div>
  );

  if (bare) {
    return <div className={className}>{card}</div>;
  }

  return <div className={`mx-auto max-w-6xl px-4 sm:px-6 ${className}`}>{card}</div>;
}

interface AdNativeProps {
  containerId: string;
  scriptSrc: string;
  className?: string;
}

export function AdNativeBanner({
  containerId,
  scriptSrc,
  className = "",
}: AdNativeProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    wrapper.innerHTML = "";
    const container = document.createElement("div");
    container.id = containerId;

    const script = document.createElement("script");
    script.async = true;
    script.setAttribute("fetchpriority", "high");
    script.setAttribute("data-cfasync", "false");
    script.src = scriptSrc;

    wrapper.appendChild(script);
    wrapper.appendChild(container);

    return () => {
      wrapper.innerHTML = "";
    };
  }, [containerId, scriptSrc]);

  return (
    <div className={`mx-auto max-w-6xl px-4 sm:px-6 ${className}`}>
      <div className="rounded-xl border border-slate-200/80 bg-white/80 p-3 sm:p-4 shadow-2xs">
        <div className="mb-2 text-center text-[10px] font-semibold uppercase tracking-widest text-slate-400">
          Sponsored
        </div>
        <div ref={wrapperRef} className="w-full overflow-hidden" />
      </div>
    </div>
  );
}
