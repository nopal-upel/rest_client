// src/pages/NotFound.jsx — 404
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import Button3D from "../components/Button3D";

export default function NotFound() {
  const navigate = useNavigate();
  return (
    <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1.5rem", padding: "2rem", textAlign: "center" }}>
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
      >
        <h1 style={{ fontSize: "5rem", fontWeight: 900, margin: 0, color: "#e8b84b" }}>404</h1>
        <h2 style={{ fontSize: "1.4rem", fontWeight: 700, margin: "0.5rem 0", color: "#FAF7F0" }}>Halaman tidak ditemukan</h2>
        <p style={{ color: "#8f8b84", margin: 0 }}>Judul yang kamu cari mungkin sudah dipindah atau dihapus.</p>
      </motion.div>
      <Button3D variant="primary" size="md" onClick={() => navigate("/")}>
        {"Kembali ke Beranda"}
      </Button3D>
    </div>
  );
}