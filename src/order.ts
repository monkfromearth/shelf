// Source list and save order. No browser globals here: tests/search.test.ts imports it in Node.
import type { Post, Src } from "./types.ts"

/** The sources, in the order the page lists them. f is the hash value (X is "x"). */
export const SOURCES = [
  { f: "x", label: "X", site: "X" },
  { f: "li", label: "LinkedIn", site: "LinkedIn" },
  { f: "gh", label: "GitHub", site: "GitHub" },
  { f: "cr", label: "Chrome", site: "Chrome" },
  { f: "hn", label: "Hacker News", site: "HN" },
  { f: "ig", label: "Instagram", site: "Instagram" },
  { f: "yt", label: "YouTube", site: "YouTube" },
  { f: "rd", label: "Reddit", site: "Reddit" },
  { f: "nl", label: "Newsletters", site: "Gmail" },
] as const
export const srcOf = (p: { src?: Src }) => p.src ?? "x"

/**
 * Newest saved first across the sources. data.json lists X (newest saved first), then LinkedIn,
 * then GitHub, then Chrome (each the same). There is no shared save time, so the lists are merged by date (the day a
 * post was written; for a repo, the day it was starred; for a bookmark, the day it was added): each source keeps its own save order, and
 * they interleave by date. Ties take turns across the sources, so one busy source cannot push a
 * whole day of another source off a short shelf.
 */
export function savedOrder(posts: Post[]): Post[] {
  const lists = SOURCES.map((s) => posts.filter((p) => srcOf(p) === s.f)).filter((l) => l.length)
  if (lists.length < 2) return posts
  const at = lists.map(() => 0)
  const out: Post[] = []
  let last = -1
  for (;;) {
    let top = ""
    for (let k = 0; k < lists.length; k++) {
      const p = lists[k][at[k]]
      if (p && (p.date || "") > top) top = p.date || ""
    }
    let best = -1
    for (let i = 1; i <= lists.length; i++) {
      const k = (last + i) % lists.length
      const p = lists[k][at[k]]
      if (p && (p.date || "") === top) { best = k; break }
    }
    if (best < 0) return out
    out.push(lists[best][at[best]++])
    last = best
  }
}
