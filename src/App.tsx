import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Menu, PanelLeftClose, PanelLeftOpen, Search, SlidersHorizontal, X } from "lucide-react"
import { useSiteData } from "@/hooks/use-site-data"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { SOURCES, authorKey, escapeRe, fmtDate, fmtMonth, haystack, isBrowse, nf, readView, reducedMotion, savedOrder, srcOf, terms, viewHash, type SourceRow, type View } from "./lib"
import { fuse, keyTerms, wordRank, wordResults } from "./search"
import { useMeaning, useRelated } from "./semantic"
import { PeopleHead, PersonHead, PeoplePage, personSub, usePeople, useTags } from "./people"
import { ActiveChips, FiltersBody, SortMenu, SourceStrip, SubtopicStrip, ViewSwitch, type Chip, type FilterProps, type LayoutMode } from "./filters"
import { BrowseHome } from "./browse"
import { CommandMenu } from "./command"
import { PostPane, PostSheet, type ReaderProps } from "./detail"
import { ShelfMark, SourceIcon } from "./icons"
import { KeysDialog, MOD } from "./keys"
import { Lightbox } from "./lightbox"
import { Nav, type Place } from "./nav"
import { CompactCard, CompactRow, ListCard, coverOf, type Box } from "./post"
import { postUrl } from "./lib"
import type { Data, Post } from "./types"

const PAGE = 24 // cards per step of the endless scroll (small first step keeps a search under 60 ms)

export function App() {
  const { data, error } = useSiteData<Data>()
  const [texts, setTexts] = useState<Record<string, string>>({})
  const [arts, setArts] = useState<Record<string, string>>({})

  // Whole texts of long posts, then X Article bodies, come after the first screen.
  useEffect(() => {
    if (!data) return
    const get = (f: string) => fetch(`${import.meta.env.BASE_URL}${f}`, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : {}))
    get("text.json")
      .then(setTexts)
      .catch(() => {})
      .then(() => get("articles.json"))
      .then(setArts)
      .catch(() => {})
  }, [data])

  return (
    <TooltipProvider delayDuration={350}>
      {error ? (
        <Message>Could not load Shelf ({error}). Run pipeline/export.py, then reload.</Message>
      ) : !data ? (
        <Message>Loading Shelf</Message>
      ) : (
        <Reader data={data} texts={texts} arts={arts} />
      )}
      {data && <NewSaves />}
    </TooltipProvider>
  )
}

/**
 * The page loads data.json once, but the Chrome sync (and X/LinkedIn/GitHub updates) rewrite it
 * while a tab stays open. When the tab comes back into view, and every 10 minutes while it is in
 * view, a HEAD request (no body) compares data.json's Last-Modified with the one this tab loaded;
 * if it changed, a quiet "New saves" button reloads (filters and search live in the URL hash).
 */
function NewSaves() {
  const [stale, setStale] = useState(false)
  useEffect(() => {
    const url = `${import.meta.env.BASE_URL}data.json`
    const stamp = () =>
      fetch(url, { method: "HEAD", cache: "no-store" })
        .then((r) => (r.ok ? r.headers.get("last-modified") || r.headers.get("etag") : null))
        .catch(() => null)
    let first: string | null = null
    let alive = true
    stamp().then((v) => (first = v))
    const check = () => {
      if (document.visibilityState !== "visible" || !first) return
      stamp().then((v) => alive && v && v !== first && setStale(true))
    }
    const timer = setInterval(check, 10 * 60 * 1000)
    document.addEventListener("visibilitychange", check)
    addEventListener("focus", check)
    return () => {
      alive = false
      clearInterval(timer)
      document.removeEventListener("visibilitychange", check)
      removeEventListener("focus", check)
    }
  }, [])
  if (!stale) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4" role="status">
      <Button className="pointer-events-auto rounded-full px-5 shadow-lg" onClick={() => location.reload()}>
        New saves arrived. Reload
      </Button>
    </div>
  )
}

function Message({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-[var(--page)] px-6 py-16 text-foreground">
      <div className="flex items-center gap-2.5">
        <ShelfMark className="size-7 rounded-lg" />
        <h1 className="text-[16px] font-semibold tracking-[-0.02em]">Shelf</h1>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">{children}</p>
    </div>
  )
}

/** The hash is the state: Back and Forward move through it. go() pushes (or replaces) a change. */
function useView() {
  const [view, setView] = useState<View>(readView)
  const fromApp = useRef(false)
  useEffect(() => {
    const on = () => {
      fromApp.current = false
      setView(readView())
    }
    addEventListener("popstate", on)
    addEventListener("hashchange", on)
    return () => {
      removeEventListener("popstate", on)
      removeEventListener("hashchange", on)
    }
  }, [])
  const cur = useRef(view)
  cur.current = view
  const go = useCallback((patch: Partial<View>, replace = false) => {
    const next = { ...cur.current, ...patch }
    const h = viewHash(next)
    if (h !== (location.hash || location.pathname)) history[replace ? "replaceState" : "pushState"](null, "", h)
    cur.current = next
    fromApp.current = true
    setView(next)
  }, [])
  return [view, go, fromApp] as const
}

function useMedia(q: string) {
  const [m, setM] = useState(() => matchMedia(q).matches)
  useEffect(() => {
    const mq = matchMedia(q)
    const on = () => setM(mq.matches)
    mq.addEventListener("change", on)
    on()
    return () => mq.removeEventListener("change", on)
  }, [q])
  return m
}

/** A setting kept in this browser (private mode: it still works for this visit). */
function useStored<T extends string>(key: string, fallback: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    try {
      return (localStorage.getItem(key) as T) || fallback
    } catch {
      return fallback
    }
  })
  const set = useCallback(
    (x: T) => {
      setV(x)
      try {
        localStorage.setItem(key, x)
      } catch {
        /* private mode */
      }
    },
    [key],
  )
  return [v, set]
}

