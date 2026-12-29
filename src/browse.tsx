import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react"
import { ArrowUpRight, Calendar, ChevronLeft, ChevronRight, Search, Shuffle, Sparkles } from "lucide-react"
import { PostSourceIcon, SOURCE_ACCENT, ShelfMark, SourceIcon } from "./icons"
import { MOD } from "./keys"
import { byLine, fmtDate, nf, reducedMotion, thumbUrl, type SourceRow } from "./lib"
import { PersonLink, type Person } from "./people"
import { CompactCard, coverOf, itemTitle } from "./post"
import type { Post, Topic } from "./types"

const SHELF = 8 // cards per horizontal shelf

type Go = (patch: Record<string, string>) => string

const sourceNoun = (f: string, n: number) =>
  f === "gh" ? (n === 1 ? "repo" : "repos") : f === "cr" ? (n === 1 ? "page" : "pages") : f === "hn" ? (n === 1 ? "favorite" : "favorites") : f === "ig" ? (n === 1 ? "reel" : "reels") : f === "yt" ? (n === 1 ? "playlist" : "playlists") : f === "rd" ? (n === 1 ? "save" : "saves") : f === "nl" ? (n === 1 ? "email" : "emails") : n === 1 ? "post" : "posts"

/**
 * Editorial Browse home:
 *   1. Shelf Hero Banner (bespoke mark, library stats, Cmd+K launcher, Surprise me)
 *   2. Source Bento Deck (subtle source-native hover accents & proportional bars)
 *   3. Recently saved shelf
 *   4. Rediscover 2-column spotlight (Shuffle gem with thumbnail + A year ago this week)
 *   5. Dedicated Source Shelves (GitHub stars, Chrome bookmarks, Hacker News, Instagram, YouTube, Newsletters)
 *   6. People you save most
 *   7. Topics Directory Grid (with mini thumbnail mosaics, recent items & subtopic pills)
 */
