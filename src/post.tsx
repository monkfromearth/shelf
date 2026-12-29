import { useLayoutEffect, useRef, useState, type ComponentProps, type KeyboardEvent, type MouseEvent, type ReactNode } from "react"
import { Check, ExternalLink, Link2, PanelRight, Play } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { LangDot, PostSourceIcon } from "./icons"
import { avatarUrl, byLine, fmtDate, fmtStars, initials, isCr, isGh, isHn, isIg, isLi, isLink, isRd, isYt, postUrl, thumbUrl } from "./lib"
import { LinkCompactCard, LinkListCard, folderText, splitTranscript } from "./link"
import { Markdown } from "./markdown"
import { RepoCompactCard, RepoListCard } from "./repo"
import type { Article, Post, Src } from "./types"

/** What the lightbox needs: the images, which one, and whose post (for the alt text: "@handle" or a name). */
export type Box = { imgs: string[]; i: number; by: string; alt?: string; from?: HTMLElement | null }

/** Wrap search hits in <mark>. re has one capture group and the g flag. */
export function hl(s: string, re: RegExp | null, key: string): ReactNode[] {
  if (!re || !s) return [s]
  return s.split(re).map((part, i) => (i % 2 ? <mark key={`${key}-${i}`}>{part}</mark> : part))
}

const LINK = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'’”])|(@\w{1,15})/g

