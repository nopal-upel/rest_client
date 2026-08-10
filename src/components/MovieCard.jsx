// src/components/MovieCard.jsx
import { Link } from "react-router-dom";
import { useState } from "react";
import { motion } from "framer-motion";
import { imgUrl, fallbackImg } from "../api/tmdb";

function MovieCard({ movie, kind = "movie" }) {
  const [hovered, setHovered] = useState(false);
  if (!movie) return null;

  const image = imgUrl(movie.poster_path, "w342") || fallbackImg();
  const to = kind === "tv" ? `/tv/${movie.id}` : `/movie/${movie.id}`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.35 }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: "relative",
        width: "150px",
        flexShrink: 0,
        cursor: "pointer",
        transform: `scale(${hovered ? 1.06 : 1})`,
        transformOrigin: "center",
        zIndex: hovered ? 5 : 1,
        transition: "transform 0.2s ease",
        willChange: hovered ? "transform" : "auto",
      }}
    >
      <Link to={to} style={{ display: "block", textDecoration: "none" }}>
        <div
          style={{
            position: "relative",
            aspectRatio: "2/3",
            borderRadius: "10px",
            overflow: "hidden",
            background: "transparent",
            boxShadow: "none",
          }}
        >
          <img
            src={image}
            alt={movie.title}
            loading="lazy"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
              transition: "filter 0.3s ease",
              filter: hovered ? "brightness(0.55)" : "brightness(1)",
            }}
          />

          {/* Hover overlay */}
          {hovered && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: "linear-gradient(180deg, rgba(8,17,17,0.2) 0%, rgba(8,17,17,0.85) 100%)",
              }}
            />
          )}

          {/* Score badge */}
          {movie.vote_average > 0 && (
            <div
              style={{
                position: "absolute",
                top: "6px",
                right: "6px",
                background: "transparent",
                borderRadius: "6px",
                padding: "2px 7px",
                fontSize: "0.62rem",
                fontWeight: 700,
                color: "#D9CFAE",
                border: "none",
              }}
            >
              ★ {movie.vote_average?.toFixed(1)}
            </div>
          )}
        </div>

        {/* Title */}
        <h3
          style={{
            margin: "6px 2px 0",
            fontSize: "0.78rem",
            fontWeight: 500,
            color: hovered ? "#F7F6EF" : "#9BA19A",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            transition: "color 0.2s ease",
          }}
        >
          {movie.title}
        </h3>
      </Link>
    </motion.div>
  );
}

export default MovieCard;