export function BrowseHome({
  topics,
  sources,
  total,
  updatedAt,
  recent,
  repos,
  links,
  hn,
  ig,
  yt,
  rd,
  nl,
  byTopic,
  href,
  onTopic,
  onAll,
  onSource,
  onOpen,
  onCommand,
  onSurprise,
  yearAgo,
  shuffled,
  onShuffle,
  people,
  onPerson,
  onPeople,
}: {
  topics: Topic[]
  sources: SourceRow[] | null
  total: number
  updatedAt: string
  recent: Post[]
  repos: Post[]
  links: Post[]
  hn: Post[]
  ig: Post[]
  yt: Post[]
  rd: Post[]
  nl: Post[]
  byTopic: Map<string, Post[]>
  href: Go
  onTopic: (slug: string, sub?: string) => void
  onAll: () => void
  onSource: (f: string) => void
  onOpen: (p: Post, from: string) => void
  onCommand: () => void
  onSurprise: () => void
  yearAgo: { posts: Post[]; month: string; label: string; run: () => void }
  shuffled: Post[]
  onShuffle: () => void
  people: Person[]
  onPerson: (key: string) => void
  onPeople: () => void
}) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-9 pt-1 pb-24 md:gap-11 md:pt-1">
      <ShelfHero
        total={total}
        nSources={sources?.length ?? 1}
        nTopics={topics.length}
        updatedAt={updatedAt}
        onCommand={onCommand}
        onSurprise={onSurprise}
      />

      {sources && <SourcesDeck sources={sources} href={href} onSource={onSource} />}

      <Shelf id="recent" label="Recently saved" posts={recent.slice(0, SHELF)} seeAll={{ href: href({ a: "1" }), run: onAll, n: recent.length }} noCount onOpen={(p) => onOpen(p, "")} eager />

      <RediscoverBento shuffled={shuffled} onShuffle={onShuffle} yearAgo={yearAgo} href={href} onOpen={onOpen} />

      {repos.length > 0 && (
        <Shelf
          id="gh"
          label="GitHub stars"
          icon={<SourceIcon src="gh" className="size-[18px] shrink-0 text-[#333]" />}
          noun="repos"
          posts={repos.slice(0, SHELF)}
          seeAll={{ href: href({ a: "1", f: "gh" }), run: () => onSource("gh"), n: repos.length }}
          onOpen={(p) => onOpen(p, "gh")}
          eager
        />
      )}
      {links.length > 0 && (
        <Shelf
          id="cr"
          label="Chrome bookmarks"
          icon={<SourceIcon src="cr" className="size-[18px] shrink-0 text-[#333]" />}
          noun="bookmarks"
          posts={links.slice(0, SHELF)}
          seeAll={{ href: href({ a: "1", f: "cr" }), run: () => onSource("cr"), n: links.length }}
          onOpen={(p) => onOpen(p, "cr")}
        />
      )}
      {hn.length > 0 && (
        <Shelf
          id="hn"
          label="Hacker News"
          icon={<SourceIcon src="hn" className="size-[18px] shrink-0 text-[#333]" />}
          noun="favorites"
          posts={hn.slice(0, SHELF)}
          seeAll={{ href: href({ a: "1", f: "hn" }), run: () => onSource("hn"), n: hn.length }}
          onOpen={(p) => onOpen(p, "hn")}
        />
      )}
      {ig.length > 0 && (
        <Shelf
          id="ig"
          label="Instagram"
          icon={<SourceIcon src="ig" className="size-[18px] shrink-0 text-[#333]" />}
          noun="saves"
          posts={ig.slice(0, SHELF)}
          seeAll={{ href: href({ a: "1", f: "ig" }), run: () => onSource("ig"), n: ig.length }}
          onOpen={(p) => onOpen(p, "ig")}
        />
      )}
      {yt.length > 0 && (
        <Shelf
          id="yt"
          label="YouTube"
          icon={<SourceIcon src="yt" className="size-[18px] shrink-0 text-[#333]" />}
          noun="playlists"
          posts={yt.slice(0, SHELF)}
          seeAll={{ href: href({ a: "1", f: "yt" }), run: () => onSource("yt"), n: yt.length }}
          onOpen={(p) => onOpen(p, "yt")}
        />
      )}
      {rd.length > 0 && (
        <Shelf
          id="rd"
          label="Reddit"
          icon={<SourceIcon src="rd" className="size-[18px] shrink-0 text-[#333]" />}
          noun="saves"
          posts={rd.slice(0, SHELF)}
          seeAll={{ href: href({ a: "1", f: "rd" }), run: () => onSource("rd"), n: rd.length }}
          onOpen={(p) => onOpen(p, "rd")}
        />
      )}
      {nl.length > 0 && (
        <Shelf
          id="nl"
          label="Newsletters"
          icon={<SourceIcon src="nl" className="size-[18px] shrink-0 text-[#333]" />}
          noun="emails"
          posts={nl.slice(0, SHELF)}
          seeAll={{ href: href({ a: "1", f: "nl" }), run: () => onSource("nl"), n: nl.length }}
          onOpen={(p) => onOpen(p, "nl")}
        />
      )}

      <PeopleShelf people={people} href={href} onPick={onPerson} onAll={onPeople} />

      <TopicsDirectory topics={topics} byTopic={byTopic} href={href} onTopic={onTopic} onOpen={onOpen} />
    </div>
  )
}

/** Run the app's own navigation on a plain left click; let other clicks open a new tab. */
const nav = (run: () => void) => (e: MouseEvent) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
  e.preventDefault()
  run()
}

