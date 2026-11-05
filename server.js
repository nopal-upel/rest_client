// server.js — Production server: serve dist + proxy TMDB (key server-side) + streaming proxies.
// ⚠️ loadEnv.js HARUS import pertama — ESM mengevaluasi semua import sebelum body,
//    jadi .env harus dimuat sebelum module lain membaca process.env.
import "./server/loadEnv.js";
import express from "express";
import { createProxyMiddleware } from "http-proxy-middleware";
import { createClient } from "redis";
import path from "path";
import { fileURLToPath } from "url";
import { createHash, timingSafeEqual } from "crypto";
import mongoose from "mongoose";
import cookieParser from "cookie-parser";
import { connectDb, isDbReady } from "./server/db.js";
import { Media } from "./server/models/Media.js";
import { EventLog } from "./server/models/EventLog.js";
import { RequestedMovie } from "./server/models/RequestedMovie.js";
import { getAggregatedMedia } from "./server/services/aggregator.js";
import { getAggregatedStreamSources, getLegacyStreamSource } from "./server/services/streamAggregator.js";
import { startCron, syncTrendingDrakor } from "./server/cron/syncTrending.js";
import { 
  authMiddleware, 
  optionalAuth, 
  validateCsrfToken,
  setAuthCookies,
  clearAuthCookies,
  hashPassword,
  verifyPassword,
  createAccessToken,
  createRefreshToken,
  verifyRefreshToken
} from "./server/auth.js";
import { requestLogger, captureError, default as logger } from "./server/logger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

// ─── Environment Validation (Fail Fast) ───
const REQUIRED_ENV = ["TMDB_API_KEY", "AUTH_SECRET", "MONGODB_URI"];
const MISSING_ENV = REQUIRED_ENV.filter((key) => !process.env[key]);
if (MISSING_ENV.length > 0) {
  logger.fatal(`Missing required environment variables: ${MISSING_ENV.join(", ")}`);
  logger.fatal("Create .env file with required variables. See .env.example");
  process.exit(1);
}

if (process.env.AUTH_SECRET.length < 32) {
  logger.fatal("AUTH_SECRET must be at least 32 characters long");
  process.exit(1);
}

let TMDB_KEY = process.env.TMDB_API_KEY;

// Trust proxy (behind nginx/cloudflare) — correct req.ip for rate limiting
app.set("trust proxy", 1);

// ─── Middleware ───
app.use(cookieParser());
app.use(express.json({ limit: "16kb" }));

// Request logger with request ID tracking
app.use(requestLogger);

// ─── Sentry Error Handler ───
// (Sentry is initialized in logger.js if SENTRY_DSN is set)

// ─── Health Check Endpoint ───
app.get("/health", async (req, res) => {
  const checks = {
    status: "ok",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    mongodb: isDbReady() ? "connected" : "disconnected",
    redis: redisReady ? "connected" : "disconnected",
    tmdb: TMDB_KEY ? "configured" : "missing",
  };
  
  // Check upstream connectivity (non-blocking)
  const upstreamChecks = await Promise.allSettled([
    fetch("https://api.themoviedb.org/3/configuration?api_key=" + TMDB_KEY, { signal: AbortSignal.timeout(3000) }).then(r => r.ok ? "ok" : "degraded"),
    fetch("https://opalescentoblivion.space/generate.php", { signal: AbortSignal.timeout(3000) }).then(r => r.ok ? "ok" : "degraded"),
  ]);
  
  checks.upstream = {
    tmdb: upstreamChecks[0].status === "fulfilled" ? upstreamChecks[0].value : "unreachable",
    cdn: upstreamChecks[1].status === "fulfilled" ? upstreamChecks[1].value : "unreachable",
  };
  
  const allHealthy = checks.mongodb === "connected" && checks.redis === "connected" && checks.tmdb === "configured";
  res.status(allHealthy ? 200 : 503).json(checks);
});

