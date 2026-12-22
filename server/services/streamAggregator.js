// server/services/streamAggregator.js — Multi-source stream aggregator with AI selection
// Providers: vidsrcme, vidsrc.xyz, embed.su, 2embed, etc.

import { default as logger } from "../logger.js";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

// Lazy import browserRenderer (puppeteer-core) — only loaded when a browser-render provider is used
let browserRenderer = null;
async function getBrowserRenderer() {
  if (browserRenderer) return browserRenderer;
  try {
    browserRenderer = await import('./browserRenderer.js');
    if (!browserRenderer.isAvailable()) {
      logger.warn('[streamAggregator] puppeteer-core not available, browser-render providers disabled');
      return null;
    }
    return browserRenderer;
  } catch (err) {
    logger.warn('[streamAggregator] Failed to load browserRenderer:', { error: err.message });
    return null;
  }
}

// In-memory cache with TTL (5 min for sources, 30 min for WASM)
const CACHE = new Map();
const WASM_CACHE = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
const WASM_CACHE_TTL = 30 * 60 * 1000; // 30 minutes

function getCacheKey(type, imdb, tmdb, season, episode) {
  return `${type}:${imdb || tmdb}:${season || 1}:${episode || 1}`;
}

function getCached(key) {
  const entry = CACHE.get(key);
  if (entry && Date.now() - entry.ts < CACHE_TTL) return entry.data;
  return null;
}

function setCache(key, data) {
  CACHE.set(key, { data, ts: Date.now() });
  // Prevent memory leak - max 500 entries
  if (CACHE.size > 500) {
    const firstKey = CACHE.keys().next().value;
    CACHE.delete(firstKey);
  }
}

function getWasmCached(url) {
  const entry = WASM_CACHE.get(url);
  if (entry && Date.now() - entry.ts < WASM_CACHE_TTL) return entry.data;
  return null;
}

function setWasmCached(url, data) {
  WASM_CACHE.set(url, { data, ts: Date.now() });
  if (WASM_CACHE.size > 50) {
    const firstKey = WASM_CACHE.keys().next().value;
    WASM_CACHE.delete(firstKey);
  }
}

