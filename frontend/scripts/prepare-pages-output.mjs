import { cp, mkdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const sourceDir = path.join(projectRoot, ".open-next", "assets");
const outputDir = path.join(projectRoot, ".vercel", "output", "static");

async function assertDirectory(directory, label) {
  const directoryStat = await stat(directory).catch(() => null);

  if (!directoryStat?.isDirectory()) {
    throw new Error(`${label} directory not found: ${directory}`);
  }
}

await assertDirectory(sourceDir, "OpenNext assets");
await rm(outputDir, { force: true, recursive: true });
await mkdir(path.dirname(outputDir), { recursive: true });
await cp(sourceDir, outputDir, { recursive: true });

console.log(
  `Prepared Cloudflare Pages output at ${path.relative(projectRoot, outputDir)}`,
);
