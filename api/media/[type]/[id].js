// Vercel Serverless Function — /api/media/:type/:id
// Aggregator: MongoDB L1 → TMDB live (with MDL scraping)
import { connectDb, getDb } from "../../_db.js";

// In-memory cache (per-instance, TTL 24h)
const cache = new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000;

function cacheGet(key) {
  const entry = cache.get(key);
  if (entry && Date.now() - entry.ts < CACHE_TTL) return entry.data;
  cache.delete(key);
  return undefined;
}

function cacheSet(key, data) {
  cache.set(key, { data, ts: Date.now() });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  const { type, id } = req.query;
  if (!["movie", "tv"].includes(type)) {
    return res.status(400).json({ error: "type harus movie|tv" });
  }
  if (!/^\d+$/.test(id)) {
    return res.status(400).json({ error: "id harus numerik" });
  }
  const cacheKey = `/api/media/v2/${type}/${id}`;
  const hit = cacheGet(cacheKey);
  if (hit !== undefined) {
    res.setHeader("X-Cache", "HIT");
    return res.json(hit);
  }

  let data = null;
  try {
    const conn = await connectDb();
    const db = getDb();
    // Try MongoDB L1 (use aggregated_data if present)
    try {
      const col = db.collection("media");
      const doc = await col.findOne({ type, tmdb_id: String(id) });
      if (doc && doc.aggregated_data && Object.keys(doc.aggregated_data).length) {
        data = doc.aggregated_data;
      } else if (doc) {
        data = doc;
      }
    } catch (e) {
      console.warn("[api/media] MongoDB lookup failed:", e.message);
    }
  } catch (e) {
    console.warn("[api/media] MongoDB connect failed, falling back to TMDB:", e.message);
  }

  if (!data) {
      // Fallback: fetch from TMDB directly
      const apiKey = process.env.TMDB_API_KEY || process.env.VITE_TMDB_API_KEY;
      const url = `https://api.themoviedb.org/3/${type}/${id}?api_key=${encodeURIComponent(apiKey)}&language=id-ID&append_to_response=credits,videos,similar,external_ids`;
      const r = await fetch(url);
      if (!r.ok) throw new Error(`TMDB ${r.status}`);
      data = await r.json();
      data._type = type;
      data._tmdbId = Number(id);
    }

    cacheSet(cacheKey, data);
    res.setHeader("X-Cache", "MISS");
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: `Aggregator gagal: ${err.message}` });
  }
}