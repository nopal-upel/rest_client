// src/layouts/MainLayout.jsx
// Layout wrapper — abstraksi ScrollProgress + DockRail + Navbar + slot halaman.
// Arsitektur: App.jsx hanya routing; seluruh chrome layout di sini.
import Navbar from "../components/Navbar";
import ScrollProgress from "../components/ScrollProgress";

export default function MainLayout({ children }) {
  return (
    <div
      style={{
        minHeight: "100dvh",
        background: "var(--bg-deep)",
        color: "var(--text-bright)",
        position: "relative",
        overflowX: "hidden",
      }}
    >
      {/* ── Film grain overlay ─────────────────── */}
      <div className="film-grain" aria-hidden="true" />

      {/* ── Scroll Progress Bar ─────────────────── */}
      <ScrollProgress />

      {/* ── Main Content ────────────────────────── */}
      <div className="app-main" style={{ position: "relative", zIndex: 10 }}>
        <Navbar />
        {children}
      </div>
    </div>
  );
}
