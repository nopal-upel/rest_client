function error(status, message) {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

async function upstream(url, options = {}) {
  const res = await fetch(url, { ...options, redirect: "error", signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error("Upstream gagal");
  return res.json();
}

async function catalog(route, url, env, ctx) {
  const key = env.TMDB_API_KEY?.trim();
  if (!key) return error(503, "TMDB_API_KEY belum dikonfigurasi");
  const detail = route.action === "media";
  const target = new URL("https://api.themoviedb.org/3/" + route.path);
  if (detail) {
    target.searchParams.set("language", "id-ID");
    target.searchParams.set("append_to_response", "credits,videos,similar,external_ids");
  } else {
    target.search = url.search;
    target.searchParams.delete("api_key");
    target.searchParams.delete("callback");
    target.searchParams.delete("session_id");
  }
  // Cache only public catalog responses. Never put the secret in the cache key.
  const cache = route.path.startsWith("search/") ? null : globalThis.caches?.default;
  const cacheKey = new URL(url.pathname, url.origin);
  cacheKey.search = target.search;
  const hit = await cache?.match(cacheKey.href);
  if (hit) return hit;
  target.searchParams.set("api_key", key);
  const res = await fetch(target, { redirect: "error", signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    if (res.status === 404) return error(404, "Data tidak ditemukan");
    if (res.status === 429) return error(429, "Batas permintaan TMDB tercapai");
    return error(502, res.status === 401 ? "TMDB menolak kunci API" : "TMDB gagal merespons");
  }
  if (!res.headers.get("content-type")?.includes("application/json")) {
    return error(502, "Respons TMDB tidak valid");
  }
  const headers = { "Content-Type": "application/json", "Cache-Control": cache ? "public, max-age=300" : "no-store" };
  let response;
  if (detail) {
    const tmdb = await res.json();
    if (!tmdb.overview || !tmdb.videos?.results?.length) {
      target.searchParams.set("language", "en-US");
      target.searchParams.set("append_to_response", "videos");
      const en = await upstream(target).catch(() => null);
      if (!tmdb.overview && en?.overview) tmdb.overview = en.overview;
      if (!tmdb.videos?.results?.length && en?.videos) tmdb.videos = en.videos;
    }
    response = Response.json({ tmdb, mdl: null, naver_news: null, source: "live" }, { headers });
  } else {
    response = new Response(res.body, { headers });
  }
  if (cache) ctx.waitUntil(cache.put(cacheKey.href, response.clone()).catch(() => {}));
  return response;
}

async function subtitles(q, env) {
  if (!env.OPENSUBTITLES_API_KEY) return error(503, "OpenSubtitles belum dikonfigurasi");
  const headers = { "Api-Key": env.OPENSUBTITLES_API_KEY, "User-Agent": "Plix/1.0", Accept: "application/json" };
  const base = "https://api.opensubtitles.com/api/v1/";
  const params = new URLSearchParams({ tmdb_id: q.tmdb_id, type: q.type, languages: q.languages });
  if (q.season) params.set("season_number", q.season);
  if (q.episode) params.set("episode_number", q.episode);
  const result = await upstream(base + "subtitles?" + params, { headers });
  const row = result.data?.[0];
  const id = (row?.attributes?.files ?? row?.files)?.[0]?.file_id;
  if (!id) return error(404, "Subtitle tidak ditemukan");
  const { link } = await upstream(base + "download", {
    method: "POST", headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ file_id: id, sub_format: "srt" }),
  });
  if (!link?.startsWith("https://")) return error(502, "Link subtitle tidak valid");
  const file = await fetch(link, { signal: AbortSignal.timeout(12000) });
  if (!file.ok) return error(502, "File subtitle tidak tersedia");
  return new Response(file.body, { headers: { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" } });
}

async function translate({ texts, from = "auto", to = "id" }) {
  if (!Array.isArray(texts) || !texts.length || texts.length > 25 ||
      !texts.every(t => typeof t === "string") ||
      ![from, to].every(s => typeof s === "string" && /^[a-zA-Z-]{1,8}$/.test(s))) {
    return error(400, "Parameter terjemahan tidak valid");
  }
  const params = new URLSearchParams({ client: "gtx", sl: from, tl: to, dt: "t", q: texts.join("\n") });
  if (params.toString().length > 15000) return error(413, "Teks terlalu panjang");
  const data = await upstream("https://translate.googleapis.com/translate_a/single?" + params);
  const translated = data[0].map(part => part[0]).join("").trim().split("\n");
  if (translated.length !== texts.length) return error(502, "Terjemahan tidak lengkap");
  return Response.json({ translated });
}

async function save(action, body, db) {
  const event = action === "events";
  if (!event && (!Number.isSafeInteger(body.tmdb_id) || body.tmdb_id <= 0 || !["tv", "movie"].includes(body.type))) {
    return error(400, "Laporan tidak valid");
  }
  if (!db) return Response.json({ ok: true, persisted: false });
  const statement = event
    ? db.prepare("INSERT INTO events (kind, meta) VALUES (?, ?)").bind(String(body.type ?? "unknown").slice(0, 64), JSON.stringify(body.meta ?? {}))
    : db.prepare("INSERT INTO reports (kind, tmdb_id, title) VALUES (?, ?, ?) ON CONFLICT(kind, tmdb_id) DO UPDATE SET count = count + 1, updated = unixepoch()")
      .bind(body.type, body.tmdb_id, String(body.title ?? "").slice(0, 300));
  const result = await statement.run();
  return Response.json({ ok: true, persisted: result.success });
}

async function post(request, action, env) {
  const headers = request.headers;
  if (headers.get("origin") !== new URL(request.url).origin ||
      headers.get("content-type")?.split(";")[0] !== "application/json") {
    return error(403, "Permintaan lintas situs ditolak");
  }
  if (action === "translate" || action === "request-movie") {
    const token = headers.get("cookie")?.match(/(?:^|;\s*)__Host-plix-csrf=([a-f0-9-]+)/)?.[1];
    if (!token || headers.get("x-csrf-token") !== token) return error(403, "Token CSRF tidak valid");
  }
  const size = Number(headers.get("content-length") ?? -1);
  if (size < 0 || size > (action === "translate" ? 65536 : 16384)) return error(413, "Ukuran data tidak valid");
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return error(400, "JSON tidak valid");
  if (action === "translate") return translate(body);
  return save(action, body, env.DB);
}

export async function handle(request, env, ctx, dispatch) {
  try {
    const url = new URL(request.url);
    if (url.search.length > 4096) return error(414, "Query terlalu panjang");
    const q = Object.fromEntries(url.searchParams);
    const route = JSON.parse(dispatch(request.method, url.pathname, JSON.stringify(q)));
    if (route.error) return error(route.status, route.error);
    if (route.body) return Response.json(route.body);
    switch (route.action) {
      case "health":
        return Response.json({
          status: "ok", runtime: "workers-wasm", timestamp: new Date().toISOString(),
          tmdb: env.TMDB_API_KEY?.trim() ? "configured" : "missing",
          d1: env.DB ? "bound" : "unbound",
        }, { headers: { "Cache-Control": "no-store" } });
      case "csrf": {
        const token = crypto.randomUUID();
        return Response.json({ token }, { headers: {
          "Cache-Control": "no-store",
          "Set-Cookie": "__Host-plix-csrf=" + token + "; Secure; HttpOnly; Path=/; SameSite=Strict",
        } });
      }
      case "catalog":
      case "media": return await catalog(route, url, env, ctx);
      case "subtitles": return await subtitles(q, env);
      case "events":
      case "translate":
      case "request-movie": return await post(request, route.action, env);
      default: return error(404, "Endpoint tidak tersedia");
    }
  } catch {
    return error(502, "Layanan tidak dapat dihubungi");
  }
}
