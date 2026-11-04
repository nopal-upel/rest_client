// Vercel Serverless Function — /api/translate
// Google Translate BFF with caching
import { createHash } from "crypto";

const TRANSLATE_TTL = 7 * 24 * 60 * 60 * 1000; // 7 days
const cache = new Map();

function cacheGet(key) {
  const entry = cache.get(key);
  if (entry && Date.now() - entry.ts < TRANSLATE_TTL) return entry.data;
  cache.delete(key);
  return undefined;
}

function cacheSet(key, data) {
  cache.set(key, { data, ts: Date.now() });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
}

async function fetchJson(url, { timeoutMs = 20_000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`upstream ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const { texts, from = "en", to = "id" } = req.body || {};
    if (!Array.isArray(texts) || !texts.length || texts.length > 500) {
      return res.status(400).json({ error: "texts wajib array 1–500" });
    }
    if (typeof from !== "string" || typeof to !== "string" || from.length > 8 || to.length > 8) {
      return res.status(400).json({ error: "from/to invalid" });
    }
    const key = `tr:${from}:${to}:${createHash("sha1").update(texts.join("\u0000")).digest("hex")}`;
    const hit = cacheGet(key);
    if (hit !== undefined) return res.json({ translated: hit });
    const q = encodeURIComponent(texts.join("\n"));
    const j = await fetchJson(
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${from}&tl=${to}&dt=t&q=${q}`,
      { timeoutMs: 20_000 }
    );
    const parts = (j?.[0] || []).map((x) => x?.[0] || "");
    const translated = texts.map((_, i) => (parts[i] || "").trim());
    cacheSet(key, translated);
    res.json({ translated });
  } catch (err) {
    res.status(502).json({ error: `Gagal terjemahkan (${err.message})` });
  }
}