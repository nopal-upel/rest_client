
import { motion } from "motion/react";

export default function HeroSkeleton() {
  const prefersReducedMotion = typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return (
    <div style={{ position: "relative", minHeight: "100dvh", overflow: "hidden" }}>
      {}
      <motion.div
        initial={false}
        animate={{ opacity: 1 }}
        style={{ position: "absolute", inset: "-6% 0" }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            background: "linear-gradient(135deg, var(--bg-deep) 0%, var(--bg-surface) 50%, var(--bg-deep) 100%)",
            backgroundSize: "200% 200%",
            animation: prefersReducedMotion ? "none" : "shimmer 2.5s ease-in-out infinite",
          }}
        />
        {}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(180deg, rgba(10,10,15,0.5) 0%, rgba(10,10,15,0.15) 40%, rgba(10,10,15,0.85) 75%, #0a0a0f 100%)",
          }}
        />
        <div className="hero-vignette-cinema" style={{ position: "absolute", inset: 0 }} />
        {}
        <div className="hero-grain" aria-hidden="true" style={{ position: "absolute", inset: 0 }} />
      </motion.div>

      {}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.2 }}
        className="hero-content"
        style={{
          position: "absolute",
          bottom: "20%",
          left: "2rem",
          right: "2rem",
          maxWidth: "1400px",
          margin: "0 auto",
          padding: "0",
          zIndex: 5,
        }}
      >
        <div style={{ maxWidth: "560px", marginLeft: 0 }}>
          {}
          <div
            style={{
              width: "65%",
              height: "clamp(48px, 6vw, 80px)",
              background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
              backgroundSize: "200% 100%",
              animation: prefersReducedMotion ? "none" : "shimmer 1.8s ease-in-out infinite",
              borderRadius: "4px",
              marginBottom: "1rem",
            }}
          />

          {}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem", marginBottom: "1.2rem" }}>
            <div
              style={{
                width: "80px",
                height: "28px",
                background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
                backgroundSize: "200% 100%",
                animation: prefersReducedMotion ? "none" : "shimmer 1.6s ease-in-out infinite 0.1s",
                borderRadius: "999px",
              }}
            />
            <div
              style={{
                width: "60px",
                height: "28px",
                background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
                backgroundSize: "200% 100%",
                animation: prefersReducedMotion ? "none" : "shimmer 1.6s ease-in-out infinite 0.15s",
                borderRadius: "999px",
              }}
            />
            <div
              style={{
                width: "90px",
                height: "28px",
                background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
                backgroundSize: "200% 100%",
                animation: prefersReducedMotion ? "none" : "shimmer 1.6s ease-in-out infinite 0.2s",
                borderRadius: "999px",
              }}
            />
            <div
              style={{
                width: "110px",
                height: "28px",
                background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
                backgroundSize: "200% 100%",
                animation: prefersReducedMotion ? "none" : "shimmer 1.6s ease-in-out infinite 0.25s",
                borderRadius: "999px",
              }}
            />
          </div>

          {}
          <div style={{ marginBottom: "1.5rem" }}>
            <div
              style={{
                width: "100%",
                height: "20px",
                background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
                backgroundSize: "200% 100%",
                animation: prefersReducedMotion ? "none" : "shimmer 1.6s ease-in-out infinite 0.3s",
                borderRadius: "4px",
                marginBottom: "8px",
              }}
            />
            <div
              style={{
                width: "85%",
                height: "20px",
                background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
                backgroundSize: "200% 100%",
                animation: prefersReducedMotion ? "none" : "shimmer 1.6s ease-in-out infinite 0.35s",
                borderRadius: "4px",
                marginBottom: "8px",
              }}
            />
            <div
              style={{
                width: "60%",
                height: "20px",
                background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
                backgroundSize: "200% 100%",
                animation: prefersReducedMotion ? "none" : "shimmer 1.6s ease-in-out infinite 0.4s",
                borderRadius: "4px",
              }}
            />
          </div>

          {}
          <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
            <div
              style={{
                width: "160px",
                height: "52px",
                background: "linear-gradient(90deg, var(--accent) 25%, var(--accent-glow) 50%, var(--accent) 75%)",
                backgroundSize: "200% 100%",
                animation: prefersReducedMotion ? "none" : "shimmer 1.8s ease-in-out infinite 0.4s",
                borderRadius: "var(--radius-btn)",
              }}
            />
            <div
              style={{
                width: "130px",
                height: "52px",
                background: "linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%)",
                backgroundSize: "200% 100%",
                animation: prefersReducedMotion ? "none" : "shimmer 1.6s ease-in-out infinite 0.45s",
                borderRadius: "var(--radius-btn)",
                border: "1px solid rgba(232,184,75,0.3)",
              }}
            />
          </div>
        </div>
      </motion.div>
    </div>
  );
}