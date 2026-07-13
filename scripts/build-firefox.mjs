import { copyFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const firefoxDist = join(root, "dist-firefox");

await copyFile(join(root, "public", "manifest.firefox.json"), join(firefoxDist, "manifest.json"));

console.log("Created Firefox build in dist-firefox");