// ─── Auth Routes ───
app.post("/api/auth/login", async (req, res) => {
  const { username, password } = req.body || {};
  const expectedUser = process.env.AUTH_USER;
  const expectedPassHash = process.env.AUTH_PASS_HASH;
  
  if (!expectedUser || !expectedPassHash) {
    return res.status(500).json({ error: "Auth not configured on server" });
  }
  
  if (username !== expectedUser) {
    return res.status(401).json({ error: "Invalid credentials" });
  }
  
  const valid = await verifyPassword(password, expectedPassHash);
  if (!valid) {
    return res.status(401).json({ error: "Invalid credentials" });
  }
  
  const accessToken = await createAccessToken({ sub: username, role: "user" });
  const refreshToken = await createRefreshToken({ sub: username, role: "user" });
  setAuthCookies(res, accessToken, refreshToken);
  
  res.json({ ok: true, user: { username, role: "user" } });
});

app.post("/api/auth/logout", (req, res) => {
  clearAuthCookies(res);
  res.json({ ok: true });
});

app.get("/api/auth/me", authMiddleware, (req, res) => {
  res.json({ user: { id: req.user.id, role: req.user.role } });
});

app.post("/api/auth/refresh", async (req, res) => {
  const cookies = req.cookies || {};
  const refreshToken = cookies.plix_rt;
  
  if (!refreshToken) {
    return res.status(401).json({ error: "No refresh token" });
  }
  
  const { valid, payload, error } = await verifyRefreshToken(refreshToken);
  if (!valid) {
    clearAuthCookies(res);
    return res.status(401).json({ error: error || "Refresh token expired" });
  }
  
  const accessToken = await createAccessToken({ sub: payload.sub, role: payload.role });
  res.cookie("plix_at", accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 15 * 60 * 1000,
  });
  
  res.json({ ok: true });
});
// ─── JWT Auth Middleware (applied globally, but PWA files bypass) ───
const PWA_FILES = new Set(["/manifest.webmanifest", "/sw.js", "/plix.svg", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png", "/favicon.ico", "/health"]);

// Optional auth for all routes (attaches req.user if valid token)
app.use(optionalAuth);

// CSRF protection for mutating routes
app.use("/api/", validateCsrfToken);
// ── Redis (optional) — cache + rate limit tersinkronisasi antar instance ──
// Jika Redis mati/tidak ada: aplikasi TETAP jalan, fallback ke in-memory.
const redis = createClient({
  url: process.env.REDIS_URL || "redis://127.0.0.1:6379",
  socket: {
    connectTimeout: 3000,
    reconnectStrategy: (retries) => Math.min(retries * 200, 3000), // backoff, jangan spam
  },
});
let redisReady = false;
redis.on("error", (err) => {
  if (redisReady) logger.error("Redis error:", { error: err.message });
  redisReady = false;
});
redis.on("ready", () => {
  redisReady = true;
  logger.info("Redis connected — cache & rate limit shared");
});
redis.connect().catch((err) =>
  logger.warn(`Redis unavailable (${err.message}) — fallback in-memory, tanpa cache shared`)
);

// ── Cache TMDB: Redis TTL 24 jam, fallback in-memory 5 menit ──
const CACHE_TTL = 86400; // detik (24 jam)
const memCache = new Map(); // fallback saat Redis mati
const MEM_TTL = 5 * 60 * 1000;

async function cacheGet(key) {
  if (redisReady) {
    try {
      const raw = await redis.get(key);
      if (raw != null) return JSON.parse(raw);
    } catch { /* Redis error → fallback memory */ }
  }
  const hit = memCache.get(key);
  if (hit && Date.now() - hit.t < MEM_TTL) return hit.v;
  return undefined;
}

async function cacheSet(key, value, ttl = CACHE_TTL) {
  if (redisReady) {
    try {
      await redis.set(key, JSON.stringify(value), { EX: ttl });
      return;
    } catch { /* Redis error → fallback memory */ }
  }
  memCache.set(key, { t: Date.now(), v: value });
  if (memCache.size > 500) memCache.delete(memCache.keys().next().value); // cap memori
}

// ── Rate limiter: Redis fixed-window (shared antar instance), fallback in-memory ──
const memHits = new Map(); // fallback saat Redis mati
function rateLimit({ windowMs = 60_000, max = 120, label = "api" } = {}) {
  return async (req, res, next) => {
    const ip = req.ip || "unknown";
    const windowSec = Math.ceil(windowMs / 1000);
    if (redisReady) {
      try {
        const key = `rl:${label}:${ip}`;
        const n = await redis.incr(key);
        if (n === 1) await redis.expire(key, windowSec);
        if (n > max) {
          res.setHeader("Retry-After", windowSec);
          return res.status(429).json({ error: `Terlalu banyak permintaan (${label})` });
        }
        return next();
      } catch { /* Redis error → fallback memory */ }
    }
    const now = Date.now();
    const rec = memHits.get(ip) || { t: now, n: 0 };
    if (now - rec.t > windowMs) { rec.t = now; rec.n = 0; }
    rec.n += 1;
    memHits.set(ip, rec);
    if (rec.n > max) {
      res.setHeader("Retry-After", windowSec);
      return res.status(429).json({ error: `Terlalu banyak permintaan (${label})` });
    }
    next();
  };
}
// Bersihkan map fallback sesekali agar tidak bocor memori
setInterval(() => {
  const now = Date.now();
  for (const [ip, rec] of memHits) if (now - rec.t > 60_000) memHits.delete(ip);
}, 60_000).unref();

// Security headers — no CSP for /api/* (proxied streams need inline resources)
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  // CSP hanya untuk SPA (bukan /api/*) — blokir XSS, izinkan inline style + blob media
  if (!req.path.startsWith("/api/")) {
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
      "img-src 'self' data: https://image.tmdb.org https://via.placeholder.com; " +
      "media-src 'self' blob: https:; connect-src 'self' https:; " +
      "frame-src https://www.youtube.com https://www.youtube-nocookie.com; " +
      "font-src 'self' data: https://fonts.gstatic.com; object-src 'none'; base-uri 'self'; frame-ancestors 'self'"
    );
  }
  next();
});

