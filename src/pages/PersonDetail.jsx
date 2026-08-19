// src/pages/PersonDetail.jsx — Halaman detail aktor/crew
import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { fetchPersonDetail, imgUrl, fallbackImg } from "../api/tmdb";
import MovieCard from "../components/MovieCard";
import ScrollReveal from "../components/ScrollReveal";
import SectionTitle from "../components/SectionTitle";

const FALLBACK = fallbackImg();

export default function PersonDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const d = await fetchPersonDetail(id);
        if (alive) setData(d);
      } catch (err) {
        console.error("Person:", err);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [id]);

  if (loading)
    return (
      <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1.5rem" }}>
        <div className="loader-3d">
          <div className="ring ring-1" />
          <div className="ring ring-2" />
          <div className="ring ring-3" />
        </div>
        <motion.p animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.8, repeat: Infinity }} style={{ color: "#8f8b84", fontSize: "0.9rem" }}>
          {"Memuat profil..."}
        </motion.p>
      </div>
    );

  if (!data)
    return (
      <div style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", color: "#8f8b84" }}>
        {"Data tidak ditemukan."}
      </div>
    );

  return (
    <div style={{ minHeight: "100dvh", color: "#FAF7F0", paddingTop: "calc(6rem + env(safe-area-inset-top, 0px))", paddingBottom: "4rem" }}>
      <div className="app-container">
        <ScrollReveal variant="fromBottom">
          <div style={{ display: "flex", gap: "2rem", flexWrap: "wrap", marginBottom: "3rem" }}>
            <img
              src={data.profile_path ? imgUrl(data.profile_path, "w342") : FALLBACK}
              alt={data.name}
              style={{
                width: "220px",
                aspectRatio: "2/3",
                objectFit: "cover",
                objectPosition: "top",
                borderRadius: "16px",
                background: "rgba(232,184,75,0.15)",
                flexShrink: 0,
              }}
            />
            <div style={{ flex: 1, minWidth: "260px" }}>
              <h1 style={{ fontSize: "2.2rem", fontWeight: 900, margin: "0 0 0.75rem" }}>{data.name}</h1>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "1.25rem" }}>
                {data.known_for_department && <span className="genre-pill">{data.known_for_department}</span>}
                {data.birthday && <span className="genre-pill">Lahir {data.birthday}</span>}
                {data.deathday && <span className="genre-pill">Wafat {data.deathday}</span>}
                {data.place_of_birth && <span className="genre-pill">{data.place_of_birth}</span>}
              </div>
              {data.biography ? (
                <p style={{ lineHeight: 1.8, color: "#A7A99E", fontSize: "0.94rem", maxWidth: "720px" }}>
                  {data.biography}
                </p>
              ) : (
                <p style={{ color: "#8f8b84" }}>{"Tidak ada biografi."}</p>
              )}
            </div>
          </div>
        </ScrollReveal>

        {data.works?.length > 0 && (
          <div>
            <SectionTitle title="Filmografi" subtitle={`${data.works.length} judul`} />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "1.25rem" }}>
              {data.works.map((m) => (
                <div key={`${m.kind}-${m.id}`}>
                  <MovieCard movie={m} kind={m.kind} />
                  {m.character && (
                    <p style={{ fontSize: "0.7rem", color: "#8f8b84", margin: "4px 2px 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {m.character}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}