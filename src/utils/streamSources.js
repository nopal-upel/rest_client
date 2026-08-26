// streamSources.js — daftar sumber embed untuk film & series
// Urutan = prioritas (kualitas/reliabilitas terbaik dulu).

const MOVIE_SOURCES = [
  { id: "vidsrc.pro", name: "VidSrc Pro", url: "https://vidsrc.pro/embed/movie/{tmdbId}", cc: true, quality: "Tinggi" },
  { id: "vidsrc.me", name: "VidSrc Me", url: "https://vidsrc.me/embed/movie?tmdb={tmdbId}", cc: true, quality: "Tinggi" },
  { id: "vidsrc.to", name: "VidSrc To", url: "https://vidsrc.to/embed/movie/{tmdbId}", cc: true, quality: "Sedang" },
  { id: "vidsrc.xyz", name: "VidSrc XYZ", url: "https://vidsrc.xyz/embed/movie?tmdb={tmdbId}", cc: true, quality: "Sedang" },
  { id: "2embed.stream", name: "2Embed", url: "https://www.2embed.stream/embed/movie/{tmdbId}", cc: true, quality: "Sedang" },
  { id: "superembed", name: "SuperEmbed", url: "https://superembed.stream/embed?tmdb=movie_{tmdbId}", cc: true, quality: "Sedang" },
  { id: "moviesapi", name: "MoviesAPI", url: "https://moviesapi.club/movie/{tmdbId}", cc: false, quality: "Rendah" },
  { id: "multiembed", name: "MultiEmbed", url: "https://multiembed.mov/?video_id={tmdbId}&tmdb=1", cc: false, quality: "Rendah" },
  { id: "smashystream", name: "SmashyStream", url: "https://embed.smashystream.com/playere.php?tmdb={tmdbId}", cc: true, quality: "Rendah" },
];

const TV_SOURCES = [
  { id: "vidsrc.pro", name: "VidSrc Pro", url: "https://vidsrc.pro/embed/tv/{tmdbId}/{season}/{episode}", cc: true, quality: "Tinggi" },
  { id: "vidsrc.me", name: "VidSrc Me", url: "https://vidsrc.me/embed/tv?tmdb={tmdbId}&season={season}&episode={episode}", cc: true, quality: "Tinggi" },
  { id: "vidsrc.to", name: "VidSrc To", url: "https://vidsrc.to/embed/tv/{tmdbId}/{season}/{episode}", cc: true, quality: "Sedang" },
  { id: "vidsrc.xyz", name: "VidSrc XYZ", url: "https://vidsrc.xyz/embed/tv?tmdb={tmdbId}&season={season}&episode={episode}", cc: true, quality: "Sedang" },
  { id: "2embed.stream", name: "2Embed", url: "https://www.2embed.stream/embed/tv/{tmdbId}&s={season}&e={episode}", cc: true, quality: "Sedang" },
  { id: "superembed", name: "SuperEmbed", url: "https://superembed.stream/embed?tmdb=tv_{tmdbId}&season={season}&episode={episode}", cc: true, quality: "Sedang" },
  { id: "multiembed", name: "MultiEmbed", url: "https://multiembed.mov/?video_id={tmdbId}&tmdb=1&s={season}&e={episode}", cc: false, quality: "Rendah" },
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