// JSON body for POST APIs
app.use("/api/events", express.json({ limit: "16kb" }));
app.use("/api/request-movie", express.json({ limit: "16kb" }));
app.use("/api/translate", express.json({ limit: "64kb" }));
app.use("/api/stream-prewarm", express.json({ limit: "16kb" }));

// ── Events API (analytics → MongoDB, fallback in-memory saat DB mati) ──
const events = [];
const EVENTS_MAX = 500;
app.post("/api/events", rateLimit({ max: 60, label: "events" }), async (req, res) => {
  const { type, meta } = req.body || {};
  if (!type || typeof type !== "string" || type.length > 64) {
    return res.status(400).json({ error: "type wajib string ≤64 char" });
  }
  const doc = { type, meta: meta || {}, t: Date.now(), ip: req.ip };
  if (isDbReady()) {
    try {
      await EventLog.create(doc);
      return res.status(204).end();
    } catch { /* DB error → fallback in-memory */ }
  }
  events.push(doc);
  if (events.length > EVENTS_MAX) events.splice(0, events.length - EVENTS_MAX);
  res.status(204).end();
});
app.get("/api/events", async (req, res) => {
  const q = (req.query.type || "").toString();
  try {
    if (isDbReady()) {
      const filter = q ? { type: q } : {};
      const list = await EventLog.find(filter).sort({ t: -1 }).limit(100).lean();
      return res.json({ count: list.length, events: list });
    }
  } catch { /* DB error → fallback in-memory */ }
  const list = q ? events.filter((e) => e.type === q) : events;
  res.json({ count: list.length, events: list.slice(-100) });
});

