import { defineConfig } from "vite";

declare const process: { env: Record<string, string | undefined> };

const isFirefoxBuild = process.env.BROWSER_TARGET === "firefox";

export default defineConfig({
  define: {
    __DEBUG_TOOLS__: JSON.stringify(process.env.DEBUG_TOOLS === "true")
  },
  build: {
    outDir: isFirefoxBuild ? "dist-firefox" : "dist",
    emptyOutDir: true,
    minify: false,
    sourcemap: true,
    rollupOptions: {
      input: {
        background: "src/background/main.ts",
        content: "src/content/main.ts",
        popup: "src/popup/main.ts"
      },
      output: {
        entryFileNames: "assets/[name].js",
        chunkFileNames: "assets/[name].js",
        assetFileNames: "assets/[name][extname]"
      }
    }
  }
});
