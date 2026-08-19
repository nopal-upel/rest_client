// TMDB via server proxy — API key lives server-side (server.js), never in client bundle.
const BASE = "/api/tm";
const IMG = "https://image.tmdb.org/t/p/w500";
const IMG_LG = "https://image.tmdb.org/t/p/w780";
const IMG_BG = "https://image.tmdb.org/t/p/original";

// Serialize + throttle requests: TMDB free tier = 40 req/10s, keep ~3.5/s headroom.
let lastReqAt = 0;
const MIN_GAP = 280;

async function req(path, attempt = 0, signal, noBase = false) {
  const wait = Math.max(0, lastReqAt + MIN_GAP - Date.now());
  if (wait) await new Promise((r) => setTimeout(r, wait));
  lastReqAt = Date.now();

  const url = noBase ? path : `${BASE}${path}`;
  let res = await fetch(url, { signal });

  // Retry on rate limit (429) with backoff — max 4 attempts.
  if (res.status === 429 && attempt < 4) {
    const retryAfter = Number(res.headers.get("Retry-After")) || 1.5;
    await new Promise((r) => setTimeout(r, retryAfter * 1000));
    return req(path, attempt + 1, signal, noBase);
  }
  // Retry on 5xx (BFF server transient/restart) — max 2 attempts, backoff 800ms.
  if (res.status >= 500 && attempt < 2) {
    await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    return req(path, attempt + 1, signal, noBase);
  }
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  return res.json();
}

export const imgUrl = (p, size = "w500") => (p ? `${IMG.replace("w500", size)}${p}` : null);
export const backdropUrl = (p) => (p ? `${IMG_BG}${p}` : null);

// Poster fallback: local data-URI SVG (no external placeholder dependency)
export const fallbackImg = (w = 300, h = 450, text = "?") =>
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '"><rect width="100%" height="100%" fill="#12121a"/><text x="50%" y="50%" font-family="sans-serif" font-size="' + Math.round(w / 4) + '" fill="#e8b84b" text-anchor="middle" dominant-baseline="middle">' + text + "</text></svg>"
  );

/* ── Discovery / Trending ─────────────────────── */
// Fetch EVERYTHING: loops pages until total_pages (or maxPages), dedupes by id.
export async function fetchMovies({ genreId, category, page = 1, query, maxPages = Infinity, originalLanguage } = {}) {
  const seen = new Set();
  const all = [];
  let p = page;
  let totalPages = Infinity;
  while (p <= totalPages && p <= maxPages) { // maxPages = jumlah halaman, bukan item
    let movies, tp;
    try {
      ({ movies, totalPages: tp } = await fetchMoviesPage({ genreId, category, page: p, query, originalLanguage }));
    } catch (err) {
      console.error("fetchMovies page", p, err);
      break; // satu halaman gagal → berhenti, jangan buang seluruh hasil
    }
    if (p === 1) totalPages = tp;
    if (!movies.length) break;
    for (const m of movies) if (!seen.has(m.id)) { seen.add(m.id); all.push(m); }
    p += 1;
  }
  return all;
}

export async function fetchMoviesPage({ genreId, category, page = 1, query, originalLanguage } = {}) {
  let path = "/discover/movie";
  const params = [`page=${page}`, "sort_by=popularity.desc", "include_adult=false"];
  if (genreId) params.push(`with_genres=${genreId}`);
  if (originalLanguage) params.push(`with_original_language=${originalLanguage}`);
  if (category === "top-rated") params.push("vote_average.gte=7");
  if (category === "upcoming") params.push(`primary_release_date.gte=${new Date().toISOString().slice(0, 10)}`);
  if (category === "trending") path = "/trending/movie/week";
  if (query) {
    path = "/search/movie";
    params.length = 0;
    params.push(`query=${encodeURIComponent(query)}`, `page=${page}`);
  }
  const sep = path.includes("?") ? "&" : "?";
  const data = await req(`${path}${sep}${params.join("&")}`);
  return { movies: (data.results || []).map(norm), totalPages: data.total_pages || 1 };
}

