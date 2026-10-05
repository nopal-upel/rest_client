// server/services/streamAggregator.js — Multi-source stream aggregator with AI selection
// Providers: vidsrcme, vidsrc.xyz, embed.su, 2embed, etc.

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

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

// Provider configs - URL patterns aligned with working client-side streamSources.js
const PROVIDERS = [
  {
    id: "vidsrcme",
    name: "vidsrc.me",
    priority: 1, // highest priority - returns direct HLS
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      const qs = new URLSearchParams();
      qs.set("type", type);
      if (imdb) qs.set("imdb", imdb);
      if (tmdb) qs.set("tmdb", tmdb);
      if (season) qs.set("s", season);
      if (episode) qs.set("e", episode);
      qs.set("stream_urls", "1");
      const j = await fetchJson(`https://data.vidsrcme.ru/api.php?${qs}`);
      if (!j?.data?.stream_urls) return null;
      const urls = await decryptVidsrcme(j.data.stream_urls, j.vs?.wasm_url);
      // Also return embed page URL for iframe playback
      const embedUrl = type === "movie" 
        ? `https://vidsrc.me/embed/movie?tmdb=${tmdb}`
        : `https://vidsrc.me/embed/tv?tmdb=${tmdb}&season=${season}&episode=${episode}`;
      return { urls, fileName: j.data.file_name, imdbId: j.data.imdb_id, provider: "vidsrcme", wasmUrl: j.vs?.wasm_url, embedUrl };
    },
  },
  {
    id: "vidsrc_to",
    name: "vidsrc.to",
    priority: 2,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://vidsrc.to/embed/movie/{tmdbId} or /embed/tv/{tmdbId}/{season}/{episode}
      const base = type === "movie" ? "https://vidsrc.to/embed/movie" : "https://vidsrc.to/embed/tv";
      const url = season ? `${base}/${tmdb}/${season}/${episode}` : `${base}/${tmdb}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "vidsrc_to", embedUrl, qualityHint: "HD" };
    },
  },
  // DISABLED: 2embed.stream consistently returns 404
  // {
  //   id: "2embed_stream",
  //   name: "2embed.stream",
  //   priority: 3,
  //   fetch: async ({ type, imdb, tmdb, season, episode }) => {
  //     const base = type === "movie" ? "https://www.2embed.stream/embed/movie" : "https://www.2embed.stream/embed/tv";
  //     const url = season ? `${base}/${tmdb}?s=${season}&e=${episode}` : `${base}/${tmdb}`;
  //     const html = await fetchText(url);
  //     const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
  //     if (!iframeMatch) return null;
  //     let embedUrl = iframeMatch[1];
  //     if (embedUrl.startsWith("/")) {
  //       embedUrl = "https://www.2embed.stream" + embedUrl;
  //     }
  //     return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "2embed_stream", embedUrl, qualityHint: "HD" };
  //   },
  // },
  {
    id: "2embed_cc",
    name: "2embed.cc",
    priority: 4,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://www.2embed.cc/embed/{tmdbId}
      const base = "https://www.2embed.cc/embed";
      const url = `${base}/${tmdb}${season ? `?s=${season}&e=${episode}` : ""}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "2embed_cc", embedUrl, qualityHint: "HD" };
    },
  },
  {
    id: "superembed",
    name: "superembed.stream",
    priority: 5,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://superembed.stream/embed?tmdb=movie_{tmdbId}
      const params = new URLSearchParams();
      params.set("tmdb", type === "movie" ? `movie_${tmdb}` : `tv_${tmdb}`);
      if (season) params.set("season", season);
      if (episode) params.set("episode", episode);
      const url = `https://superembed.stream/embed?${params}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "superembed", embedUrl, qualityHint: "HD" };
    },
  },
  {
    id: "multiembed",
    name: "multiembed.mov",
    priority: 6,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://multiembed.mov/?video_id={tmdbId}&tmdb=1
      const params = new URLSearchParams();
      params.set("video_id", tmdb);
      params.set("tmdb", "1");
      if (season) params.set("s", season);
      if (episode) params.set("e", episode);
      const url = `https://multiembed.mov/?${params}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "multiembed", embedUrl, qualityHint: "SD" };
    },
  },
  {
    id: "embed_su",
    name: "embed.su",
    priority: 7,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://embed.su/embed/movie/{tmdbId}
      const base = type === "movie" ? "https://embed.su/embed/movie" : "https://embed.su/embed/tv";
      const url = season ? `${base}/${tmdb}?s=${season}&e=${episode}` : `${base}/${tmdb}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "embed_su", embedUrl, qualityHint: "HD" };
    },
  },
  {
    id: "cinezone",
    name: "cinezone.to",
    priority: 8,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://cinezone.to/embed/movie/{tmdbId}
      const base = type === "movie" ? "https://cinezone.to/embed/movie" : "https://cinezone.to/embed/tv";
      const url = season ? `${base}/${tmdb}?s=${season}&e=${episode}` : `${base}/${tmdb}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "cinezone", embedUrl, qualityHint: "HD" };
    },
  },
  {
    id: "hdtoday",
    name: "hdtoday.cc",
    priority: 9,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://hdtoday.cc/embed/movie/{tmdbId}
      const base = type === "movie" ? "https://hdtoday.cc/embed/movie" : "https://hdtoday.cc/embed/tv";
      const url = season ? `${base}/${tmdb}?s=${season}&e=${episode}` : `${base}/${tmdb}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "hdtoday", embedUrl, qualityHint: "HD" };
    },
  },
  {
    id: "myflixer",
    name: "myflixer.pw",
    priority: 10,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://myflixer.pw/embed/{tmdbId}
      const base = "https://myflixer.pw/embed";
      const url = `${base}/${tmdb}${season ? `?s=${season}&e=${episode}` : ""}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "myflixer", embedUrl, qualityHint: "HD" };
    },
  },
  {
    id: "bflix",
    name: "bflix.to",
    priority: 11,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://bflix.to/embed/movie/{tmdbId}
      const base = type === "movie" ? "https://bflix.to/embed/movie" : "https://bflix.to/embed/tv";
      const url = season ? `${base}/${tmdb}?s=${season}&e=${episode}` : `${base}/${tmdb}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "bflix", embedUrl, qualityHint: "HD" };
    },
  },
  {
    id: "sockshare",
    name: "sockshare.ac",
    priority: 12,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://sockshare.ac/embed/{tmdbId}
      const base = "https://sockshare.ac/embed";
      const url = `${base}/${tmdb}${season ? `?s=${season}&e=${episode}` : ""}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "sockshare", embedUrl, qualityHint: "SD" };
    },
  },
  {
    id: "vidlink",
    name: "vidlink.pro",
    priority: 13,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://vidlink.pro/movie/{tmdbId}
      const base = type === "movie" ? "https://vidlink.pro/movie" : "https://vidlink.pro/tv";
      const url = season ? `${base}/${tmdb}?s=${season}&e=${episode}` : `${base}/${tmdb}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "vidlink", embedUrl, qualityHint: "HD" };
    },
  },
  {
    id: "moviebox",
    name: "moviebox.pro",
    priority: 14,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://moviebox.pro/embed/movie/{tmdbId}
      const base = type === "movie" ? "https://moviebox.pro/embed/movie" : "https://moviebox.pro/embed/tv";
      const url = season ? `${base}/${tmdb}?s=${season}&e=${episode}` : `${base}/${tmdb}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "moviebox", embedUrl, qualityHint: "HD" };
    },
  },
  {
    id: "fembed",
    name: "fembed-hd.com",
    priority: 15,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://fembed-hd.com/v/{tmdbId}
      const base = "https://fembed-hd.com/v";
      const url = `${base}/${tmdb}${season ? `?s=${season}&e=${episode}` : ""}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "fembed", embedUrl, qualityHint: "HD" };
    },
  },
  {
    id: "gdrive",
    name: "driveplayer.net",
    priority: 16,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://driveplayer.net/embed/{tmdbId}
      const base = "https://driveplayer.net/embed";
      const url = `${base}/${tmdb}${season ? `?s=${season}&e=${episode}` : ""}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "gdrive", embedUrl, qualityHint: "SD" };
    },
  },
  {
    id: "streamwish",
    name: "streamwish.to",
    priority: 17,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://streamwish.to/e/{tmdbId}
      const base = "https://streamwish.to/e";
      const url = `${base}/${tmdb}${season ? `?s=${season}&e=${episode}` : ""}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "streamwish", embedUrl, qualityHint: "SD" };
    },
  },
  {
    id: "filemoon",
    name: "filemoon.sx",
    priority: 18,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://filemoon.sx/e/{tmdbId}
      const base = "https://filemoon.sx/e";
      const url = `${base}/${tmdb}${season ? `?s=${season}&e=${episode}` : ""}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "filemoon", embedUrl, qualityHint: "SD" };
    },
  },
  {
    id: "voe",
    name: "voe.sx",
    priority: 19,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://voe.sx/e/{tmdbId}
      const base = "https://voe.sx/e";
      const url = `${base}/${tmdb}${season ? `?s=${season}&e=${episode}` : ""}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "voe", embedUrl, qualityHint: "SD" };
    },
  },
  {
    id: "123embed",
    name: "123embed.site",
    priority: 20,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://api.123embed.site/embed/{tmdbId}
      const base = "https://api.123embed.site/embed";
      const url = `${base}/${tmdb}${season ? `?s=${season}&e=${episode}` : ""}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "123embed", embedUrl, qualityHint: "SD" };
    },
  },
  {
    id: "smashystream",
    name: "smashystream.com",
    priority: 21,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      // Working pattern: https://embed.smashystream.com/playere.php?tmdb={tmdbId}
      const params = new URLSearchParams();
      params.set("tmdb", tmdb);
      if (season) params.set("s", season);
      if (episode) params.set("e", episode);
      const url = `https://embed.smashystream.com/playere.php?${params}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "smashystream", embedUrl, qualityHint: "SD" };
    },
  },
];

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

// Health check for embed URLs - verify they return 200 and contain iframe/video content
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
      console.warn(`[streamAggregator] Embed URL health check failed: ${embedUrl} -> ${r.status}`);
      return false;
    }
    
    // Quick content check - should contain iframe or video player
    const text = await r.text();
    const hasPlayer = /<iframe|<video|<source|player|embed/i.test(text);
    if (!hasPlayer) {
      console.warn(`[streamAggregator] Embed URL has no player content: ${embedUrl}`);
      return false;
    }
    
    return true;
  } catch (err) {
    console.warn(`[streamAggregator] Embed URL health check error: ${embedUrl} -> ${err.message}`);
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

  // Fetch all providers in parallel with timeout
  const results = await Promise.allSettled(
    PROVIDERS.map((p) => 
      Promise.race([
        p.fetch({ type, imdb, tmdb, season, episode }).then((r) => r ? { ...r, providerPriority: p.priority } : null),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 8000))
      ])
    )
  );

  let sources = results
    .filter((r) => r.status === "fulfilled" && r.value)
    .map((r) => r.value);

  // Filter out sources with broken embed URLs (404, etc.)
  // Only check embedUrl if present (iframe providers)
  let sourcesWithEmbed = sources.filter(s => s.embedUrl);
  const sourcesWithoutEmbed = sources.filter(s => !s.embedUrl);
  
  if (sourcesWithEmbed.length > 0) {
    const healthResults = await Promise.allSettled(
      sourcesWithEmbed.map(s => checkEmbedUrlHealth(s.embedUrl))
    );
    
    sourcesWithEmbed = sourcesWithEmbed.filter((s, i) => 
      healthResults[i].status === "fulfilled" && healthResults[i].value === true
    );
    
    console.log(`[streamAggregator] Filtered ${results.filter(r => r.status === "fulfilled" && r.value).length - sourcesWithEmbed.length - sourcesWithoutEmbed.length} broken embed sources`);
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
  if (!best) throw new Error("Tidak ada sumber stream tersedia");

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