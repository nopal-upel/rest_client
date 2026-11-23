import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import SplashScreen from "./components/SplashScreen";
import { initCinema, destroyCinema } from "./lib/cinema";
import "./index.css";

// ── OVERRIDE FETCH UNTUK ELECTRON ──
// Jika berjalan di Electron (protokol file:), belokkan semua fetch /api/ ke port backend Express (3000)
if (typeof window !== "undefined" && window.location.protocol === "file:") {
  const originalFetch = window.fetch;
  window.fetch = async function (resource, init) {
    if (typeof resource === "string" && resource.startsWith("/api/")) {
      resource = `http://localhost:3000${resource}`;
    }
    return originalFetch(resource, init);
  };
}

if (import.meta.env.PROD && "serviceWorker" in navigator && window.location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((err) => console.error("SW register:", err));
  });
}

export function Root() {
  const [showSplash, setShowSplash] = useState(() => {
    if (typeof window === "undefined") return true;
    try {
      return !sessionStorage.getItem("plix:splash:seen");
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (!showSplash) return;
    const t = setTimeout(() => {
      try { sessionStorage.setItem("plix:splash:seen", "1"); } catch { }
      setShowSplash(false);
    }, 10000);
    return () => clearTimeout(t);
  }, [showSplash]);

  return (
    <React.StrictMode>
      <ErrorBoundary>
        <HashRouter>
          {showSplash && <SplashScreen onDone={() => {
            try { sessionStorage.setItem("plix:splash:seen", "1"); } catch { }
            setShowSplash(false);
          }} />}
          <App />
        </HashRouter>
      </ErrorBoundary>
    </React.StrictMode>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<Root />);

if (import.meta.hot) {
  import.meta.hot.dispose(() => destroyCinema());
}
window.addEventListener("load", initCinema);
if (document.readyState === "complete") initCinema();