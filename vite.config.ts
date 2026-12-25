import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    fs: {
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.work/**"],
    },
  },
  build: {
    target: "es2022",
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/three/"))
            return id.endsWith("/three.core.js") ? "three-core" : "three-webgl";
          if (id.includes("/node_modules/@sentry/")) return "sentry";
          if (id.includes("/node_modules/convex/")) return "convex";
        },
      },
    },
  },
});
