import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import SplashScreen from "./components/SplashScreen";
import { initCinema, destroyCinema } from "./lib/cinema";
import "./index.css";

// PWA — daftarkan service worker hanya di production (dev server tidak punya sw)
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((err) => console.error("SW register:", err));
  });
}

function Root() {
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
      try { sessionStorage.setItem("plix:splash:seen", "1"); } catch { /* ignore */ }
      setShowSplash(false);
    }, 10000);
    return () => clearTimeout(t);
  }, [showSplash]);

  return (
    <React.StrictMode>
      <ErrorBoundary>
        <BrowserRouter>
          {showSplash && <SplashScreen onDone={() => {
            try { sessionStorage.setItem("plix:splash:seen", "1"); } catch { /* ignore */ }
            setShowSplash(false);
          }} />}
          <App />
        </BrowserRouter>
      </ErrorBoundary>
    </React.StrictMode>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<Root />);

// Lenis + GSAP — init setelah render pertama (HMR aman: cleanup + re-init)
if (import.meta.hot) {
  import.meta.hot.dispose(() => destroyCinema());
}
window.addEventListener("load", initCinema);
if (document.readyState === "complete") initCinema();
