// Aggregator Master: TMDB + MDL + berita Korea.
// Alur: MongoDB (L1) → TMDB fetch → filter KR → MDL → merge & save.
import axios from "axios";
import * as cheerio from "cheerio";
import { Media } from "../models/Media.js";
import { isDbReady } from "../db.js";
import { default as logger } from "../logger.js";

const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_KEY = process.env.TMDB_API_KEY;
const MDL_BASE = "https://mydramalist.com";
const MDL_TIMEOUT = 6000; // max 6s per request — jangan biarkan endpoint TMDB ikut timeout
const NAVER_BASE = "https://openapi.naver.com/v1/search/news.json";
const NAVER_TIMEOUT = 6000;
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";

// ── Langkah B: fetch murni TMDB (server-side, key tidak bocor ke client) ──
async function fetchTMDB(tmdbId, type) {
  const url = `${TMDB_BASE}/${type}/${tmdbId}?api_key=${TMDB_KEY}&language=id-ID&append_to_response=credits,videos,similar,external_ids`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`TMDB ${res.status} for ${type}/${tmdbId}`);
  const data = await res.json();
  // Overview & videos sering kosong di bahasa non-en (TMDB tidak isi utk semua judul).
  // Fallback: en-US → original_language, ambil yang pertama non-kosong.
  const langs = ["en-US", data.original_language ? `${data.original_language}-${String(data.original_language).toUpperCase()}` : null]
    .filter(Boolean)
    .filter((l) => l !== "id-ID");
  const vids = data.videos?.results || [];
  const needFallback = !vids.length || !(data.overview || "").trim();
  if (needFallback) {
    for (const lang of langs) {
      try {
        const eres = await fetch(`${TMDB_BASE}/${type}/${tmdbId}?api_key=${TMDB_KEY}&language=${lang}&append_to_response=videos`);
        if (!eres.ok) continue;
        const ej = await eres.json();
        if (!(data.overview || "").trim() && (ej.overview || "").trim()) data.overview = ej.overview;
        if (ej.videos?.results?.length) data.videos = { results: ej.videos.results };
      } catch { /* abaikan — opsional */ }
      if ((data.overview || "").trim() && data.videos?.results?.length) break;
    }
  }
  return data;
}

// ── Langkah D: MDL — web scraping via cheerio (MDL tidak punya API publik) ──
// Aturan emas: error apa pun (404, AxiosError, timeout, struktur berubah) → log + return null.
// Jangan pernah biarkan error scraping merusak endpoint TMDB utama.
export async function fetchMDLData(originalTitle, year) {
  try {
    // Langkah A: pencarian
    const query = encodeURIComponent(`${originalTitle} ${year || ""}`.trim());
    const searchRes = await axios.get(`${MDL_BASE}/search?q=${query}`, {
      headers: { "User-Agent": UA },
      timeout: MDL_TIMEOUT,
    });
    const $search = cheerio.load(searchRes.data);

    // Langkah B: ambil hasil drama pertama (href /<angka>-<slug>), prefer yang judulnya cocok
    const results = [];
    $search("a[href^='/']").each((_, el) => {
      const href = $search(el).attr("href") || "";
      if (/^\/\d+-/.test(href)) {
        const title = $search(el).text().trim();
        if (title) results.push({ href, title });
      }
    });
    if (!results.length) {
      logger.warn(`[MDL] no search result for "${originalTitle}"`);
      return null;
    }
    const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const target = norm(originalTitle);
    const pick =
      results.find((r) => norm(r.title) === target) ||
      results.find((r) => norm(r.title).includes(target) || target.includes(norm(r.title))) ||
      results[0];

    // Langkah C: fetch halaman detail
    const detailRes = await axios.get(`${MDL_BASE}${pick.href}`, {
      headers: { "User-Agent": UA },
      timeout: MDL_TIMEOUT,
    });
    const $ = cheerio.load(detailRes.data);

    // Langkah D: ekstrak skor + tags
    // MDL punya 2 elemen .score: "8.0" (rating asli, .pull-right) dan "0/10" (user rating) — ambil yang asli
    const mdl_score =
      $("span.score.pull-right").first().text().trim() ||
      $("span.score").first().text().trim().split("/")[0] ||
      null;
    const mdl_tags = [];
    $("li.list-item").each((_, el) => {
      const label = $(el).find("b").first().text().trim();
      if (label === "Tags:") {
        $(el)
          .find("a.text-primary")
          .each((_, a) => {
            const t = $(a).text().trim();
            if (t) mdl_tags.push(t);
          });
      }
    });

    return {
      mdl_score,
      mdl_tags,
      mydramalist_url: `${MDL_BASE}${pick.href}`,
    };
  } catch (err) {
    logger.warn(`[MDL] scrape failed for ${originalTitle} (${year}): ${err.message}`);
    return null;
  }
}