// ── Requested movies API (film yang dilaporkan user: stream tidak tersedia) ──
const requestedMovies = new Map(); // fallback in-memory saat DB mati
app.post("/api/request-movie", rateLimit({ max: 30, label: "request-movie" }), async (req, res) => {
  const { tmdb_id, type, imdb_id, title, year } = req.body || {};
  const id = Number(tmdb_id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "tmdb_id wajib integer positif" });
  }
  const doc = {
    tmdb_id: id,
    type: type === "tv" ? "tv" : "movie",
    imdb_id: typeof imdb_id === "string" ? imdb_id.slice(0, 32) : "",
    title: typeof title === "string" ? title.slice(0, 255) : "",
    year: Number.isInteger(Number(year)) ? Number(year) : null,
  };
  if (isDbReady()) {
    try {
      await RequestedMovie.findOneAndUpdate(
        { tmdb_id: id },
        {
          $set: { last_requested_at: new Date() },
          $setOnInsert: { ...doc },
          $inc: { count: 1 },
        },
        { upsert: true, new: true }
      );
      return res.status(204).end();
    } catch { /* DB error → fallback in-memory */ }
  }
  const prev = requestedMovies.get(id);
  requestedMovies.set(id, {
    tmdb_id: id,
    type: doc.type,
    imdb_id: doc.imdb_id || prev?.imdb_id || "",
    title: doc.title || prev?.title || "",
    year: doc.year ?? prev?.year ?? null,
    count: (prev?.count || 0) + 1,
    last_requested_at: new Date(),
  });
  res.status(204).end();
});
app.get("/api/request-movie", async (req, res) => {
  try {
    if (isDbReady()) {
      const list = await RequestedMovie.find().sort({ count: -1, last_requested_at: -1 }).limit(100).lean();
      return res.json({ count: list.length, movies: list });
    }
  } catch { /* DB error → fallback in-memory */ }
  const list = [...requestedMovies.values()].sort((a, b) => b.count - a.count).slice(0, 100);
  res.json({ count: list.length, movies: list });
});

// ── Aggregator: /api/media/:type/:id — Redis L2 → MongoDB L1 → TMDB live ──
app.get(
  "/api/media/:type/:id",
  rateLimit({ windowMs: 10_000, max: 40, label: "media" }),
  async (req, res) => {
    const { type, id } = req.params;
    if (!["movie", "tv"].includes(type)) {
      return res.status(400).json({ error: "type harus movie|tv" });
    }
    if (!/^\d+$/.test(id)) {
      return res.status(400).json({ error: "id harus numerik" });
    }
    const cacheKey = `/api/media/v2/${type}/${id}`;
    try {
      // Cache Layer Level 2 — Redis (24 jam), cegah DB diproses berulang
      const hit = await cacheGet(cacheKey);
      if (hit !== undefined) {
        res.setHeader("X-Cache", "HIT");
        return res.json(hit);
      }
      const data = await getAggregatedMedia(id, type);
      await cacheSet(cacheKey, data);
      res.setHeader("X-Cache", "MISS");
      res.json(data);
    } catch (err) {
      // DB mati / TMDB error → fallback fetch murni TMDB
      logger.error(`[api/media] error fetching ${type}/${id}:`, { error: err && (err.stack || err.message || err) });
      res.status(502).json({ error: `Aggregator gagal (${err.message || 'unknown error'})` });
    }
  }
);

// TMDB — key appended server-side, never reaches client; Redis cache 24h (fallback mem 5m)
app.use(
  "/api/tm",
  rateLimit({ windowMs: 10_000, max: 40, label: "tmdb" }),
  async (req, res, next) => {
    const hit = await cacheGet(req.originalUrl);
    if (hit !== undefined) {
      res.setHeader("X-Cache", "HIT");
      return res.json(hit);
    }
    next();
  },
  createProxyMiddleware({
    target: "https://api.themoviedb.org/3",
    changeOrigin: true,
    pathRewrite: (p) => p.replace(/^\/api\/tm/, ""),
    on: {
      proxyReq: (proxyReq) => {
        proxyReq.path += (proxyReq.path.includes("?") ? "&" : "?") + `api_key=${TMDB_KEY}`;
      },
      proxyRes: (proxyRes, req, res) => {
        // Cache only JSON GET responses (skip 429/errors)
        if (proxyRes.statusCode === 200 && req.method === "GET") {
          const chunks = [];
          proxyRes.on("data", (c) => chunks.push(c));
          proxyRes.on("end", () => {
            const body = Buffer.concat(chunks);
            try {
              cacheSet(req.originalUrl, JSON.parse(body.toString())).catch(() => {});
            } catch { /* non-JSON → skip */ }
          });
        }
      },
    },
  })
);

