import type { KeyboardEvent, MouseEvent, ReactNode } from "react"
import { ExternalLink, PanelRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { LangDot, SourceIcon } from "./icons"
import { fmtDate, fmtMonth, fmtStars, nf } from "./lib"
import { Markdown } from "./markdown"
import { Clamped, CopyBtn, Face, IconBtn, hl } from "./post"
import type { Post } from "./types"

/*
 * GitHub starred repos. A repo is not a post, so it gets its own card: the owner's picture and
 * owner/name as the title line, the description, then one quiet line of facts (language, stars,
 * last push, the day it was starred). The same shape, smaller, in the grid and the shelves.
 */

/** "updated Mar 2026" from the last push. */
const updated = (p: Post) => (p.pushed ? `updated ${fmtMonth(p.pushed.slice(0, 7))}` : "")
/** "12 Dec 2026", the year dropped in the current year (compact cards). */
const shortDate = (d: string) => fmtDate(d).replace(/ \d{4}$/, (y) => (d.startsWith(String(new Date().getFullYear())) ? "" : y))

/**
 * The quiet facts row: words joined by a middle dot; "archived" is one more muted word. Each dot
 * stays with the word before it, so a wrapped line never starts with one.
 */
function Facts({ lang, items, className = "" }: { lang?: string; items: (string | false | undefined)[]; className?: string }) {
  const xs = items.filter(Boolean) as string[]
  return (
    <p className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-muted-foreground tnum ${className}`}>
      {lang && (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[#3c3a35]">
          <LangDot lang={lang} />
          {lang}
          {xs.length > 0 && <span aria-hidden className="text-muted-foreground">·</span>}
        </span>
      )}
      {xs.map((x, i) => (
        <span key={x} className="inline-flex items-center gap-x-1.5 whitespace-nowrap">
          {x}
          {i < xs.length - 1 && <span aria-hidden>·</span>}
        </span>
      ))}
    </p>
  )
}

/** owner/name, the owner muted, the name in ink; both breakable so long names wrap, never overflow. */
export function RepoName({ p, re, id, className = "" }: { p: Post; re: RegExp | null; id?: string; className?: string }) {
  return (
    <span id={id} className={`[overflow-wrap:anywhere] ${className}`}>
      <span className="font-normal text-muted-foreground">{hl(p.handle, re, "o")}/</span>
      <span className="font-semibold text-foreground">{hl(p.title ?? "", re, "n")}</span>
    </span>
  )
}

const cardClick = (e: MouseEvent) => !(e.target as HTMLElement).closest("a, button") && !getSelection()?.toString()

/** List view: the roomy repo card, the same frame and footer as a post card. */
export function RepoListCard({
  p,
  idx,
  total,
  re,
  topic,
  inTopic,
  onTopic,
  onOpen,
  summaries,
  active,
}: {
  p: Post
  idx: number
  total: number
  re: RegExp | null
  topic?: { slug: string; label: string }
  inTopic?: boolean
  onTopic: (slug: string, sub?: string) => void
  onOpen: (p: Post) => void
  summaries?: boolean
  active?: boolean
}) {
  const id = `p${p.id}`
  const showGist = !!p.gist && (summaries || p.text.trim().length < 60)
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" && e.target === e.currentTarget) {
      e.preventDefault()
      onOpen(p)
    }
  }
  return (
    <article
      id={id}
      data-post=""
      data-i={idx}
      data-url={p.url}
      tabIndex={-1}
      aria-labelledby={`${id}-n`}
      aria-posinset={idx + 1}
      aria-setsize={total}
      onKeyDown={onKey}
      onClick={(e) => cardClick(e) && onOpen(p)}
      className={`post-card scroll-mt-24 cursor-pointer rounded-2xl border bg-white px-5 pt-5 pb-2 transition-[border-color,box-shadow] sm:px-6 sm:pt-6 ${
        active
          ? "border-foreground shadow-[var(--card-shadow-hover)] ring-1 ring-foreground/15"
          : "border-[var(--card-line)] shadow-[var(--card-shadow)] hover:border-[var(--card-hover)] hover:shadow-[var(--card-shadow-hover)]"
      }`}
    >
      <header className="flex items-center gap-3">
        <Face name={p.author} handle={p.handle} av={p.av} src="gh" square={!!p.org} />
        <h2 className="min-w-0 flex-1 text-[16px] leading-[1.35]">
          <RepoName p={p} re={re} id={`${id}-n`} />
        </h2>
        <SourceIcon src="gh" className="size-4 shrink-0 text-[#737373]" />
      </header>

      {p.text && (
        <div className="mt-3 text-[16px] leading-[1.6]">
          <Clamped text={p.text} re={re} lines={4} clipped={!!p.more} li />
        </div>
      )}
      {showGist && <p className={`text-[14px] leading-snug text-muted-foreground [text-wrap:pretty] ${p.text ? "mt-2" : "mt-3"}`}>{hl(p.gist ?? "", re, "g")}</p>}

      <Facts className="mt-3 text-[12px] leading-6" lang={p.lang} items={[fmtStars(p.stars ?? 0), updated(p), p.date && `starred ${fmtDate(p.date)}`, p.archived && "archived"]} />

      <footer className="mt-1 flex items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-x-1.5 text-[13px] text-muted-foreground">
          {topic && !inTopic && (
            <button type="button" onClick={() => onTopic(topic.slug)} className="inline-flex min-h-10 shrink-0 cursor-pointer items-center whitespace-nowrap hover:text-foreground hover:underline md:min-h-8">
              {topic.label}
            </button>
          )}
          {topic && !inTopic && p.sub && <span aria-hidden>›</span>}
          {p.sub && (
            <button type="button" onClick={() => onTopic(p.cat, p.sub)} className="min-h-10 min-w-0 cursor-pointer truncate text-left hover:text-foreground hover:underline md:min-h-8">
              {p.sub}
            </button>
          )}
        </p>
        <div className="-mr-2 flex shrink-0 items-center text-[#6b6b6b]">
          <IconBtn label="Read the README" onClick={() => onOpen(p)}>
            <PanelRight />
          </IconBtn>
          <IconBtn label="Open on GitHub" asChild>
            <a href={p.url} target="_blank" rel="noreferrer">
              <ExternalLink />
            </a>
          </IconBtn>
          <CopyBtn url={p.url ?? ""} />
        </div>
      </footer>
    </article>
  )
}

/**
 * Grid and shelf: the same shape, compact. The whole card is one button (stretched over it).
 * shelf: fixed size for a horizontal row.
 */
export function RepoCompactCard({ p, idx, total, re, onOpen, shelf, active }: { p: Post; idx?: number; total?: number; re: RegExp | null; onOpen: (p: Post) => void; shelf?: boolean; active?: boolean }) {
  const id = `${shelf ? "s" : "p"}${p.id}`
  const H = shelf ? "h3" : "h2"
  const body = p.text || p.gist || ""
  return (
    <article
      id={shelf ? undefined : id}
      data-post={shelf ? undefined : ""}
      data-i={idx}
      data-url={p.url}
      tabIndex={shelf ? undefined : -1}
      aria-posinset={idx !== undefined ? idx + 1 : undefined}
      aria-setsize={total}
      aria-labelledby={`${id}-t`}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget) {
          e.preventDefault()
          onOpen(p)
        }
      }}
      className={`post-card group relative flex flex-col overflow-hidden rounded-2xl border bg-white transition-[border-color,box-shadow] ${
        active
          ? "border-foreground shadow-[var(--card-shadow-hover)] ring-1 ring-foreground/15"
          : "border-[var(--card-line)] shadow-[var(--card-shadow)] hover:border-[var(--card-hover)] hover:shadow-[var(--card-shadow-hover)]"
      } ${shelf ? "h-[268px] w-[236px] shrink-0 snap-start px-4 pt-4 pb-3.5 sm:w-[252px]" : "scroll-mt-24 px-4 pt-4 pb-3.5"}`}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <Face name={p.author} handle={p.handle} av={p.av} src="gh" size="sm" square={!!p.org} className="mt-px" />
        <H id={`${id}-t`} className={`min-w-0 flex-1 ${shelf ? "text-[14px]" : "text-[15px]"} leading-[1.35]`}>
          <button type="button" onClick={() => onOpen(p)} className="block w-full cursor-pointer text-left outline-none after:absolute after:inset-0 after:rounded-xl after:content-['']">
            <RepoName p={p} re={re} className="line-clamp-2" />
          </button>
        </H>
        <SourceIcon src="gh" className="mt-1 size-3.5 shrink-0 text-[#737373]" />
      </div>
      {body && (
        <div className={`mt-2.5 text-[#4a4a4a] ${shelf ? "text-[13.5px] leading-[1.5]" : "text-[14px] leading-[1.5]"}`}>
          <Clamped text={body} re={re} lines={shelf ? 5 : 4} clipped={!!p.more} li plain />
        </div>
      )}
      <div className={`text-[11.5px] leading-5 ${shelf ? "mt-auto pt-2.5" : "mt-3"}`}>
        <Facts lang={p.lang} items={[fmtStars(p.stars ?? 0), p.archived && "archived"]} />
        {/* Two short facts; on a narrow card they take a line each rather than cut off. */}
        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-2 font-mono text-[11px] text-muted-foreground">
          <span>{updated(p)}</span>
          <time dateTime={p.date || undefined} className="shrink-0 tnum" title="Date starred">
            {p.date && `starred ${shortDate(p.date)}`}
          </time>
        </div>
      </div>
    </article>
  )
}