/* ── Global Multi Search (Netflix style: movie/tv/person) ── */
export async function fetchMultiSearch({ query, page = 1 } = {}, signal) {
  const data = await req(`/search/multi?query=${encodeURIComponent(query)}&page=${page}&include_adult=false`, 0, signal);
  const grouped = { movie: [], tv: [], person: [] };
  for (const r of data.results || []) {
    if (r.media_type === "movie") {
      grouped.movie.push(norm({ ...r, title: r.title || r.name }));
    } else if (r.media_type === "tv") {
      grouped.tv.push(norm({ ...r, title: r.name || r.title, release_date: r.first_air_date || "" }));
    } else if (r.media_type === "person") {
      grouped.person.push({
        id: r.id,
        name: r.name,
        profile_path: r.profile_path,
        known_for: (r.known_for || []).slice(0, 3).map((k) => k.title || k.name || ""),
      });
    }
  }
  return { ...grouped, totalPages: data.total_pages || 1 };
}

/* ── TV Series ───────────────────────────────── */
export async function fetchTvPage({ genreId, category, page = 1, originalLanguage, withoutGenre } = {}) {
  let path = "/discover/tv";
  const params = [`page=${page}`, "include_adult=false"];
  if (category !== "latest") params.push("sort_by=popularity.desc");
  if (genreId) params.push(`with_genres=${genreId}`);
  if (originalLanguage) params.push(`with_original_language=${originalLanguage}`);
  if (withoutGenre) params.push(`without_genres=${withoutGenre}`);
  if (category === "top-rated") path = "/tv/top_rated";
  if (category === "on-the-air") path = "/tv/on_the_air";
  if (category === "trending") path = "/trending/tv/week";
  if (category === "latest") params.push("sort_by=first_air_date.desc");
  if (category === "upcoming") params.push(`first_air_date.gte=${new Date().toISOString().slice(0, 10)}`);
  // with_original_language HANYA berlaku di /discover — top_rated/trending endpoint mengabaikannya
  // (hasilnya bocor judul non-Jepang). Paksa lewat discover + sort_by.
  if (originalLanguage && category === "top-rated") {
    path = "/discover/tv";
    params.push("sort_by=vote_average.desc", "vote_count.gte=100");
  } else if (originalLanguage && category === "trending") {
    path = "/discover/tv";
    params.push("sort_by=popularity.desc");
  }
  const data = await req(`${path}?${params.join("&")}`);
  return { movies: (data.results || []).map(normTv), totalPages: data.total_pages || 1 };
}

export async function fetchTvDetail(id) {
  const d = await req(`/api/media/tv/${id}`, 0, undefined, true);
  return normTv({ ...(d.tmdb || d), mdl: d.mdl || d.aggregated_data?.mdl || null, naver_news: d.naver_news || d.aggregated_data?.naver_news || null });
}

function normTv(m) {
  if (!m) return null;
  const year = (m.first_air_date || "").slice(0, 4);
  return {
    id: m.id,
    title: m.name || m.title,
    poster_path: m.poster_path,
    backdrop_path: m.backdrop_path || m.poster_path,
    overview: m.overview,
    release_date: m.first_air_date || m.release_date,
    year,
    vote_average: m.vote_average,
    genres: m.genres || [],
    status: m.status,
    tagline: m.tagline,
    credits: m.credits,
    videos: m.videos,
    similar: (m.similar?.results || []).map(normTv),
    cast: (m.credits?.cast || []).slice(0, 12),
    seasons: m.seasons || [],
    numberOfSeasons: m.number_of_seasons,
    numberOfEpisodes: m.number_of_episodes,
    imdb_id: m.external_ids?.imdb_id,
    mdl: m.mdl || m.aggregated_data?.mdl || null,
    naver_news: m.naver_news || m.aggregated_data?.naver_news || null,
  };
}

