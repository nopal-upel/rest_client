// src/pages/Status.jsx
import { useParams } from "react-router-dom";
import { motion } from "framer-motion";
import useInfiniteMovies from "../hooks/useInfiniteMovies";
import MovieCard from "../components/MovieCard";
import ScrollReveal from "../components/ScrollReveal";
import SectionTitle from "../components/SectionTitle";

export default function StatusPage() {
  const { status } = useParams();

  const decodedStatus = decodeURIComponent(status);
  const category = decodedStatus === "Upcoming" ? "upcoming" : "top-rated";

  const { movies, loading, loadingMore, hasMore, sentinelRef } = useInfiniteMovies({ category });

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
    <div className="app-container" style={{ minHeight: "100dvh", paddingTop: "calc(6rem + env(safe-area-inset-top, 0px))", paddingBottom: "4rem" }}>
      <ScrollReveal variant="fromBottom">
        <div style={{ marginBottom: "2rem" }}>
          <div>
            <h1 style={{ fontSize: "2.2rem", fontWeight: 900, color: "#fff", margin: 0 }}>
              {decodedStatus}
            </h1>
          </div>
        </div>
      </ScrollReveal>

      <SectionTitle title="Daftar Film" subtitle={`${movies.length} film • scroll untuk memuat lagi`} />

      {movies.length === 0 ? (
        <ScrollReveal variant="fade">
          <div style={{ color: "#8f8b84", textAlign: "center", padding: "5rem" }}>
            {"Tidak ada film dengan status ini."}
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

      {/* Infinite scroll sentinel */}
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