// Torrent search (apibay)
app.use(
  "/api/torrent",
  rateLimit({ windowMs: 60_000, max: 30, label: "torrent" }),
  createProxyMiddleware({
    target: "https://apibay.org",
    changeOrigin: true,
    pathRewrite: (p) => p.replace(/^\/api\/torrent/, ""),
  })
);

// CDN video segments — strip Origin/Referer (CDN 403s otherwise)
app.use(
  "/api/cdn",
  (req, res, next) => {
    // Sanitasi path: hanya izinkan karakter aman, blokir traversal/query injection
    if (/[^a-zA-Z0-9\-._~!$&'()*+,;=:@/%]/.test(req.path) || req.path.includes("..")) {
      return res.status(400).json({ error: "Invalid path" });
    }
    next();
  },
  createProxyMiddleware({
    target: "https://opalescentoblivion.space",
    changeOrigin: true,
    pathRewrite: (p) => p.replace(/^\/api\/cdn/, ""),
    on: {
      proxyReq: (proxyReq) => {
        proxyReq.removeHeader("origin");
        proxyReq.removeHeader("referer");
        proxyReq.removeHeader("authorization"); // Basic Auth lokal — jangan bocor ke CDN
      },
    },
  })
);

// yify subtitles — needs its own Referer
app.use(
  "/api/sub",
  createProxyMiddleware({
    target: "https://yifysubtitles.ch",
    changeOrigin: true,
    pathRewrite: (p) => p.replace(/^\/api\/sub/, ""),
    on: {
      proxyReq: (proxyReq) => {
        proxyReq.setHeader("Referer", "https://yifysubtitles.ch/");
        proxyReq.removeHeader("authorization");
      },
    },
  })
);

// subtitlecat — needs desktop UA
app.use(
  "/api/sc",
  createProxyMiddleware({
    target: "https://www.subtitlecat.com",
    changeOrigin: true,
    pathRewrite: (p) => p.replace(/^\/api\/sc/, ""),
    on: {
      proxyReq: (proxyReq) => {
        proxyReq.setHeader(
          "User-Agent",
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
        );
        proxyReq.removeHeader("authorization");
      },
    },
  })
);

// ── Multi-source stream aggregator (BFF) — AI selects best source ──

// CDN token cache — generate.php rate-limit ~1 req/menit (429 HTML), JWT berlaku 4 jam.
// Diambil sekali di server, dipakai semua client sampai mendekati expiry.
let cdnTok = { v: "", exp: 0 };
async function getCdnToken() {
  if (cdnTok.v && Date.now() < cdnTok.exp) return cdnTok.v;
  const r = await fetch("https://opalescentoblivion.space/generate.php");
  const t = (await r.text()).trim();
  if (!r.ok || !/^[A-Za-z0-9_-]+\./.test(t)) throw new Error(`token upstream ${r.status}`);
  let exp = Date.now() + 30 * 60_000; // fallback bila exp JWT tak terbaca
  try {
    const p = JSON.parse(Buffer.from(t.split(".")[1], "base64").toString());
    if (p.exp) exp = p.exp * 1000 - 300_000; // pakai ulang 5 menit sebelum expiry
  } catch { /* keep fallback */ }
  cdnTok = { v: t, exp };
  return t;
}

app.get(
  "/api/stream-source",
  rateLimit({ windowMs: 60_000, max: 30, label: "stream" }),
  async (req, res) => {
    try {
      const { type, imdb, tmdb, s, e, stream_urls } = req.query;
      if (type !== "movie" && type !== "tv") {
        return res.status(400).json({ error: "type wajib movie|tv" });
      }
      if (!imdb && !tmdb) return res.status(400).json({ error: "imdb atau tmdb wajib" });

      const aggregated = await getAggregatedStreamSources({
        type,
        imdb: imdb || undefined,
        tmdb: tmdb ? Number(tmdb) : undefined,
        season: s ? Number(s) : undefined,
        episode: e ? Number(e) : undefined,
      });

      const result = await getLegacyStreamSource({
        type,
        imdb: imdb || undefined,
        tmdb: tmdb ? Number(tmdb) : undefined,
        season: s ? Number(s) : undefined,
        episode: e ? Number(e) : undefined,
      });

      // Rewrite wasm_url for vidsrcme if present
      if (result?.vs?.wasm_url) {
        result.vs.wasm_url = `/api/wasm?u=${encodeURIComponent(result.vs.wasm_url)}`;
      }

      // Sertakan token CDN (cached 4 jam) — client tidak perlu panggil generate.php
      try {
        result.cdn_token = await getCdnToken();
      } catch { /* tanpa token: client tetap coba URL apa adanya */ }

      // Add AI selection metadata and all sources
      result._ai = {
        selectedProvider: aggregated.best?.provider,
        quality: aggregated.best?.quality,
        totalSources: aggregated.sources.length,
      };
      result._meta = {
        allSources: aggregated.sources,
      };

      res.json(result);
    } catch (err) {
      res.status(502).json({ error: `Gagal ambil sumber stream (${err.message})` });
    }
  }
);

// Pre-warm endpoint - called on hover to pre-fetch stream sources
app.post(
  "/api/stream-prewarm",
  rateLimit({ windowMs: 60_000, max: 30, label: "prewarm" }),
  async (req, res) => {
    try {
      const { type, imdb, tmdb, s, e } = req.body;
      if (type !== "movie" && type !== "tv") {
        return res.status(400).json({ error: "type wajib movie|tv" });
      }
      if (!imdb && !tmdb) return res.status(400).json({ error: "imdb atau tmdb wajib" });

      // Fire and forget - warm the cache AND pre-fetch embed pages
      const warmPromise = getAggregatedStreamSources({
        type,
        imdb: imdb || undefined,
        tmdb: tmdb ? Number(tmdb) : undefined,
        season: s ? Number(s) : undefined,
        episode: e ? Number(e) : undefined,
      }).then(async (result) => {
        // Pre-fetch embed pages for faster iframe loading
        if (result?.sources) {
          for (const src of result.sources) {
            if (src.embedUrl && src.embedUrl.startsWith("http")) {
              // Fire and forget - just warm the embed page in browser cache
              fetch(src.embedUrl, { 
                method: "HEAD", 
                headers: { "User-Agent": UA },
                signal: AbortSignal.timeout(5000)
              }).catch(() => {}); // Ignore errors
            }
          }
        }
      }).catch(() => {}); // Ignore errors

      res.json({ ok: true, message: "Pre-warming started" });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  }
);

// WASM binary passthrough — hanya izinkan host vidsrcme (anti open-proxy)
app.get(
  "/api/wasm",
  rateLimit({ windowMs: 60_000, max: 120, label: "wasm" }),
  async (req, res) => {
    const u = req.query.u;
    if (typeof u !== "string" || !/^https:\/\/[^/]*vidsrcme\.ru\/(wasm\.php\?[^ ]+|.+\.wasm(\?[^ ]*)?)$/i.test(u)) {
      return res.status(400).json({ error: "Invalid wasm url" });
    }
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 15_000);
      try {
        const r = await fetch(u, {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
          },
          signal: ctrl.signal,
        });
        if (!r.ok) throw new Error(`upstream ${r.status}`);
        const buf = Buffer.from(await r.arrayBuffer());
        res.setHeader("Content-Type", "application/wasm");
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.send(buf);
      } finally {
        clearTimeout(t);
      }
    } catch (err) {
      res.status(502).json({ error: `Gagal ambil wasm (${err.message})` });
    }
  }
);

