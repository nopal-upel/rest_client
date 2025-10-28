import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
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
});