/* ── Genres ──────────────────────────────────── */
export async function fetchGenres() {
  const { genres } = await req("/genre/movie/list");
  return genres || [];
}

/* ── Detail ──────────────────────────────────── */
export async function fetchMovieDetail(id) {
  const d = await req(`/api/media/movie/${id}`, 0, undefined, true);
  return norm({ ...(d.tmdb || d), mdl: d.mdl || d.aggregated_data?.mdl || null, naver_news: d.naver_news || d.aggregated_data?.naver_news || null });
}

export function getTrailerEmbed(data) {
  const v = data?.videos?.results?.find((x) => x.type === "Trailer" && x.site === "YouTube") || data?.videos?.results?.[0];
  if (v?.key) return `https://www.youtube.com/embed/${v.key}?rel=0`;
  if (data?.title) return `https://www.youtube.com/embed?listType=search&list=${encodeURIComponent(`${data.title} trailer`)}`;
  return "";
}

/* ── Trailer (cuplikan banner) ───────────────── */
export async function fetchTrailer(id) {
  const d = await req(`/movie/${id}/videos`);
  const v = (d.results || []).find((x) => x.type === "Trailer" && x.site === "YouTube") || (d.results || [])[0];
  return v?.key ? `https://www.youtube.com/embed/${v.key}?rel=0` : "";
}

/* ── Film per aktor ──────────────────────────── */
export async function fetchPersonMovies(personId) {
  const d = await req(`/person/${personId}/movie_credits`);
  const seen = new Set();
  const all = [...(d.cast || []), ...(d.crew || [])]
    .filter((m) => m.release_date && !seen.has(m.id) && seen.add(m.id))
    .sort((a, b) => (b.release_date || "").localeCompare(a.release_date || ""))
    .slice(0, 24);
  return all.map(norm);
}

function norm(m) {
  if (!m) return null;
  const year = (m.release_date || "").slice(0, 4);
  return {
    id: m.id,
    imdb_id: m.imdb_id,
    title: m.title,
    poster_path: m.poster_path,
    backdrop_path: m.backdrop_path || m.poster_path,
    overview: m.overview,
    release_date: m.release_date,
    year,
    vote_average: m.vote_average,
    genres: m.genres || [],
    runtime: m.runtime,
    status: m.status,
    tagline: m.tagline,
    credits: m.credits,
    videos: m.videos,
    similar: (m.similar?.results || []).map(norm),
    cast: (m.credits?.cast || []).slice(0, 12),
    crew: m.credits?.crew || [],
    mdl: m.mdl || m.aggregated_data?.mdl || null,
    naver_news: m.naver_news || m.aggregated_data?.naver_news || null,
  };
}

/* ── Person detail ──────────────────────────── */
export async function fetchPersonDetail(personId) {
  const d = await req(`/person/${personId}?append_to_response=combined_credits,external_ids`);
  const credits = d.combined_credits || {};
  const seen = new Set();
  const works = [...(credits.cast || []), ...(credits.crew || [])]
    .filter((m) => {
      const date = m.release_date || m.first_air_date;
      return date && !seen.has(m.id) && seen.add(m.id);
    })
    .sort((a, b) => ((b.release_date || b.first_air_date) || "").localeCompare((a.release_date || a.first_air_date) || ""))
    .slice(0, 30)
    .map((m) => ({
      id: m.id,
      kind: m.media_type === "tv" ? "tv" : "movie",
      title: m.title || m.name,
      poster_path: m.poster_path,
      year: ((m.release_date || m.first_air_date) || "").slice(0, 4),
      character: m.character,
    }));
  return {
    id: d.id,
    name: d.name,
    profile_path: d.profile_path,
    biography: d.biography,
    birthday: d.birthday,
    deathday: d.deathday,
    place_of_birth: d.place_of_birth,
    known_for_department: d.known_for_department,
    imdb_id: d.external_ids?.imdb_id,
    works: seen.size ? works : [],
  };
}
