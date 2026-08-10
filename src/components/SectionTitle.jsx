// src/components/SectionTitle.jsx
import { motion, useInView } from "framer-motion";
import { useRef } from "react";

export default function SectionTitle({ title, subtitle, align = "left" }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });

  return (
    <div ref={ref} style={{ textAlign: align, marginBottom: "1.75rem" }}>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={inView ? { opacity: 1, y: 0 } : {}}
        transition={{ duration: 0.45, ease: "easeOut" }}
      >
        <h2
          style={{
            fontSize: "1.25rem",
            fontWeight: 800,
            color: "#fff",
            letterSpacing: "-0.01em",
            margin: 0,
          }}
        >
          {title}
        </h2>

        {subtitle && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={inView ? { opacity: 1 } : {}}
            transition={{ duration: 0.4, delay: 0.1 }}
            style={{ color: "#9BA19A", fontSize: "0.82rem", margin: "4px 0 0" }}
          >
            {subtitle}
          </motion.p>
        )}
      </motion.div>

      {/* Subtle underline */}
      <motion.div
        initial={{ scaleX: 0, opacity: 0 }}
        animate={inView ? { scaleX: 1, opacity: 1 } : {}}
        transition={{ duration: 0.5, delay: 0.15, ease: "easeOut" }}
        style={{
          height: "2px",
          background: "rgba(124, 139, 111, 0.6)",
          borderRadius: "1px",
          marginTop: "10px",
          transformOrigin: align === "center" ? "center" : "left",
          width: "48px",
          ...(align === "center" ? { margin: "10px auto 0" } : {}),
        }}
      />
    </div>
  );
}