async function fetchJson(url, { timeoutMs = 8_000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: ctrl.signal });
    if (!r.ok) throw new Error(`upstream ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

// Provider registry loaded from server/providers.json.
// Tambah/ubah provider di sini → tanpa rebuild, tanpa restart server (reload via /api/admin/reload-providers).
// Setiap provider punya `kind` yang memicu fetcher:
//   - "vidsrcme-api"  : API khusus (data.vidsrcme.ru) + WASM decrypt → direct HLS
//   - "embed-iframe" : fetch HTML embed page, extract <iframe src>
//   - "embed-query"  : like embed-iframe tapikan URL punya query params
// Template syntax di `url`:
//   {type}        -> "movie" | "tv"
//   {tmdb}        -> TMDB id
//   {season},{episode} -> optional, diisi "" kalau tidak ada
//   {&season,episode} -> prefix "&" hanya kalau keduanya ada
let PROVIDERS = null;

function buildUrl(tmpl, { type, tmdb, season, episode }) {
  const hasSeason = season && String(season).length > 0;
  const hasEpisode = episode && String(episode).length > 0;
  const s = hasSeason ? String(season) : '';
  const e = hasEpisode ? String(episode) : '';

  return tmpl
    .replace('{type}', type)
    .replace('{tmdb}', String(tmdb))
    .replace('{season}', s)
    .replace('{episode}', e)
    .replace('{&season,episode}', (hasSeason && hasEpisode) ? `&s=${s}&e=${e}` : '')
    .replace('{?season,episode}', (hasSeason && hasEpisode) ? `?s=${s}&e=${e}` : '');
}

function makeEmbedProvider(entry) {
  return {
    id: entry.id,
    name: entry.name,
    priority: entry.priority,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      const url = buildUrl(entry.url, { type, tmdb, season, episode });
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return {
        urls: [embedUrl],
        fileName: '',
        imdbId: imdb,
        provider: entry.id,
        embedUrl,
        qualityHint: entry.qualityHint || 'HD',
      };
    },
  };
}

export async function loadProviders() {
  if (PROVIDERS) return PROVIDERS;
  try {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const data = JSON.parse(
      readFileSync(fileURLToPath(new URL('../providers.json', import.meta.url)), 'utf8')
    );
    PROVIDERS = data.providers
      .filter((p) => p.enabled !== false)
      .map((p) => {
        if (p.kind === 'vidsrcme-api') {
          return {
            id: p.id,
            name: p.name,
            priority: p.priority,
            fetch: async ({ type, imdb, tmdb, season, episode }) => {
              const qs = new URLSearchParams();
              qs.set('type', type);
              if (imdb) qs.set('imdb', imdb);
              if (tmdb) qs.set('tmdb', tmdb);
              if (season) qs.set('s', season);
              if (episode) qs.set('e', episode);
              qs.set('stream_urls', '1');
              const j = await fetchJson(`https://data.vidsrcme.ru/api.php?${qs}`);
              if (!j?.data?.stream_urls) return null;
              const urls = await decryptVidsrcme(j.data.stream_urls, j.vs?.wasm_url);
              const embedUrl = type === 'movie'
                ? `https://vidsrc.me/embed/movie?tmdb=${tmdb}`
                : `https://vidsrc.me/embed/tv?tmdb=${tmdb}&season=${season}&episode=${episode}`;
              return { urls, fileName: j.data.file_name, imdbId: j.data.imdb_id, provider: 'vidsrcme', wasmUrl: j.vs?.wasm_url, embedUrl };
            },
          };
        }
        if (p.kind === 'embed-query') {
          return {
            id: p.id,
            name: p.name,
            priority: p.priority,
            fetch: async ({ type, imdb, tmdb, season, episode }) => {
              const url = buildUrl(p.url, { type, tmdb, season, episode });
              return {
                urls: [url],
                fileName: '',
                imdbId: imdb,
                provider: p.id,
                embedUrl: url,
                qualityHint: p.qualityHint || 'HD',
              };
            },
          };
        }
        if (p.kind === 'browser-render') {
          return {
            id: p.id,
            name: p.name,
            priority: p.priority,
            fetch: async ({ type, imdb, tmdb, season, episode }) => {
              const br = await getBrowserRenderer();
              if (!br) return null;
              const url = buildUrl(p.url, { type, tmdb, season, episode });
              const result = await br.renderAndExtract(url);
              if (!result) return null;
              return {
                urls: result.urls,
                fileName: '',
                imdbId: imdb,
                provider: p.id,
                embedUrl: result.embedUrl,
                qualityHint: p.qualityHint || 'HD',
              };
            },
          };
        }
        if (p.kind === 'vidsrc-sh') {
          return {
            id: p.id,
            name: p.name,
            priority: p.priority,
            fetch: async ({ type, imdb, tmdb, season, episode }) => {
              const { fetchVidsrcSh } = await import('./vidsrc-sh.js');
              const result = await fetchVidsrcSh({ type, tmdb, season, episode });
              if (!result) return null;
              return {
                urls: result.urls,
                fileName: '',
                imdbId: result.imdbId || imdb,
                provider: p.id,
                embedUrl: result.embedUrl,
                qualityHint: result.qualityHint || 'HD',
              };
            },
          };
        }
        return makeEmbedProvider(p);
      });
  } catch (err) {
    logger.error('[streamAggregator] Failed to load providers.json, falling back to empty:', { error: err.message });
    PROVIDERS = [];
  }
  return PROVIDERS;
}

// Reload provider registry from disk (call after editing providers.json without restart)
export function reloadProviders() {
  PROVIDERS = null;
  return loadProviders();
}

async function fetchText(url, { timeoutMs = 15_000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA }, signal: ctrl.signal });
    if (!r.ok) throw new Error(`upstream ${r.status}`);
    return await r.text();
  } finally {
    clearTimeout(t);
  }
}

