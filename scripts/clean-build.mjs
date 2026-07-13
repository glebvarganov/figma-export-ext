import { rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const target = process.argv[2];

if (target !== "chrome" && target !== "firefox") {
  throw new Error('Expected build target argument: "chrome" or "firefox".');
}

const distDir = join(root, target === "firefox" ? "dist-firefox" : "dist");

await rm(join(distDir, "manifest.firefox.json"), { force: true });

console.log(`Cleaned ${target} build output`);
