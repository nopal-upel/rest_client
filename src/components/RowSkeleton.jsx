
import { motion } from "motion/react";
import MovieCardSkeleton from "./MovieCardSkeleton";

export default function RowSkeleton({ count = 6, title = "Memuat..." }) {
  const prefersReducedMotion = typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return (
    <section style={{ marginBottom: "2.5rem", position: "relative" }}>
      {}
      <div
        className="row-pad"
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          paddingLeft: "2rem",
          paddingRight: "2rem",
          marginBottom: "0.9rem",
        }}
      >
        <div
          className="section-header-cinema"
          data-cinema-heading
          style={{
            width: "180px",
            height: "28px",
            background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
            backgroundSize: "200% 100%",
            animation: prefersReducedMotion ? "none" : "shimmer 1.6s ease-in-out infinite",
            borderRadius: "4px",
          }}
        />
        <div
          style={{
            width: "80px",
            height: "20px",
            background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
            backgroundSize: "200% 100%",
            animation: prefersReducedMotion ? "none" : "shimmer 1.6s ease-in-out infinite 0.1s",
            borderRadius: "999px",
          }}
        />
      </div>

      {}
      <div style={{ position: "relative" }}>
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: "42px",
            zIndex: 10,
            background: "linear-gradient(90deg, rgba(10,10,15,0.95), transparent)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: 0.3,
          }}
        />
        <div
          style={{
            position: "absolute",
            right: 0,
            top: 0,
            bottom: 0,
            width: "42px",
            zIndex: 10,
            background: "linear-gradient(-90deg, rgba(10,10,15,0.95), transparent)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: 0.3,
          }}
        />

        <div
          className="row-pad"
          data-cinema-stagger
          style={{
            display: "flex",
            gap: "14px",
            overflowX: "auto",
            padding: "1rem 2rem 2rem",
            scrollbarWidth: "none",
            scrollSnapType: "x mandatory",
            WebkitOverflowScrolling: "touch",
          }}
        >
          {Array.from({ length: count }, (_, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: i * 0.06 }}
              style={{
                position: "relative",
                flexShrink: 0,
                width: "clamp(110px, 28vw, 150px)",
              }}
            >
              <MovieCardSkeleton />
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}