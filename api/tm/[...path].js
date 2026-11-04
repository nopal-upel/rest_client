// Vercel Serverless Function — proxy TMDB, append api_key server-side
export default async function handler(req, res) {
  const path = req.query.path;
  if (!Array.isArray(path)) {
    return res.status(400).json({ error: "Invalid path" });
  }
  const subpath = path.join("/");
  const apiKey = process.env.TMDB_API_KEY || process.env.VITE_TMDB_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "TMDB API key not configured" });
  }
  const targetUrl = `https://api.themoviedb.org/3/${subpath}?api_key=${encodeURIComponent(apiKey)}`;
  try {
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers: {
        "User-Agent": "PlixPlayer/1.0",
        Accept: "application/json",
      },
      body: req.method !== "GET" && req.method !== "HEAD" ? JSON.stringify(req.body) : undefined,
    });
    const data = await upstream.text();
    res.status(upstream.status).setHeader("Content-Type", upstream.headers.get("content-type") || "application/json").send(data);
  } catch (err) {
    res.status(502).json({ error: `Upstream failed: ${err.message}` });
  }
}