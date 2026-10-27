import { cp, mkdir, rm, stat, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const openNextDir = path.join(projectRoot, ".open-next");
const assetsDir = path.join(openNextDir, "assets");
const nextServerDir = path.join(projectRoot, ".next", "server", "app");
const outputDir = path.join(projectRoot, ".vercel", "output", "static");

async function assertDirectory(directory, label) {
  const directoryStat = await stat(directory).catch(() => null);
  if (!directoryStat?.isDirectory()) {
    throw new Error(`${label} directory not found: ${directory}`);
  }
}

await assertDirectory(assetsDir, "OpenNext assets");
await rm(outputDir, { force: true, recursive: true });
await mkdir(outputDir, { recursive: true });

await cp(assetsDir, outputDir, { recursive: true });

const publicDir = path.join(projectRoot, "public");
if (await stat(publicDir).catch(() => null)) {
  await cp(publicDir, outputDir, { recursive: true });
  console.log("Copied public/ directory to output.");
}

async function copyPreRenderedPages(srcDir, destDir) {
  const entries = await readdir(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const relPath = path.relative(nextServerDir, srcPath);
    if (entry.isDirectory()) {
      await copyPreRenderedPages(srcPath, destDir);
    } else if (entry.name.endsWith(".html")) {
      const htmlContent = await readFile(srcPath, "utf-8");
      if (entry.name === "index.html") {
        const outPath = path.join(destDir, relPath);
        await mkdir(path.dirname(outPath), { recursive: true });
        await writeFile(outPath, htmlContent);
      } else {
        const pageName = entry.name.replace(/\.html$/, "");
        const outPath = path.join(destDir, path.dirname(relPath), pageName, "index.html");
        await mkdir(path.dirname(outPath), { recursive: true });
        await writeFile(outPath, htmlContent);
      }
    }
  }
}

if (await stat(nextServerDir).catch(() => null)) {
  await copyPreRenderedPages(nextServerDir, outputDir);
  console.log("Copied pre-rendered HTML pages to output.");
}

// Cloudflare Pages applies rewrites recursively. Rewriting /product/:id to
// /product/index.html would match the same wildcard again, then fall through
// to the root document (the homepage). Keep the route shell outside that
// wildcard so deep links hydrate the ProductDetailPage at the original URL.
const productShell = path.join(outputDir, "product", "index.html");
if (await stat(productShell).catch(() => null)) {
  await cp(productShell, path.join(outputDir, "product-route.html"));
} else {
  throw new Error(`Product route shell was not generated: ${productShell}`);
}

console.log(
  `Prepared Cloudflare Pages output at ${path.relative(projectRoot, outputDir)}`,
);