// ── Google Translate (BFF) — client kirim batch, server cache 7 hari ──
const TRANSLATE_TTL = 604800; // 7 hari
app.post(
  "/api/translate",
  rateLimit({ windowMs: 60_000, max: 120, label: "translate" }),
  async (req, res) => {
    try {
      const { texts, from = "en", to = "id" } = req.body || {};
      if (!Array.isArray(texts) || !texts.length || texts.length > 500) {
        return res.status(400).json({ error: "texts wajib array 1–500" });
      }
      if (typeof from !== "string" || typeof to !== "string" || from.length > 8 || to.length > 8) {
        return res.status(400).json({ error: "from/to invalid" });
      }
      const key = `tr:${from}:${to}:${createHash("sha1").update(texts.join("\u0000")).digest("hex")}`;
      const hit = await cacheGet(key);
      if (hit !== undefined) return res.json({ translated: hit });
      const q = encodeURIComponent(texts.join("\n"));
      const j = await fetchJson(
        `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${from}&tl=${to}&dt=t&q=${q}`,
        { timeoutMs: 20_000 }
      );
      const parts = (j?.[0] || []).map((x) => x?.[0] || "");
      const translated = texts.map((_, i) => (parts[i] || "").trim());
      await cacheSet(key, translated, TRANSLATE_TTL);
      res.json({ translated });
    } catch (err) {
      res.status(502).json({ error: `Gagal terjemahkan (${err.message})` });
    }
  }
);

