
import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { createPortal } from "react-dom";
import { CaretDown, Funnel, Star } from "@phosphor-icons/react";

const SORT_OPTIONS_MOVIE = [
  { value: "popular", label: "Populer" },
  { value: "top-rated", label: "Rating Tertinggi" },
  { value: "trending", label: "Trending Minggu Ini" },
  { value: "latest", label: "Terbaru" },
  { value: "upcoming", label: "Akan Datang" },
];

const SORT_OPTIONS_TV = [
  { value: "popular", label: "Populer" },
  { value: "top-rated", label: "Rating Tertinggi" },
  { value: "trending", label: "Trending Minggu Ini" },
  { value: "latest", label: "Terbaru" },
  { value: "on-the-air", label: "Sedang Tayang" },
  { value: "upcoming", label: "Akan Datang" },
];

export default function FilterBar({ media = "movie", currentSort, onSortChange, className = "", showLabel = true }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const triggerRef = useRef(null);
  const options = useMemo(() => (media === "tv" ? SORT_OPTIONS_TV : SORT_OPTIONS_MOVIE), [media]);
  const currentOption = useMemo(() => options.find((o) => o.value === currentSort), [options, currentSort]);

  const handleSelect = useCallback((value) => {
    onSortChange?.(value);
    setOpen(false);
  }, [onSortChange]);

  useEffect(() => {
    if (!open) return;
    const updatePos = () => {
      if (triggerRef.current) {
        const rect = triggerRef.current.getBoundingClientRect();
        setPos({ x: rect.left, y: rect.bottom });
      }
    };
    updatePos();
    window.addEventListener("scroll", updatePos, true);
    window.addEventListener("resize", updatePos);
    return () => {
      window.removeEventListener("scroll", updatePos, true);
      window.removeEventListener("resize", updatePos);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (triggerRef.current && !triggerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  return (
    <div className={`filter-bar ${className}`} style={{ position: "relative", zIndex: 10 }}>
      {}
      <div ref={triggerRef} style={{ position: "relative", display: "inline-flex" }}>
        <button
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-label="Urutkan"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            padding: "10px 16px",
            borderRadius: "9999px",
            border: "1px solid rgba(232, 184, 75, 0.3)",
            background: "rgba(18, 18, 26, 0.9)",
            color: "#FAF7F0",
            fontSize: "0.85rem",
            fontWeight: 600,
            fontFamily: "inherit",
            cursor: "pointer",
            transition: "all 0.2s ease",
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            boxShadow: "0 4px 16px rgba(0, 0, 0, 0.3)",
            whiteSpace: "nowrap",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = "rgba(232, 184, 75, 0.5)";
            e.currentTarget.style.boxShadow = "0 4px 20px rgba(232, 184, 75, 0.15)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = "rgba(232, 184, 75, 0.3)";
            e.currentTarget.style.boxShadow = "0 4px 16px rgba(0, 0, 0, 0.3)";
          }}
        >
          <Funnel weight="bold" size={16} style={{ color: "#e8b84b" }} />
          {showLabel && <span>{currentOption?.label || "Urutkan"}</span>}
          <CaretDown weight="bold" size={14} style={{ transition: "transform 0.2s ease", transform: open ? "rotate(180deg)" : "rotate(0deg)" }} />
        </button>
      </div>

      {}
      {open &&
        createPortal(
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            style={{
              position: "fixed",
              top: pos.y,
              left: pos.x,
              zIndex: 100,
              minWidth: "220px",
              background: "rgba(10, 12, 20, 0.98)",
              border: "1px solid rgba(232, 184, 75, 0.2)",
              borderRadius: "12px",
              boxShadow: "0 16px 48px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(232, 184, 75, 0.1)",
              backdropFilter: "blur(16px)",
              WebkitBackdropFilter: "blur(16px)",
              overflow: "hidden",
              padding: "4px",
            }}
          >
            {options.map((opt) => (
              <motion.button
                key={opt.value}
                onClick={() => handleSelect(opt.value)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: "none",
                  background: currentSort === opt.value ? "rgba(232, 184, 75, 0.12)" : "transparent",
                  color: "#FAF7F0",
                  textAlign: "left",
                  cursor: "pointer",
                  transition: "background 0.15s ease",
                }}
                whileHover={{ background: currentSort === opt.value ? "rgba(232, 184, 75, 0.18)" : "rgba(255, 255, 255, 0.04)" }}
                whileTap={{ scale: 0.99 }}
              >
                <span style={{ fontSize: "0.85rem", fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {opt.label}
                </span>
                {currentSort === opt.value && <Star weight="fill" size={14} style={{ color: "#e8b84b" }} />}
              </motion.button>
            ))}
          </motion.div>,
          document.body
        )}
    </div>
  );
}