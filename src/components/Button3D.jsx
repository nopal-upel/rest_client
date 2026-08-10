// src/components/Button3D.jsx
// Button dengan efek 3D press (translateZ + shadow) dan glow
import { motion } from "framer-motion";

export default function Button3D({
  children,
  onClick,
  variant = "primary", // "primary" | "ghost" | "danger" | "success"
  size = "md",
  style = {},
  disabled = false,
  type = "button",
  className = "",
  to = null,
}) {
  const variants = {
    primary: {
      background: "linear-gradient(135deg, #7C8B6F 0%, #5A6650 100%)",
      border: "1px solid rgba(176,180,160,0.35)",
      color: "#081111",
      shadow: "0 6px 20px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.15)",
      activeShadow: "0 2px 6px rgba(0,0,0,0.3)",
    },
    ghost: {
      background: "rgba(255,255,255,0.05)",
      border: "1px solid rgba(176,180,160,0.2)",
      color: "#C9CBC0",
      shadow: "0 4px 15px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.06)",
      activeShadow: "0 1px 4px rgba(0,0,0,0.2)",
    },
    danger: {
      background: "rgba(239,68,68,0.12)",
      border: "1px solid rgba(239,68,68,0.35)",
      color: "#f87171",
      shadow: "0 4px 15px rgba(239,68,68,0.2)",
      activeShadow: "0 1px 4px rgba(239,68,68,0.15)",
    },
    success: {
      background: "rgba(34,197,94,0.12)",
      border: "1px solid rgba(34,197,94,0.35)",
      color: "#4ade80",
      shadow: "0 4px 15px rgba(34,197,94,0.2)",
      activeShadow: "0 1px 4px rgba(34,197,94,0.1)",
    },
  };

  const sizes = {
    sm: { padding: "0.4rem 1rem", fontSize: "0.78rem", borderRadius: "10px" },
    md: { padding: "0.6rem 1.4rem", fontSize: "0.87rem", borderRadius: "12px" },
    lg: { padding: "0.8rem 2rem", fontSize: "1rem", borderRadius: "14px" },
  };

  const v = variants[variant];
  const s = sizes[size];

  return (
    <motion.button
      type={type}
      onClick={onClick}
      disabled={disabled}
      whileHover={disabled ? {} : { scale: 1.04, y: -2 }}
      whileTap={disabled ? {} : { scale: 0.96, y: 1 }}
      transition={{ type: "spring", stiffness: 400, damping: 20 }}
      style={{
        background: v.background,
        border: v.border,
        color: v.color,
        boxShadow: v.shadow,
        ...s,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.45 : 1,
        fontWeight: 600,
        fontFamily: "inherit",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "8px",
        position: "relative",
        overflow: "hidden",
        backdropFilter: "blur(8px)",
        transition: "box-shadow 0.2s ease, background 0.2s ease",
        ...style,
      }}
      className={className}
    >
      {/* Shimmer effect on hover */}
      <motion.span
        style={{
          position: "absolute",
          inset: 0,
          background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.08), transparent)",
          transform: "translateX(-100%)",
        }}
        whileHover={{ x: ["−100%", "200%"] }}
        transition={{ duration: 0.6, ease: "easeOut" }}
      />
      {children}
    </motion.button>
  );
}
