// Vercel Serverless Function — /api/stream-source
// Wraps server/services/streamAggregator.js for Vercel deployment
import { getAggregatedStreamSources, getLegacyStreamSource } from "../server/services/streamAggregator.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  const { type, imdb, tmdb, s, e } = req.query;
  if (type !== "movie" && type !== "tv") {
    return res.status(400).json({ error: "type wajib movie|tv" });
  }
  if (!imdb && !tmdb) return res.status(400).json({ error: "imdb atau tmdb wajib" });

  try {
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

    // Add AI selection metadata and all sources
    result._ai = {
      selected: aggregated.selected,
      all: aggregated.sources,
    };

    res.json(result);
  } catch (err) {
    res.status(502).json({ error: `Gagal ambil sumber stream (${err.message})` });
  }
}