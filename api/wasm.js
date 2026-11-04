// Vercel Serverless Function — /api/wasm
// Proxy WASM binary dari vidsrcme.ru
import { createHash } from "crypto";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

// In-memory cache per-instance
const wasmCache = new Map();
const WASM_CACHE_TTL = 30 * 60 * 1000; // 30 minutes

function getWasmCached(url) {
  const entry = wasmCache.get(url);
  if (entry && Date.now() - entry.ts < WASM_CACHE_TTL) return entry.data;
  wasmCache.delete(url);
  return null;
}

function setWasmCached(url, data) {
  wasmCache.set(url, { data, ts: Date.now() });
  if (wasmCache.size > 50) wasmCache.delete(wasmCache.keys().next().value);
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  const u = req.query.u;
  if (typeof u !== "string" || !/^https:\/\/[^/]*vidsrcme\.ru\/(wasm\.php\?[^ ]+|.+\.wasm(\?[^ ]*)?)$/i.test(u)) {
    return res.status(400).json({ error: "Invalid wasm url" });
  }
  const cached = getWasmCached(u);
  if (cached) {
    res.setHeader("Content-Type", "application/wasm");
    res.setHeader("Cache-Control", "public, max-age=86400");
    return res.send(cached);
  }
  try {
    const r = await fetch(u, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(`upstream ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    setWasmCached(u, buf);
    res.setHeader("Content-Type", "application/wasm");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.send(buf);
  } catch (err) {
    res.status(502).json({ error: `Gagal ambil wasm (${err.message})` });
  }
}