/** The side panel's body for a repo: who and what, the facts, topics, the README excerpt. */
export function RepoBody({ p, readme, loaded, re, filed }: { p: Post; readme?: string; loaded: boolean; re: RegExp | null; filed: ReactNode }) {
  const home = p.home && !/^https?:\/\/(www\.)?github\.com\//i.test(p.home) ? p.home : ""
  return (
    <article className="px-5 pt-6 pb-16 sm:px-8 sm:pt-8">
      {p.text ? (
        <p className="text-[17px] leading-[1.6] [overflow-wrap:anywhere]">{hl(p.text, re, "d")}</p>
      ) : (
        p.gist && <p className="text-[16px] leading-[1.6] text-muted-foreground">{hl(p.gist, re, "g")}</p>
      )}

      <Facts
        className="mt-3 text-[12.5px] leading-6"
        lang={p.lang}
        items={[fmtStars(p.stars ?? 0), p.forks ? `${nf.format(p.forks)} ${p.forks === 1 ? "fork" : "forks"}` : "", updated(p), p.archived && "archived"]}
      />
      {home && (
        <p className="mt-1 text-[13.5px] leading-6">
          <a href={home} target="_blank" rel="noreferrer" className="inline-block max-w-full truncate align-bottom underline decoration-[#c4c4c4] underline-offset-2 hover:decoration-foreground">
            {home.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
          </a>
        </p>
      )}
      {p.topics && p.topics.length > 0 && (
        <p className="mt-3 flex flex-wrap gap-x-3 gap-y-0.5 text-[13.5px] leading-6 text-muted-foreground">
          <span className="sr-only">Topics:</span>
          {p.topics.map((t, i) => (
            <span key={t}>{hl(t, re, `tp${i}`)}</span>
          ))}
        </p>
      )}

      <section aria-labelledby="readme-h" className="mt-8 border-t border-[var(--card-line)] pt-5">
        <h3 id="readme-h" className="text-[13px] font-medium text-muted-foreground">
          From the README
        </h3>
        {readme ? (
          <div className="mt-1">
            <Markdown src={readme} re={re} />
          </div>
        ) : (
          <p className="mt-2 text-[14px] text-muted-foreground">{loaded ? "This repo has no README." : "Loading the README"}</p>
        )}
        <Button variant="outline" asChild className="mt-5 h-10 gap-1.5 rounded-full px-4 text-[14px] font-medium shadow-none">
          <a href={`${p.url}#readme`} target="_blank" rel="noreferrer">
            <ExternalLink className="size-4" aria-hidden />
            {readme ? "Read the rest on GitHub" : "Open on GitHub"}
          </a>
        </Button>
      </section>

      {filed}
    </article>
  )
}
