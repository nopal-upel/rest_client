
import { motion } from "motion/react";

export default function MovieCardSkeleton() {
  const prefersReducedMotion = typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return (
    <div
      data-cinema-card
      className="cinema-card-wrap"
      style={{ position: "relative", width: "100%", flexShrink: 0, cursor: "default" }}
    >
      {}
      <div className="card-ambient-glow" aria-hidden="true" style={{ opacity: 0.4 }}>
        <div
          className="skeleton-shimmer"
          style={{
            width: "100%",
            height: "100%",
            background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
            backgroundSize: "200% 100%",
            animation: prefersReducedMotion ? "none" : "shimmer 1.8s ease-in-out infinite",
            borderRadius: "var(--radius-card)",
          }}
        />
      </div>

      <div style={{ display: "block" }}>
        <div data-tilt className="cinema-card" style={{ aspectRatio: "2/3" }}>
          {}
          <div className="card-grain" aria-hidden="true" />

          {}
          <div
            className="card-poster"
            style={{
              width: "100%",
              height: "100%",
              background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
              backgroundSize: "200% 100%",
              animation: prefersReducedMotion ? "none" : "shimmer 1.8s ease-in-out infinite",
              borderRadius: "var(--radius-card)",
              position: "relative",
              overflow: "hidden",
            }}
          >
            {}
            <motion.div
              initial={false}
              animate={{ x: ["-120%", "120%"] }}
              transition={{
                duration: 2.2,
                repeat: Infinity,
                ease: "easeInOut",
                delay: 0.3,
              }}
              style={{
                position: "absolute",
                inset: 0,
                background: "linear-gradient(90deg, transparent, rgba(232,184,75,0.18), transparent)",
                pointerEvents: "none",
              }}
            />
          </div>

          {}
          <div className="card-play-btn" aria-hidden="true" style={{ opacity: 0.35 }}>
            <svg viewBox="0 0 24 24" fill="currentColor" width="28" height="28">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>

          {}
          <div className="card-info-panel" style={{ opacity: 0.6 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
              <div
                style={{
                  width: "48px",
                  height: "14px",
                  background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
                  backgroundSize: "200% 100%",
                  animation: prefersReducedMotion ? "none" : "shimmer 1.6s ease-in-out infinite",
                  borderRadius: "4px",
                }}
              />
              <div
                style={{
                  width: "36px",
                  height: "14px",
                  background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
                  backgroundSize: "200% 100%",
                  animation: prefersReducedMotion ? "none" : "shimmer 1.6s ease-in-out infinite 0.1s",
                  borderRadius: "4px",
                }}
              />
            </div>
            <div
              style={{
                width: "70%",
                height: "20px",
                background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
                backgroundSize: "200% 100%",
                animation: prefersReducedMotion ? "none" : "shimmer 1.6s ease-in-out infinite 0.2s",
                borderRadius: "4px",
                marginBottom: "6px",
              }}
            />
            <div
              style={{
                width: "45%",
                height: "12px",
                background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
                backgroundSize: "200% 100%",
                animation: prefersReducedMotion ? "none" : "shimmer 1.6s ease-in-out infinite 0.3s",
                borderRadius: "999px",
              }}
            />
          </div>
        </div>
      </div>

      {}
      <div
        className="card-title-below"
        style={{
          width: "85%",
          height: "16px",
          marginTop: "8px",
          background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
          backgroundSize: "200% 100%",
          animation: prefersReducedMotion ? "none" : "shimmer 1.6s ease-in-out infinite 0.4s",
          borderRadius: "4px",
        }}
      />
    </div>
  );
}