// Links show without the https://, the query string or the #fragment (the href keeps them),
// as one unbreakable piece cut by CSS with an ellipsis.
const shortUrl = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "").replace(/[?#].*$/, "")

const ELL = "…"
/** Drop trailing spaces and dots, so a cut never shows "free.…" or "....". */
export const trimEnd = (s: string) => s.replace(/[\s.…]+$/u, "")

/**
 * Post text: links and @handles clickable, search hits marked, line breaks kept.
 * limit: show only that many visible characters, then one ellipsis (Clamped works out the number).
 * li: a LinkedIn post, where "@name" is not an X handle, so it stays plain text.
 * plain: no links at all (a compact card is one big button), link labels still shortened.
 */
export function RichText({ text, re, limit, li, plain }: { text: string; re: RegExp | null; limit?: number; li?: boolean; plain?: boolean }) {
  const out: ReactNode[] = []
  let left = limit ?? Infinity
  let done = false
  // Take what still fits of one visible piece; the piece that hits the limit gets the ellipsis.
  const take = (s: string) => {
    if (s.length < left || (s.length === left && limit === undefined)) {
      left -= s.length
      return s
    }
    done = true
    const cut = s.slice(0, Math.max(0, left)) + ELL
    left = 0
    return cut
  }
  let last = 0
  let n = 0
  for (const m of text.matchAll(LINK)) {
    if (done) break
    const i = m.index ?? 0
    if (i > last) out.push(...hl(take(text.slice(last, i)), re, `t${n++}`))
    if (done) break
    if (m[1] && plain) {
      out.push(...hl(take(shortUrl(m[1])), re, `u${i}`))
    } else if (m[1]) {
      out.push(
        <a
          key={`l${i}`}
          href={m[1]}
          target="_blank"
          rel="noreferrer"
          title={m[1]}
          className="inline-block max-w-full overflow-hidden align-bottom text-ellipsis whitespace-nowrap text-foreground underline decoration-[#b5b5b5] underline-offset-2 hover:decoration-foreground"
        >
          {hl(take(shortUrl(m[1])), re, `u${i}`)}
        </a>,
      )
    } else if (li || plain) {
      out.push(...hl(take(m[2]), re, `m${i}`))
    } else {
      out.push(
        <a key={`h${i}`} href={`https://x.com/${m[2].slice(1)}`} target="_blank" rel="noreferrer" className="font-medium hover:underline">
          {hl(take(m[2]), re, `m${i}`)}
        </a>,
      )
    }
    last = i + m[0].length
  }
  if (!done && last < text.length) out.push(...hl(take(text.slice(last)), re, `t${n++}`))
  if (!done && limit !== undefined) out.push(ELL)
  return <>{out}</>
}

/**
 * Text cut to a few lines with one ellipsis. CSS line-clamp would add "…" after a full stop
 * ("free.…"), so the cut is measured here instead: a hidden copy of the text is trimmed
 * (binary search on visible characters) until it fits, trailing dots dropped, then shown.
 * clipped: the text is already a cut of a longer one, so it ends in an ellipsis even if it fits.
 */
export function Clamped({ text, re, open = false, lines = 4, clipped, onOver, li, plain }: { text: string; re: RegExp | null; open?: boolean; lines?: number; clipped?: boolean; onOver?: (v: boolean) => void; li?: boolean; plain?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const shown = open ? text : text.replace(/\n\s*\n+/g, "\n")
  const key = `${open}|${lines}|${clipped}|${re?.source ?? ""}|${shown}`
  const [fit, setFit] = useState<{ key: string; cut: number | null }>({ key: "", cut: null })
  const cut = fit.key === key ? fit.cut : null // stale: render the whole text, then measure it
  const measuredW = useRef(-1)

  // A new width (phone turned, window resized) means a new cut: render whole, measure again.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      if (measuredW.current >= 0 && Math.abs(e.contentRect.width - measuredW.current) > 1) setFit((f) => ({ ...f, key: "" }))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || fit.key === key) return
    measuredW.current = el.clientWidth
    const c = open ? null : measure(el, lines, !!clipped)
    setFit({ key, cut: c })
    if (!open) onOver?.(c !== null)
  })

  return (
    <div ref={ref} className={`whitespace-pre-line [overflow-wrap:anywhere] ${open ? "" : "overflow-hidden"}`} style={open ? undefined : { maxHeight: `${lines}lh` }}>
      <RichText text={shown} re={re} limit={cut ?? undefined} li={li} plain={plain} />
    </div>
  )
}

/** How many visible characters fit in `lines` lines, or null when the whole text fits. */
function measure(el: HTMLElement, lines: number, clipped: boolean): number | null {
  const cs = getComputedStyle(el)
  const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5
  const max = lh * lines + 2
  const full = el.textContent ?? ""
  if (el.scrollHeight <= max) return clipped ? trimEnd(full).length : null

  const copy = el.cloneNode(true) as HTMLElement
  copy.setAttribute("aria-hidden", "true")
  copy.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;left:0;top:0;width:${el.clientWidth}px;max-height:none`
  el.parentElement!.appendChild(copy)
  const nodes: Text[] = []
  const walk = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) nodes.push(walk.currentNode as Text)
  const orig = nodes.map((t) => t.data)
  // Show the first k visible characters plus one ellipsis in the copy; does it fit?
  const fits = (k: number) => {
    let left = k
    let end = 0
    nodes.forEach((t, i) => {
      const s = orig[i]
      t.data = s.slice(0, Math.max(0, Math.min(s.length, left)))
      if (left > 0) end = i
      left -= s.length
    })
    if (nodes.length) nodes[end].data += ELL
    return copy.scrollHeight <= max
  }
  const kept = (k: number) => trimEnd(full.slice(0, k)).length
  let lo = 0
  let hi = full.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (fits(kept(mid))) lo = mid
    else hi = mid - 1
  }
  copy.remove()
  // End on a whole word when one is close.
  const sp = full.slice(0, lo).search(/\s\S*$/)
  return kept(sp > 0 && lo - sp < 24 ? sp : lo)
}

/**
 * Round photo, or the initials on neutral grey when there is no photo (or it fails to load).
 * square: a GitHub organisation's picture, drawn with rounded corners the way GitHub does.
 */
export function Face({ name, handle, av, src, size = "md", square, className = "" }: { name: string; handle: string; av?: 1; src?: Src; size?: "xs" | "sm" | "md" | "lg"; square?: boolean; className?: string }) {
  const box = { xs: "size-5", sm: "size-6", md: "size-9", lg: "size-11" }[size]
  const txt = { xs: "text-[8.5px]", sm: "text-[9.5px]", md: "text-[12.5px]", lg: "text-[14px]" }[size]
  const round = square ? (size === "lg" || size === "md" ? "rounded-lg" : "rounded-md") : ""
  return (
    <Avatar aria-hidden className={`${box} ${round} ${className}`}>
      {av && <AvatarImage src={avatarUrl(handle, src)} alt="" loading="lazy" />}
      <AvatarFallback className={`bg-[#e6e6e6] font-semibold text-[#3a3a3a] ${txt} ${square ? "rounded-none" : ""}`}>{initials(name, handle)}</AvatarFallback>
    </Avatar>
  )
}

/** "Video", "Reel" or "+3" on a picture's corner. */
export function Mark({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[12px] font-medium text-white">
      {children}
    </span>
  )
}

/**
 * Images the way X lays them out, in one rounded frame: 1 full width, 2 side by side,
 * 3 = one tall on the left and two stacked, 4 = 2 x 2. More than 4: the fourth shows "+n".
 */
export function MediaGrid({ imgs, by, alt, video, small, tall, onOpen }: { imgs: string[]; by: string; alt?: string; video?: boolean; small?: boolean; tall?: boolean; onOpen: (i: number, from: HTMLElement) => void }) {
  const n = imgs.length
  const extra = n - 4
  const frame = n === 1 ? "" : `grid grid-cols-2 gap-0.5 ${n >= 3 ? "grid-rows-2" : ""} ${small ? "aspect-[2/1]" : "aspect-[16/10]"}`
  return (
    <div className={`mt-4 overflow-hidden rounded-xl border border-[var(--card-line)] bg-[var(--soft)] ${frame}`}>
      {imgs.slice(0, 4).map((im, i) => {
        const label = (n === 1 ? alt || `Image from ${by}` : `Image ${i + 1} of ${n} from ${by}`) + (i === 3 && extra > 0 ? `, and ${extra} more` : "")
        return (
          <button
            key={im}
            type="button"
            onClick={(e) => onOpen(i, e.currentTarget)}
            className={`media-btn relative block min-h-0 w-full cursor-zoom-in overflow-hidden ${n === 3 && i === 0 ? "row-span-2" : ""}`}
          >
            <img
              src={thumbUrl(im)}
              alt={label}
              loading="lazy"
              decoding="async"
              className={n === 1 ? `block h-auto w-full object-cover ${small ? "max-h-[280px]" : tall ? "max-h-[640px]" : "max-h-[380px]"}` : "block size-full object-cover"}
            />
            {i === 3 && extra > 0 && (
              <span aria-hidden className="absolute inset-0 grid place-items-center bg-black/50 text-xl font-semibold text-white">
                +{extra}
              </span>
            )}
            {video && i === 0 && (
              <Mark>
                <Play className="size-3 fill-current" /> Video
              </Mark>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** An X Article: cover, title, then the body when it is open (the side panel), else a short preview. */
export function ArticleBlock({ a, body, open, re, small, handle, onImage }: { a: Article; body?: string; open: boolean; re: RegExp | null; small?: boolean; handle: string; onImage: (b: Box) => void }) {
  return (
    <div className="mt-3">
      {a.cover && <MediaGrid imgs={[a.cover]} by={`@${handle}`} alt={`Cover of the article ${a.title}`} small={small} onOpen={(_, from) => onImage({ imgs: [a.cover!], i: 0, by: `@${handle}`, alt: a.title, from })} />}
      <p className={`mt-3 leading-snug font-semibold ${small ? "text-[15px]" : "text-[18px]"}`}>{hl(a.title, re, "at")}</p>
      {open && body ? (
        <div className="mt-2">
          <Markdown src={body} re={re} />
        </div>
      ) : (
        a.preview && (
          <div className={`mt-1 text-[#3d3d3d] ${small ? "text-[14px] leading-6" : "text-[15px] leading-[1.6]"}`}>
            {/* X cuts the preview mid-sentence; then it ends in an ellipsis even when it fits. */}
            <Clamped text={a.preview} re={re} open={open} lines={3} clipped={!/[.!?…"”')\]]$/u.test(a.preview.trim())} />
            {open && !body && <span className="block pt-2 text-[13px] text-muted-foreground">Loading the article</span>}
          </div>
        )
      )}
    </div>
  )
}

/** A round ghost icon button with a tooltip; the label is also its accessible name. */
export function IconBtn({ label, children, className = "", ...props }: { label: string } & ComponentProps<typeof Button>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} className={`size-10 rounded-full text-[#5c5c5c] hover:bg-[#f0f0f0] hover:text-foreground md:size-9 ${className}`} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  )
}

export async function copyText(s: string) {
  try {
    await navigator.clipboard.writeText(s)
  } catch {
    const t = document.createElement("textarea")
    t.value = s
    t.style.cssText = "position:fixed;opacity:0"
    document.body.appendChild(t)
    t.select()
    document.execCommand("copy")
    t.remove()
  }
}

/** Copy-link button that says "Link copied" for a moment. */
export function CopyBtn({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <IconBtn
      label={copied ? "Link copied" : "Copy link"}
      onClick={async () => {
        await copyText(url)
        setCopied(true)
        setTimeout(() => setCopied(false), 1600)
      }}
    >
      {copied ? <Check /> : <Link2 />}
    </IconBtn>
  )
}

/** Who wrote it: name, then @handle on X (when it differs from the name). */
function Who({ p, re, id }: { p: Post; re: RegExp | null; id?: string }) {
  const sameName = isLi(p) || !p.author || p.author.toLowerCase() === p.handle.toLowerCase()
  return (
    <span className="flex min-w-0 items-baseline gap-1.5">
      <span id={id} className="min-w-0 shrink-0 truncate font-semibold max-w-[70%]">
        {hl(p.author || `@${p.handle}`, re, "a")}
      </span>
      {!sameName && <span className="min-w-0 shrink truncate text-muted-foreground">@{hl(p.handle, re, "h")}</span>}
    </span>
  )
}

/** A click on the card body, not on a link, a button or selected text. */
const cardClick = (e: MouseEvent) => !(e.target as HTMLElement).closest("a, button") && !getSelection()?.toString()

/**
 * List view: one roomy card. The text is cut to six lines; a click anywhere that is not a link
 * opens the whole post in the side panel (so does Enter on a card that j/k moved to).
 */
export function ListCard({
  p,
  idx,
  total,
  re,
  topic,
  onTopic,
  onImage,
  onOpen,
  summaries,
  inTopic,
  active,
}: {
  p: Post
  idx: number
  total: number
  re: RegExp | null
  inTopic?: boolean
  topic?: { slug: string; label: string }
  onTopic: (slug: string, sub?: string) => void
  onImage: (b: Box) => void
  onOpen: (p: Post) => void
  summaries?: boolean
  active?: boolean
}) {
  if (isGh(p)) return <RepoListCard p={p} idx={idx} total={total} re={re} topic={topic} inTopic={inTopic} onTopic={onTopic} onOpen={onOpen} summaries={summaries} active={active} />
  if (isLink(p)) return <LinkListCard p={p} idx={idx} total={total} re={re} topic={topic} inTopic={inTopic} onTopic={onTopic} onOpen={onOpen} summaries={summaries} active={active} />
  const url = postUrl(p)
  const id = `p${p.id}`
  const li = isLi(p)
  const by = byLine(p)
  const site = li ? "LinkedIn" : "X"
  // The gist shows when it adds something (little or no text), or when summaries are on.
  const showGist = !!p.gist && (summaries || p.text.trim().length < 60)
  const empty = !p.text && !p.imgs && !p.quote && !p.art && !p.card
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
      data-url={url}
      tabIndex={-1}
      aria-labelledby={p.date ? `${id}-n ${id}-d` : `${id}-n`}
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
        <Face name={p.author} handle={p.handle} av={p.av} src={p.src} />
        <div className="min-w-0 flex-1 text-[15px] leading-5">
          <div className="flex min-w-0 items-center justify-between gap-3">
            <h2 className="min-w-0 flex-1">
              <Who p={p} re={re} id={`${id}-n`} />
            </h2>
            <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[11.5px] text-muted-foreground tnum">
              <PostSourceIcon p={p} className="size-3.5 shrink-0 text-[#73706a]" />
              {p.date && (
                <time id={`${id}-d`} dateTime={p.date} title="Date the post was written">
                  {fmtDate(p.date)}
                </time>
              )}
            </span>
          </div>
          {li && p.headline && <p className="mt-0.5 truncate text-[13px] leading-5 text-muted-foreground">{hl(p.headline, re, "hd")}</p>}
        </div>
      </header>

      {showGist && <p className="mt-3 text-[14px] leading-snug text-muted-foreground [text-wrap:pretty]">{hl(p.gist ?? "", re, "g")}</p>}

      {p.text && (
        <div className="mt-3 text-[16px] leading-[1.6]">
          <Clamped text={p.text} re={re} lines={6} clipped={!!p.more} li={li} />
        </div>
      )}
      {empty && <p className="mt-3 text-[14px] text-muted-foreground">The text of this post was not saved. Open it on {site} to read it.</p>}

      {p.imgs && <MediaGrid imgs={p.imgs} by={by} alt={p.gist} video={!!p.video} onOpen={(i, from) => onImage({ imgs: p.imgs!, i, by, alt: p.gist, from })} />}

      {p.card && (
        p.card.u ? (
          <a
            href={p.card.u}
            target="_blank"
            rel="noreferrer"
            className="mt-4 block rounded-xl border border-[var(--card-line)] px-4 py-3 text-[14px] leading-5 transition-colors hover:border-[#bdbdbd] hover:bg-[#faf9f5]"
          >
            <p className="font-medium [overflow-wrap:anywhere]">{hl(p.card.t, re, "ct")}</p>
            {p.card.d && <p className="mt-1 line-clamp-2 text-[13px] text-[#555]">{hl(p.card.d, re, "cd")}</p>}
            {p.card.s && <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground">{hl(p.card.s, re, "cs")}</p>}
          </a>
        ) : (
          <div className="mt-4 rounded-xl border border-[var(--card-line)] px-4 py-3 text-[14px] leading-5">
            <p className="font-medium [overflow-wrap:anywhere]">{hl(p.card.t, re, "ct")}</p>
            {p.card.d && <p className="mt-1 line-clamp-2 text-[13px] text-[#555]">{hl(p.card.d, re, "cd")}</p>}
            {p.card.s && <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground">{hl(p.card.s, re, "cs")}</p>}
          </div>
        )
      )}

      {p.art && <ArticleBlock a={p.art} open={false} re={re} handle={p.handle} onImage={onImage} />}

      {p.quote && (
        <div className="mt-4 rounded-xl border border-[var(--card-line)] px-4 pt-3 pb-3.5">
          <div className="flex min-w-0 items-center gap-2 text-[14px] leading-5">
            <Face name={p.quote.author} handle={p.quote.handle} av={p.quote.av} size="xs" />
            <span className="min-w-0 shrink truncate font-semibold">{hl(p.quote.author, re, "qa")}</span>
            {p.quote.handle && <span className="min-w-0 shrink-[2] truncate text-muted-foreground">@{hl(p.quote.handle, re, "qh")}</span>}
          </div>
          {p.quote.text && (
            <div className="mt-1.5 text-[14.5px] leading-[1.55] text-[#2b2b2b]">
              <Clamped text={p.quote.text} re={re} lines={3} />
            </div>
          )}
          {p.quote.art && <p className="mt-2 text-[14.5px] font-semibold">{hl(p.quote.art.title, re, "qat")}</p>}
          {p.quote.imgs && <MediaGrid imgs={p.quote.imgs} by={`@${p.quote.handle}`} small onOpen={(i, from) => onImage({ imgs: p.quote!.imgs!, i, by: `@${p.quote!.handle}`, from })} />}
        </div>
      )}

      {/* One quiet row: where it is filed on the left, actions on the right. */}
      <footer className="mt-3 flex items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-x-1.5 text-[13px] text-muted-foreground">
          {/* Inside a topic only the subtopic shows; the title already names the topic. */}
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
          <IconBtn label="Read the whole post" onClick={() => onOpen(p)}>
            <PanelRight />
          </IconBtn>
          <IconBtn label={`Open on ${site}`} asChild>
            <a href={url} target="_blank" rel="noreferrer">
              <ExternalLink />
            </a>
          </IconBtn>
          <CopyBtn url={url} />
        </div>
      </footer>
    </article>
  )
}

/** The first picture a post has: its own, the article cover, then the quoted post's. */
export const coverOf = (p: Post) => p.imgs?.[0] ?? p.art?.cover ?? p.quote?.imgs?.[0] ?? p.quote?.art?.cover
const imgCount = (p: Post) => p.imgs?.length ?? 0
/** The words a compact card shows when the post has no text of its own. */
const bodyOf = (p: Post) => p.text || p.art?.title || p.quote?.text || p.card?.t || ""

/**
 * Compact card for the grid and the topic shelves: picture first when there is one, the gist as
 * its title, then a few lines and who wrote it. The whole card is one button (stretched over it).
 * shelf: fixed size for a horizontal row (the text-only card shows more lines to fill it).
 */
export function CompactCard({ p, idx, total, re, onOpen, shelf, active }: { p: Post; idx?: number; total?: number; re: RegExp | null; onOpen: (p: Post) => void; shelf?: boolean; active?: boolean }) {
  if (isGh(p)) return <RepoCompactCard p={p} idx={idx} total={total} re={re} onOpen={onOpen} shelf={shelf} active={active} />
  if (isLink(p)) return <LinkCompactCard p={p} idx={idx} total={total} re={re} onOpen={onOpen} shelf={shelf} active={active} />
  const cover = coverOf(p)
  const n = imgCount(p)
  const id = `${shelf ? "s" : "p"}${p.id}`
  const title = p.gist || p.art?.title || bodyOf(p).slice(0, 90)
  const body = bodyOf(p)
  // A shelf card with a picture is the picture, the title and who; a text-only one fills with lines.
  const lines = shelf ? (cover ? 0 : 7) : 3
  // Under a shelf heading (h2) a card is h3; in the grid, under the page title (h1), it is h2.
  const H = shelf ? "h3" : "h2"
  return (
    <article
      id={shelf ? undefined : id}
      data-post={shelf ? undefined : ""}
      data-i={idx}
      data-url={postUrl(p)}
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
      } ${shelf ? "h-[268px] w-[236px] shrink-0 snap-start sm:w-[252px]" : "scroll-mt-24"}`}
    >
      {cover && (
        <div className={`relative shrink-0 overflow-hidden bg-[var(--soft)] ${shelf ? "h-[140px]" : ""}`}>
          <img src={thumbUrl(cover)} alt="" loading="lazy" decoding="async" className={`block w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${shelf ? "h-full" : "h-auto max-h-[300px] min-h-[120px] sm:max-h-[420px]"}`} />
          {p.video ? (
            <Mark>
              <Play className="size-3 fill-current" /> Video
            </Mark>
          ) : n > 1 ? (
            <Mark>{n} images</Mark>
          ) : null}
        </div>
      )}
      <div className={`flex min-h-0 flex-1 flex-col ${shelf ? "px-3.5 pt-3 pb-3" : "px-4 pt-3.5 pb-3.5"}`}>
        <H id={`${id}-t`} className={`font-semibold text-foreground ${shelf ? "text-[14px] leading-[1.35]" : "text-[15px] leading-[1.35]"}`}>
          <button type="button" onClick={() => onOpen(p)} className="block w-full cursor-pointer text-left outline-none after:absolute after:inset-0 after:rounded-xl after:content-['']">
            <span className={shelf && cover ? "line-clamp-3" : "line-clamp-2"}>{hl(title, re, "g")}</span>
          </button>
        </H>
        {lines > 0 && body && body !== title && (
          <div className={`mt-1.5 text-[#4a4a4a] ${shelf ? "text-[13.5px] leading-[1.5]" : "text-[14px] leading-[1.5]"}`}>
            <Clamped text={body} re={re} lines={lines} clipped={!!p.more} li={isLi(p)} plain />
          </div>
        )}
        <div className={`flex min-w-0 items-center gap-2 text-[12px] text-muted-foreground ${shelf ? "mt-auto pt-2.5" : "mt-3"}`}>
          <Face name={p.author} handle={p.handle} av={p.av} src={p.src} size="xs" />
          <span className="min-w-0 flex-1 truncate">{p.author || `@${p.handle}`}</span>
          <PostSourceIcon p={p} className="size-3 shrink-0 text-[#73706a]" />
          {p.date && (
            <time dateTime={p.date} className="shrink-0 font-mono text-[11px] tnum">
              {/* This year: "12 Mar". Older: "12 Mar 2025", or "12 Mar ’25" on a narrow shelf card so the name has room. */}
              {fmtDate(p.date).replace(/ (\d{4})$/, (y, n: string) => (p.date.startsWith(String(new Date().getFullYear())) ? "" : shelf ? ` ’${n.slice(2)}` : y))}
            </time>
          )}
        </div>
      </div>
    </article>
  )
}

/** One-line title for the Compact scan view and Browse topic previews. */
export function itemTitle(p: Post): string {
  if (isGh(p)) return p.gist || p.text || `${p.handle}/${p.title ?? ""}`
  if (isLink(p)) return p.title || p.gist || p.handle
  return p.gist || p.art?.title || bodyOf(p).replace(/\s+/g, " ").trim().slice(0, 140) || p.author || `@${p.handle}`
}

/**
 * Dense 1-2 line row for Compact scan mode: fast triaging of search results, Chrome bookmarks,
 * HN favorites, GitHub stars, and mixed topic lists, paired smoothly with the split-pane reader.
 */
export function CompactRow({
  p,
  idx,
  total,
  re,
  topic,
  inTopic,
  onOpen,
  active,
}: {
  p: Post
  idx: number
  total: number
  re: RegExp | null
  topic?: { slug: string; label: string }
  inTopic?: boolean
  onOpen: (p: Post) => void
  active?: boolean
}) {
  const id = `p${p.id}`
  const cover = coverOf(p)
  const gh = isGh(p)
  const hn = isHn(p)
  const ig = isIg(p)
  const cr = isCr(p)
  const yt = isYt(p)
  const rd = isRd(p)
  const hasTr = ig && (!!splitTranscript(p.text).transcript || /\bTranscript:/i.test(p.text))
  const shortD = p.date ? fmtDate(p.date).replace(/ (\d{4})$/, (_, n: string) => (p.date.startsWith(String(new Date().getFullYear())) ? "" : ` ’${n.slice(2)}`)) : ""
  const title = gh ? `${p.handle}/${p.title ?? ""}` : itemTitle(p)
  const subtitle = gh ? p.gist || p.text : ""
  return (
    <article
      id={id}
      data-post=""
      data-i={idx}
      data-url={postUrl(p)}
      tabIndex={-1}
      aria-posinset={idx + 1}
      aria-setsize={total}
      aria-labelledby={`${id}-t`}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget) {
          e.preventDefault()
          onOpen(p)
        }
      }}
      className={`post-card group relative flex cursor-pointer items-center gap-3 scroll-mt-24 px-3.5 py-2.5 transition-colors sm:px-4 ${
        active ? "bg-[#f3f1ea] shadow-[inset_3px_0_0_#181715]" : "bg-white hover:bg-[#faf9f5]"
      }`}
    >
      <span
        aria-hidden
        className={`grid size-7 shrink-0 place-items-center rounded-lg transition-colors ${active ? "bg-foreground text-white" : "bg-[#f2f0e9] text-[#55524b] group-hover:bg-[#eae7de]"}`}
      >
        <PostSourceIcon p={p} className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <h2 id={`${id}-t`} className="min-w-0 truncate text-[14px] leading-5 font-medium text-foreground">
            <button type="button" onClick={() => onOpen(p)} className="block w-full cursor-pointer truncate text-left outline-none after:absolute after:inset-0 after:content-['']">
              {hl(title, re, "t")}
            </button>
          </h2>
          {hn && p.pts ? (
            <span className="shrink-0 rounded bg-[#fff2e8] px-1.5 py-px font-mono text-[10.5px] font-medium text-[#b94709] tnum">▲ {p.pts}</span>
          ) : null}
          {rd && p.pts ? (
            <span className="shrink-0 rounded bg-[#fff1ec] px-1.5 py-px font-mono text-[10.5px] font-medium text-[#c93800] tnum">▲ {p.pts}</span>
          ) : null}
          {gh && p.lang ? (
            <span className="hidden shrink-0 items-center gap-1 font-mono text-[11px] text-[#4a463f] sm:inline-flex">
              <LangDot lang={p.lang} />
              {p.lang}
            </span>
          ) : null}
          {ig && hasTr ? (
            <span className="hidden shrink-0 rounded bg-[#f1efe8] px-1.5 py-px text-[10.5px] font-medium text-[#4a463f] sm:inline-flex">Transcript</span>
          ) : null}
          {yt && p.pltype ? (
            <span className="hidden shrink-0 rounded bg-[#fdeceb] px-1.5 py-px text-[10.5px] font-medium text-[#a31616] sm:inline-flex">{p.pltype}</span>
          ) : null}
          {yt && p.vids ? (
            <span className="hidden shrink-0 rounded bg-[#f1efe8] px-1.5 py-px font-mono text-[10.5px] font-medium text-[#4a463f] tnum sm:inline-flex">{p.vids}</span>
          ) : null}
        </div>
        <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] leading-4 text-muted-foreground">
          <span className={`truncate ${cr || hn || rd ? "font-mono text-[11.5px]" : ""}`}>
            {gh ? subtitle || fmtStars(p.stars ?? 0) : cr || hn || rd ? p.handle : ig ? `@${p.handle}` : p.author || `@${p.handle}`}
          </span>
          {gh && p.stars !== undefined && (
            <>
              <span aria-hidden className="shrink-0">·</span>
              <span className="shrink-0 font-mono text-[11px] tnum">{fmtStars(p.stars)}</span>
            </>
          )}
          {cr && p.folder && (
            <>
              <span aria-hidden className="hidden shrink-0 sm:inline">·</span>
              <span className="hidden min-w-0 truncate sm:inline">{folderText(p.folder)}</span>
            </>
          )}
          {!inTopic && topic && (
            <>
              <span aria-hidden className="hidden shrink-0 md:inline">·</span>
              <span className="hidden shrink-0 truncate md:inline">{topic.label}</span>
            </>
          )}
        </div>
      </div>
      {cover && (
        <img
          src={thumbUrl(cover)}
          alt=""
          loading="lazy"
          decoding="async"
          className="hidden h-8 w-11 shrink-0 rounded-md border border-[var(--card-line)] bg-[var(--soft)] object-cover sm:block"
        />
      )}
      {shortD && (
        <time dateTime={p.date} className="shrink-0 font-mono text-[11px] text-muted-foreground tnum">
          {shortD}
        </time>
      )}
    </article>
  )
}
