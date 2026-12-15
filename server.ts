import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";

dotenv.config();

interface DrawRecord {
  id: number;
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

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "draws.json");
const R2_DIR = path.join(DATA_DIR, "r2");
const SNAPSHOT_FILE = path.join(R2_DIR, "snapshots", "latest.json");

const VALID_GAMES = new Set(["3D", "2D", "4D", "6D", "6/42", "6/45", "6/49", "6/55", "6/58"]);
const VALID_DRAW_TIMES = new Set(["2PM", "5PM", "9PM"]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const CARD_KEY_RE = /^cards\/\d{4}-\d{2}-\d{2}\/(2PM|5PM|9PM)\/[a-z0-9_]+\.png$/;

function ensureStorageDirs(): void {
  fs.mkdirSync(path.join(R2_DIR, "snapshots"), { recursive: true });
  fs.mkdirSync(path.join(R2_DIR, "cards"), { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, "[]", "utf-8");
  }
}

function readLocalDraws(): DrawRecord[] {
  ensureStorageDirs();
  try {
    const raw = fs.readFileSync(DB_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DrawRecord[]) : [];
  } catch {
    return [];
  }
}

function sortDrawsDesc(draws: DrawRecord[]): DrawRecord[] {
  const timeWeight: Record<string, number> = { "9PM": 3, "5PM": 2, "2PM": 1 };
  return [...draws].sort((a, b) => {
    if (a.draw_date !== b.draw_date) return b.draw_date.localeCompare(a.draw_date);
    const tw = (timeWeight[b.draw_time] ?? 0) - (timeWeight[a.draw_time] ?? 0);
    if (tw !== 0) return tw;
    return b.id - a.id;
  });
}

function rebuildLocalSnapshot(draws: DrawRecord[]): SnapshotPayload {
  ensureStorageDirs();
  const sorted = sortDrawsDesc(draws).slice(0, 120);
  const latestByGame: Record<string, DrawRecord> = {};
  for (const row of sorted) {
    if (!latestByGame[row.game_code]) {
      latestByGame[row.game_code] = row;
    }
  }
  const snapshot: SnapshotPayload = {
    generated_at: new Date().toISOString(),
    total_cached_draws: sorted.length,
    latest_by_game: latestByGame,
    recent_draws: sorted,
  };
  fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify(snapshot, null, 2), "utf-8");
  return snapshot;
}

function timingSafeBearerMatch(authHeader: string | undefined, expected: string): boolean {
  if (!authHeader || !authHeader.startsWith("Bearer ") || !expected) {
    return false;
  }
  const provided = authHeader.slice(7).trim();
  const a = Buffer.from(provided, "utf-8");
  const b = Buffer.from(expected, "utf-8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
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

function decodePngBuffer(input: string): Buffer {
  const cleaned = input.replace(/^data:image\/png;base64,/, "").trim();
  const buf = Buffer.from(cleaned, "base64");
  if (buf.length > 2 * 1024 * 1024) {
    throw new Error("PNG exceeds 2MB limit");
  }
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 8 || !buf.subarray(0, 8).equals(sig)) {
    throw new Error("Invalid PNG binary signature");
  }
  return buf;
}

function resolveConfinedPath(baseDir: string, relativeKey: string): string {
  const resolved = path.resolve(baseDir, relativeKey);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error("Path traversal blocked");
  }
  return resolved;
}

