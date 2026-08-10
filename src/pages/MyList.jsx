// src/pages/MyList.jsx
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import MovieCard from "../components/MovieCard";
import ScrollReveal from "../components/ScrollReveal";
import SectionTitle from "../components/SectionTitle";
import Button3D from "../components/Button3D";

export default function MyList() {
  const [list, setList] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem("myList")) || [];
    setList(saved);
  }, []);

  const removeFromList = (movie) => {
    const updated = list.filter((m) => !(m.id === movie.id && (m.kind || "movie") === (movie.kind || "movie")));
    setList(updated);
    localStorage.setItem("myList", JSON.stringify(updated));
  };

  return (
    <div className="app-container" style={{ minHeight: "100vh", paddingTop: "6rem", paddingBottom: "4rem" }}>
      <ScrollReveal variant="fromBottom">
        <div style={{ marginBottom: "2rem", display: "flex", alignItems: "center", gap: "1.25rem" }}>
          <div>
            <h1 style={{ fontSize: "2.2rem", fontWeight: 900, color: "#fff", margin: 0 }}>
              {"Daftar Film Saya"}
            </h1>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginLeft: "auto" }}>
            {list.length > 0 && (
              <span
                style={{
                  padding: "0.4rem 1.1rem",
                  borderRadius: "999px",
                  background: "rgba(124,139,111,0.18)",
                  border: "1px solid rgba(124,139,111,0.3)",
                  color: "#B0B4A0",
                  fontSize: "0.85rem",
                  fontWeight: 700,
                }}
              >
                {list.length} tersimpan
              </span>
            )}
            <Button3D variant="ghost" size="sm" onClick={() => navigate("/")}>
              {"Beranda"}
            </Button3D>
          </div>
        </div>
      </ScrollReveal>

      <SectionTitle title="Judul Tersimpan" subtitle="Film yang kamu tandai" />

      {list.length === 0 ? (
        <ScrollReveal variant="fade">
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              padding: "5rem 2rem",
              textAlign: "center",
              gap: "1.25rem",
              background: "linear-gradient(145deg, rgba(53,59,46,0.45) 0%, rgba(32,35,30,0.65) 100%)",
              borderRadius: "20px",
              border: "1px solid rgba(124,139,111,0.16)",
              backdropFilter: "blur(12px)",
            }}
          >
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "14px",
                background: "rgba(124,139,111,0.1)",
                border: "1px solid rgba(124,139,111,0.2)",
              }}
            />
            <p style={{ color: "#8A8F80", fontSize: "0.95rem", maxWidth: "340px", lineHeight: 1.6, margin: 0 }}>
              {"Daftarmu kosong. Jelajahi film dan klik"} <strong style={{ color: "#B0B4A0" }}>+ Daftar Saya</strong> {"untuk menyimpannya di sini!"}
            </p>
            <Button3D variant="primary" size="md" onClick={() => navigate("/")}>
              {"Jelajahi Film"}
            </Button3D>
          </div>
        </ScrollReveal>
      ) : (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="grid-poster"
        >
          <AnimatePresence>
            {list.map((movie, i) => (
              <motion.div
                key={movie.id || i}
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
                transition={{ delay: i * 0.03, duration: 0.3 }}
                style={{ position: "relative" }}
              >
                <MovieCard movie={movie} kind={movie.kind || "movie"} />
                <div style={{ marginTop: "8px" }}>
                  <Button3D variant="danger" size="sm" onClick={() => removeFromList(movie)} style={{ width: "100%" }}>
                    {"Hapus"}
                  </Button3D>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      )}
    </div>
  );
}