// ── Langkah D2: Berita Korea — Google News RSS (gratis, tanpa key) ──
// Naver API butuh key valid; kalau keys terisi dipakai Naver, kalau tidak → Google News RSS.
// Error apa pun → log + return null (jangan rusak endpoint TMDB).
const GOOGLE_NEWS_BASE = "https://news.google.com/rss/search";

function parseGoogleNews(xml) {
  const items = [];
  const re = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = re.exec(xml))) {
    const block = m[1];
    const t = block.match(/<title>(.*?)<\/title>/);
    const link = block.match(/<link>(.*?)<\/link>/);
    const desc = block.match(/<description>(.*?)<\/description>/);
    const pub = block.match(/<pubDate>(.*?)<\/pubDate>/);
    if (!t) continue;
    items.push({
      title: t[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim(),
      description: desc ? desc[1].replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, "").slice(0, 200) : "",
      link: link ? link[1] : "",
      pubDate: pub ? pub[1] : "",
    });
  }
  return items;
}

export async function fetchNaverData(originalTitle) {
  const clientId = process.env.NAVER_CLIENT_ID;
  const clientSecret = process.env.NAVER_CLIENT_SECRET;
  // Naver pakai kalau keys terisi; sebaliknya Google News RSS.
  if (clientId && clientSecret) {
    try {
      const res = await axios.get(
        `${NAVER_BASE}?query=${encodeURIComponent(originalTitle)}&display=3&sort=sim`,
        {
          headers: {
            "X-Naver-Client-Id": clientId,
            "X-Naver-Client-Secret": clientSecret,
          },
          timeout: NAVER_TIMEOUT,
        }
      );
      return (res.data?.items || []).slice(0, 3).map((it) => ({
        // sanitasi ringan: Naver resmi hanya kirim <b> untuk highlight — buang tag lain
        title: it.title.replace(/<(?!\/?b\b)[^>]*>/g, ""),
        description: it.description.replace(/<(?!\/?b\b)[^>]*>/g, ""),
        link: it.link,
      }));
    } catch (err) {
      logger.warn(`[Naver] fetch failed (fallback Google News) for ${originalTitle}: ${err.message}`);
    }
  } else {
    logger.warn(`[Naver] keys kosong — pakai Google News RSS untuk ${originalTitle}`);
  }
  // Fallback: Google News RSS Korea (gratis, tanpa key)
  try {
    const res = await axios.get(
      `${GOOGLE_NEWS_BASE}?q=${encodeURIComponent(originalTitle)}&hl=ko&gl=KR&ceid=KR:ko`,
      { timeout: NAVER_TIMEOUT }
    );
    return parseGoogleNews(res.data).slice(0, 3);
  } catch (err) {
    logger.warn(`[News] Google News fetch failed for ${originalTitle}: ${err.message}`);
    return null;
  }
}

// ── Langkah C: filter negara asal KR (Korea Selatan) ──
function isKorean(tmdbData) {
  const countries = tmdbData.origin_country || tmdbData.production_countries?.map((c) => c.iso_3166_1) || [];
  return countries.includes("KR");
}

// ── Inti: getAggregatedMedia(tmdbId, type) ──
export async function getAggregatedMedia(tmdbId, type) {
  // Langkah A: Cache-Hit Level 1 — MongoDB
  if (isDbReady()) {
    try {
      const hit = await Media.findOne({ tmdb_id: String(tmdbId), type }).lean();
      // Skip cache lama: butuh videos (fix trailer kosong) DAN overview (fix sinopsis kosong)
      if (hit?.aggregated_data?.tmdb?.videos?.results?.length &&
          (hit.aggregated_data.tmdb.overview || "").trim()) {
        return { ...hit.aggregated_data, _from: "mongo" };
      }
    } catch { /* DB error → lanjut fetch murni */ }
  }

  // Langkah B: fetch TMDB
  const tmdb = await fetchTMDB(tmdbId, type);

  // Langkah C: filter KR → MDL + Naver (paralel — potong waktu loading)
  let mdl = null;
  let naver_news = null;
  if (isKorean(tmdb)) {
    const title = tmdb.original_title || tmdb.name || tmdb.title;
    const year = tmdb.first_air_date?.slice(0, 4) || tmdb.release_date?.slice(0, 4);
    [mdl, naver_news] = await Promise.all([fetchMDLData(title, year), fetchNaverData(title)]);
  }

  // Langkah E: merge & save
  const aggregated = { tmdb, mdl, naver_news };
  if (isDbReady()) {
    try {
      await Media.findOneAndUpdate(
        { tmdb_id: String(tmdbId), type },
        {
          $set: {
            tmdb_id: String(tmdbId),
            type,
            title: tmdb.title || tmdb.name || "",
            original_title: tmdb.original_title || tmdb.original_name || "",
            year: Number(tmdb.first_air_date?.slice(0, 4) || tmdb.release_date?.slice(0, 4)) || null,
            aggregated_data: aggregated,
            last_synced_at: new Date(),
          },
        },
        { upsert: true }
      );
    } catch { /* DB error → tetap return hasil fetch */ }
  }
  return { ...aggregated, source: "live" };
}