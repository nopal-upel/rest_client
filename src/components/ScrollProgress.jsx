// src/components/ScrollProgress.jsx
// Scroll progress bar + Rotating 3D Spinner Indicator di sudut kanan bawah
import { useScroll, useSpring, useTransform, motion } from "framer-motion";

export default function ScrollProgress() {
  const { scrollYProgress } = useScroll();

  // Smooth Spring progress bar
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 200,
    damping: 30,
    restDelta: 0.001,
  });

  // 🌀 Rotasi 0 s.d 720 derajat mengikuti posisi scroll!
  const rotateSpinner = useTransform(scrollYProgress, [0, 1], [0, 720]);

  return (
    <>
      {/* ── Top Progress Bar ─────────────────────── */}
      <motion.div
        style={{
          scaleX,
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          height: "3px",
          background: "linear-gradient(90deg, #e8b84b, #b8860b, #c9a96a)",
          transformOrigin: "0%",
          zIndex: 9999,
        }}
      />

      {/* ── Floating 3D Rotating Wheel Indicator (Pojok Kanan Bawah) ── */}
      <motion.div
        className="sp-wheel"
        style={{
          position: "fixed",
          bottom: "1.5rem",
          right: "1.5rem",
          zIndex: 999,
          pointerEvents: "none",
          perspective: "600px",
        }}
      >
        <motion.div
          style={{
            width: "48px",
            height: "48px",
            borderRadius: "50%",
            background: "rgba(16,18,15,0.85)",
            backdropFilter: "blur(12px)",
            border: "1px solid rgba(232,184,75,0.3)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.6), 0 0 20px rgba(232,184,75,0.15)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            rotateZ: rotateSpinner,
            transformStyle: "preserve-3d",
          }}
        >
          {/* Outer Rotating Ring */}
          <div
            style={{
              position: "absolute",
              inset: "4px",
              borderRadius: "50%",
              border: "2px dashed rgba(232,184,75,0.6)",
            }}
          />

          {/* Inner Glowing Core */}
          <div
            style={{
              width: "12px",
              height: "12px",
              borderRadius: "50%",
              background: "linear-gradient(135deg, #c9a96a, #e8b84b)",
              boxShadow: "0 0 10px rgba(232,184,75,0.8)",
            }}
          />
        </motion.div>
      </motion.div>
    </>
  );
}
