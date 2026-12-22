// Seed public/ with the synthetic demo dataset on first run so `pnpm dev` and `pnpm build`
// work out of the box without risking anyone committing personal data (public/*.json is gitignored).
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const DEMO = path.join(ROOT, "demo")
const PUBLIC = path.join(ROOT, "public")
const force = process.argv.includes("--force")

fs.mkdirSync(PUBLIC, { recursive: true })
const target = path.join(PUBLIC, "data.json")

if (force || !fs.existsSync(target)) {
  for (const name of ["data.json", "text.json", "articles.json"]) {
    const src = path.join(DEMO, name)
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(PUBLIC, name))
  }
  console.log(
    force
      ? "shelf: reset public/ to the synthetic demo dataset."
      : "shelf: public/data.json not found — seeded public/ with the synthetic demo dataset.",
  )
}
