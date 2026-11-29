import { defineConfig } from "vite";

// Builds the whole site into one HTML file, dist-preview/preview.html. CI uploads it so that a
// pull request can be opened in the browser with one click. Run with `npm run build:preview`.
// The real site is built with ../vite.config.ts and stays split into lazily loaded files.
export default defineConfig({
  base: "./",
  build: {
    outDir: "dist-preview",
    assetsInlineLimit: Number.MAX_SAFE_INTEGER, // images and fonts become data: URLs
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 10_000,
    rolldownOptions: { output: { codeSplitting: false } },
  },
  plugins: [
    {
      name: "single-file",
      enforce: "post",
      generateBundle(_options, bundle) {
        let html = "";
        let js = "";
        let css = "";
        for (const [name, file] of Object.entries(bundle)) {
          if (file.type === "chunk") js += file.code;
          else if (name.endsWith(".css")) css += file.source;
          else if (name.endsWith(".html")) html = String(file.source);
          else this.error(`${name} was not inlined`);
          delete bundle[name];
        }
        // Vite leaves this placeholder (files to preload) behind when everything is one chunk.
        js = js.replaceAll("__VITE_PRELOAD__", "void 0");
        // Only "</script" / "</style" could end the inline block early.
        js = js.replace(/<\/script/gi, "<\\/script");
        css = css.replace(/<\/style/gi, "<\\/style");
        html = html
          .replace(/<script[^>]*src=[^>]*><\/script>/g, "")
          .replace(/<link[^>]*rel="stylesheet"[^>]*>/g, "")
          // A function, because "$&" etc. in the code must not be expanded.
          .replace("</head>", () => `<style>${css}</style>\n<script type="module">${js}</script>\n</head>`);
        this.emitFile({ type: "asset", fileName: "preview.html", source: html });
      },
    },
  ],
});
