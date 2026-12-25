import { defineConfig, type Plugin } from "vite";
import { join } from "node:path";
import { writeFile, readFile, stat } from "node:fs/promises";
import { brotliCompressSync, constants } from "node:zlib";
import { finishRelease } from "./hosting/release";
import { sharingTags } from "./hosting/sharing";
import { guideClues } from "./tools/guide-clues";
import react from "@vitejs/plugin-react";

const privateFolders = [
  "**/.convex/**",
  "**/.work/**",
  "**/release/**",
  "**/test-results/**",
  "**/playwright-report/**",
];

function guidedPlay(): Plugin {
  return {
    name: "blackout:practice",
    async config() {
      return { define: { GUIDE_CLUES: JSON.stringify(await guideClues()) } };
    },
    transformIndexHtml(html, { path }) {
      if (path !== "/guide.html") return;
      return html
        .replace("<!-- HEAD -->", '<link rel="icon" href="./mark.svg">')
        .replace(
          "<!-- EXIT -->",
          '<a id="leave" href="./" title="Exit guide" aria-label="Exit guide"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6L18 18M6 18L18 6"/></svg><span>Exit</span></a>',
        );
    },
  };
}

// Static hosting stores the exact uploaded bytes. Produce both representations
// ahead of time. The plain files keep the build portable to any static host.
function releaseFiles(): Plugin {
  let cloudUrl: string | undefined;
  return {
    name: "blackout:release",
    apply: "build",
    configResolved({ env }) {
      cloudUrl = env.VITE_CONVEX_URL;
    },
    async transformIndexHtml(html, context) {
      if (context.path === "/guide.html") return sharingTags(cloudUrl, "guide");
      const clip = context.path === "/echo.html";
      const tags = sharingTags(cloudUrl, clip ? "clip" : "game");
      // Convex can send chunked video responses. Report the real byte counts
      // even when there is no Content-Length, without fetching either movie.
      if (clip) {
        for (const part of ["fault", "answer"]) {
          const { size } = await stat(join("public/film", part + ".mp4"));
          tags.push({
            tag: "meta",
            attrs: {
              name: "blackout-" + part + "-bytes",
              content: String(size),
            },
          });
        }
      }
      if (clip) return tags;
      // Browsers can paint the small launch screen before the game's two
      // stylesheets arrive. The entry point waits for just these links.
      const styles = html.match(/<link rel="stylesheet"[^>]*>/g);
      if (!styles?.length) return tags;
      return {
        html: html
          .replace(/<link rel="stylesheet"[^>]*>/g, "")
          .replace(
            "</body>",
            styles
              .map((link) => link.replace("<link ", "<link data-game-style "))
              .join("\n    ") + "\n  </body>",
          ),
        tags,
      };
    },
    async writeBundle({ dir }, files) {
      if (!dir) return;
      for (const name of Object.keys(files)) {
        if (!/^code\/[^/]+\.(js|css)$/.test(name)) continue;
        const path = join(dir, name);
        const bytes = await readFile(path);
        await writeFile(
          path + ".br",
          brotliCompressSync(bytes, {
            params: { [constants.BROTLI_PARAM_QUALITY]: 9 },
          }),
        );
      }
      await finishRelease(dir);
    },
  };
}
export default defineConfig({
  base: "./",
  plugins: [react(), guidedPlay(), releaseFiles()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    fs: {
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", ...privateFolders],
    },
    watch: { ignored: privateFolders },
  },
  build: {
    target: "es2022",
    license: { fileName: "notices.txt" },
    rollupOptions: {
      input: { index: "index.html", echo: "echo.html", guide: "guide.html" },
      output: {
        entryFileNames: "code/[name]-[hash].js",
        chunkFileNames: "code/[name]-[hash].js",
        assetFileNames: (asset) =>
          asset.names.some((name) => name.endsWith(".css"))
            ? "code/[name]-[hash][extname]"
            : "assets/[name]-[hash][extname]",
        manualChunks(id) {
          // Keep the stable runtime cacheable across changes to the game
          // without deferring any code required by an already-open tab.
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id))
            return "react";
          if (id.includes("/node_modules/three/"))
            return id.endsWith("/three.core.js") ? "three-core" : "three-webgl";
          if (id.includes("/node_modules/@sentry/")) return "sentry";
          if (id.includes("/node_modules/convex/")) return "convex";
        },
      },
    },
  },
});
