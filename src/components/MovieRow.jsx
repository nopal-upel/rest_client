// src/components/MovieRow.jsx
import { useRef } from "react";
import { Link } from "react-router-dom";
import MovieCard from "./MovieCard";

export default function MovieRow({ title, movies, to, kind = "movie" }) {
  const ref = useRef(null);

  const scroll = (dir) => {
    ref.current?.scrollBy({ left: dir * (ref.current.clientWidth * 0.8), behavior: "smooth" });
  };

  if (!movies?.length) return null;

  return (
    <section style={{ marginBottom: "2.5rem", position: "relative" }}>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          paddingLeft: "2rem",
          paddingRight: "2rem",
          marginBottom: "0.9rem",
        }}
      >
        <h2 className="section-header-cinema" style={{ margin: 0 }}>{title}</h2>
        {to && (
          <Link
            to={to}
            style={{
              textDecoration: "none",
              color: "#9BA19A",
              fontSize: "0.85rem",
              fontWeight: 600,
              transition: "color 0.2s ease",
            }}
          >
            {"Lihat Semua ›"}
          </Link>
        )}
      </div>

      <div style={{ position: "relative" }}>
        {/* Scroll buttons */}
        <button
          onClick={() => scroll(-1)}
          aria-label="Scroll left"
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: "42px",
            zIndex: 10,
            border: "none",
            background: "linear-gradient(90deg, rgba(8,17,17,0.95), transparent)",
            color: "#fff",
            fontSize: "1.4rem",
            cursor: "pointer",
            display: movies.length > 6 ? "block" : "none",
          }}
        >
          ‹
        </button>
        <button
          onClick={() => scroll(1)}
          aria-label="Scroll right"
          style={{
            position: "absolute",
            right: 0,
            top: 0,
            bottom: 0,
            width: "42px",
            zIndex: 10,
            border: "none",
            background: "linear-gradient(-90deg, rgba(8,17,17,0.95), transparent)",
            color: "#fff",
            fontSize: "1.4rem",
            cursor: "pointer",
            display: movies.length > 6 ? "block" : "none",
          }}
        >
          ›
        </button>

        <div
          ref={ref}
          style={{
            display: "flex",
            gap: "14px",
            overflowX: "auto",
            padding: "1rem 2rem 2rem",
            scrollbarWidth: "none",
          }}
        >
          {movies.map((m) => (
            <div
              key={m.id}
              style={{
                position: "relative",
                flexShrink: 0,
              }}
            >
              <MovieCard movie={m} kind={kind} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
