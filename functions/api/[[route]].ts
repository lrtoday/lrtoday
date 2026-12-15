interface Env {
  DB: D1Database;
  API_SECRET_TOKEN: string;
  SNAPSHOT_TTL_SECONDS?: string;
}

interface DrawRecord {
  id?: number;
  game_code: string;
  draw_date: string;
  draw_time: "2PM" | "5PM" | "9PM";
  numbers: string;
  jackpot: string | null;
  source: string;
  card_key: string | null;
  published_at: string;
}

interface SnapshotPayload {
  generated_at: string;
  total_cached_draws: number;
  latest_by_game: Record<string, DrawRecord>;
  recent_draws: DrawRecord[];
}

const VALID_GAMES = new Set(["3D", "2D", "4D", "6D", "6/42", "6/45", "6/49", "6/55", "6/58"]);
const VALID_DRAW_TIMES = new Set(["2PM", "5PM", "9PM"]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const CARD_KEY_RE = /^cards\/\d{4}-\d{2}-\d{2}\/(2PM|5PM|9PM)\/[a-z0-9_]+\.png$/;

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...extraHeaders,
    },
  });
}

function timingSafeEqualStrings(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}

function validateNumbers(gameCode: string, numbers: string): boolean {
  if (gameCode === "3D") return /^\d-\d-\d$/.test(numbers);
  if (gameCode === "2D") return /^(0[1-9]|[12]\d|3[01])-(0[1-9]|[12]\d|3[01])$/.test(numbers);
  if (gameCode === "4D") return /^\d-\d-\d-\d$/.test(numbers);
  if (gameCode === "6D") return /^\d-\d-\d-\d-\d-\d$/.test(numbers);

  const maxMap: Record<string, number> = {
    "6/42": 42,
    "6/45": 45,
    "6/49": 49,
    "6/55": 55,
    "6/58": 58,
  };
  const maxBall = maxMap[gameCode];
  if (!maxBall) return false;
  const parts = numbers.split("-");
  if (parts.length !== 6) return false;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 1 || n > maxBall)) return false;
  return new Set(nums).size === 6;
}

function cleanAndValidatePngBase64(input: string): string {
  const cleaned = input.replace(/^data:image\/png;base64,/, "").trim();
  const binaryStr = atob(cleaned);
  if (binaryStr.length > 1024 * 1024) {
    throw new Error("PNG exceeds 1MB limit");
  }
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < sig.length; i++) {
    if (binaryStr.charCodeAt(i) !== sig[i]) {
      throw new Error("Invalid PNG binary signature");
    }
  }
  return cleaned;
}

function base64ToUint8Array(b64: string): Uint8Array {
  const binaryStr = atob(b64);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return bytes;
}

function buildSnapshotObject(rows: DrawRecord[]): SnapshotPayload {
  const latestByGame: Record<string, DrawRecord> = {};
  for (const row of rows) {
    if (!latestByGame[row.game_code]) {
      latestByGame[row.game_code] = row;
    }
  }
  return {
    generated_at: new Date().toISOString(),
    total_cached_draws: rows.length,
    latest_by_game: latestByGame,
    recent_draws: rows,
  };
}

