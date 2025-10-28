// src/api/jikan.js
const BASE_URL = "https://api.jikan.moe/v4";

/* =====================================================
   🔁 HELPER FUNCTION: delay + retry on rate limit (429)
   ===================================================== */
async function fetchWithDelay(url, delay = 700, retries = 3) {
  for (let i = 0; i < retries; i++) {
    await new Promise((r) => setTimeout(r, delay));
    const res = await fetch(url);
    if (res.status === 429) {
      delay *= 2;
      console.warn("Rate limited, retrying...", i + 1);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP error! Status: ${res.status}`);
    const data = await res.json();
    return data;
  }
  throw new Error("Too many requests, all retries failed");
}

/* =====================================================
   🔍 SEARCH
   ===================================================== */
export async function getSearchAnime(query) {
  try {
    const data = await fetchWithDelay(
      `${BASE_URL}/anime?q=${encodeURIComponent(query)}&limit=12`
    );
    return data.data || [];
  } catch (err) {
    console.error("Error fetching search:", err);
    return [];
  }
}

/* =====================================================
   🧭 FILTERS (status / genre)
   ===================================================== */
export async function getAnimeByStatus(status) {
  try {
    const data = await fetchWithDelay(
      `${BASE_URL}/anime?status=${encodeURIComponent(status)}&limit=20`
    );
    return data.data || [];
  } catch (e) {
    console.error(e);
    return [];
  }
}
/* =====================================================
   🎭 GENRE LIST
   ===================================================== */
export async function getGenres() {
  try {
    const data = await fetchWithDelay(`${BASE_URL}/genres/anime`);
    return data.data || [];
  } catch (err) {
    console.error("Error fetching genres:", err);
    return [];
  }
}

export async function getAnimeByGenre(genreId) {
  try {
    const data = await fetchWithDelay(`${BASE_URL}/anime?genres=${genreId}&limit=12`);
    return data.data || [];
  } catch (e) {
    console.error(e);
    return [];
  }
}

/* =====================================================
   🏆 TOP / UPCOMING / TOP RATED
   ===================================================== */
export async function getTopAnime() {
  try {
    const data = await fetchWithDelay(`${BASE_URL}/top/anime?limit=12`);
    return data.data || [];
  } catch (e) {
    console.error(e);
    return [];
  }
}

export async function getUpcomingAnime() {
  try {
    const data = await fetchWithDelay(`${BASE_URL}/seasons/upcoming`);
    return data.data || [];
  } catch (e) {
    console.error(e);
    return [];
  }
}

export async function getTopRatedAnime() {
  try {
    const data = await fetchWithDelay(`${BASE_URL}/top/anime?filter=favorite&limit=12`);
    return data.data || [];
  } catch (e) {
    console.error(e);
    return [];
  }
}

/* =====================================================
   🎥 DETAIL + CHARACTERS + RECOMMENDATIONS
   ===================================================== */
export async function getAnimeDetail(mal_id) {
  try {
    const data = await fetchWithDelay(`${BASE_URL}/anime/${mal_id}/full`);
    return data.data || null;
  } catch (err) {
    console.error("Error fetching anime detail:", err);
    return null;
  }
}

export async function getAnimeCharacters(mal_id) {
  try {
    const data = await fetchWithDelay(`${BASE_URL}/anime/${mal_id}/characters`);
    return data.data || [];
  } catch (err) {
    console.error("Error fetching characters:", err);
    return [];
  }
}

export async function getAnimeRecommendations(mal_id) {
  try {
    const data = await fetchWithDelay(`${BASE_URL}/anime/${mal_id}/recommendations`);
    return data.data || [];
  } catch (err) {
    console.error("Error fetching recommendations:", err);
    return [];
  }
}
