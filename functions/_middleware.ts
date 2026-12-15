interface Env {
  DB?: D1Database;
}

interface DrawRecord {
  game_code: string;
  draw_date: string;
  draw_time: string;
  numbers: string;
  jackpot: string | null;
}

interface SnapshotPayload {
  latest_by_game?: Record<string, DrawRecord>;
  recent_draws?: DrawRecord[];
}

interface RouteMeta {
  title: string;
  description: string;
  h1: string;
  gameCode?: string;
  isYesterday?: boolean;
}

const ROUTE_META: Record<string, RouteMeta> = {
  "/": {
    title: "Lotto Result Today – PCSO Swertres, EZ2, 6/58, 6/55, 6/49 Live Results",
    description:
      "Check the latest lotto result today in the Philippines for 2PM, 5PM, and 9PM draws: Swertres 3D, EZ2 2D, 4D, 6D, 6/58, 6/55, 6/49, 6/45, and 6/42.",
    h1: "Lotto Result Today – PCSO 2PM, 5PM & 9PM Live Results",
  },
  "/swertres-result-today": {
    title: "Swertres Result Today – PCSO 3D Lotto 2PM, 5PM & 9PM Results",
    description:
      "Check the latest Swertres result today (3D Lotto) in the Philippines for 2:00 PM, 5:00 PM, and 9:00 PM PCSO draws plus winning history and Rambolito prize guide.",
    h1: "Swertres 3D Result Today – 2PM, 5PM & 9PM",
    gameCode: "3D",
  },
  "/ez2-result-today": {
    title: "EZ2 Result Today – PCSO 2D Lotto 2PM, 5PM & 9PM Results",
    description:
      "View today's PCSO EZ2 result (2D Lotto) for 2:00 PM, 5:00 PM, and 9:00 PM draws, including winning combinations, ticket checker, and past 2D draw history.",
    h1: "EZ2 2D Result Today – 2PM, 5PM & 9PM",
    gameCode: "2D",
  },
  "/6-58-lotto-result": {
    title: "6/58 Lotto Result Today – Ultra Lotto 6/58 PCSO 9PM Draw",
    description:
      "Check the latest Ultra Lotto 6/58 result today, current jackpot prize, past 6/58 winning combinations, and Tuesday, Friday & Sunday 9PM draw updates.",
    h1: "Ultra Lotto 6/58 Result Today – 9PM Draw",
    gameCode: "6/58",
  },
  "/6-55-lotto-result": {
    title: "6/55 Lotto Result Today – Grand Lotto 6/55 PCSO 9PM Draw",
    description:
      "Latest PCSO Grand Lotto 6/55 result today for Monday, Wednesday & Saturday 9:00 PM draws, plus jackpot amount, 6/55 history, and number checker.",
    h1: "Grand Lotto 6/55 Result Today – 9PM Draw",
    gameCode: "6/55",
  },
  "/6-49-lotto-result": {
    title: "6/49 Lotto Result Today – Super Lotto 6/49 PCSO 9PM Draw",
    description:
      "Check the newest Super Lotto 6/49 winning numbers, jackpot prize, and past 6/49 draw history for Tuesday, Thursday & Sunday 9PM PCSO draws.",
    h1: "Super Lotto 6/49 Result Today – 9PM Draw",
    gameCode: "6/49",
  },
  "/6-45-lotto-result": {
    title: "6/45 Lotto Result Today – Mega Lotto 6/45 PCSO 9PM Draw",
    description:
      "View today's Mega Lotto 6/45 result and jackpot prize for Monday, Wednesday & Friday 9:00 PM PCSO draws, complete with number checker and archive.",
    h1: "Mega Lotto 6/45 Result Today – 9PM Draw",
    gameCode: "6/45",
  },
  "/6-42-lotto-result": {
    title: "6/42 Lotto Result Today – PCSO Lotto 6/42 9PM Draw Results",
    description:
      "Check the latest PCSO Lotto 6/42 result today for Tuesday, Thursday & Saturday 9:00 PM draws, plus jackpot prize, ticket checker, and past 6/42 results.",
    h1: "Lotto 6/42 Result Today – 9PM Draw",
    gameCode: "6/42",
  },
  "/4d-lotto-result-today": {
    title: "4D Lotto Result Today – PCSO 4-Digit 9PM Draw Results",
    description:
      "Check the latest PCSO 4D Lotto result today for Monday, Wednesday & Friday 9:00 PM draws, including 4D winning digits, prize tiers, and history.",
    h1: "4D Lotto Result Today – 9PM Draw",
    gameCode: "4D",
  },
  "/6d-lotto-result-today": {
    title: "6D Lotto Result Today – PCSO 6-Digit 9PM Draw Results",
    description:
      "Latest PCSO 6D Lotto result today for Tuesday, Thursday & Saturday 9:00 PM draws, including 6D winning combinations, prize tiers, and draw history.",
    h1: "6D Lotto Result Today – 9PM Draw",
    gameCode: "6D",
  },
  "/lotto-result-yesterday": {
    title: "Lotto Result Yesterday – Complete PCSO 2PM, 5PM & 9PM Results",
    description:
      "Missed yesterday's draw? Check the complete PCSO lotto result yesterday for Swertres 3D, EZ2 2D, 4D, 6D, 6/58, 6/55, 6/49, 6/45, and 6/42.",
    h1: "PCSO Lotto Result Yesterday – All 2PM, 5PM & 9PM Draws",
    isYesterday: true,
  },
  "/about": {
    title: "About Us – Lotto Result Today",
    description:
      "Learn about Lotto Result Today, our mission to publish accurate Philippine PCSO 2PM, 5PM, and 9PM draw results, and important verification notices.",
    h1: "About Lotto Result Today",
  },
  "/contact": {
    title: "Contact Us – Lotto Result Today",
    description:
      "Contact the Lotto Result Today editorial team for questions, draw corrections, or feedback.",
    h1: "Contact Us",
  },
  "/privacy-policy": {
    title: "Privacy Policy – Lotto Result Today",
    description:
      "Read the Privacy Policy for Lotto Result Today (https://lottoresulttoday.online).",
    h1: "Privacy Policy",
  },
  "/terms": {
    title: "Terms of Use & Disclaimer – Lotto Result Today",
    description:
      "Terms of Use and PCSO verification disclaimer for Lotto Result Today.",
    h1: "Terms of Use & Disclaimer",
  },
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getManilaYesterday(): string {
  const yesterday = new Date(Date.now() - 86400 * 1000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(yesterday);
}

function buildPreRenderedHtml(meta: RouteMeta, snapshot: SnapshotPayload | null): string {
  const items: string[] = [];
  const recent = snapshot?.recent_draws ?? [];
  const latestByGame = snapshot?.latest_by_game ?? {};

  if (meta.isYesterday) {
    const yDate = getManilaYesterday();
    const yDraws = recent.filter((d) => d.draw_date === yDate);
    for (const d of yDraws.slice(0, 18)) {
      items.push(
        `<li><strong>${escapeHtml(d.game_code)}</strong> (${escapeHtml(d.draw_date)} ${escapeHtml(d.draw_time)}): ${escapeHtml(d.numbers)}${d.jackpot ? ` — ${escapeHtml(d.jackpot)}` : ""}</li>`
      );
    }
  } else if (meta.gameCode) {
    const gameDraws = recent.filter((d) => d.game_code === meta.gameCode);
    for (const d of gameDraws.slice(0, 10)) {
      items.push(
        `<li><strong>${escapeHtml(d.game_code)}</strong> (${escapeHtml(d.draw_date)} ${escapeHtml(d.draw_time)}): ${escapeHtml(d.numbers)}${d.jackpot ? ` — ${escapeHtml(d.jackpot)}` : ""}</li>`
      );
    }
  } else {
    for (const d of Object.values(latestByGame)) {
      items.push(
        `<li><strong>${escapeHtml(d.game_code)}</strong> (${escapeHtml(d.draw_date)} ${escapeHtml(d.draw_time)}): ${escapeHtml(d.numbers)}${d.jackpot ? ` — ${escapeHtml(d.jackpot)}` : ""}</li>`
      );
    }
  }

  return `<main style="max-width:960px;margin:2rem auto;padding:0 1rem;font-family:sans-serif;color:#0f172a"><h1>${escapeHtml(meta.h1)}</h1><p>${escapeHtml(meta.description)}</p>${items.length > 0 ? `<ul>${items.join("")}</ul>` : ""}<nav><a href="/">Today's Results</a> | <a href="/swertres-result-today">Swertres 3D</a> | <a href="/ez2-result-today">EZ2 2D</a> | <a href="/lotto-result-yesterday">Yesterday</a> | <a href="/6-58-lotto-result">6/58</a> | <a href="/6-55-lotto-result">6/55</a> | <a href="/6-49-lotto-result">6/49</a> | <a href="/6-45-lotto-result">6/45</a> | <a href="/6-42-lotto-result">6/42</a></nav></main>`;
}

export const onRequest = async (context: {
  request: Request;
  env: Env;
  next: () => Promise<Response>;
}): Promise<Response> => {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "").toLowerCase() || "/";

  if (
    request.method !== "GET" ||
    path.startsWith("/api/") ||
    path.includes(".")
  ) {
    return context.next();
  }

  const routeMeta = ROUTE_META[path];
  if (!routeMeta) {
    return context.next();
  }

  const response = await context.next();
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html")) {
    return response;
  }

  let snapshot: SnapshotPayload | null = null;
  if (env.DB) {
    try {
      const row = await env.DB.prepare(
        "SELECT payload FROM snapshots WHERE id = 'latest' LIMIT 1"
      ).first<{ payload: string }>();
      if (row?.payload) {
        snapshot = JSON.parse(row.payload) as SnapshotPayload;
      }
    } catch {
      snapshot = null;
    }
  }

  const canonicalUrl = `https://lottoresulttoday.online${path === "/" ? "/" : path}`;
  const preRendered = buildPreRenderedHtml(routeMeta, snapshot);

  return new HTMLRewriter()
    .on("title", {
      element(el) {
        el.setInnerContent(routeMeta.title);
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute("content", routeMeta.description);
      },
    })
    .on('meta[property="og:title"], meta[name="twitter:title"]', {
      element(el) {
        el.setAttribute("content", routeMeta.title);
      },
    })
    .on('meta[property="og:description"], meta[name="twitter:description"]', {
      element(el) {
        el.setAttribute("content", routeMeta.description);
      },
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute("content", canonicalUrl);
      },
    })
    .on('link[rel="canonical"]', {
      element(el) {
        el.setAttribute("href", canonicalUrl);
      },
    })
    .on("div#root", {
      element(el) {
        el.setInnerContent(preRendered, { html: true });
      },
    })
    .transform(response);
};
