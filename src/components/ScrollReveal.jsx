// src/components/ScrollReveal.jsx
// Wrapper untuk scroll-triggered fade-up halus
import { motion, useInView } from "framer-motion";
import { useRef } from "react";

const variants = {
  fade: {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 },
  },
  fromBottom: {
    hidden: { opacity: 0, y: 24 },
    visible: { opacity: 1, y: 0 },
  },
  fromLeft: {
    hidden: { opacity: 0, x: -24 },
    visible: { opacity: 1, x: 0 },
  },
  fromRight: {
    hidden: { opacity: 0, x: 24 },
    visible: { opacity: 1, x: 0 },
  },
};

export default function ScrollReveal({
  children,
  variant = "fade",
  delay = 0,
  duration = 0.5,
  style = {},
  className = "",
  once = true,
  threshold = 0.15,
}) {
  const ref = useRef(null);
  const inView = useInView(ref, { once, amount: threshold });

  return (
    <motion.div
      ref={ref}
      variants={variants[variant] || variants.fade}
      initial="hidden"
      animate={inView ? "visible" : "hidden"}
      transition={{
        duration,
        delay,
        ease: [0.22, 1, 0.36, 1], // Smooth cubic-bezier spring feel
      }}
      style={{ perspective: "1200px", transformStyle: "preserve-3d", ...style }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