/** Calm editorial hero banner at the top of Browse with bespoke Shelf mark, quick search, and Surprise me. */
function ShelfHero({
  total,
  nSources,
  nTopics,
  updatedAt,
  onCommand,
  onSurprise,
}: {
  total: number
  nSources: number
  nTopics: number
  updatedAt: string
  onCommand: () => void
  onSurprise: () => void
}) {
  return (
    <section
      aria-label="Shelf overview"
      className="relative overflow-hidden rounded-3xl border border-[var(--card-line)] bg-gradient-to-br from-white via-[#fcfbf8] to-[#f1eee5] p-5 shadow-[var(--card-shadow)] sm:p-6 md:p-7"
    >
      <div aria-hidden className="hero-dots pointer-events-none absolute inset-0" />
      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <ShelfMark className="mt-0.5 size-11 shrink-0 rounded-[12px] shadow-[0_6px_18px_rgba(24,22,18,0.16)] sm:size-12" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-[22px] leading-tight font-semibold tracking-[-0.03em] text-foreground sm:text-[26px]">Your Shelf</h2>
              <span className="inline-flex items-center rounded-full border border-[#e3dfd4] bg-white/80 px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                Synced {fmtDate(updatedAt.slice(0, 10))}
              </span>
            </div>
            <p className="mt-1 max-w-[52ch] text-[14px] leading-relaxed text-[#524e47] sm:text-[14.5px]">
              <span className="font-mono font-medium text-foreground tnum">{nf.format(total)}</span> saves across {nSources} sources and {nTopics} topics, searchable by words and meaning.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 lg:shrink-0">
          <button
            type="button"
            onClick={onCommand}
            className="flex h-10 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--card-line)] bg-white px-3.5 text-[13.5px] text-muted-foreground shadow-[var(--card-shadow)] transition-all hover:border-[var(--card-hover)] hover:text-foreground active:scale-[0.99] sm:flex-none lg:w-[250px]"
          >
            <Search className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-left">Jump or search…</span>
            <kbd className="hidden rounded border border-[var(--card-line)] bg-[#f7f6f1] px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground sm:inline">{MOD} K</kbd>
          </button>
          <button
            type="button"
            onClick={onSurprise}
            className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-foreground px-4 text-[13.5px] font-medium text-white shadow-[0_2px_8px_rgba(24,22,18,0.16)] transition-all hover:bg-[#2c2a26] active:scale-[0.98]"
          >
            <Sparkles className="size-3.5 text-[#f2b05e]" aria-hidden />
            Surprise me
          </button>
        </div>
      </div>
    </section>
  )
}

/** Source Bento Deck: tactile cards with subtle brand-inspired hover accents & proportional bars. */
function SourcesDeck({ sources, href, onSource }: { sources: SourceRow[]; href: Go; onSource: (f: string) => void }) {
  const max = Math.max(1, ...sources.map((s) => s.n))
  const cols = sources.length === 9 ? "grid-cols-2 gap-2.5 sm:grid-cols-3" : sources.length > 6 ? "grid-cols-2 gap-2.5 sm:grid-cols-4" : "grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6"
  return (
    <section aria-label="Sources" className="min-w-0">
      <div className={`grid ${cols}`}>
        {sources.map((s) => {
          const pct = Math.max(10, Math.round((Math.sqrt(s.n) / Math.sqrt(max)) * 100))
          const acc = SOURCE_ACCENT[s.f] ?? SOURCE_ACCENT.x
          return (
            <a
              key={s.f}
              href={href({ a: "1", f: s.f })}
              onClick={nav(() => onSource(s.f))}
              className="group flex min-w-0 flex-col rounded-2xl border border-[var(--card-line)] bg-white p-3.5 shadow-[var(--card-shadow)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--card-hover)] hover:shadow-[var(--card-shadow-hover)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`grid size-8 place-items-center rounded-lg bg-[#f3f1ea] text-[#35332e] transition-colors duration-200 ${acc.badge}`}>
                  <SourceIcon src={s.f} className="size-4" />
                </span>
                <ArrowUpRight className="size-4 text-muted-foreground opacity-40 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground group-hover:opacity-100" aria-hidden />
              </div>
              <span className="mt-3 truncate text-[14px] font-semibold text-foreground">{s.label}</span>
              <span className="mt-0.5 flex items-baseline gap-1.5">
                <span className="font-mono text-[14.5px] font-semibold text-foreground tnum">{nf.format(s.n)}</span>
                <span className="text-[12px] text-muted-foreground">{sourceNoun(s.f, s.n)}</span>
              </span>
              <span aria-hidden className="mt-2.5 block h-1 w-full overflow-hidden rounded-full bg-[#efede6]">
                <span
                  className="block h-full rounded-full opacity-45 transition-opacity duration-200 group-hover:opacity-95"
                  style={{ width: `${pct}%`, backgroundColor: acc.bar }}
                />
              </span>
            </a>
          )
        })}
      </div>
    </section>
  )
}

/** Rediscover 2-column editorial module: Shuffle Spotlight (with thumbnail) paired with "A year ago this week". */
function RediscoverBento({
  shuffled,
  onShuffle,
  yearAgo,
  href,
  onOpen,
}: {
  shuffled: Post[]
  onShuffle: () => void
  yearAgo: { posts: Post[]; month: string; label: string; run: () => void }
  href: Go
  onOpen: (p: Post, from: string) => void
}) {
  const lead = shuffled[0]
  const more = shuffled.slice(1, 4)
  const hasYear = yearAgo.posts.length > 0
  if (!lead && !hasYear) return null
  const leadCover = lead ? coverOf(lead) : undefined
  return (
    <section aria-label="Rediscover" className={`grid min-w-0 gap-4 ${hasYear ? "lg:grid-cols-2" : ""}`}>
      {lead && (
        <div className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--card-line)] bg-white p-5 shadow-[var(--card-shadow)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold tracking-[0.05em] text-muted-foreground uppercase">
              <Sparkles className="size-3.5 text-[#d87528]" aria-hidden />
              From the archive
            </h2>
            <button
              type="button"
              onClick={onShuffle}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--card-line)] bg-[#faf9f5] px-2.5 text-[12.5px] font-medium text-[#333] transition-colors hover:border-[var(--card-hover)] hover:bg-[#f2f0e8] active:scale-[0.98]"
            >
              <Shuffle className="size-3.5" aria-hidden />
              Shuffle
            </button>
          </div>
          <button
            type="button"
            onClick={() => onOpen(lead, "shuffle")}
            className="group mt-3.5 flex flex-1 cursor-pointer items-start gap-3.5 rounded-xl bg-[#f7f6f1] p-4 text-left transition-colors hover:bg-[#f1efe7]"
          >
            <div className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                <PostSourceIcon p={lead} className="size-3 shrink-0 text-[#555]" />
                <span className="truncate">{byLine(lead)}</span>
                {lead.date && (
                  <>
                    <span aria-hidden>·</span>
                    <span className="shrink-0 font-mono text-[11px] tnum">{fmtDate(lead.date)}</span>
                  </>
                )}
              </span>
              <span className="mt-1.5 line-clamp-2 block text-[15.5px] leading-[1.35] font-semibold text-foreground group-hover:underline">{itemTitle(lead)}</span>
              {lead.text && lead.text.trim() !== itemTitle(lead).trim() && (
                <span className="mt-1.5 line-clamp-2 block text-[13.5px] leading-[1.5] text-[#4a463f]">{lead.text.replace(/\s+/g, " ")}</span>
              )}
            </div>
            {leadCover && (
              <div className="size-20 shrink-0 overflow-hidden rounded-lg border border-[var(--card-line)] bg-[var(--soft)] sm:size-24">
                <img src={thumbUrl(leadCover)} alt="" loading="lazy" decoding="async" className="block size-full object-cover transition-transform duration-300 group-hover:scale-105" />
              </div>
            )}
          </button>
          {more.length > 0 && (
            <ul className="mt-3 divide-y divide-[#efede7]">
              {more.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(p, "shuffle")}
                    className="flex w-full cursor-pointer items-center gap-2.5 py-2 text-left transition-colors hover:text-foreground"
                  >
                    <PostSourceIcon p={p} className="size-3.5 shrink-0 text-[#66625b]" />
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-[#2c2a26] hover:underline">{itemTitle(p)}</span>
                    {p.date && <span className="shrink-0 font-mono text-[11px] text-muted-foreground tnum">{fmtDate(p.date)}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {hasYear && (
        <div className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--card-line)] bg-white p-5 shadow-[var(--card-shadow)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold tracking-[0.05em] text-muted-foreground uppercase">
              <Calendar className="size-3.5 text-[#555]" aria-hidden />
              A year ago this week
            </h2>
            <a
              href={href({ a: "1", m: yearAgo.month })}
              onClick={nav(yearAgo.run)}
              className="inline-flex min-h-8 items-center text-[12.5px] font-medium text-[#333] underline-offset-2 hover:underline"
            >
              All of {yearAgo.label} →
            </a>
          </div>
          <ul className="mt-3 flex flex-1 flex-col divide-y divide-[#efede7]">
            {yearAgo.posts.slice(0, 5).map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onOpen(p, "year")}
                  className="group flex w-full cursor-pointer items-start gap-3 py-2.5 text-left"
                >
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-[#f3f1ea] text-[#55524b] transition-colors group-hover:bg-foreground group-hover:text-white">
                    <PostSourceIcon p={p} className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-1 text-[14px] leading-5 font-medium text-foreground group-hover:underline">{itemTitle(p)}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-muted-foreground">
                      <span className="truncate">{byLine(p)}</span>
                      {p.date && (
                        <>
                          <span aria-hidden>·</span>
                          <span className="shrink-0 font-mono text-[11px] tnum">{fmtDate(p.date)}</span>
                        </>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

/** All 18 Topics as a compact editorial directory with mini thumbnail mosaics, recent items & subtopic pills. */
function TopicsDirectory({
  topics,
  byTopic,
  href,
  onTopic,
  onOpen,
}: {
  topics: Topic[]
  byTopic: Map<string, Post[]>
  href: Go
  onTopic: (slug: string, sub?: string) => void
  onOpen: (p: Post, from: string) => void
}) {
  return (
    <section aria-labelledby="sh-topics" className="min-w-0">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="sh-topics" className="flex items-baseline gap-2.5">
          <span className="text-[19px] leading-7 font-semibold tracking-[-0.02em] md:text-[21px]">Topics</span>
          <span className="font-mono text-[12.5px] text-muted-foreground tnum">{topics.length}</span>
        </h2>
      </div>
      <div className="mt-4 grid min-w-0 grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
        {topics.map((t) => {
          const posts = byTopic.get(t.slug) ?? []
          if (!posts.length) return null
          const thumbs: string[] = []
          for (const p of posts) {
            const c = coverOf(p)
            if (c) thumbs.push(c)
            if (thumbs.length >= 3) break
          }
          return (
            <div
              key={t.slug}
              className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--card-line)] bg-white p-4 shadow-[var(--card-shadow)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--card-hover)] hover:shadow-[var(--card-shadow-hover)]"
            >
              <div className="flex min-w-0 items-center justify-between gap-2">
                <a
                  href={href({ t: t.slug })}
                  onClick={nav(() => onTopic(t.slug))}
                  className="min-w-0 truncate text-[15.5px] leading-6 font-semibold tracking-[-0.015em] text-foreground hover:underline"
                >
                  {t.label}
                </a>
                <div className="flex shrink-0 items-center gap-2">
                  {thumbs.length > 0 && (
                    <span aria-hidden className="flex -space-x-1.5">
                      {thumbs.map((im) => (
                        <img
                          key={im}
                          src={thumbUrl(im)}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="size-6 rounded-md bg-[var(--soft)] object-cover ring-2 ring-white"
                        />
                      ))}
                    </span>
                  )}
                  <a
                    href={href({ t: t.slug })}
                    onClick={nav(() => onTopic(t.slug))}
                    className="shrink-0 font-mono text-[12px] text-muted-foreground hover:text-foreground tnum"
                  >
                    {nf.format(posts.length)}
                  </a>
                </div>
              </div>
              <ul className="mt-2.5 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5 border-t border-[#f0eee7] pt-2.5">
                {posts.slice(0, 2).map((p) => (
                  <li key={p.id} className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpen(p, t.slug)}
                      className="group flex w-full min-w-0 cursor-pointer items-center gap-2 text-left text-[13px] leading-5 text-[#45423c] hover:text-foreground"
                    >
                      <PostSourceIcon p={p} className="size-3 shrink-0 text-[#73706a]" />
                      <span className="min-w-0 flex-1 truncate group-hover:underline">{itemTitle(p)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {t.subs.length > 0 && (
                <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
                  {t.subs.slice(0, 3).map((s) => (
                    <a
                      key={s.label}
                      href={href({ t: t.slug, s: s.label })}
                      onClick={nav(() => onTopic(t.slug, s.label))}
                      className="inline-flex h-7 max-w-full items-center rounded-full bg-[#f4f2ec] px-2.5 text-[12px] text-[#45423c] transition-colors hover:bg-[#e8e5dc] hover:text-foreground"
                    >
                      <span className="truncate">{s.label}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** A sideways row's scroll state and its back / on arrows (laptop only; a phone swipes). */
function useRow<T extends HTMLElement>(label: string, ready: boolean) {
  const row = useRef<T>(null)
  const [edge, setEdge] = useState({ start: true, end: false })
  const onScroll = () => {
    const r = row.current
    if (!r) return
    setEdge({ start: r.scrollLeft < 8, end: r.scrollLeft + r.clientWidth > r.scrollWidth - 8 })
  }
  useEffect(onScroll, [ready])
  const step = (d: number) => {
    const r = row.current
    if (r) r.scrollBy({ left: d * Math.max(240, r.clientWidth - 120), behavior: reducedMotion() ? "auto" : "smooth" })
  }
  const arrow =
    "hidden md:grid size-8 cursor-pointer place-items-center rounded-full border border-[var(--card-line)] bg-white text-[#444] shadow-[var(--card-shadow)] hover:border-[var(--card-hover)] hover:text-foreground disabled:cursor-default disabled:opacity-35"
  const arrows = (
    <>
      <button type="button" aria-label={`Scroll ${label} back`} onClick={() => step(-1)} disabled={edge.start} className={arrow}>
        <ChevronLeft className="size-4" aria-hidden />
      </button>
      <button type="button" aria-label={`Scroll ${label} on`} onClick={() => step(1)} disabled={edge.end} className={arrow}>
        <ChevronRight className="size-4" aria-hidden />
      </button>
    </>
  )
  return { row, onScroll, arrows }
}

/** Browse: the people saved most, as one sideways row of two lines. */
function PeopleShelf({ people, href, onPick, onAll }: { people: Person[]; href: (patch: Record<string, string>) => string; onPick: (k: string) => void; onAll: () => void }) {
  const top = people.slice(0, 16)
  const label = "People you save most"
  const { row, onScroll, arrows } = useRow<HTMLUListElement>(label, top.length > 0)
  if (!top.length) return null
  return (
    <section aria-labelledby="sh-people" className="min-w-0">
      <div className="flex items-center justify-between gap-4">
        <h2 id="sh-people" className="flex min-w-0 items-baseline gap-2.5">
          <a href={href({ w: "people" })} onClick={nav(onAll)} className="truncate text-[18px] leading-7 font-semibold tracking-[-0.02em] hover:underline md:text-[20px]">
            {label}
          </a>
        </h2>
        <div className="flex shrink-0 items-center gap-1.5">
          <a href={href({ w: "people" })} onClick={nav(onAll)} aria-label="See all people" className="inline-flex min-h-10 shrink-0 items-center px-1 text-[13.5px] font-medium text-[#333] underline-offset-2 hover:underline md:mr-2 md:min-h-8">
            See all
          </a>
          {arrows}
        </div>
      </div>
      <ul ref={row} onScroll={onScroll} aria-label={label} className="no-bar -mx-4 mt-3.5 grid snap-x snap-mandatory scroll-px-4 auto-cols-max grid-flow-col grid-rows-2 gap-2.5 overflow-x-auto px-4 pb-1 md:mx-0 md:scroll-px-0 md:px-0">
        {top.map((x) => (
          <li key={x.key} className="flex">
            <PersonLink x={x} href={href({ u: x.key })} onPick={onPick} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function Shelf({
  id,
  label,
  icon,
  posts,
  seeAll,
  onOpen,
  eager,
  noCount,
  noun = "posts",
  listLabel,
  action,
}: {
  noCount?: boolean
  noun?: string
  id: string
  label: string
  icon?: ReactNode
  posts: Post[]
  seeAll?: { href: string; run: () => void; n: number; label?: string }
  listLabel?: string
  action?: ReactNode
  onOpen: (p: Post) => void
  eager?: boolean
}) {
  const ref = useRef<HTMLElement>(null)
  const [near, setNear] = useState(!!eager)
  const { row, onScroll, arrows } = useRow<HTMLDivElement>(label, near)
  useEffect(() => {
    if (near) return
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver((es) => es[0].isIntersecting && setNear(true), { rootMargin: "900px 0px" })
    io.observe(el)
    return () => io.disconnect()
  }, [near])

  return (
    <section ref={ref} aria-labelledby={`sh-${id}`} className="min-w-0">
      <div className="flex items-center justify-between gap-4">
        <h2 id={`sh-${id}`} className="flex min-w-0 items-center gap-2">
          {icon}
          {seeAll ? (
            <a href={seeAll.href} onClick={nav(seeAll.run)} className="truncate text-[18px] leading-7 font-semibold tracking-[-0.02em] hover:underline md:text-[20px]">
              {label}
            </a>
          ) : (
            <span className="truncate text-[18px] leading-7 font-semibold tracking-[-0.02em] md:text-[20px]">{label}</span>
          )}
          {seeAll && !noCount && <span className="shrink-0 pt-0.5 font-mono text-[12.5px] text-muted-foreground tnum">{nf.format(seeAll.n)}</span>}
        </h2>
        <div className="flex shrink-0 items-center gap-1.5">
          {action}
          {seeAll && (
            <a href={seeAll.href} onClick={nav(seeAll.run)} aria-label={seeAll.label ?? `See all ${nf.format(seeAll.n)} ${noun} in ${label}`} className="inline-flex min-h-10 items-center px-1 text-[13.5px] font-medium text-[#333] underline-offset-2 hover:underline md:mr-2 md:min-h-8">
              See all
            </a>
          )}
          {arrows}
        </div>
      </div>

      <div
        ref={row}
        onScroll={onScroll}
        role="list"
        aria-label={listLabel ?? `Recent ${noun} in ${label}`}
        className="no-bar -mx-4 mt-3.5 flex snap-x snap-mandatory scroll-px-4 gap-3.5 overflow-x-auto px-4 pt-0.5 pb-1.5 md:mx-0 md:scroll-px-0 md:px-0"
      >
        {near
          ? posts.map((p) => (
              <div role="listitem" key={p.id} className="contents">
                <CompactCard p={p} re={null} onOpen={onOpen} shelf />
              </div>
            ))
          : posts.map((p) => <div key={p.id} aria-hidden className="h-[268px] w-[236px] shrink-0 snap-start rounded-2xl bg-[#eceae2] sm:w-[252px]" />)}
        {seeAll && (
          <div role="listitem" className="contents">
            <a
              href={seeAll.href}
              onClick={nav(seeAll.run)}
              className="grid h-[268px] w-[160px] shrink-0 snap-start place-items-center rounded-2xl border border-dashed border-[#cfcabe] bg-white/60 px-4 text-center text-[14px] font-medium text-[#333] transition-all hover:border-[#a8a296] hover:bg-white"
            >
              <span>
                See all
                <span className="mt-0.5 block font-mono text-[12px] font-normal text-muted-foreground tnum">{seeAll.label ? seeAll.label.replace(/^See all of /, "") : `${nf.format(seeAll.n)} ${noun}`}</span>
              </span>
            </a>
          </div>
        )}
      </div>
    </section>
  )
}