// ── Provider registry reload (dev/ops) ──
// Edit server/providers.json lalu panggil endpoint ini → reload tanpa restart.
app.post(
  "/api/admin/reload-providers",
  rateLimit({ windowMs: 60_000, max: 10, label: "reload-providers" }),
  async (req, res) => {
    try {
      const mod = await import("./server/services/streamAggregator.js");
      const n = (await mod.reloadProviders()).length;
      res.json({ ok: true, providers: n });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  }
);
app.get(
  "/api/admin/providers",
  rateLimit({ windowMs: 60_000, max: 30, label: "providers" }),
  async (req, res) => {
    try {
      const mod = await import("./server/services/streamAggregator.js");
      const providers = (await mod.loadProviders()).map((p) => ({ id: p.id, name: p.name, priority: p.priority }));
      res.json({ providers });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  }
);

// Static build
app.use(express.static(path.join(__dirname, "dist")));

// SPA fallback — tapi /api/* yang tidak dikenal → 404 JSON, bukan index.html
app.use("/api", (req, res) => res.status(404).json({ error: "Not found" }));
app.use((req, res) => res.sendFile(path.join(__dirname, "dist", "index.html")));

// Proxy error handler — return JSON 502 instead of hanging
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(502).json({ error: "Upstream request failed" });
});

const server = app.listen(PORT, () => {
  logger.info(`UpelFilm server → http://localhost:${PORT}`);
  // Notify systemd that service is ready (Type=notify)
  if (process.env.NOTIFY_SOCKET) {
    const dgram = require('dgram');
    const sock = dgram.createSocket('unix_dgram');
    sock.send('READY=1', 0, 7, process.env.NOTIFY_SOCKET, (err) => {
      if (err) logger.warn('Systemd notify failed:', err.message);
      sock.close();
    });
  }
});

// MongoDB (optional) — koneksi async, tidak memblokir startup; fallback in-memory jika gagal
connectDb();

// Fase 4: Cron job — sinkronisasi drakor tiap 02:00 (hanya jika DB siap)
// + run 1x instan saat start (2 judul pertama) sebagai bukti jalan.
setTimeout(async () => {
  if (!isDbReady()) {
    logger.warn("[CRON] MongoDB belum siap — cron dilewati.");
    return;
  }
  try {
    startCron();
  } catch (err) {
    logger.error('[CRON] Gagal memulai scheduler:', { error: err && (err.stack || err.message || err) });
  }
  try {
    await syncTrendingDrakor({ limit: 2 });
  } catch (err) {
    logger.error('[CRON] Simulasi gagal:', { error: err && (err.stack || err.message || err) });
  }
}, 3000);

// Graceful shutdown — tutup koneksi bersih saat SIGINT/SIGTERM
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    logger.info(`${sig} received — shutting down...`);
    server.close(() => {
      redis.quit().catch(() => {});
      mongoose.disconnect().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref(); // force-exit jika macet
  });
}

// Anti-crash: jangan biarkan unhandled rejection/exception mematikan server diam-diam.
// 500 harus muncul di log, bukan server mati tanpa jejak.
process.on("unhandledRejection", (err) => {
  logger.error("[unhandledRejection]", { error: err && (err.stack || err.message || err) });
});
process.on("uncaughtException", (err) => {
  console.error("[uncaughtException]", err && (err.stack || err.message || err));
});
