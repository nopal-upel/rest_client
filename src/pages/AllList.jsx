// src/pages/AllList.jsx — Semua [Anime/Series/Drakor]: grid infinite scroll, tanpa filter
import { useParams } from "react-router-dom";
import { motion } from "framer-motion";
import useInfiniteMovies from "../hooks/useInfiniteMovies";
import MovieCard from "../components/MovieCard";
import ScrollReveal from "../components/ScrollReveal";
import SectionTitle from "../components/SectionTitle";

const CFG = {
  anime:  { title: "Semua Anime",  media: "tv", genreId: 16,       originalLanguage: "ja", withoutGenre: undefined },
  series: { title: "Semua Series", media: "tv", genreId: undefined, originalLanguage: undefined, withoutGenre: 16 },
  drakor: { title: "Semua Drakor", media: "tv", genreId: undefined, originalLanguage: "ko", withoutGenre: undefined },
};

export default function AllList() {
  const { kind } = useParams();
  const cfg = CFG[kind] || CFG.series;

  const { movies, loading, loadingMore, hasMore, sentinelRef } = useInfiniteMovies({
    media: cfg.media,
    genreId: cfg.genreId,
    originalLanguage: cfg.originalLanguage,
    withoutGenre: cfg.withoutGenre,
  });

  if (loading)
    return (
      <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1.5rem" }}>
        <div className="loader-3d">
          <div className="ring ring-1" />
          <div className="ring ring-2" />
          <div className="ring ring-3" />
        </div>
        <motion.p animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.8, repeat: Infinity }} style={{ color: "#8f8b84", fontSize: "0.9rem" }}>
          {"Memuat..."}
        </motion.p>
      </div>
    );

  return (
    <div className="app-container" style={{ minHeight: "100dvh", paddingTop: "calc(6rem + env(safe-area-inset-top, 0px))", paddingBottom: "4rem" }}>
      <ScrollReveal variant="fromBottom">
        <div style={{ marginBottom: "2rem" }}>
          <h1 style={{ fontSize: "2.2rem", fontWeight: 900, color: "#fff", margin: 0 }}>
            {cfg.title}
          </h1>
        </div>
      </ScrollReveal>

      <SectionTitle title={cfg.title} subtitle={`${movies.length} judul • scroll untuk memuat lagi`} />

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="grid-poster"
        data-cinema-stagger
      >
        {movies.map((movie) => (
          <MovieCard key={movie.id} movie={movie} kind="tv" />
        ))}
      </motion.div>

      {/* Infinite scroll sentinel */}
      <div ref={sentinelRef} style={{ height: "80px", display: "flex", alignItems: "center", justifyContent: "center" }}>
        {loadingMore && (
          <motion.p animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.8, repeat: Infinity }} style={{ color: "#8f8b84", fontSize: "0.85rem" }}>
            {"Memuat lainnya..."}
          </motion.p>
        )}
        {!loadingMore && hasMore && (
          <motion.p animate={{ opacity: [0.3, 0.7, 0.3] }} transition={{ duration: 2, repeat: Infinity }} style={{ color: "#8f8b84", fontSize: "0.8rem" }}>
            {"Scroll untuk memuat lebih banyak"}
          </motion.p>
        )}
      </div>
    </div>
  );
}
