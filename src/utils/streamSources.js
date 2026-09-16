// streamSources.js — daftar sumber embed untuk film & series.
// HANYA sumber yang benar-benar menerima TMDB ID sebagai embed.
// Domain yang tidak menerima TMDB ID atau URL pattern salah sudah dihapus.
// Urutan = prioritas (kualitas/reliabilitas terbaik dulu).

const MOVIE_SOURCES = [
  { id: "vidsrc.to", name: "VidSrc To", url: "https://vidsrc.to/embed/movie/{tmdbId}", cc: true, quality: "Tinggi" },
  { id: "vidsrc.me", name: "VidSrc Me", url: "https://vidsrc.me/embed/movie?tmdb={tmdbId}", cc: true, quality: "Tinggi" },
  { id: "2embed.stream", name: "2Embed Stream", url: "https://www.2embed.stream/embed/movie/{tmdbId}", cc: true, quality: "Tinggi" },
  { id: "2embed.cc", name: "2Embed CC", url: "https://www.2embed.cc/embed/{tmdbId}", cc: true, quality: "Tinggi" },
  { id: "superembed", name: "SuperEmbed", url: "https://superembed.stream/embed?tmdb=movie_{tmdbId}", cc: true, quality: "Tinggi" },
  { id: "multiembed", name: "MultiEmbed", url: "https://multiembed.mov/?video_id={tmdbId}&tmdb=1", cc: false, quality: "Sedang" },
  { id: "embed.su", name: "Embed SU", url: "https://embed.su/embed/movie/{tmdbId}", cc: true, quality: "Tinggi" },
  { id: "cinezone", name: "CineZone", url: "https://cinezone.to/embed/movie/{tmdbId}", cc: true, quality: "Tinggi" },
  { id: "hdtoday", name: "HDToday", url: "https://hdtoday.cc/embed/movie/{tmdbId}", cc: true, quality: "Tinggi" },
  { id: "123embed", name: "123Embed", url: "https://api.123embed.site/embed/{tmdbId}", cc: true, quality: "Sedang" },
  { id: "smashystream", name: "SmashyStream", url: "https://embed.smashystream.com/playere.php?tmdb={tmdbId}", cc: true, quality: "Sedang" },
  { id: "myflixer", name: "MyFlixer", url: "https://myflixer.pw/embed/{tmdbId}", cc: true, quality: "Tinggi" },
  { id: "bflix", name: "BFlix", url: "https://bflix.to/embed/movie/{tmdbId}", cc: true, quality: "Tinggi" },
  { id: "sockshare", name: "SockShare", url: "https://sockshare.ac/embed/{tmdbId}", cc: true, quality: "Sedang" },
];

const TV_SOURCES = [
  { id: "vidsrc.to", name: "VidSrc To", url: "https://vidsrc.to/embed/tv/{tmdbId}/{season}/{episode}", cc: true, quality: "Tinggi" },
  { id: "vidsrc.me", name: "VidSrc Me", url: "https://vidsrc.me/embed/tv?tmdb={tmdbId}&season={season}&episode={episode}", cc: true, quality: "Tinggi" },
  { id: "2embed.stream", name: "2Embed Stream", url: "https://www.2embed.stream/embed/tv/{tmdbId}&s={season}&e={episode}", cc: true, quality: "Tinggi" },
  { id: "2embed.cc", name: "2Embed CC", url: "https://www.2embed.cc/embed/{tmdbId}?s={season}&e={episode}", cc: true, quality: "Tinggi" },
  { id: "superembed", name: "SuperEmbed", url: "https://superembed.stream/embed?tmdb=tv_{tmdbId}&season={season}&episode={episode}", cc: true, quality: "Tinggi" },
  { id: "multiembed", name: "MultiEmbed", url: "https://multiembed.mov/?video_id={tmdbId}&tmdb=1&s={season}&e={episode}", cc: false, quality: "Sedang" },
  { id: "embed.su", name: "Embed SU", url: "https://embed.su/embed/tv/{tmdbId}?s={season}&e={episode}", cc: true, quality: "Tinggi" },
  { id: "cinezone", name: "CineZone", url: "https://cinezone.to/embed/tv/{tmdbId}?s={season}&e={episode}", cc: true, quality: "Tinggi" },
  { id: "hdtoday", name: "HDToday", url: "https://hdtoday.cc/embed/tv/{tmdbId}?s={season}&e={episode}", cc: true, quality: "Tinggi" },
  { id: "123embed", name: "123Embed", url: "https://api.123embed.site/embed/{tmdbId}?s={season}&e={episode}", cc: true, quality: "Sedang" },
  { id: "smashystream", name: "SmashyStream", url: "https://embed.smashystream.com/playere.php?tmdb={tmdbId}&s={season}&e={episode}", cc: true, quality: "Sedang" },
  { id: "myflixer", name: "MyFlixer", url: "https://myflixer.pw/embed/{tmdbId}?s={season}&e={episode}", cc: true, quality: "Tinggi" },
  { id: "bflix", name: "BFlix", url: "https://bflix.to/embed/tv/{tmdbId}?s={season}&e={episode}", cc: true, quality: "Tinggi" },
  { id: "sockshare", name: "SockShare", url: "https://sockshare.ac/embed/{tmdbId}?s={season}&e={episode}", cc: true, quality: "Sedang" },
];

const QUALITY_SCORE = { Tinggi: 100, Sedang: 90, Rendah: 80 };

/**
 * @param {"movie"|"tv"} type
 * @param {string|number} tmdbId
 * @param {{ season?: number, episode?: number }} [options]
 * @returns {Array<{ id, name, url, cc, quality, baseScore }>}
 */
export function getSourcesForMedia(type, tmdbId, options = {}) {
  const list = type === "tv" ? TV_SOURCES : MOVIE_SOURCES;
  return list.map((s) => ({
    ...s,
    url: s.url
      .replaceAll("{tmdbId}", encodeURIComponent(tmdbId))
      .replaceAll("{season}", options.season ?? 1)
      .replaceAll("{episode}", options.episode ?? 1),
    baseScore: QUALITY_SCORE[s.quality] ?? 80,
  }));
}

export default getSourcesForMedia;
