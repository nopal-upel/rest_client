// Load environment variables FIRST (before any other imports)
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

// Trust proxy
app.set("trust proxy", 1);

// ─── Middleware ───
app.use(cookieParser());
app.use(express.json({ limit: "16kb" }));
app.use(requestLogger);

// ─── Health Check Endpoint ───
app.get("/api/health", async (req, res) => {
  return res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    mongodb: isDbReady() ? "connected" : "disconnected",
    redis: redisReady ? "connected" : "disconnected",
    tmdb: process.env.TMDB_API_KEY ? "configured" : "missing"
  });
});

// ─── Login Rate Limiting (in-memory, per IP) ───
const loginAttempts = new Map(); // ip -> { count, resetAt }
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 menit

function checkLoginRateLimit(req, res) {
  const ip = req.ip || "unknown";
  const now = Date.now();
  const entry = loginAttempts.get(ip);

  if (entry && now < entry.resetAt) {
    if (entry.count >= LOGIN_MAX_ATTEMPTS) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      res.setHeader("Retry-After", String(retryAfter));
      return false;
    }
  } else {
    loginAttempts.set(ip, { count: 0, resetAt: now + LOGIN_WINDOW_MS });
  }
  // Bersihkan entry kedaluwarsa sesekali
  if (loginAttempts.size > 1000) {
    for (const [key, val] of loginAttempts) {
      if (now >= val.resetAt) loginAttempts.delete(key);
    }
  }
  return true;
}

function recordLoginFailure(req) {
  const ip = req.ip || "unknown";
  const entry = loginAttempts.get(ip);
  if (entry) entry.count++;
}

// ─── Auth Routes ───
app.post("/api/auth/login", async (req, res) => {
  if (!checkLoginRateLimit(req, res)) {
    logger.warn("Login rate limit exceeded", { ip: req.ip });
    return res.status(429).json({ error: "Too many attempts, try again later" });
  }

  const { username, password } = req.body || {};
  const expectedUser = process.env.AUTH_USER;
  const expectedPassHash = process.env.AUTH_PASS_HASH;

  if (!expectedUser || !expectedPassHash) {
    return res.status(500).json({ error: "Auth not configured on server" });
  }

  if (username !== expectedUser) {
    recordLoginFailure(req);
    logger.warn("Login failed — invalid username", { ip: req.ip, username });
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const valid = await verifyPassword(password, expectedPassHash);
  if (!valid) {
    recordLoginFailure(req);
    logger.warn("Login failed — invalid password", { ip: req.ip, username });
    return res.status(401).json({ error: "Invalid credentials" });
  }

  loginAttempts.delete(req.ip || "unknown");
  logger.info("Login successful", { ip: req.ip, username });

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

app.use(optionalAuth);

// CSRF protection (lewati rute prewarm dan events)
app.use("/api/", (req, res, next) => {
  if (req.path.startsWith("/stream-prewarm") || req.path.startsWith("/events")) {
    return next();
  }
  return validateCsrfToken(req, res, next);
});

// ── Redis ──
const redis = createClient({
  url: process.env.REDIS_URL || "redis://127.0.0.1:6379",
  socket: {
    connectTimeout: 3000,
    reconnectStrategy: (retries) => Math.min(retries * 200, 3000),
  },
});
let redisReady = false;
redis.on("error", () => { redisReady = false; });
redis.on("ready", () => { redisReady = true; });
redis.connect().catch(() => {});

const memCache = new Map();
async function cacheGet(key) {
  if (redisReady) {
    try {
      const raw = await redis.get(key);
      if (raw != null) return JSON.parse(raw);
    } catch {}
  }
  const hit = memCache.get(key);
  if (hit && Date.now() - hit.t < 300000) return hit.v;
  return undefined;
}

async function cacheSet(key, value, ttl = 86400) {
  if (redisReady) {
    try {
      await redis.set(key, JSON.stringify(value), { EX: ttl });
      return;
    } catch {}
  }
  memCache.set(key, { t: Date.now(), v: value });
  if (memCache.size > 500) memCache.delete(memCache.keys().next().value);
}

// ─── OpenSubtitles proxy ───
// Keep the API key in the local backend. VITE_* variables are embedded in the
// frontend during the build and therefore are unsuitable for a private key.
const OPEN_SUBTITLES_BASE = "https://api.opensubtitles.com/api/v1";
const subtitleCache = new Map();
const SUBTITLE_CACHE_TTL = 30 * 60 * 1000;

app.get("/api/subtitles", async (req, res) => {
  const apiKey = process.env.OPENSUBTITLES_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: "OpenSubtitles belum dikonfigurasi" });
  }

  const { tmdb_id: tmdbId, languages, type, season, episode } = req.query;
  if (!/^\d+$/.test(String(tmdbId || "")) || !/^[a-z]{2,3}$/i.test(String(languages || ""))) {
    return res.status(400).json({ error: "Parameter subtitle tidak valid" });
  }
  if (!["movie", "tv"].includes(type)) {
    return res.status(400).json({ error: "Tipe media tidak valid" });
  }

  const search = new URLSearchParams({
    tmdb_id: String(tmdbId),
    languages: String(languages),
    type,
  });
  if (type === "tv") {
    if (/^\d+$/.test(String(season || ""))) search.set("season_number", String(season));
    if (/^\d+$/.test(String(episode || ""))) search.set("episode_number", String(episode));
  }

  const cacheKey = search.toString();
  const cached = subtitleCache.get(cacheKey);
  if (cached && Date.now() - cached.at < SUBTITLE_CACHE_TTL) {
    res.type("text/plain; charset=utf-8").send(cached.text);
    return;
  }

  const headers = {
    "Api-Key": apiKey,
    "User-Agent": "Plix/1.0",
    Accept: "application/json",
  };
  try {
    const searchResponse = await fetch(`${OPEN_SUBTITLES_BASE}/subtitles?${search}`, { headers });
    if (!searchResponse.ok) {
      logger.warn("OpenSubtitles search failed", { status: searchResponse.status });
      return res.status(502).json({ error: `OpenSubtitles search gagal (${searchResponse.status})` });
    }
    const searchData = await searchResponse.json();
    const file = searchData.data?.[0]?.files?.find((item) => item.file_id);
    if (!file) return res.status(404).json({ error: "Subtitle tidak ditemukan" });

    const downloadResponse = await fetch(`${OPEN_SUBTITLES_BASE}/download`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ file_id: file.file_id, sub_format: "srt" }),
    });
    if (!downloadResponse.ok) {
      logger.warn("OpenSubtitles download request failed", { status: downloadResponse.status });
      return res.status(502).json({ error: `OpenSubtitles download gagal (${downloadResponse.status})` });
    }
    const downloadData = await downloadResponse.json();
    if (!downloadData.link) return res.status(502).json({ error: "Link download subtitle tidak tersedia" });

    const fileResponse = await fetch(downloadData.link, { headers: { "User-Agent": "Plix/1.0" } });
    if (!fileResponse.ok) return res.status(502).json({ error: "File subtitle tidak dapat diunduh" });
    const text = await fileResponse.text();
    if (!text.trim()) return res.status(502).json({ error: "File subtitle kosong" });

    subtitleCache.set(cacheKey, { at: Date.now(), text });
    if (subtitleCache.size > 100) subtitleCache.delete(subtitleCache.keys().next().value);
    res.type("text/plain; charset=utf-8").send(text);
  } catch (err) {
    logger.warn("OpenSubtitles request failed", { error: err.message });
    res.status(502).json({ error: "Tidak dapat terhubung ke OpenSubtitles" });
  }
});