/** The post card that holds focus, else null. */
const focusedPost = () => (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("article[data-post]") ?? null
/** Something modal is open (a sheet, the lightbox, a menu or a list). */
const overlayOpen = () => !!document.querySelector('[role="dialog"], [role="listbox"], [role="menu"]')
const plural = (k: number) => `${nf.format(k)} ${k === 1 ? "post" : "posts"}`

function Reader({ data, texts, arts }: { data: Data; texts: Record<string, string>; arts: Record<string, string> }) {
  const [view, go, fromApp] = useView()
  const [input, setInput] = useState(view.q)
  const q = useDeferredValue(input)
  const [box, setBox] = useState<Box | null>(null)
  const [navSheet, setNavSheet] = useState(false)
  const [filters, setFilters] = useState(false)
  const [cmd, setCmd] = useState(false)
  const [keys, setKeys] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const mainRef = useRef<HTMLElement>(null)
  const xl = useMedia("(min-width: 1280px)")
  const wide = useMedia("(min-width: 1024px)")
  const md = useMedia("(min-width: 768px)")
  const [summaries, setSummaries] = useStored<"1" | "0">("shelf-summaries", "0")
  const [storedLayout, setStoredLayout] = useStored<LayoutMode>("shelf-view", "list")
  const [side, setSide] = useStored<"open" | "closed">("shelf-sidebar", "open")
  const layout: LayoutMode = view.v === "grid" || view.v === "list" || view.v === "compact" ? view.v : storedLayout
  const browse = isBrowse(view)
  const sidebar = wide && side === "open"

  // Back/Forward can change the query in the hash; mirror it into the box.
  useEffect(() => {
    const on = () => setInput(readView().q)
    addEventListener("popstate", on)
    addEventListener("hashchange", on)
    return () => {
      removeEventListener("popstate", on)
      removeEventListener("hashchange", on)
    }
  }, [])
  // The first letter typed pushes a new history entry (Back returns to where you were); the rest replace it.
  useEffect(() => {
    if (q !== view.q) go({ q }, !!view.q)
  }, [q]) // eslint-disable-line react-hooks/exhaustive-deps

  const topics = data.taxonomy
  const byId = useMemo(() => new Map(data.posts.map((p) => [p.id, p])), [data.posts])
  const { all: authors, people } = usePeople(data.posts)
  // Newsletters arrive automatically and can outnumber deliberate saves, so All, topics, tags,
  // recent, a year ago, and shuffle leave them out. Their own shelf, source tab, sender page,
  // and search show them.
  const savedOnly = useMemo(() => data.posts.filter((p) => p.src !== "nl"), [data.posts])
  const tags = useTags(savedOnly)
  const author = view.u ? authors.get(view.u) : undefined
  const peoplePage = view.w === "people"
  const topicOf = useMemo(() => new Map(topics.map((t) => [t.slug, t])), [topics])
  const topic = topicOf.get(view.t)
  const firstMonth = data.months[0]?.m ?? ""
  // The sources the data holds (X, LinkedIn, GitHub, Chrome) with their counts; null when there is only one.
  const sources = useMemo<SourceRow[] | null>(() => {
    const c = new Map<string, number>()
    for (const p of data.posts) c.set(srcOf(p), (c.get(srcOf(p)) ?? 0) + 1)
    const rows = SOURCES.filter((s) => c.get(s.f)).map((s) => ({ f: s.f, label: s.label, n: c.get(s.f) ?? 0 }))
    return rows.length > 1 ? rows : null
  }, [data.posts])
  const src = SOURCES.some((s) => s.f === view.f) ? view.f : ""
  const nGh = sources?.find((s) => s.f === "gh")?.n ?? 0
  const nCr = sources?.find((s) => s.f === "cr")?.n ?? 0
  const nHn = sources?.find((s) => s.f === "hn")?.n ?? 0
  const nIg = sources?.find((s) => s.f === "ig")?.n ?? 0
  const nYt = sources?.find((s) => s.f === "yt")?.n ?? 0
  const nRd = sources?.find((s) => s.f === "rd")?.n ?? 0
  const nNl = sources?.find((s) => s.f === "nl")?.n ?? 0

  // Orders: newest saved (the sources merged by date, each keeping its own save order),
  // oldest saved (the same, reversed), newest posted (by the date each post was written).
  const saved = useMemo(() => savedOrder(data.posts), [data.posts])
  const own = useMemo(() => saved.filter((p) => p.src !== "nl"), [saved])
  const ordered = useMemo(() => {
    if (view.o === "old") return [...saved].reverse()
    if (view.o === "posted") return [...saved].sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    return saved
  }, [saved, view.o])
  const shelves = useMemo(() => {
    const m = new Map<string, Post[]>()
    for (const p of own) {
      const l = m.get(p.cat)
      if (l) l.push(p)
      else m.set(p.cat, [p])
    }
    return m
  }, [own])
  const repos = useMemo(() => saved.filter((p) => p.src === "gh"), [saved])
  const links = useMemo(() => saved.filter((p) => p.src === "cr"), [saved])
  const hnItems = useMemo(() => saved.filter((p) => p.src === "hn"), [saved])
  const igItems = useMemo(() => saved.filter((p) => p.src === "ig"), [saved])
  const ytItems = useMemo(() => saved.filter((p) => p.src === "yt"), [saved])
  const rdItems = useMemo(() => saved.filter((p) => p.src === "rd"), [saved])
  const nlItems = useMemo(() => saved.filter((p) => p.src === "nl"), [saved])

  // For a GitHub repo, arts[id] is its README excerpt, so search covers it once articles.json is in.
  const hay = useMemo(() => new Map(data.posts.map((p) => [p, haystack(p, texts[p.id], arts[p.id], arts[`${p.id}:q`])])), [data.posts, texts, arts])
  const artsLoaded = useMemo(() => Object.keys(arts).length > 0, [arts])
  const words = useMemo(() => terms(q), [q])
  // Highlight the words that carry the query (not "a", "to", "how"), at the start of a word.
  const re = useMemo(() => {
    const k = words.length ? keyTerms(q) : []
    return k.length ? new RegExp(`(?<![\\p{L}\\p{N}])((?:${k.map(escapeRe).join("|")})[\\p{L}\\p{N}]*)`, "giu") : null
  }, [words, q])

  // Search = words + meaning (see search.ts). The word half is ready at once; the meaning half
  // comes from a Web Worker (loaded on the first search) and re-ranks the list when it arrives.
  // "Best match" (o empty) keeps that order; another sort orders the same results its own way.
  const meaning = useMeaning(byId)
  const hayOf = useCallback((p: Post) => hay.get(p) ?? "", [hay])
  const qt = q.trim()
  const wr = useMemo(() => (words.length ? wordRank(saved, hayOf, q) : null), [saved, hayOf, q, words.length])
  const ask = meaning.ask
  useEffect(() => {
    if (qt.length >= 3) ask(qt)
  }, [qt, ask])
  const meant = meaning.result && meaning.result.q === qt ? meaning.result.posts : null
  const ranked = useMemo(() => (wr ? (meant ? fuse(wr, meant) : wordResults(wr)) : null), [wr, meant])
  // Highlights only on items that hold the words; a match by meaning alone shows none.
  const reOf = useCallback((p: Post) => (wr && !wr.strict.has(p) && !wr.share.has(p) ? null : re), [wr, re])

  // Filters stack: search -> source -> author -> tag -> topic -> subtopic -> kind -> month. Each control counts the
  // posts left by the filters before it, so its numbers match what a tap would show.
  const byQuery = useMemo(() => {
    if (!ranked) return ordered
    if (!view.o) return ranked
    const keep = new Set(ranked)
    return ordered.filter((p) => keep.has(p))
  }, [ordered, ranked, view.o])
  // All (no source picked) leaves newsletters out unless there is a search or a sender is picked.
  const nlInAll = !!ranked || !!view.u
  const bySource = useMemo(
    () => (src ? byQuery.filter((p) => srcOf(p) === src) : nlInAll ? byQuery : byQuery.filter((p) => p.src !== "nl")),
    [byQuery, src, nlInAll],
  )
  const sourceCounts = useMemo(() => {
    const c = new Map<string, number>()
    for (const p of byQuery) c.set(srcOf(p), (c.get(srcOf(p)) ?? 0) + 1)
    return c
  }, [byQuery])
  // Source counts within the current topic/tag/author (ignoring src), for the inline source switcher.
  const contextNoSrc = useMemo(() => {
    let l = byQuery
    if (view.u) l = l.filter((p) => authorKey(p) === view.u)
    if (view.g) l = l.filter((p) => p.tags?.includes(view.g))
    if (topic) l = l.filter((p) => p.cat === topic.slug)
    return l
  }, [byQuery, view.u, view.g, topic])
  const stripSourceCounts = useMemo(() => {
    const c = new Map<string, number>()
    for (const p of contextNoSrc) c.set(srcOf(p), (c.get(srcOf(p)) ?? 0) + 1)
    return c
  }, [contextNoSrc])
  // The "All" count in the source switcher: what All shows, without newsletters unless they are included.
  const stripAll = contextNoSrc.length - (nlInAll ? 0 : (stripSourceCounts.get("nl") ?? 0))
  const byWho = useMemo(() => {
    let l = view.u ? bySource.filter((p) => authorKey(p) === view.u) : bySource
    if (view.g) l = l.filter((p) => p.tags?.includes(view.g))
    return l
  }, [bySource, view.u, view.g])
  const byTopic = useMemo(() => (topic ? byWho.filter((p) => p.cat === topic.slug) : byWho), [byWho, topic])
  const bySub = useMemo(() => (topic && view.s ? byTopic.filter((p) => p.sub === view.s) : byTopic), [byTopic, topic, view.s])
  const byKind = useMemo(() => (view.k ? bySub.filter((p) => p.kind === view.k) : bySub), [bySub, view.k])
  const shown = useMemo(() => {
    const m = view.m
    return !m ? byKind : m === "earlier" ? byKind.filter((p) => !p.date || p.date.slice(0, 7) < firstMonth) : byKind.filter((p) => p.date.startsWith(m))
  }, [byKind, view.m, firstMonth])

  const topicCounts = useMemo(() => {
    const c = new Map<string, number>()
    for (const p of byWho) c.set(p.cat, (c.get(p.cat) ?? 0) + 1)
    return c
  }, [byWho])
  const subCounts = useMemo(() => {
    const c = new Map<string, number>()
    for (const p of byTopic) if (p.sub) c.set(p.sub, (c.get(p.sub) ?? 0) + 1)
    return c
  }, [byTopic])
  const kindCounts = useMemo(() => {
    const c = new Map<string, number>()
    for (const p of bySub) if (p.kind) c.set(p.kind, (c.get(p.kind) ?? 0) + 1)
    return c
  }, [bySub])
  const monthCounts = useMemo(() => {
    const c = new Map<string, number>()
    for (const p of byKind) {
      const m = !p.date || p.date.slice(0, 7) < firstMonth ? "earlier" : p.date.slice(0, 7)
      c.set(m, (c.get(m) ?? 0) + 1)
    }
    return c
  }, [byKind, firstMonth])

  // Load more on scroll.
  const [limit, setLimit] = useState(PAGE)
  const routeKey = `${browse}|${src}|${view.t}|${view.s}|${view.k}|${view.m}|${view.o}|${view.u}|${view.g}|${view.w}|${q}|${layout}`
  useLayoutEffect(() => {
    setLimit(PAGE)
    // A new place starts at the top; Back and Forward leave the scroll to the browser.
    if (fromApp.current) window.scrollTo({ top: 0 })
  }, [routeKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const sentinel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver((es) => es[0].isIntersecting && setLimit((n) => n + PAGE), { rootMargin: "1400px 0px" })
    io.observe(el)
    return () => io.disconnect()
  }, [limit, shown.length, browse, layout])

  // Navigation. A sidebar pick keeps the search and the source; a topic clears the narrower filters.
  const clearAll = () => {
    setInput("")
    go({ a: "1", f: "", s: "", k: "", m: "", q: "", u: "", g: "", w: "" })
  }
  const onBrowse = useCallback(() => {
    setInput("")
    go({ a: "", f: "", t: "", s: "", k: "", m: "", q: "", p: "", u: "", g: "", w: "" })
    setNavSheet(false)
  }, [go])
  const onAll = useCallback(() => {
    go({ a: "1", f: "", t: "", s: "", k: "", m: "", p: "", u: "", g: "", w: "" })
    setNavSheet(false)
  }, [go])
  const onSource = useCallback(
    (f: string) => {
      go({ a: "1", f, t: "", s: "", k: "", m: "", p: "", u: "", g: "", w: "" })
      setNavSheet(false)
    },
    [go],
  )
  const onTopic = useCallback(
    (t: string, s = "") => {
      go({ a: "", t, s, k: "", m: "", p: "", w: "" })
      setNavSheet(false)
    },
    [go],
  )
  const onSub = (s: string) => onTopic(view.t, view.s === s ? "" : s)
  // A person or a tag: everything from them (or with it), across topics. The search is cleared, so
  // the count is theirs and the chip under the title takes them away again.
  const onPerson = useCallback(
    (u: string) => {
      setInput("")
      go({ a: "1", u, f: "", t: "", s: "", k: "", m: "", q: "", g: "", w: "", p: "" })
      setNavSheet(false)
    },
    [go],
  )
  const onTag = useCallback(
    (g: string) => {
      setInput("")
      go({ a: "1", g, f: "", t: "", s: "", k: "", m: "", q: "", u: "", w: "", p: "" })
      setNavSheet(false)
    },
    [go],
  )
  const onPeople = useCallback(() => {
    setInput("")
    go({ a: "", w: "people", f: "", t: "", s: "", k: "", m: "", q: "", u: "", g: "", p: "" })
    setNavSheet(false)
  }, [go])
  // Rediscover: what was saved a year ago this week (dates within 3 days, else 7), and a shuffle.
  const yearAgo = useMemo(() => {
    const d = new Date()
    d.setFullYear(d.getFullYear() - 1)
    const at = (k: number) => {
      const x = new Date(d)
      x.setDate(x.getDate() + k)
      return x.toISOString().slice(0, 10)
    }
    let posts: Post[] = []
    for (const w of [3, 7]) {
      posts = own.filter((p) => p.date >= at(-w) && p.date <= at(w))
      if (posts.length >= 4) break
    }
    const month = d.toISOString().slice(0, 7)
    return { posts, month, label: fmtMonth(month) }
  }, [own])
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9))
  const shuffled = useMemo(() => {
    // A small seeded pick (mulberry32), so a reshuffle is one state change.
    let a = seed
    const rnd = () => {
      a = (a + 0x6d2b79f5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const pool = savedOnly.filter((p) => p.gist)
    const out = new Set<Post>()
    while (out.size < Math.min(8, pool.length)) out.add(pool[Math.floor(rnd() * pool.length)])
    return [...out]
  }, [seed, savedOnly])
  const onSearch = useCallback(
    (s: string) => {
      setInput(s)
      go({ q: s, p: "" })
    },
    [go],
  )
  const href = useCallback((patch: Record<string, string>) => {
    const h = viewHash({ a: "", f: "", t: "", s: "", k: "", m: "", q: "", o: "", v: "", p: "", u: "", g: "", w: "", ...patch })
    return h.startsWith("#") ? h : `${import.meta.env.BASE_URL}`
  }, [])
  const setLayout = (v: LayoutMode) => {
    setStoredLayout(v)
    go({ v }, true)
  }

  // The open post: docked right-hand reading pane on xl desktop list/compact/grid views,
  // or a slide-over Sheet on mobile, tablet, and Browse home.
  const open = view.p ? (byId.get(view.p) ?? null) : null
  const docked = xl && !browse && !peoplePage && !!open
  const [from, setFrom] = useState<string | null>(null) // browse shelf: "" recent, else a topic slug
  const pushedPost = useRef(false)
  const ctx = useMemo(() => {
    if (!open) return [] as Post[]
    if (browse) {
      const shelf = from ?? open.cat
      return shelf === "gh"
        ? repos
        : shelf === "cr"
          ? links
          : shelf === "hn"
            ? hnItems
            : shelf === "ig"
              ? igItems
              : shelf === "yt"
                ? ytItems
                : shelf === "rd"
                  ? rdItems
                  : shelf === "nl"
                    ? nlItems
                    : shelf === "year"
                      ? yearAgo.posts
                      : shelf === "shuffle"
                        ? shuffled
                        : shelf
                          ? (shelves.get(shelf) ?? [])
                          : own
    }
    return shown
  }, [open, browse, from, shelves, own, shown, repos, links, hnItems, igItems, ytItems, rdItems, nlItems, yearAgo, shuffled])
  const pos = open ? ctx.indexOf(open) : -1
  const related = useRelated(byId, !!open)
  const openPost = useCallback(
    (p: Post, shelf?: string) => {
      setFrom(shelf ?? null)
      if (docked) {
        go({ p: p.id }, true)
      } else {
        pushedPost.current = true
        go({ p: p.id })
      }
    },
    [go, docked],
  )
  const closePost = useCallback(() => {
    if (pushedPost.current) {
      pushedPost.current = false
      history.back()
    } else go({ p: "" }, true)
  }, [go])
  const move = useCallback(
    (d: number) => {
      if (pos < 0) return
      const next = ctx[pos + d]
      if (!next) return
      go({ p: next.id }, true)
      if (!browse) {
        // Keep the list behind/beside the reader in step, so closing lands on the post you were reading.
        const i = pos + d
        if (i >= limit - 4) setLimit(i + PAGE)
        requestAnimationFrame(() => document.getElementById(`p${next.id}`)?.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" }))
      }
    },
    [pos, ctx, go, browse, limit],
  )

  // Keys: Cmd/Ctrl+K or "/" command menu, j/k next and previous post (or move docked reader),
  // o open on site, ? shortcuts, Esc clears the search box or closes the docked reading pane.
  useEffect(() => {
    const stepFocus = (d: number) => {
      const list = [...document.querySelectorAll<HTMLElement>("article[data-post]")].sort((a, b) => Number(a.dataset.i) - Number(b.dataset.i))
      if (!list.length) return
      const cur = focusedPost()
      let i: number
      if (cur) i = list.indexOf(cur) + d
      else {
        const first = list.findIndex((el) => el.getBoundingClientRect().bottom > 120)
        i = first < 0 ? 0 : d > 0 ? first : Math.max(0, first - 1)
      }
      const el = list[Math.max(0, Math.min(list.length - 1, i))]
      el.focus({ preventScroll: true })
      el.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" })
    }
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setCmd((c) => !c)
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      const t = e.target as HTMLElement
      if (e.key === "Escape" && t === searchRef.current) {
        if (searchRef.current.value) setInput("")
        else searchRef.current.blur()
        e.preventDefault()
        return
      }
      if (overlayOpen() || t.closest("input, textarea, select, [contenteditable='true']")) return
      if (e.key === "Escape" && docked) {
        e.preventDefault()
        closePost()
      } else if (e.key === "?") {
        e.preventDefault()
        setKeys(true)
      } else if (e.key === "/") {
        e.preventDefault()
        setCmd(true)
      } else if (e.key === "j" || e.key === "k") {
        e.preventDefault()
        if (docked) move(e.key === "j" ? 1 : -1)
        else stepFocus(e.key === "j" ? 1 : -1)
      } else if (e.key === "o") {
        const url = docked && open ? postUrl(open) : focusedPost()?.dataset.url
        if (url) window.open(url, "_blank", "noopener,noreferrer")
      }
    }
    addEventListener("keydown", on)
    return () => removeEventListener("keydown", on)
  }, [docked, open, move, closePost])

  // Grid: masonry columns. Each card goes to the shortest column (estimated), so new pages
  // appended by the scroll never move the cards above them.
  const [cols, setCols] = useState(3)
  useLayoutEffect(() => {
    const el = mainRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      const w = e.contentRect.width
      setCols(w >= 860 ? 3 : w >= 520 ? 2 : 1)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const page = shown.slice(0, limit)
  const columns = useMemo(() => {
    if (layout !== "grid") return []
    const out: { p: Post; i: number }[][] = Array.from({ length: cols }, () => [])
    const h = new Array(cols).fill(0)
    page.forEach((p, i) => {
      const c = h.indexOf(Math.min(...h))
      out[c].push({ p, i })
      h[c] += (coverOf(p) ? 250 : 0) + 150
    })
    return out
  }, [page, cols, layout])

  const srcName = SOURCES.find((s) => s.f === src)?.label ?? ""
  const title = peoplePage
    ? "People"
    : browse
    ? "Browse"
    : author && !topic
      ? author.name
      : view.g && !topic
        ? `Tagged “${view.g}”`
        : topic
      ? topic.label
      : src === "gh"
        ? "GitHub stars"
        : src === "cr"
          ? "Chrome bookmarks"
          : src === "hn"
            ? "Hacker News"
            : src === "ig"
              ? "Instagram"
              : src === "yt"
                ? "YouTube playlists"
                : src === "rd"
                  ? "Reddit"
                  : src === "nl"
                    ? "Newsletters"
                    : srcName
            ? `${srcName} posts`
            : view.q
              ? "Search results"
              : "All"
  const nRepos = (n: number) => `${nf.format(n)} ${n === 1 ? "repo" : "repos"}`
  const nLinks = (n: number) => `${nf.format(n)} ${n === 1 ? "bookmark" : "bookmarks"}`
  const nItems = (n: number) => `${nf.format(n)} ${n === 1 ? "item" : "items"}`
  // One word per kind: posts (X, LinkedIn), repos, bookmarks (Chrome), favorites (HN), playlists (YT), saves (IG/Reddit), emails (Newsletters), and items for a mix.
  const mixed = !!(nGh || nCr || nHn || nIg || nYt || nRd || nNl)
  const items = (n: number) => (src === "gh" ? nRepos(n) : src === "cr" ? nLinks(n) : src === "hn" ? `${nf.format(n)} ${n === 1 ? "favorite" : "favorites"}` : src === "ig" || src === "rd" ? `${nf.format(n)} ${n === 1 ? "save" : "saves"}` : src === "yt" ? `${nf.format(n)} ${n === 1 ? "playlist" : "playlists"}` : src === "nl" ? `${nf.format(n)} ${n === 1 ? "email" : "emails"}` : src || !mixed ? plural(n) : nItems(n))
  const count = peoplePage
    ? `${nf.format(people.length)} people`
    : browse
      ? `${nf.format(data.posts.length)} ${mixed ? "items" : "posts"}${sources ? ` · ${sources.length} sources` : ""} · ${topics.length} topics`
      : items(shown.length)

  useEffect(() => {
    document.title = browse ? "Shelf" : `${title} · Shelf`
  }, [browse, title])

  const showSourceStrip = !browse && !peoplePage && !author && !!sources

  // What is narrowing the list, as chips under the top bar (the topic is the title).
  const chips: Chip[] = []
  if (!browse) {
    if (src && topic && !showSourceStrip) chips.push({ key: "f", label: srcName, icon: <SourceIcon src={src} className="size-3.5 shrink-0 text-[#555]" />, onRemove: () => go({ f: "" }) })
    if (view.u) chips.push({ key: "u", label: `From ${author?.name ?? view.u}`, onRemove: () => go({ u: "" }) })
    if (view.g) chips.push({ key: "g", label: `Tag: ${view.g}`, onRemove: () => go({ g: "" }) })
    if (topic && view.s && !showSourceStrip) chips.push({ key: "s", label: view.s, onRemove: () => go({ s: "" }) })
    if (view.k) chips.push({ key: "k", label: view.k, onRemove: () => go({ k: "" }) })
    if (view.m) chips.push({ key: "m", label: fmtMonth(view.m, firstMonth), onRemove: () => go({ m: "" }) })
    if (view.q) chips.push({ key: "q", label: `"${view.q}"`, onRemove: () => onSearch("") })
  }
  const nFilters = (src ? 1 : 0) + (view.k ? 1 : 0) + (view.m ? 1 : 0)

  const filterProps: FilterProps = {
    sources,
    sourceCounts: stripSourceCounts,
    sourceAll: stripAll,
    src,
    onSource: (f) => go({ f, k: "", m: "" }),
    kinds: data.kinds.filter((k) => kindCounts.get(k)),
    kindCounts,
    kind: view.k,
    onKind: (k) => go({ k, m: "" }),
    months: data.months.map((x) => x.m),
    monthCounts,
    month: view.m,
    firstMonth,
    onMonth: (m) => go({ m }),
    summaries: summaries === "1",
    onSummaries: (v) => setSummaries(v ? "1" : "0"),
  }

  const place: Place = {
    browse: browse && !peoplePage,
    people: peoplePage || (!!view.u && !view.t),
    all: (!!view.a || !browse) && !peoplePage && !view.u && !view.g,
    f: src,
    t: view.t,
    s: view.s,
  }
  const subs = topic ? topic.subs.filter((s) => subCounts.get(s.label)).map((x) => ({ label: x.label, n: subCounts.get(x.label) ?? 0 })) : []
  const navFooter = (
    <div className="mt-8 grid gap-1 border-t border-[var(--border)] px-2.5 pt-4 pb-6 text-[12.5px] text-muted-foreground">
      <p>Updated {fmtDate(data.updatedAt.slice(0, 10))}</p>
      <button type="button" onClick={() => setKeys(true)} className="min-h-8 w-fit cursor-pointer text-left underline underline-offset-2 hover:text-foreground">
        Keyboard shortcuts
      </button>
    </div>
  )
  const nav = (touch: boolean) => (
    <Nav
      place={place}
      topics={topics}
      topicCounts={topicCounts}
      total={nlInAll ? byQuery.length : byQuery.length - (sourceCounts.get("nl") ?? 0)}
      sources={sources}
      sourceCounts={sourceCounts}
      subs={subs}
      href={href}
      onBrowse={onBrowse}
      onAll={onAll}
      onPeople={onPeople}
      onSource={onSource}
      onTopic={(t) => onTopic(t)}
      onSub={onSub}
      touch={touch}
      footer={navFooter}
    />
  )

  const searchBox = (
    <div role="search" className="relative min-w-0 flex-1 md:w-[260px] md:flex-none lg:w-[300px]">
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#6b6b6b]" />
      <Input
        ref={searchRef}
        type="search"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onFocus={meaning.warm}
        placeholder={`Search ${nf.format(data.posts.length)} ${mixed ? "items" : "posts"}`}
        aria-label="Search"
        aria-keyshortcuts="Control+K Meta+K /"
        enterKeyHint="search"
        className="search-box h-10 rounded-xl border-[var(--card-line)] bg-white pr-14 pl-9 text-base shadow-[var(--card-shadow)] placeholder:text-muted-foreground focus-visible:border-[#8c877c] focus-visible:ring-[3px] focus-visible:ring-[#e7e4dc] focus-visible:outline-none md:h-9 md:text-[14px] [&::-webkit-search-cancel-button]:hidden"
      />
      {input ? (
        <button
          type="button"
          onClick={() => {
            setInput("")
            searchRef.current?.focus()
          }}
          aria-label="Clear search"
          className="absolute top-1/2 right-0 grid size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-[#5c5c5c] hover:text-foreground md:size-9"
        >
          <X className="size-4" aria-hidden />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setCmd(true)}
          aria-label="Open the command menu"
          className="absolute top-1/2 right-1.5 hidden h-6 -translate-y-1/2 cursor-pointer items-center rounded border border-[#e2e2e2] px-1.5 font-sans text-[11.5px] text-[#6b6b6b] hover:text-foreground md:inline-flex"
        >
          {MOD} K
        </button>
      )}
    </div>
  )

  const filtersButton = (iconOnly: boolean) => (
    <Button
      variant="ghost"
      className={`h-9 shrink-0 gap-1.5 rounded-lg px-2.5 text-[13.5px] font-normal text-[#3a3a3a] hover:bg-[#f0f0f0] ${iconOnly ? "size-10 px-0" : ""}`}
      aria-label={nFilters ? `Filters, ${nFilters} on` : "Filters"}
    >
      <SlidersHorizontal className="size-4" aria-hidden />
      {!iconOnly && "Filters"}
      {nFilters > 0 && <span className={`tnum ${iconOnly ? "sr-only" : ""}`}>{nFilters}</span>}
    </Button>
  )
  const filtersControl = md ? (
    <Popover open={filters} onOpenChange={setFilters}>
      <PopoverTrigger asChild>{filtersButton(false)}</PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        tabIndex={-1}
        onOpenAutoFocus={(e) => {
          // Focus the panel itself; Tab then walks its controls (no ring on the first chip at open).
          e.preventDefault()
          ;document.querySelector<HTMLElement>('[data-slot="popover-content"]')?.focus()
        }}
        className="w-[500px] rounded-xl border-[#e2e2e2] p-5 shadow-[0_12px_40px_rgba(0,0,0,0.12)]"
        aria-label="Filters"
      >
        <FiltersBody {...filterProps} />
      </PopoverContent>
    </Popover>
  ) : (
    <Sheet open={filters} onOpenChange={setFilters}>
      <SheetTrigger asChild>{filtersButton(true)}</SheetTrigger>
      <SheetContent side="bottom" showCloseButton={false} className="max-h-[88dvh] gap-0 rounded-t-2xl border-0 bg-white">
        <SheetHeader className="flex-row items-center justify-between border-b border-[var(--card-line)] px-4 py-2">
          <div>
            <SheetTitle className="text-[16px]">Filters</SheetTitle>
            <SheetDescription className="text-[13px] text-muted-foreground">{items(shown.length)} match</SheetDescription>
          </div>
          <SheetClose asChild>
            <Button variant="ghost" size="icon" aria-label="Close filters" className="size-10 rounded-full">
              <X />
            </Button>
          </SheetClose>
        </SheetHeader>
        <div className="overflow-y-auto px-4 py-5">
          <FiltersBody {...filterProps} phone />
        </div>
        <SheetFooter className="flex-row gap-2 border-t border-[var(--card-line)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Button variant="outline" className="h-11 flex-1 shadow-none" onClick={() => go({ f: "", k: "", m: "" })} disabled={!nFilters}>
            Clear filters
          </Button>
          <SheetClose asChild>
            <Button className="h-11 flex-[2]">Show {items(shown.length)}</Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )

  const listControls = !browse && !peoplePage && (
    <div className="flex shrink-0 items-center gap-1">
      <ViewSwitch value={layout} onChange={setLayout} compact={!md} />
      {filtersControl}
      <SortMenu value={view.o} onChange={(o) => go({ o }, true)} compact={!md} searching={!!ranked} />
    </div>
  )

  const menuButton = (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={wide ? "Show the sidebar" : "Menu"}
          onClick={() => (wide ? setSide("open") : setNavSheet(true))}
          className="-ml-2 size-10 shrink-0 rounded-lg text-[#444] hover:bg-[#f0f0f0]"
        >
          {wide ? <PanelLeftOpen className="size-[18px]" /> : <Menu className="size-5" />}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{wide ? "Show the sidebar" : "Topics and sources"}</TooltipContent>
    </Tooltip>
  )

  const titleBlock = (
    <div className="flex min-w-0 flex-col md:flex-row md:items-baseline md:gap-2.5">
      {author && !topic && !peoplePage && <PeopleHead href={href({ w: "people" })} onPeople={onPeople} />}
      <h1 id="page-title" className="flex min-w-0 items-center gap-2 text-[17px] leading-6 font-semibold tracking-[-0.015em] md:text-[18px] md:leading-7">
        {src && !topic && !browse && !peoplePage && !author && !view.g && <SourceIcon src={src} className="size-[18px] shrink-0 text-[#333]" />}
        <span className="truncate">{title}</span>
      </h1>
      {!browse && <span className="shrink-0 font-mono text-[12px] text-muted-foreground tnum">{count}</span>}
    </div>
  )

  const skip = (
    <a
      href="#posts"
      onClick={(e) => {
        // The hash holds the state, so jump by focus instead of changing it.
        e.preventDefault()
        mainRef.current?.focus({ preventScroll: true })
        mainRef.current?.scrollIntoView({ block: "start" })
      }}
      className="sr-only rounded-md bg-white px-3 py-2 text-[14px] font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
    >
      Skip to the list
    </a>
  )

  const pad = "px-4 sm:px-6 lg:px-8"
  const readerProps: ReaderProps = {
    p: open,
    pos,
    total: ctx.length,
    full: open ? texts[open.id] : undefined,
    body: open ? arts[open.id] : undefined,
    qbody: open ? arts[`${open.id}:q`] : undefined,
    loaded: artsLoaded,
    re: browse || !open ? null : reOf(open),
    topic: open ? topicOf.get(open.cat) : undefined,
    onMove: move,
    onClose: closePost,
    onTopic,
    onImage: setBox,
    authorN: open ? (authors.get(authorKey(open))?.n ?? 0) : 0,
    onAuthor: onPerson,
    onTag,
    related: related(open),
    onRelated: (r) => {
      setFrom(null)
      go({ p: r.id }, docked)
    },
  }

  return (
    <>
      {skip}
      <div className="flex min-h-dvh bg-[var(--page)] text-foreground">
        {sidebar && (
          <aside className="sticky top-0 h-dvh w-[264px] shrink-0 border-r border-[var(--border)] bg-[var(--sidebar)]">
            <ScrollArea className="h-full [&_[data-slot=scroll-area-viewport]>div]:!block">
              <div className="flex h-16 items-center gap-2.5 px-3.5">
                <button
                  type="button"
                  onClick={onBrowse}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1 py-1 text-left transition-colors hover:bg-[#e5e2d9]/70"
                >
                  <ShelfMark className="size-7 shrink-0 rounded-lg shadow-[0_2px_6px_rgba(24,22,18,0.14)]" />
                  <span className="text-[16px] font-semibold tracking-[-0.025em] text-foreground">Shelf</span>
                </button>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label="Hide the sidebar" onClick={() => setSide("closed")} className="ml-auto size-8 rounded-md text-muted-foreground hover:bg-[#e5e2d9]">
                      <PanelLeftClose className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right">Hide the sidebar</TooltipContent>
                </Tooltip>
              </div>
              <div className="px-2.5 pt-1">{nav(false)}</div>
            </ScrollArea>
          </aside>
        )}

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[#f6f5f0]/90 backdrop-blur-md">
            {md ? (
              <div className={`flex h-16 items-center gap-3 ${pad}`}>
                {!sidebar && menuButton}
                {titleBlock}
                <div className="ml-auto flex items-center gap-2">
                  {searchBox}
                  {listControls}
                </div>
              </div>
            ) : (
              <div className={`flex h-14 items-center gap-2 ${pad}`}>
                {menuButton}
                {searchBox}
              </div>
            )}
            {chips.length > 0 && md && <div className={`${pad} pb-3`}>{<ActiveChips chips={chips} onClear={clearAll} />}</div>}
          </header>

          <div className={docked ? "flex min-w-0 items-start" : ""}>
            <main ref={mainRef} id="posts" tabIndex={-1} aria-labelledby="page-title" className={`min-w-0 flex-1 outline-none ${pad} pt-1 md:pt-6`}>
              {/* Phone: the title row sits under the search bar (Browse uses the ShelfHero card instead). */}
              {!md &&
                (browse ? (
                  <h1 id="page-title" className="sr-only">
                    Shelf — Browse
                  </h1>
                ) : (
                  <div className="flex min-h-14 items-center justify-between gap-3 pt-2 pb-2">
                    {titleBlock}
                    {listControls}
                  </div>
                ))}
              {showSourceStrip && sources && (
                <div className={`mb-4 grid gap-2 ${layout === "grid" ? "mx-auto max-w-[1120px]" : layout === "compact" ? "mx-auto max-w-[780px]" : "mx-auto max-w-[640px]"}`}>
                  <SourceStrip
                    sources={sources}
                    counts={stripSourceCounts}
                    all={stripAll}
                    value={src}
                    onChange={(f) => go({ a: topic || view.g || view.q ? "" : "1", f, k: "", m: "" })}
                  />
                  {topic && subs.length > 0 && <SubtopicStrip subs={subs} value={view.s} onChange={onSub} />}
                </div>
              )}
              {chips.length > 0 && !md && (
                <div className="pb-4">
                  <ActiveChips chips={chips} onClear={clearAll} />
                </div>
              )}
              <p className="sr-only" aria-live="polite">
                {browse || peoplePage ? "" : items(shown.length)}
              </p>
              {/* A quiet note on how the results were found: words now, meaning once it loads, or why not. */}
              {ranked && !peoplePage && (
                <p role="status" className={`mx-auto mb-4 text-[13px] text-muted-foreground ${layout === "compact" ? "max-w-[780px]" : "max-w-[640px]"}`}>
                  {meant
                    ? "Includes matches by meaning, not only by words."
                    : meaning.state === "unavailable"
                      ? "Showing word matches (run pnpm embed to enable local semantic search)."
                      : meaning.state === "error"
                        ? "Search by meaning could not load; showing word matches."
                        : qt.length >= 3
                          ? "Word matches first. Loading search by meaning…"
                          : "Word matches. Type a few more letters to search by meaning too."}
                </p>
              )}
              {author && !topic && !peoplePage && <PersonHead x={author} />}

              {peoplePage ? (
                <PeoplePage people={people} href={href} onPick={onPerson} />
              ) : browse ? (
                <BrowseHome
                  topics={topics}
                  sources={sources}
                  total={data.posts.length}
                  updatedAt={data.updatedAt}
                  recent={own}
                  repos={repos}
                  links={links}
                  hn={hnItems}
                  ig={igItems}
                  yt={ytItems}
                  rd={rdItems}
                  nl={nlItems}
                  byTopic={shelves}
                  href={href}
                  onTopic={onTopic}
                  onAll={onAll}
                  onSource={onSource}
                  onOpen={openPost}
                  onCommand={() => setCmd(true)}
                  onSurprise={() => {
                    const pool = savedOnly.filter((p) => p.gist)
                    const pick = pool[Math.floor(Math.random() * pool.length)]
                    if (pick) openPost(pick, "shuffle")
                  }}
                  yearAgo={{ ...yearAgo, run: () => go({ a: "1", m: yearAgo.month, p: "" }) }}
                  shuffled={shuffled}
                  onShuffle={() => setSeed((x) => x + 1)}
                  people={people}
                  onPerson={onPerson}
                  onPeople={onPeople}
                />
              ) : shown.length === 0 ? (
                <div className="mx-auto max-w-[640px] py-16 text-[15px]">
                  <p>Nothing matches{input ? <> "{input}"</> : null} here.</p>
                  <button type="button" onClick={clearAll} className="mt-2 min-h-10 cursor-pointer text-muted-foreground underline underline-offset-2 hover:text-foreground">
                    Clear the search and filters
                  </button>
                </div>
              ) : (
                <div className="pb-24">
                  {layout === "list" ? (
                    <div role="feed" aria-busy="false" aria-labelledby="page-title" className="mx-auto grid max-w-[640px] grid-cols-[minmax(0,1fr)] gap-3.5">
                      {page.map((p, i) => (
                        <ListCard
                          key={p.id}
                          p={p}
                          idx={i}
                          total={shown.length}
                          re={reOf(p)}
                          topic={topicOf.get(p.cat)}
                          inTopic={!!topic}
                          onTopic={onTopic}
                          onImage={setBox}
                          onOpen={openPost}
                          summaries={summaries === "1"}
                          active={docked && open?.id === p.id}
                        />
                      ))}
                    </div>
                  ) : layout === "compact" ? (
                    <div
                      role="feed"
                      aria-busy="false"
                      aria-labelledby="page-title"
                      className="mx-auto max-w-[780px] divide-y divide-[#efede7] overflow-hidden rounded-2xl border border-[var(--card-line)] bg-white shadow-[var(--card-shadow)]"
                    >
                      {page.map((p, i) => (
                        <CompactRow
                          key={p.id}
                          p={p}
                          idx={i}
                          total={shown.length}
                          re={reOf(p)}
                          topic={topicOf.get(p.cat)}
                          inTopic={!!topic}
                          onOpen={openPost}
                          active={docked && open?.id === p.id}
                        />
                      ))}
                    </div>
                  ) : (
                    <div role="feed" aria-busy="false" aria-labelledby="page-title" className="mx-auto flex max-w-[1120px] items-start gap-3 md:gap-4">
                      {columns.map((col, c) => (
                        <div key={c} className="grid min-w-0 flex-1 gap-3 md:gap-4">
                          {col.map(({ p, i }) => (
                            <CompactCard key={p.id} p={p} idx={i} total={shown.length} re={reOf(p)} onOpen={openPost} active={docked && open?.id === p.id} />
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                  <div ref={sentinel} className="h-px" />
                  {limit >= shown.length && <p className="pt-10 text-center text-[13px] text-muted-foreground">End of the list, {items(shown.length)}.</p>}
                </div>
              )}
            </main>
            {docked && <PostPane {...readerProps} />}
          </div>
        </div>
      </div>

      {!wide && (
        <Sheet open={navSheet} onOpenChange={setNavSheet}>
          <SheetContent side="left" showCloseButton={false} className="w-[300px] gap-0 border-r border-[var(--border)] bg-[var(--sidebar)] p-0 sm:max-w-[300px]">
            <div className="flex h-14 shrink-0 items-center gap-2.5 px-4">
              <ShelfMark className="size-7 shrink-0 rounded-lg shadow-[0_2px_6px_rgba(24,22,18,0.14)]" />
              <SheetTitle className="text-[16px] font-semibold tracking-[-0.025em]">Shelf</SheetTitle>
              <SheetDescription className="sr-only">Browse, sources and topics</SheetDescription>
              <SheetClose asChild>
                <Button variant="ghost" size="icon" aria-label="Close the menu" className="ml-auto size-10 rounded-lg">
                  <X />
                </Button>
              </SheetClose>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-2.5">{nav(true)}</div>
          </SheetContent>
        </Sheet>
      )}

      {!docked && <PostSheet {...readerProps} />}
      <CommandMenu
        open={cmd}
        onOpenChange={setCmd}
        topics={topics}
        total={own.length}
        sources={sources}
        src={src}
        onBrowse={onBrowse}
        onAll={onAll}
        onSource={(f) => go({ a: "1", f, p: "" })}
        onTopic={onTopic}
        onSearch={onSearch}
        people={people}
        tags={tags}
        onPerson={onPerson}
        onPeople={onPeople}
        onTag={onTag}
      />
      <KeysDialog open={keys} onOpenChange={setKeys} />
      {box && <Lightbox key={`${box.imgs[0]}-${box.i}`} box={box} onClose={() => setBox(null)} />}
    </>
  )
}
