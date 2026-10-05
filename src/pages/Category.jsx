
import { useParams } from "react-router-dom";
import { useState, useMemo } from "react";
import { motion } from "motion/react";
import useInfiniteMovies from "../hooks/useInfiniteMovies";
import MovieCard from "../components/MovieCard";
import ScrollReveal from "../components/ScrollReveal";
import SectionTitle from "../components/SectionTitle";
import { ErrorBoundarySection } from "../components/ErrorBoundarySection";
import FilterBar from "../components/FilterBar";

const LABELS = {
  trending: "Sedang Tren",
  "top-rated": "Terbaik",
  upcoming: "Akan Datang",
  "populer-id": "Populer di Indonesia",
  action: "Aksi",
  comedy: "Komedi",
  horror: "Horor",
  "sci-fi": "Fiksi Ilmiah",
  romance: "Romantis",
  thriller: "Thriller",
  "tv-trending": "Serial Trending",
  "tv-top-rated": "Serial Terbaik",
  "tv-anime": "Anime",
  "tv-variety": "Variety Show",
  "tv-documentary": "Dokumenter",
  "anime-latest": "Anime Terbaru",
  "anime-top-rated": "Anime Terbaik",
  "anime-trending": "Anime Trending",
  "anime-upcoming": "Anime Akan Datang",
  "anime-series": "Anime Series",
  "anime-film": "Anime Film",
  "anime-film-top-rated": "Anime Film Terbaik",
  "anime-film-trending": "Anime Film Trending",
  "anime-film-upcoming": "Anime Film Akan Datang",
  "series-latest": "Series Terbaru",
  "series-top-rated": "Series Terbaik",
  "series-trending": "Series Trending",
  "series-upcoming": "Series Akan Datang",
  "drakor-latest": "Drakor Terbaru",
  "drakor-top-rated": "Drakor Terbaik",
  "drakor-trending": "Drakor Trending",
  "drakor-upcoming": "Drakor Akan Datang",
};
const FIXED_SORT_CATEGORIES = new Set([
  "trending", "top-rated", "upcoming", "populer-id",
  "tv-trending", "tv-top-rated", "on-the-air",
  "anime-latest", "anime-top-rated", "anime-trending", "anime-upcoming",
  "anime-film-top-rated", "anime-film-trending", "anime-film-upcoming",
  "series-latest", "series-top-rated", "series-trending", "series-upcoming",
  "drakor-latest", "drakor-top-rated", "drakor-trending", "drakor-upcoming",
]);

export default function CategoryPage() {
  const { category } = useParams();
  const [sort, setSort] = useState("popular");

  const genreMap = { action: 28, comedy: 35, horror: 27, "sci-fi": 878, romance: 10749, thriller: 53 };
  const tvGenreMap = {
    "tv-anime": 16, "anime-latest": 16, "anime-top-rated": 16, "anime-trending": 16, "anime-upcoming": 16, "anime-series": 16,
    "tv-variety": 10764, "tv-documentary": 99,
  };
  const movieGenreMap = {
    "anime-film": 16, "anime-film-top-rated": 16, "anime-film-trending": 16, "anime-film-upcoming": 16,
  };
  const isGenre = genreMap[category] !== undefined;
  const isTv = category.startsWith("tv-") || category.startsWith("series-") || category.startsWith("anime-") || category.startsWith("drakor-");
  const isAnimeFilm = movieGenreMap[category] !== undefined;
  const tvCategory = category.replace(/^(tv|series|anime|drakor)-/, "");
  const showFilter = useMemo(() => !FIXED_SORT_CATEGORIES.has(category), [category]);
  const effectiveSort = showFilter ? sort : category;

  const { movies, loading, loadingMore, hasMore, sentinelRef } = useInfiniteMovies({
    media: isTv ? "tv" : "movie",
    genreId: isGenre ? genreMap[category] : isTv ? tvGenreMap[category] : movieGenreMap[category],
    category: isGenre || tvGenreMap[category] || movieGenreMap[category] ? undefined : isTv ? tvCategory : effectiveSort,
    originalLanguage: category.startsWith("anime-") || category === "tv-anime" ? "ja" : category.startsWith("drakor-") ? "ko" : category === "populer-id" ? "id" : undefined,
    withoutGenre: category.startsWith("series-") ? 16 : undefined,
  });

  const label = LABELS[category] || category;

  if (loading)
    return (
      <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1.5rem" }}>
        <div className="loader-3d">
          <div className="ring ring-1" />
          <div className="ring ring-2" />
          <div className="ring ring-3" />
        </div>
        <motion.p animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.8, repeat: Infinity }} style={{ color: "#8f8b84", fontSize: "0.9rem" }}>
          {"Memuat film..."}
        </motion.p>
      </div>
    );

  return (
    <div className="app-container" style={{ minHeight: "100dvh", paddingTop: "calc(6rem + 5rem + env(safe-area-inset-top, 0px))", paddingBottom: "4rem" }}>
      <div style={{ position: "sticky", top: "calc(6rem + env(safe-area-inset-top, 0px))", zIndex: 20, background: "rgba(10, 10, 15, 0.95)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)", padding: "1rem 2rem", marginBottom: "2rem", borderBottom: "1px solid rgba(232, 184, 75, 0.1)" }}>
        <div style={{ maxWidth: "var(--layout-max)", margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem" }}>
          <h1 style={{ fontSize: "2.2rem", fontWeight: 900, color: "#fff", margin: 0 }}>
            {label}
          </h1>
          {showFilter && <FilterBar media={isTv ? "tv" : "movie"} currentSort={sort} onSortChange={setSort} />}
        </div>
      </div>

      <SectionTitle title="Semua Film" />

      <ErrorBoundarySection
        sectionName={`category-${category}`}
        errorTitle="Gagal Memuat Daftar"
        errorMessage="Tidak dapat memuat daftar film. Silakan coba lagi."
        minHeight="300px"
      >
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="grid-poster"
          data-cinema-stagger
        >
          {movies.map((movie) => (
            <MovieCard key={movie.id} movie={movie} kind={isTv ? "tv" : "movie"} />
          ))}
        </motion.div>
      </ErrorBoundarySection>

      {}
      <div ref={sentinelRef} style={{ height: "80px", display: "flex", alignItems: "center", justifyContent: "center" }}>
        {loadingMore && (
          <motion.p animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.8, repeat: Infinity }} style={{ color: "#8f8b84", fontSize: "0.85rem" }}>
            {"Memuat lainnya..."}
          </motion.p>
        )}
        {!hasMore && <p style={{ color: "#8f8b84", fontSize: "0.8rem" }}>— Akhir daftar —</p>}
      </div>
    </div>
  );
}
