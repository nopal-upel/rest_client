
import { useParams } from "react-router-dom";
import { useState } from "react";
import { motion } from "motion/react";
import useInfiniteMovies from "../hooks/useInfiniteMovies";
import MovieCard from "../components/MovieCard";
import ScrollReveal from "../components/ScrollReveal";
import SectionTitle from "../components/SectionTitle";
import FilterBar from "../components/FilterBar";

export default function GenrePage() {
  const { id, name } = useParams();
  const [sort, setSort] = useState("popular");

  const { movies, loading, loadingMore, hasMore, sentinelRef } = useInfiniteMovies({ genreId: +id, category: sort });

  if (loading)
    return (
      <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1.5rem" }}>
        <div className="loader-3d">
          <div className="ring ring-1" />
          <div className="ring ring-2" />
          <div className="ring ring-3" />
        </div>
        <motion.p animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.8, repeat: Infinity }} style={{ color: "#8f8b84", fontSize: "0.9rem" }}>
          {"Memuat film genre..."}
        </motion.p>
      </div>
    );

  return (
    <div className="app-container" style={{ minHeight: "100dvh", paddingTop: "calc(6rem + 5rem + env(safe-area-inset-top, 0px))", paddingBottom: "4rem" }}>
      <div style={{ position: "fixed", top: "calc(6rem + env(safe-area-inset-top, 0px))", left: 0, right: 0, zIndex: 20, background: "rgba(10, 10, 15, 0.95)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)", padding: "1rem 2rem", borderBottom: "1px solid rgba(232, 184, 75, 0.1)" }}>
        <div style={{ maxWidth: "var(--layout-max)", margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem" }}>
          <h1 style={{ fontSize: "2.2rem", fontWeight: 900, color: "#fff", lineHeight: 1.2, margin: 0 }}>
            {name}
          </h1>
          <FilterBar media="movie" currentSort={sort} onSortChange={setSort} />
        </div>
      </div>

      <SectionTitle title="Film dalam Genre Ini" />

      {movies.length === 0 ? (
        <ScrollReveal variant="fade">
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "5rem", color: "#8f8b84", gap: "1rem" }}>
            <p>Tidak ada film untuk genre ini.</p>
          </div>
        </ScrollReveal>
      ) : (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="grid-poster"
          data-cinema-stagger
        >
          {movies.map((movie) => (
            <MovieCard key={movie.id} movie={movie} />
          ))}
        </motion.div>
      )}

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
