// Build the static GitHub Pages bundle into `dist-pages/`:
//   dist-pages/            Documentation & landing site (from docs-site/)
//   dist-pages/assets/     Screenshots copied from docs/assets/
//   dist-pages/demo/       Live interactive Shelf demo (built from synthetic demo/)
//
// Usage:
//   node scripts/build-pages.mjs
//   SHELF_PAGES_BASE=/shelf/ node scripts/build-pages.mjs

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const PAGES_DIR = path.join(ROOT, "dist-pages")
const DOCS_SITE = path.join(ROOT, "docs-site")
const DOCS_ASSETS = path.join(ROOT, "docs/assets")
const PUBLIC_DIR = path.join(ROOT, "public")
const DIST_DIR = path.join(ROOT, "dist")

const baseRaw = process.env.SHELF_PAGES_BASE ?? "/shelf/"
const base = baseRaw.endsWith("/") ? baseRaw : `${baseRaw}/`
const demoBase = `${base}demo/`

// Ensure synthetic demo data is present in public/ before building the live demo.
execFileSync("node", [path.join(ROOT, "scripts/sync-demo.mjs"), "--force"], { stdio: "inherit" })

// Build the interactive Shelf demo scoped to `<base>demo/`.
execFileSync("npx", ["vite", "build"], {
  cwd: ROOT,
  stdio: "inherit",
  env: { ...process.env, SHELF_BASE_PATH: demoBase },
})

// Assemble dist-pages/
fs.rmSync(PAGES_DIR, { recursive: true, force: true })
fs.mkdirSync(PAGES_DIR, { recursive: true })
fs.cpSync(DOCS_SITE, PAGES_DIR, { recursive: true })
fs.copyFileSync(path.join(PUBLIC_DIR, "favicon.svg"), path.join(PAGES_DIR, "favicon.svg"))
if (fs.existsSync(DOCS_ASSETS)) {
  fs.cpSync(DOCS_ASSETS, path.join(PAGES_DIR, "assets"), { recursive: true })
}
fs.cpSync(DIST_DIR, path.join(PAGES_DIR, "demo"), { recursive: true })
fs.writeFileSync(path.join(PAGES_DIR, ".nojekyll"), "")

console.log(`pages: built documentation + live demo (${demoBase}) into dist-pages/`)
