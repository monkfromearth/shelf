// Seed public/ with the public demo dataset on first run so `pnpm dev` and `pnpm build`
// work out of the box without risking anyone committing personal data (public/*.json and
// public/media/ are gitignored).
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
  const demoMedia = path.join(DEMO, "media")
  const pubMedia = path.join(PUBLIC, "media")
  if (fs.existsSync(demoMedia)) {
    fs.mkdirSync(pubMedia, { recursive: true })
    for (const sub of ["t", "a", "la", "ga", "nl", "vec"]) {
      const s = path.join(demoMedia, sub)
      if (fs.existsSync(s)) fs.cpSync(s, path.join(pubMedia, sub), { recursive: true })
    }
    // Reuse 480px WebP thumbnails as lightbox full-size targets for the demo so git stores one copy.
    const thumbs = path.join(demoMedia, "t")
    if (fs.existsSync(thumbs)) fs.cpSync(thumbs, path.join(pubMedia, "f"), { recursive: true })
  }
  console.log(
    force
      ? "shelf: reset public/ to the curated public demo dataset."
      : "shelf: public/data.json not found — seeded public/ with the curated public demo dataset.",
  )
}