// Health check for embed URLs - verify they return 200
async function checkEmbedUrlHealth(embedUrl) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    const r = await fetch(embedUrl, {
      headers: { "User-Agent": UA },
      signal: ctrl.signal,
      redirect: "follow"
    });
    clearTimeout(t);

    if (!r.ok) {
      logger.warn(`[streamAggregator] Embed URL health check failed: ${embedUrl} -> ${r.status}`);
      return false;
    }

    // Status 200 OK - embed page is accessible
    // Note: Many valid players are JS-rendered SPAs, so we only check HTTP status
    return true;
  } catch (err) {
    logger.warn(`[streamAggregator] Embed URL health check error: ${embedUrl} -> ${err.message}`);
    return false;
  }
}

// vidsrcme decryption (same as useVideoStream) - with WASM caching
function b64uBytes(s) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
async function decryptVidsrcme(enc, wasmUrl) {
  if (!enc || !wasmUrl) return [];
  
  // Check WASM cache first
  let wasm = getWasmCached(wasmUrl);
  if (!wasm) {
    wasm = await (await fetch(wasmUrl)).arrayBuffer();
    setWasmCached(wasmUrl, wasm);
  }
  
  const { instance } = await WebAssembly.instantiate(wasm, {});
  const ex = instance.exports;
  const bytes = b64uBytes(enc);
  const ptr = ex.alloc(bytes.length);
  new Uint8Array(ex.memory.buffer, ptr, bytes.length).set(bytes);
  const outLen = ex.decrypt(ptr, bytes.length);
  return new TextDecoder().decode(new Uint8Array(ex.memory.buffer, ptr + 12, outLen))
    .split("\n").filter(Boolean);
}

// Detect source quality from filename or qualityHint
function detectSource(fileName, qualityHint) {
  // If provider gives explicit quality hint, use it
  if (qualityHint === "HD") return { code: "HD", label: "HD", color: "#4ade80", qualityScore: 90 };
  if (qualityHint === "SD") return { code: "SD", label: "SD", color: "#94a3b8", qualityScore: 40 };
  
  const f = (fileName || "").toLowerCase();
  if (/hdts|telesync/.test(f)) return { code: "HDTS", label: "HDTS", color: "#fb923c", qualityScore: 70 };
  if (/camrip|hdcam|hd[-.]cam|cam\.|workprint|dvdscr|screener|r5\b/.test(f)) return { code: "CAM", label: "CAM", color: "#f87171", qualityScore: 20 };
  if (/hdrip/.test(f)) return { code: "HDTS", label: "HDTS", color: "#fb923c", qualityScore: 65 };
  if (/(bluray|bdrip|brrip|web-?dl|webrip|2160p|4k|1080p|720p)/.test(f)) return { code: "HD", label: "HD", color: "#4ade80", qualityScore: 90 };
  if (/(dvdrip|hdtv|dvd|scr|screener)/.test(f)) return { code: "SD", label: "SD", color: "#94a3b8", qualityScore: 40 };
  return { code: "UNKNOWN", label: "Unknown", color: "#6b7280", qualityScore: 30 };
}

// AI-based source selection
function selectBestSource(sources) {
  if (!sources.length) return null;

  // Score each source
  const scored = sources.map((s) => {
    const quality = detectSource(s.fileName, s.qualityHint);
    let score = quality.qualityScore;

    // Provider priority bonus (lower priority number = higher priority)
    // Reduced from 5 to 3 per priority level to not override quality
    score += (6 - s.providerPriority) * 3;

    // Prefer direct HLS/m3u8 over embed iframes
    const isDirect = s.urls?.some((u) => u.includes(".m3u8") || u.includes(".mpd"));
    if (isDirect) score += 15;

    // Prefer sources with multiple quality levels
    if (s.urls && s.urls.length > 1) score += 10;

    // Penalize if no imdb_id (less reliable)
    if (!s.imdbId) score -= 10;

    return { ...s, score, quality };
  });

  // Sort by score descending
  scored.sort((a, b) => b.score - a.score);

  return scored[0];
}

