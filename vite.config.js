import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

export default defineConfig(({ mode }) => {
  // Resolve .env relative to this config file, not process.cwd()
  // (cwd can differ when vite is invoked from another directory).
  const root = fileURLToPath(new URL(".", import.meta.url));
  const env = loadEnv(mode, root, "");
  const TMDB_KEY = env.TMDB_API_KEY || env.VITE_TMDB_API_KEY || "";
  return {
    server: {
      proxy: {
        // TMDB — key appended server-side (same as server.js). Dev-only; prod uses server.js.
        "/api/tm": {
          target: "https://api.themoviedb.org/3",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/tm/, ""),
        configure: (proxy) => {
          proxy.on("proxyReq", (proxyReq) => {
            proxyReq.path += (proxyReq.path.includes("?") ? "&" : "?") + `api_key=${TMDB_KEY}`;
          });
        },
      },
      "/api/torrent": {
        target: "https://apibay.org",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/torrent/, ""),
      },
      // CDN video segments: strips Origin header (CDN 403s when Origin != its
      // own site). Token stays in query string.
      "/api/cdn": {
        target: "https://opalescentoblivion.space",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/cdn/, ""),
        configure: (proxy) => {
          proxy.on("proxyReq", (proxyReq) => {
            proxyReq.removeHeader("origin");
            proxyReq.removeHeader("referer");
          });
        },
      },
      // yify subtitles (CORS-open, but proxied for origin-header safety)
      "/api/sub": {
        target: "https://yifysubtitles.ch",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/sub/, ""),
        configure: (proxy) => {
          proxy.on("proxyReq", (proxyReq) => {
            // yify blocks direct zip downloads without its own Referer
            proxyReq.setHeader("Referer", "https://yifysubtitles.ch/");
          });
        },
      },
      // subtitlecat.com — covers NEW films yify hasn't indexed yet
      // (yify 404s on recent releases). Needs desktop UA to serve pages.
      "/api/sc": {
        target: "https://www.subtitlecat.com",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/sc/, ""),
        configure: (proxy) => {
          proxy.on("proxyReq", (proxyReq) => {
            proxyReq.setHeader(
              "User-Agent",
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
            );
          });
        },
      },
      // ── BFF (Task 2) — dev proxies biar localhost:5173 juga jalan ──
      // stream-source + translate butuh logika server (UA, cache, hash) →
      // arahkan langsung ke server.js di port 3000, bukan upstream.
      "/api/stream-source": {
        target: "http://127.0.0.1:3000",
        changeOrigin: true,
      },
      "/api/wasm": {
        target: "http://127.0.0.1:3000",
        changeOrigin: true,
      },
      "/api/translate": {
        target: "http://127.0.0.1:3000",
        changeOrigin: true,
      },
      // Aggregator (Task 2) — Redis L2 → Mongo L1 → TMDB live, di server.js:3000
      "/api/media": {
        target: "http://127.0.0.1:3000",
        changeOrigin: true,
      },
    },
  },
  plugins: [
    react(),
    tailwindcss({
      config: {
        safelist: [
          "bg-black/50",
          "bg-black/30",
          "backdrop-blur-[2px]",
          "backdrop-blur-[6px]",
          "transition-all",
          "duration-500",
          "ease-in-out",
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-motion': ['framer-motion'],
          'vendor-stream': ['hls.js'],
        }
      }
    }
  },
  };
});
