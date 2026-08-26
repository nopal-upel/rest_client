// server/services/streamAggregator.js — Multi-source stream aggregator with AI selection
// Providers: vidsrcme, vidsrc.xyz, embed.su, 2embed, etc.

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

async function fetchJson(url, { timeoutMs = 15_000 } = {}) {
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

// Provider configs
const PROVIDERS = [
  {
    id: "vidsrcme",
    name: "vidsrc.me",
    priority: 1, // highest priority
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
      return { urls, fileName: j.data.file_name, imdbId: j.data.imdb_id, provider: "vidsrcme", wasmUrl: j.vs?.wasm_url };
    },
  },
  {
    id: "vidsrc_xyz",
    name: "vidsrc.xyz",
    priority: 2,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      const base = type === "movie" ? "https://vidsrc.xyz/embed/movie" : "https://vidsrc.xyz/embed/tv";
      const params = new URLSearchParams();
      if (imdb) params.set("imdb", imdb);
      if (tmdb) params.set("tmdb", tmdb);
      if (season) params.set("season", season);
      if (episode) params.set("episode", episode);
      const url = `${base}?${params}`;
      // vidsrc.xyz returns HTML page with iframe, need to extract
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "vidsrc_xyz", embedUrl };
    },
  },
  {
    id: "embed_su",
    name: "embed.su",
    priority: 3,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      const base = type === "movie" ? "https://embed.su/embed/movie" : "https://embed.su/embed/tv";
      const params = new URLSearchParams();
      if (imdb) params.set("imdb", imdb);
      if (tmdb) params.set("tmdb", tmdb);
      if (season) params.set("season", season);
      if (episode) params.set("episode", episode);
      const url = `${base}?${params}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "embed_su", embedUrl };
    },
  },
  {
    id: "2embed",
    name: "2embed.cc",
    priority: 4,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      const base = type === "movie" ? "https://2embed.cc/embed/movie" : "https://2embed.cc/embed/tv";
      const params = new URLSearchParams();
      if (imdb) params.set("imdb", imdb);
      if (tmdb) params.set("tmdb", tmdb);
      if (season) params.set("s", season);
      if (episode) params.set("e", episode);
      const url = `${base}?${params}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "2embed", embedUrl };
    },
  },
  {
    id: "multiembed",
    name: "multiembed.mov",
    priority: 5,
    fetch: async ({ type, imdb, tmdb, season, episode }) => {
      const base = type === "movie" ? "https://multiembed.mov/embed/movie" : "https://multiembed.mov/embed/tv";
      const params = new URLSearchParams();
      if (imdb) params.set("imdb", imdb);
      if (tmdb) params.set("tmdb", tmdb);
      if (season) params.set("season", season);
      if (episode) params.set("episode", episode);
      const url = `${base}?${params}`;
      const html = await fetchText(url);
      const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (!iframeMatch) return null;
      const embedUrl = iframeMatch[1];
      return { urls: [embedUrl], fileName: "", imdbId: imdb, provider: "multiembed", embedUrl };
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

// vidsrcme decryption (same as useVideoStream)
function b64uBytes(s) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
async function decryptVidsrcme(enc, wasmUrl) {
  if (!enc || !wasmUrl) return [];
  const wasm = await (await fetch(wasmUrl)).arrayBuffer();
  const { instance } = await WebAssembly.instantiate(wasm, {});
  const ex = instance.exports;
  const bytes = b64uBytes(enc);
  const ptr = ex.alloc(bytes.length);
  new Uint8Array(ex.memory.buffer, ptr, bytes.length).set(bytes);
  const outLen = ex.decrypt(ptr, bytes.length);
  return new TextDecoder().decode(new Uint8Array(ex.memory.buffer, ptr + 12, outLen))
    .split("\n").filter(Boolean);
}

// Detect source quality from filename
function detectSource(fileName) {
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
    const quality = detectSource(s.fileName);
    let score = quality.qualityScore;

    // Provider priority bonus (lower priority number = higher priority)
    score += (6 - s.providerPriority) * 5;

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

// Main aggregator function
export async function getAggregatedStreamSources({ type, imdb, tmdb, season, episode }) {
  const results = await Promise.allSettled(
    PROVIDERS.map((p) => p.fetch({ type, imdb, tmdb, season, episode }).then((r) => r ? { ...r, providerPriority: p.priority } : null))
  );

  const sources = results
    .filter((r) => r.status === "fulfilled" && r.value)
    .map((r) => r.value);

  const best = selectBestSource(sources);

  return {
    sources,
    best,
    selectedProvider: best?.provider || null,
    selectedQuality: best?.quality || null,
    timestamp: Date.now(),
  };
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
      allSources: sources.filter((s) => s.provider !== best.provider),
    },
  };
}