async function rebuildSnapshotInD1(env: Env, originUrl: string): Promise<SnapshotPayload> {
  const latestResult = await env.DB.prepare(
    `SELECT id, game_code, draw_date, draw_time, numbers, jackpot, source, card_key, published_at
     FROM draws
     ORDER BY draw_date DESC,
              CASE draw_time WHEN '9PM' THEN 3 WHEN '5PM' THEN 2 ELSE 1 END DESC,
              id DESC
     LIMIT 120`
  ).all<DrawRecord>();

  const rows = latestResult.results ?? [];
  const snapshot = buildSnapshotObject(rows);
  const nowIso = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO snapshots (id, payload, updated_at)
     VALUES ('latest', ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       payload = excluded.payload,
       updated_at = excluded.updated_at`
  )
    .bind(JSON.stringify(snapshot), nowIso)
    .run();

  const cache = (caches as unknown as { default: Cache }).default;
  await Promise.all([
    cache.delete(new Request(`${originUrl}/api/results`)),
    cache.delete(new Request(`${originUrl}/api/history`)),
  ]);

  return snapshot;
}

export const onRequest = async (context: {
  request: Request;
  env: Env;
  waitUntil: (promise: Promise<unknown>) => void;
}): Promise<Response> => {
  const { request, env, waitUntil } = context;
  const url = new URL(request.url);
  const cache = (caches as unknown as { default: Cache }).default;

  if (url.pathname === "/api/health" && request.method === "GET") {
    return jsonResponse({ ok: true });
  }

  if (url.pathname === "/api/publish" && request.method === "POST") {
    const expectedSecret = (env.API_SECRET_TOKEN ?? "").trim();
    if (!expectedSecret) {
      return jsonResponse({ error: "Server secret not configured" }, 500);
    }

    const authHeader = request.headers.get("Authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token || !timingSafeEqualStrings(token, expectedSecret)) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: "Invalid JSON payload" }, 400);
    }

    const gameCode = String(body.game_code ?? "").trim().toUpperCase();
    const drawDate = String(body.draw_date ?? "").trim();
    const drawTime = String(body.draw_time ?? "").trim().toUpperCase() as "2PM" | "5PM" | "9PM";
    const numbers = String(body.numbers ?? "").trim();
    const jackpot = body.jackpot ? String(body.jackpot).trim().slice(0, 64) : null;
    const source = body.source ? String(body.source).trim().slice(0, 48) : "live_draw";
    const cardB64 = typeof body.card_image_base64 === "string" ? body.card_image_base64 : null;

    if (!VALID_GAMES.has(gameCode)) {
      return jsonResponse({ error: "Unsupported game_code" }, 400);
    }
    if (!DATE_RE.test(drawDate)) {
      return jsonResponse({ error: "Invalid draw_date (expected YYYY-MM-DD)" }, 400);
    }
    if (!VALID_DRAW_TIMES.has(drawTime)) {
      return jsonResponse({ error: "Invalid draw_time (expected 2PM, 5PM, or 9PM)" }, 400);
    }
    if (!validateNumbers(gameCode, numbers)) {
      return jsonResponse({ error: `Invalid numbers format for ${gameCode}` }, 400);
    }

    const publishedAt = new Date().toISOString();
    let cardKey: string | null = null;

    if (cardB64) {
      try {
        const cleanPng = cleanAndValidatePngBase64(cardB64);
        const safeGame = gameCode.toLowerCase().replace("/", "_");
        cardKey = `cards/${drawDate}/${drawTime}/${safeGame}.png`;
        await env.DB.prepare(
          `INSERT INTO cards (card_key, png_base64, created_at)
           VALUES (?, ?, ?)
           ON CONFLICT(card_key) DO UPDATE SET
             png_base64 = excluded.png_base64,
             created_at = excluded.created_at`
        )
          .bind(cardKey, cleanPng, publishedAt)
          .run();
      } catch (err) {
        return jsonResponse(
          { error: err instanceof Error ? err.message : "Invalid card PNG" },
          400
        );
      }
    }

    await env.DB.prepare(
      `INSERT INTO draws (game_code, draw_date, draw_time, numbers, jackpot, source, card_key, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(game_code, draw_date, draw_time) DO UPDATE SET
         numbers = excluded.numbers,
         jackpot = COALESCE(excluded.jackpot, draws.jackpot),
         source = excluded.source,
         card_key = COALESCE(excluded.card_key, draws.card_key),
         published_at = excluded.published_at`
    )
      .bind(gameCode, drawDate, drawTime, numbers, jackpot, source, cardKey, publishedAt)
      .run();

    const snapshot = await rebuildSnapshotInD1(env, url.origin);

    return jsonResponse({
      ok: true,
      published: {
        game_code: gameCode,
        draw_date: drawDate,
        draw_time: drawTime,
        numbers,
        card_key: cardKey,
        published_at: publishedAt,
      },
      snapshot_total_draws: snapshot.total_cached_draws,
    });
  }

  if (url.pathname === "/api/backfill" && request.method === "POST") {
    const expectedSecret = (env.API_SECRET_TOKEN ?? "").trim();
    if (!expectedSecret) {
      return jsonResponse({ error: "Server secret not configured" }, 500);
    }

    const authHeader = request.headers.get("Authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token || !timingSafeEqualStrings(token, expectedSecret)) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    let body: { draws?: unknown; rebuild_snapshot?: unknown };
    try {
      body = (await request.json()) as { draws?: unknown; rebuild_snapshot?: unknown };
    } catch {
      return jsonResponse({ error: "Invalid JSON payload" }, 400);
    }

    if (!Array.isArray(body.draws) || body.draws.length === 0) {
      return jsonResponse({ error: "Expected non-empty draws array" }, 400);
    }
    if (body.draws.length > 100) {
      return jsonResponse({ error: "Maximum 100 draws per batch request" }, 400);
    }

    const publishedAt = new Date().toISOString();
    const stmts: D1PreparedStatement[] = [];

    for (let i = 0; i < body.draws.length; i++) {
      const item = (body.draws[i] ?? {}) as Record<string, unknown>;
      const gameCode = String(item.game_code ?? "").trim().toUpperCase();
      const drawDate = String(item.draw_date ?? "").trim();
      const drawTime = String(item.draw_time ?? "").trim().toUpperCase();
      const numbers = String(item.numbers ?? "").trim();
      const jackpot = item.jackpot ? String(item.jackpot).trim().slice(0, 64) : null;
      const source = item.source ? String(item.source).trim().slice(0, 48) : "pcso_backfill";

      if (!VALID_GAMES.has(gameCode)) {
        return jsonResponse({ error: `Row ${i}: Unsupported game_code` }, 400);
      }
      if (!DATE_RE.test(drawDate)) {
        return jsonResponse({ error: `Row ${i}: Invalid draw_date` }, 400);
      }
      if (!VALID_DRAW_TIMES.has(drawTime)) {
        return jsonResponse({ error: `Row ${i}: Invalid draw_time` }, 400);
      }
      if (!validateNumbers(gameCode, numbers)) {
        return jsonResponse({ error: `Row ${i}: Invalid numbers for ${gameCode}` }, 400);
      }

      stmts.push(
        env.DB.prepare(
          `INSERT INTO draws (game_code, draw_date, draw_time, numbers, jackpot, source, card_key, published_at)
           VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
           ON CONFLICT(game_code, draw_date, draw_time) DO UPDATE SET
             numbers = excluded.numbers,
             jackpot = COALESCE(excluded.jackpot, draws.jackpot),
             source = excluded.source,
             card_key = COALESCE(draws.card_key, excluded.card_key),
             published_at = excluded.published_at`
        ).bind(gameCode, drawDate, drawTime, numbers, jackpot, source, publishedAt)
      );
    }

    await env.DB.batch(stmts);

    const shouldRebuild = body.rebuild_snapshot !== false;
    let totalCached = 0;
    if (shouldRebuild) {
      const snapshot = await rebuildSnapshotInD1(env, url.origin);
      totalCached = snapshot.total_cached_draws;
    }

    return jsonResponse({
      ok: true,
      inserted: stmts.length,
      rebuilt_snapshot: shouldRebuild,
      snapshot_total_draws: totalCached,
    });
  }

  if (url.pathname === "/api/results" && request.method === "GET") {
    const cacheKey = new Request(`${url.origin}/api/results`);
    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    const ttl = Number(env.SNAPSHOT_TTL_SECONDS ?? "300");
    const row = await env.DB.prepare("SELECT payload FROM snapshots WHERE id = 'latest'")
      .first<{ payload: string }>();

    const bodyText = row?.payload
      ? row.payload
      : JSON.stringify(await rebuildSnapshotInD1(env, url.origin));

    const response = new Response(bodyText, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": `public, max-age=30, s-maxage=${ttl}`,
      },
    });
    waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  }

  if (url.pathname === "/api/history" && request.method === "GET") {
    const month = url.searchParams.get("month")?.trim() ?? "";
    const game = url.searchParams.get("game")?.trim().toUpperCase() ?? "ALL";
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 40).toLowerCase();
    const days = Math.max(1, Math.min(7, Number(url.searchParams.get("days") ?? "2") || 2));
    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
    const v = (url.searchParams.get("v") ?? "").trim().slice(0, 40);

    const normMonth = month && MONTH_RE.test(month) ? month : "";
    const normGame = VALID_GAMES.has(game) ? game : "ALL";
    const cacheUrl =
      `${url.origin}/api/history?page=${page}&days=${days}` +
      `&game=${encodeURIComponent(normGame)}` +
      `&q=${encodeURIComponent(q)}` +
      `&month=${encodeURIComponent(normMonth)}` +
      `&v=${encodeURIComponent(v)}`;
    const cacheKey = new Request(cacheUrl);

    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    const whereParts: string[] = [];
    const bindVals: (string | number)[] = [];

    if (normGame !== "ALL") {
      whereParts.push("game_code = ?");
      bindVals.push(normGame);
    }
    if (normMonth) {
      whereParts.push("draw_date LIKE ?");
      bindVals.push(`${normMonth}%`);
    }
    if (q) {
      const escaped = q.replace(/[\\%_]/g, "\\$&");
      const pattern = `%${escaped}%`;
      whereParts.push(
        "(LOWER(game_code) LIKE ? ESCAPE '\\' OR LOWER(draw_date) LIKE ? ESCAPE '\\' OR LOWER(numbers) LIKE ? ESCAPE '\\' OR LOWER(draw_time) LIKE ? ESCAPE '\\')"
      );
      bindVals.push(pattern, pattern, pattern, pattern);
    }

    const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(" AND ")}` : "";

    const countRow = await env.DB.prepare(
      `SELECT COUNT(DISTINCT draw_date) AS total_dates FROM draws ${whereSql}`
    )
      .bind(...bindVals)
      .first<{ total_dates: number }>();

    const totalDates = Number(countRow?.total_dates ?? 0);
    const totalPages = Math.max(1, Math.ceil(totalDates / days));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * days;

    let draws: DrawRecord[] = [];
    let pageDates: string[] = [];

    if (totalDates > 0) {
      const dateRows = await env.DB.prepare(
        `SELECT DISTINCT draw_date FROM draws ${whereSql} ORDER BY draw_date DESC LIMIT ? OFFSET ?`
      )
        .bind(...bindVals, days, offset)
        .all<{ draw_date: string }>();

      pageDates = (dateRows.results ?? []).map((r) => r.draw_date);

      if (pageDates.length > 0) {
        const placeholders = pageDates.map(() => "?").join(", ");
        const drawWhere =
          whereParts.length > 0
            ? `WHERE ${whereParts.join(" AND ")} AND draw_date IN (${placeholders})`
            : `WHERE draw_date IN (${placeholders})`;

        const drawRows = await env.DB.prepare(
          `SELECT id, game_code, draw_date, draw_time, numbers, jackpot, source, card_key, published_at
           FROM draws
           ${drawWhere}
           ORDER BY draw_date DESC,
                    CASE draw_time WHEN '9PM' THEN 3 WHEN '5PM' THEN 2 ELSE 1 END DESC,
                    id DESC`
        )
          .bind(...bindVals, ...pageDates)
          .all<DrawRecord>();

        draws = drawRows.results ?? [];
      }
    }

    const resp = jsonResponse(
      {
        draws,
        page: safePage,
        total_pages: totalPages,
        total_dates: totalDates,
        page_dates: pageDates,
      },
      200,
      { "Cache-Control": "public, max-age=30, s-maxage=300" }
    );
    waitUntil(cache.put(cacheKey, resp.clone()));
    return resp;
  }

  if (url.pathname.startsWith("/api/cards/") && request.method === "GET") {
    const key = url.pathname.replace(/^\/api\/cards\//, "");
    if (!CARD_KEY_RE.test(key)) {
      return jsonResponse({ error: "Invalid card key" }, 400);
    }

    const cacheKey = new Request(url.toString());
    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    const row = await env.DB.prepare("SELECT png_base64 FROM cards WHERE card_key = ?")
      .bind(key)
      .first<{ png_base64: string }>();

    if (!row?.png_base64) {
      return jsonResponse({ error: "Card not found" }, 404);
    }

    const bytes = base64ToUint8Array(row.png_base64);
    const response = new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
    waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  }

  return jsonResponse({ error: "Not found" }, 404);
};
