// server/services/vidsrc-sh.js — Pure Node.js fetcher for vidsrc.sh / stellarconductornexus.com
// No browser needed! The encryption is ChaCha20 via WASM which runs natively in Node.js.
//
// Flow:
//   1. vs_src.php → embed URL (with token)
//   2. embed page → window.CFG (has playerUrl)
//   3. player page → window.CONFIG (has api + apiToken)
//   4. stream API with api_token → encrypted stream_urls + vs.wasm_url
//   5. WASM decrypt → m3u8 URLs

import { default as logger } from "../logger.js";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15.7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

// In-memory WASM cache (30 min TTL) — one module per w (window id)
const wasmCache = new Map();
const WASM_TTL = 30 * 60 * 1000;

async function getWasmModule(wasmUrl) {
  const cached = wasmCache.get(wasmUrl);
  if (cached && Date.now() - cached.ts < WASM_TTL) return cached.data;
  const r = await fetch(wasmUrl, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`wasm fetch ${r.status}`);
  const bytes = Buffer.from(await r.arrayBuffer());
  const mod = await WebAssembly.compile(bytes);
  wasmCache.set(wasmUrl, { data: mod, ts: Date.now() });
  return mod;
}

async function decryptStreamUrls(streamUrlsB64, vs, wasmModule) {
  const inst = await WebAssembly.instantiate(wasmModule, {});
  const ex = inst.exports;
  const enc = Buffer.from(streamUrlsB64, "base64");
  const ptr = ex.alloc(enc.length);
  new Uint8Array(ex.memory.buffer, ptr, enc.length).set(enc);
  const outLen = ex.decrypt(ptr, enc.length);
  const txt = new TextDecoder().decode(new Uint8Array(ex.memory.buffer, ptr + 12, outLen));
  return txt.split("\n").filter(s => s);
}

async function fetchJson(url, { timeoutMs = 8000, referer } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const headers = { "User-Agent": UA, Accept: "application/json" };
    if (referer) headers["Referer"] = referer;
    const r = await fetch(url, { headers, signal: ctrl.signal });
    if (!r.ok) throw new Error(`upstream ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

async function fetchText(url, { timeoutMs = 8000, referer } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const headers = { "User-Agent": UA };
    if (referer) headers["Referer"] = referer;
    const r = await fetch(url, { headers, signal: ctrl.signal });
    if (!r.ok) throw new Error(`upstream ${r.status}`);
    return await r.text();
  } finally {
    clearTimeout(t);
  }
}

/**
 * Fetch stream sources from vidsrc.sh ecosystem.
 * For movies: pure Node.js + WASM decrypt → direct m3u8 URLs.
 * For TV: returns embed URL (iframe fallback) — TV episode selection requires browser JS.
 * @param {object} opts - { type, tmdb, season, episode }
 * @returns {Promise<{urls: string[], title: string, imdbId: string|null, provider: string, embedUrl: string, qualityHint: string}|null>}
 */
async function fetchVidsrcSh({ type, tmdb, season, episode }) {
  // 1. vs_src.php → embed URL
  let vsSrcUrl = `https://vidsrc.sh/vs_src.php?type=${type}&id=${tmdb}`;
  if (type === 'tv' && season && episode) {
    vsSrcUrl += `&s=${season}&e=${episode}`;
  }
  logger.debug(`[vidsrc-sh] Fetching vs_src.php`, { url: vsSrcUrl });
  const j1 = await fetchJson(vsSrcUrl);
  if (!j1 || !j1.src) {
    logger.warn(`[vidsrc-sh] vs_src.php failed or no src`, { url: vsSrcUrl, response: j1 });
    return null;
  }
  const embedUrl = j1.src;

  // 2. embed page → window.CFG
  logger.debug(`[vidsrc-sh] Fetching embed page`, { embedUrl });
  const embedHtml = await fetchText(embedUrl, { referer: `https://vidsrc.sh/embed/${type}/${tmdb}` });
  const cfgMatch = embedHtml.match(/window\.CFG\s*=\s*(\{[\s\S]*?\});/);
  if (!cfgMatch) {
    logger.warn(`[vidsrc-sh] No window.CFG found in embed page`, { embedUrl });
    return null;
  }
  const CFG = JSON.parse(cfgMatch[1]);

  // TV index pages have no playerUrl — return embed URL for iframe playback
  if (!CFG.playerUrl || CFG.tvIndex) {
    logger.debug(`[vidsrc-sh] TV index or no playerUrl, returning embed URL`, { embedUrl });
    return {
      urls: [embedUrl],
      fileName: '',
      imdbId: '',
      provider: 'vidsrc-sh',
      embedUrl,
      qualityHint: 'HD',
    };
  }

  // 3. player page → window.CONFIG
  const playerUrl = new URL(CFG.playerUrl, new URL(embedUrl).origin).href;
  logger.debug(`[vidsrc-sh] Fetching player page`, { playerUrl });
  const playerHtml = await fetchText(playerUrl, { referer: embedUrl });
  const configMatch = playerHtml.match(/window\.CONFIG\s*=\s*(\{[\s\S]*?\});/);
  if (!configMatch) {
    logger.warn(`[vidsrc-sh] No window.CONFIG found in player page`, { playerUrl });
    return {
      urls: [embedUrl],
      fileName: '',
      imdbId: '',
      provider: 'vidsrc-sh',
      embedUrl,
      qualityHint: 'HD',
    };
  }
  const CONFIG = JSON.parse(configMatch[1]);

  // TV pages may not have api — return embed URL for iframe fallback
  if (!CONFIG.api) {
    logger.debug(`[vidsrc-sh] No API in CONFIG, returning embed URL`, { playerUrl });
    return {
      urls: [embedUrl],
      fileName: '',
      imdbId: '',
      provider: 'vidsrc-sh',
      embedUrl,
      qualityHint: 'HD',
    };
  }

  // 4. stream API with token
  const streamApi = CONFIG.api + "&api_token=" + encodeURIComponent(CONFIG.apiToken);
  logger.debug(`[vidsrc-sh] Fetching stream API`, { streamApi });
  const j4 = await fetchJson(streamApi, { referer: playerUrl });
  if (j4.status_code !== "200" || !j4.data) {
    logger.warn(`[vidsrc-sh] Stream API failed`, { status: j4.status_code, data: j4.data });
    return null;
  }

  let streamUrls = j4.data.stream_urls;
  const title = j4.data.title || "";
  const imdbId = j4.data.imdb_id || "";

  // 5. WASM decrypt if needed
  if (Array.isArray(streamUrls)) {
    logger.debug(`[vidsrc-sh] Got stream URLs directly`, { count: streamUrls.length });
    return { urls: streamUrls, title, imdbId, provider: "vidsrc-sh", embedUrl, qualityHint: "HD" };
  }

  if (typeof streamUrls === "string" && j4.vs) {
    logger.debug(`[vidsrc-sh] Decrypting stream URLs via WASM`, { wasmUrl: j4.vs.wasm_url });
    const wasmModule = await getWasmModule(j4.vs.wasm_url);
    const urls = await decryptStreamUrls(streamUrls, j4.vs, wasmModule);
    if (urls.length === 0) {
      logger.warn(`[vidsrc-sh] WASM decryption returned no URLs`);
      return null;
    }
    return { urls, title, imdbId, provider: "vidsrc-sh", embedUrl, qualityHint: "HD" };
  }

  logger.warn(`[vidsrc-sh] Unexpected stream_urls format`, { type: typeof streamUrls });
  return null;
export { fetchVidsrcSh };
