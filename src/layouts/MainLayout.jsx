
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
      {}
      <div className="film-grain" aria-hidden="true" />

      {}
      <ScrollProgress />

      {}
      <Navbar />

      {}
      <div className="app-main" style={{ 
        position: "relative", 
        zIndex: 10,
        paddingTop: "calc(72px + env(safe-area-inset-top, 0px))",
        minHeight: "100dvh",
      }}>
        {children}
      </div>
    </div>
  );
}
