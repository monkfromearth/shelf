import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import type { Data } from "../src/types.ts"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

test("demo dataset satisfies data.json contract and covers all 9 sources", () => {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, "demo/data.json"), "utf8")) as Data
  const texts = JSON.parse(fs.readFileSync(path.join(ROOT, "demo/text.json"), "utf8")) as Record<string, string>
  const arts = JSON.parse(fs.readFileSync(path.join(ROOT, "demo/articles.json"), "utf8")) as Record<string, string>

  assert.ok(data.posts.length >= 20, "demo should have at least 20 items")
  const slugs = new Set(data.taxonomy.map((t) => t.slug))
  const seen = new Set<string>()
  const srcs = new Set<string>()

  for (const p of data.posts) {
    assert.ok(!seen.has(p.id), `duplicate id ${p.id}`)
    seen.add(p.id)
    srcs.add(p.src ?? "x")
    assert.ok(slugs.has(p.cat), `post ${p.id} references unknown topic ${p.cat}`)
    assert.match(p.date, /^(|\d{4}-\d{2}-\d{2})$/, `invalid date on ${p.id}`)
    if (p.more === 1) {
      assert.ok(texts[p.id], `post ${p.id} has more=1 but is missing from demo/text.json`)
    }
    if (p.src === "nl") {
      const nlFile = path.join(ROOT, "demo/media/nl", `${p.id.slice(3).replace(/[^A-Za-z0-9]/g, "")}.txt`)
      assert.ok(fs.existsSync(nlFile), `newsletter ${p.id} missing full text file ${nlFile}`)
      assert.equal(p.gm, undefined, `public demo newsletter ${p.id} must not include a private Gmail thread id`)
    }
  }

  for (const required of ["x", "li", "gh", "cr", "hn", "ig", "yt", "rd", "nl"]) {
    assert.ok(srcs.has(required), `demo dataset missing source ${required}`)
  }
  assert.ok(Object.keys(arts).length >= 3, "demo/articles.json should include sample README/article markdown")
})