// Security headers — izinkan iframe YouTube dan media eksternal untuk trailer
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  if (!req.path.startsWith("/api/")) {
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self' https: data: blob:; " +
      "script-src 'self' 'unsafe-eval' 'unsafe-inline' blob: https:; " +
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
      "img-src 'self' data: blob: https://image.tmdb.org https://via.placeholder.com https:; " +
      "media-src 'self' blob: https:; " +
      "connect-src 'self' https: http://localhost:* ws://localhost:*; " +
      "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https:; " +
      "font-src 'self' data: https://fonts.gstatic.com;"
    );
  }
  next();
});

// APIs
app.use("/api/events", express.json({ limit: "16kb" }));
app.use("/api/request-movie", express.json({ limit: "16kb" }));
app.use("/api/translate", express.json({ limit: "64kb" }));
app.use("/api/stream-prewarm", express.json({ limit: "16kb" }));

app.get("/api/media/:type/:id", async (req, res) => {
  const { type, id } = req.params;
  try {
    const data = await getAggregatedMedia(id, type);
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: `Aggregator gagal (${err.message})` });
  }
});

app.post("/api/stream-prewarm", async (req, res) => {
  try {
    const { type, imdb, tmdb, s, e } = req.body || {};
    if (type && (imdb || tmdb)) {
      getAggregatedStreamSources({
        type,
        imdb: imdb || undefined,
        tmdb: tmdb ? Number(tmdb) : undefined,
        season: s ? Number(s) : undefined,
        episode: e ? Number(e) : undefined,
      }).catch(() => {});
    }
    return res.json({ ok: true });
  } catch (err) {
    return res.status(200).json({ ok: false, error: err.message });
  }
});

// ─── TMDB PROXY (DINAMIS MENGAMBIL DARI .ENV TANPA KODE HARDCODE) ───
app.use(
  "/api/tm",
  createProxyMiddleware({
    target: "https://api.themoviedb.org/3",
    changeOrigin: true,
    pathRewrite: (p) => p.replace(/^\/api\/tm/, ""),
    on: {
      proxyReq: (proxyReq) => {
        const apiKey = process.env.TMDB_API_KEY || "";
        proxyReq.path += (proxyReq.path.includes("?") ? "&" : "?") + `api_key=${apiKey}`;
      },
    },
  })
);

app.use(
  "/api/cdn",
  createProxyMiddleware({
    target: "https://opalescentoblivion.space",
    changeOrigin: true,
    pathRewrite: (p) => p.replace(/^\/api\/cdn/, ""),
    on: {
      proxyReq: (proxyReq) => {
        proxyReq.removeHeader("origin");
        proxyReq.removeHeader("referer");
      },
    },
  })
);

app.get("/api/stream-source", async (req, res) => {
  try {
    const { type, imdb, tmdb, s, e } = req.query;
    const result = await getLegacyStreamSource({ type, imdb, tmdb: tmdb ? Number(tmdb) : undefined, season: s ? Number(s) : undefined, episode: e ? Number(e) : undefined });
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: `Gagal ambil sumber stream (${err.message})` });
  }
});

// Static build
app.use(express.static(path.join(__dirname, "dist")));
app.use("/api", (req, res) => res.status(404).json({ error: "Not found" }));
app.use((req, res) => res.sendFile(path.join(__dirname, "dist", "index.html")));

// Electron waits for this before it loads the renderer. This keeps the
// production app on an http origin instead of file://, which is required by
// several embedded media providers.
export const serverReady = new Promise((resolve, reject) => {
  const server = app.listen(PORT, () => {
    logger.info(`UpelFilm server → http://localhost:${PORT}`);
    resolve(server);
  });
  server.once("error", reject);
});

connectDb();