async function startServer() {
  ensureStorageDirs();
  const app = express();
  app.use(express.json({ limit: "3mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, runtime: "node-preview" });
  });

  app.get("/api/results", (_req, res) => {
    try {
      if (fs.existsSync(SNAPSHOT_FILE)) {
        const text = fs.readFileSync(SNAPSHOT_FILE, "utf-8");
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Cache-Control", "public, max-age=30, s-maxage=300");
        res.setHeader("X-Data-Source", "r2-snapshot");
        res.send(text);
        return;
      }
      const draws = readLocalDraws();
      const snapshot = rebuildLocalSnapshot(draws);
      res.setHeader("Cache-Control", "public, max-age=30, s-maxage=300");
      res.setHeader("X-Data-Source", "d1-bootstrap");
      res.json(snapshot);
    } catch {
      res.status(500).json({ error: "Failed to read results snapshot" });
    }
  });

  app.get("/api/history", (req, res) => {
    const month = typeof req.query.month === "string" ? req.query.month.trim() : "";
    const game = typeof req.query.game === "string" ? req.query.game.trim().toUpperCase() : "ALL";
    const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 40).toLowerCase() : "";
    const days = Math.max(1, Math.min(7, Number(req.query.days ?? "2") || 2));
    const page = Math.max(1, Number(req.query.page ?? "1") || 1);

    const allDraws = sortDrawsDesc(readLocalDraws());
    const filtered = allDraws.filter((d) => {
      if (game !== "ALL" && VALID_GAMES.has(game) && d.game_code !== game) return false;
      if (month && MONTH_RE.test(month) && !d.draw_date.startsWith(month)) return false;
      if (q) {
        const hay = `${d.game_code} ${d.draw_date} ${d.numbers} ${d.draw_time}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const uniqueDates = Array.from(new Set(filtered.map((d) => d.draw_date)));
    const totalDates = uniqueDates.length;
    const totalPages = Math.max(1, Math.ceil(totalDates / days));
    const safePage = Math.min(page, totalPages);
    const pageDates = uniqueDates.slice((safePage - 1) * days, safePage * days);
    const dateSet = new Set(pageDates);
    const pageDraws = filtered.filter((d) => dateSet.has(d.draw_date));

    res.setHeader("Cache-Control", "public, max-age=30, s-maxage=300");
    res.setHeader("X-Data-Source", "r2-snapshot");
    res.json({
      draws: pageDraws,
      page: safePage,
      total_pages: totalPages,
      total_dates: totalDates,
      page_dates: pageDates,
    });
  });

  app.get(/^\/api\/cards\/(.+)$/, (req, res) => {
    const key = req.params[0];
    if (!key || !CARD_KEY_RE.test(key)) {
      res.status(400).json({ error: "Invalid card key" });
      return;
    }
    try {
      const targetFile = resolveConfinedPath(R2_DIR, key);
      if (!fs.existsSync(targetFile)) {
        res.status(404).json({ error: "Card not found" });
        return;
      }
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.sendFile(targetFile);
    } catch {
      res.status(400).json({ error: "Invalid card path" });
    }
  });

  app.post("/api/publish", (req, res) => {
    const expectedSecret = (process.env.API_SECRET_TOKEN ?? "").trim();
    if (!expectedSecret) {
      res.status(503).json({
        error: "API_SECRET_TOKEN is not configured on the server.",
      });
      return;
    }

    if (!timingSafeBearerMatch(req.headers.authorization, expectedSecret)) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const gameCode = String(body.game_code ?? "").trim().toUpperCase();
    const drawDate = String(body.draw_date ?? "").trim();
    const drawTime = String(body.draw_time ?? "").trim().toUpperCase() as "2PM" | "5PM" | "9PM";
    const numbers = String(body.numbers ?? "").trim();
    const jackpot = body.jackpot ? String(body.jackpot).trim().slice(0, 64) : null;
    const source = body.source ? String(body.source).trim().slice(0, 48) : "youtube_ocr";
    const cardB64 = typeof body.card_image_base64 === "string" ? body.card_image_base64 : null;

    if (!VALID_GAMES.has(gameCode)) {
      res.status(400).json({ error: "Unsupported game_code" });
      return;
    }
    if (!DATE_RE.test(drawDate)) {
      res.status(400).json({ error: "Invalid draw_date (expected YYYY-MM-DD)" });
      return;
    }
    if (!VALID_DRAW_TIMES.has(drawTime)) {
      res.status(400).json({ error: "Invalid draw_time (expected 2PM, 5PM, or 9PM)" });
      return;
    }
    if (!validateNumbers(gameCode, numbers)) {
      res.status(400).json({ error: `Invalid numbers format for ${gameCode}` });
      return;
    }

    let cardKey: string | null = null;
    if (cardB64) {
      try {
        const pngBuf = decodePngBuffer(cardB64);
        const safeGame = gameCode.toLowerCase().replace("/", "_");
        cardKey = `cards/${drawDate}/${drawTime}/${safeGame}.png`;
        const targetPath = resolveConfinedPath(R2_DIR, cardKey);
        fs.mkdirSync(path.dirname(targetPath), { recursive: true });
        fs.writeFileSync(targetPath, pngBuf);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "Invalid card PNG",
        });
        return;
      }
    }

    const draws = readLocalDraws();
    const publishedAt = new Date().toISOString();
    const existingIdx = draws.findIndex(
      (d) => d.game_code === gameCode && d.draw_date === drawDate && d.draw_time === drawTime
    );

    if (existingIdx >= 0) {
      draws[existingIdx] = {
        ...draws[existingIdx],
        numbers,
        jackpot: jackpot ?? draws[existingIdx].jackpot,
        source,
        card_key: cardKey ?? draws[existingIdx].card_key,
        published_at: publishedAt,
      };
    } else {
      const nextId = draws.reduce((max, d) => Math.max(max, d.id), 0) + 1;
      draws.push({
        id: nextId,
        game_code: gameCode,
        draw_date: drawDate,
        draw_time: drawTime,
        numbers,
        jackpot,
        source,
        card_key: cardKey,
        published_at: publishedAt,
      });
    }

    fs.writeFileSync(DB_FILE, JSON.stringify(draws, null, 2), "utf-8");
    const snapshot = rebuildLocalSnapshot(draws);

    res.json({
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
  });

  app.post("/api/backfill", (req, res) => {
    const expectedSecret = (process.env.API_SECRET_TOKEN ?? "").trim();
    if (!expectedSecret) {
      res.status(503).json({ error: "API_SECRET_TOKEN is not configured on the server." });
      return;
    }
    if (!timingSafeBearerMatch(req.headers.authorization, expectedSecret)) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const body = (req.body ?? {}) as { draws?: unknown; rebuild_snapshot?: unknown };
    if (!Array.isArray(body.draws) || body.draws.length === 0) {
      res.status(400).json({ error: "Expected non-empty draws array" });
      return;
    }
    if (body.draws.length > 100) {
      res.status(400).json({ error: "Maximum 100 draws per batch request" });
      return;
    }

    const draws = readLocalDraws();
    let nextId = draws.reduce((max, d) => Math.max(max, d.id), 0) + 1;
    const publishedAt = new Date().toISOString();

    for (let i = 0; i < body.draws.length; i++) {
      const item = (body.draws[i] ?? {}) as Record<string, unknown>;
      const gameCode = String(item.game_code ?? "").trim().toUpperCase();
      const drawDate = String(item.draw_date ?? "").trim();
      const drawTime = String(item.draw_time ?? "").trim().toUpperCase() as "2PM" | "5PM" | "9PM";
      const numbers = String(item.numbers ?? "").trim();
      const jackpot = item.jackpot ? String(item.jackpot).trim().slice(0, 64) : null;
      const source = item.source ? String(item.source).trim().slice(0, 48) : "pcso_backfill";

      if (!VALID_GAMES.has(gameCode) || !DATE_RE.test(drawDate) || !VALID_DRAW_TIMES.has(drawTime) || !validateNumbers(gameCode, numbers)) {
        res.status(400).json({ error: `Row ${i}: Invalid draw payload` });
        return;
      }

      const existingIdx = draws.findIndex(
        (d) => d.game_code === gameCode && d.draw_date === drawDate && d.draw_time === drawTime
      );
      if (existingIdx >= 0) {
        draws[existingIdx] = {
          ...draws[existingIdx],
          numbers,
          jackpot: jackpot ?? draws[existingIdx].jackpot,
          source,
          published_at: publishedAt,
        };
      } else {
        draws.push({
          id: nextId++,
          game_code: gameCode,
          draw_date: drawDate,
          draw_time: drawTime,
          numbers,
          jackpot,
          source,
          card_key: null,
          published_at: publishedAt,
        });
      }
    }

    fs.writeFileSync(DB_FILE, JSON.stringify(draws, null, 2), "utf-8");
    const shouldRebuild = body.rebuild_snapshot !== false;
    const snapshot = shouldRebuild ? rebuildLocalSnapshot(draws) : null;

    res.json({
      ok: true,
      inserted: body.draws.length,
      rebuilt_snapshot: shouldRebuild,
      snapshot_total_draws: snapshot?.total_cached_draws ?? 0,
    });
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PCSO Lotto server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