// Main aggregator function - optimized with caching and early exit
export async function getAggregatedStreamSources({ type, imdb, tmdb, season, episode }) {
  const cacheKey = getCacheKey(type, imdb, tmdb, season, episode);
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const providers = await loadProviders();
  logger.debug(`[streamAggregator] Fetching ${providers.length} providers`, { type, tmdb, season, episode });

  // Fetch all providers in parallel. Each provider is capped so an unavailable
  // upstream does not keep the player request open indefinitely.
  const results = await Promise.allSettled(
    providers.map((p) =>
      Promise.race([
        p.fetch({ type, imdb, tmdb, season, episode })
          .then((source) => {
            if (!source) return null;
            return { ...source, providerPriority: p.priority };
          }),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 8_000)),
      ])
        .then((source) => {
          logger.debug(`[streamAggregator] Provider ${p.name} completed`, { found: Boolean(source) });
          return source;
        })
        .catch((err) => {
          logger.warn(`[streamAggregator] Provider ${p.name} failed: ${err.message}`);
          throw err;
        })
        .finally(() => {
          // Provider processing complete
        })
    )
  );

  // Log provider results for debugging
  const fulfilled = results.filter(r => r.status === "fulfilled");
  const rejected = results.filter(r => r.status === "rejected");
  if (rejected.length > 0) {
    logger.warn(`[streamAggregator] ${rejected.length} provider(s) failed`, {
      failed: rejected.map(r => r.reason?.message || 'unknown')
    });
  }

  let sources = results
    .filter((r) => r.status === "fulfilled" && r.value)
    .map((r) => r.value);

  // Filter out sources with broken embed URLs (404, etc.)
  // Only check embedUrl if present (iframe providers).
  // Skip health check for providers that already return direct m3u8/mpd URLs
  // (they don't need an embed page — the stream is already resolved).
  let sourcesWithEmbed = sources.filter(s => s.embedUrl && !s.urls?.some(u => /\.(m3u8|mpd)(\?|$)/i.test(u)));
  const sourcesWithoutEmbed = sources.filter(s => !s.embedUrl || s.urls?.some(u => /\.(m3u8|mpd)(\?|$)/i.test(u)));
  
  if (sourcesWithEmbed.length > 0) {
    const healthResults = await Promise.allSettled(
      sourcesWithEmbed.map(s => checkEmbedUrlHealth(s.embedUrl))
    );
    
    sourcesWithEmbed = sourcesWithEmbed.filter((s, i) => 
      healthResults[i].status === "fulfilled" && healthResults[i].value === true
    );
    
    logger.info(`[streamAggregator] Filtered ${results.filter(r => r.status === "fulfilled" && r.value).length - sourcesWithEmbed.length - sourcesWithoutEmbed.length} broken embed sources`);
  }
  
  sources = [...sourcesWithEmbed, ...sourcesWithoutEmbed];

  const best = selectBestSource(sources);

  const result = {
    sources,
    best,
    selectedProvider: best?.provider || null,
    selectedQuality: best?.quality || null,
    timestamp: Date.now(),
  };

  setCache(cacheKey, result);
  return result;
}

// For backward compatibility with existing /api/stream-source
export async function getLegacyStreamSource({ type, imdb, tmdb, season, episode }) {
  const { best, sources } = await getAggregatedStreamSources({ type, imdb, tmdb, season, episode });
  if (!best) {
    logger.warn(`[streamAggregator] No best source found`, {
      type, imdb, tmdb, season, episode,
      sourceCount: sources.length
    });
    throw new Error("Tidak ada sumber stream tersedia");
  }

  // Return in vidsrcme-compatible format
  return {
    data: {
      stream_urls: best.urls?.join("\n") || "",
      file_name: best.fileName || "",
      imdb_id: best.imdbId || imdb,
    },
    vs: {
      wasm_url: best.wasmUrl || "",
    },
    _meta: {
      provider: best.provider,
      quality: best.quality,
      allSources: sources.map((s) => ({
        urls: s.urls,
        fileName: s.fileName,
        imdbId: s.imdbId,
        provider: s.provider,
        embedUrl: s.embedUrl,
        qualityHint: s.qualityHint,
        providerPriority: s.providerPriority,
      })),
    },
  };
}
