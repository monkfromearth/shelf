import type { Post, Src } from "./types"
import { SOURCES, srcOf } from "./order.ts"
export { SOURCES, savedOrder, srcOf } from "./order.ts"
export { escapeRe, haystack, terms } from "./search.ts"

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** "2026-12-12" -> "12 Dec 2026" */
export function fmtDate(d: string) {
  if (!d) return ""
  const [y, m, day] = d.split("-")
  return `${Number(day)} ${MONTHS[Number(m) - 1]} ${y}`
}

/** "2026-12" -> "Dec 2026"; "earlier" -> "Before May 2025" (first chart month passed in) */
export function fmtMonth(m: string, first?: string): string {
  if (m === "earlier") return first ? `Before ${fmtMonth(first)}` : "Earlier"
  const [y, mo] = m.split("-")
  return `${MONTHS[Number(mo) - 1]} ${y}`
}

export const nf = new Intl.NumberFormat("en-US")

/** Where a post lives. X builds it from the handle; a Chrome bookmark without one (a data: link) has none. */
export const postUrl = (p: Post) => p.url ?? (p.src === "nl" ? gmailUrl(p) : p.src ? "" : `https://x.com/${p.handle}/status/${p.id}`)
/** Optional Gmail thread link when a newsletter carries a `gm` thread id. */
export const gmailUrl = (p: Post) => (p.gm ? `https://mail.google.com/mail/u/0/#all/${p.gm}` : "")
export const isLi = (p: Post) => p.src === "li"
export const isGh = (p: Post) => p.src === "gh"
export const isCr = (p: Post) => p.src === "cr"
export const isHn = (p: Post) => p.src === "hn"
export const isIg = (p: Post) => p.src === "ig"
export const isNl = (p: Post) => p.src === "nl"
export const isYt = (p: Post) => p.src === "yt"
export const isRd = (p: Post) => p.src === "rd"
/** Shown as a page card (title, source line, preview): Chrome, HN, Instagram, YouTube, Reddit, and newsletters. */
export const isLink = (p: Post) => p.src === "cr" || p.src === "hn" || p.src === "ig" || p.src === "nl" || p.src === "yt" || p.src === "rd"
/** Who a post is from, as the page says it: "@handle" on X/Instagram, the name on LinkedIn/YouTube/newsletters, owner/repo on GitHub, the domain/subreddit for a page. */
export const byLine = (p: { src?: Src; author: string; handle: string; title?: string }) =>
  p.src === "li" || p.src === "nl" || p.src === "yt" ? p.author : p.src === "gh" ? `${p.handle}/${p.title ?? ""}` : p.src === "cr" || p.src === "hn" || p.src === "rd" ? p.handle : `@${p.handle}`

/** A source the data holds, with its count, as the sidebar, Filters and the command menu list it. */
export type SourceRow = { f: string; label: string; n: number }
export const siteName = (p: { src?: Src }) => SOURCES.find((s) => s.f === srcOf(p))!.site

/** 12345 -> "12.3k stars", 1 -> "1 star", 2400000 -> "2.4M stars". */
export function fmtStars(n: number) {
  const s = n >= 1e6 ? `${trim1(n / 1e6)}M` : n >= 1e3 ? `${trim1(n / 1e3)}k` : String(n)
  return `${s} ${n === 1 ? "star" : "stars"}`
}
const trim1 = (x: number) => (x >= 100 ? Math.round(x).toString() : x.toFixed(1).replace(/\.0$/, ""))

/**
 * Hash state: a=1 all posts (no filter), f source (x, li, gh or cr), t topic, s subtopic, k kind, m month,
 * q search, o sort ("" newest saved, or best match while searching; "new" newest saved, "old" oldest
 * saved, "posted" newest posted; "1" is the old spelling of "old"), v view (list or grid), p the post
 * open in the side panel, u an author ("x:handle", "li:key", "gh:owner", "cr:domain"), g a tag,
 * w=people the People page.
 * No a, f, t, s, k, m, q, u, g or w: the Browse home.
 */
export type View = { a: string; f: string; t: string; s: string; k: string; m: string; q: string; o: string; v: string; p: string; u: string; g: string; w: string }
const KEYS: (keyof View)[] = ["a", "f", "t", "s", "k", "m", "q", "o", "v", "p", "u", "g", "w"]

export function readView(): View {
  const p = new URLSearchParams(location.hash.slice(1))
  const v = {} as View
  for (const k of KEYS) v[k] = p.get(k) ?? ""
  if (v.o === "1") v.o = "old"
  return v
}

export function viewHash(v: View) {
  const p = new URLSearchParams()
  for (const k of KEYS) if (v[k]) p.set(k, v[k])
  const s = p.toString()
  return s ? `#${s}` : location.pathname
}

export const isBrowse = (v: View) => !(v.a || v.f || v.t || v.s || v.k || v.m || v.q || v.u || v.g || v.w)

/** Who an item is from, as a filter key: "x:handle", "li:profile key", "gh:owner", "cr:domain". */
export const authorKey = (p: { src?: Src; handle: string; author: string }) => `${srcOf(p)}:${(p.handle || p.author).toLowerCase()}`

const BASE = import.meta.env.BASE_URL
export const thumbUrl = (name: string) => `${BASE}media/t/${name.replace(/\.\w+$/, "")}.webp`
export const fullUrl = (name: string) => `${BASE}media/f/${name}`
export const avatarUrl = (handle: string, src?: Src) =>
  src === "li"
    ? `${BASE}media/la/${encodeURIComponent(handle)}.webp`
    : src === "gh"
      ? `${BASE}media/ga/${encodeURIComponent(handle.toLowerCase())}.webp`
      : `${BASE}media/a/${handle.toLowerCase()}.webp`

/** "Rick Manelius" -> "RM"; falls back to the handle's first letter. */
export function initials(name: string, handle: string) {
  const w = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean)
  const s = (w.length > 1 ? w[0][0] + w[w.length - 1][0] : w[0]?.slice(0, 1) || handle.slice(0, 1) || "?").toUpperCase()
  return s
}

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches
