import { useEffect, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react"
import { Check, Copy, ExternalLink, PanelRight, Play } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SourceIcon } from "./icons"
import { fmtDate, gmailUrl, postUrl, thumbUrl } from "./lib"
import { Clamped, CopyBtn, IconBtn, Mark, MediaGrid, copyText, hl, type Box } from "./post"
import { splitTranscript } from "./transcript"
import type { Post } from "./types"

export { splitTranscript } from "./transcript"

/*
 * Chrome bookmarks, Hacker News favorites, Instagram saves, YouTube playlists, and newsletters.
 * Each is rendered with its own source glyph, crisp metadata (folder path, HN points/comments,
 * IG reel/transcript info, playlist badges, or newsletter date), and structured detail view
 * (separated IG captions and transcripts; lazy-loaded full newsletter text).
 */

/** Who the card names: @handle on Instagram, the channel/sender on YouTube/newsletters, else the domain (in mono). */
export const whoOf = (p: Post) => (p.src === "ig" ? `@${p.handle}` : p.src === "nl" || p.src === "yt" ? p.author : p.handle)
export const monoWho = (p: Post) => p.src !== "ig" && p.src !== "nl" && p.src !== "yt"

/** "Development/Databases" as the page shows it: "Development / Databases". */
export const folderText = (f?: string) => (f ? f.split("/").join(" / ") : "")
/** "12 Mar", the year kept outside the current year (compact cards). */
const shortDate = (d: string) => fmtDate(d).replace(/ \d{4}$/, (y) => (d.startsWith(String(new Date().getFullYear())) ? "" : y))

const cardClick = (e: MouseEvent) => !(e.target as HTMLElement).closest("a, button") && !getSelection()?.toString()

const sameText = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase()

/** True when an IG caption has real words, not just hashtags/emojis. */
const hasWords = (s: string) => s.replace(/#\S+/g, "").replace(/[^\p{L}\p{N}]+/gu, "").length >= 12

/** Best preview body for an IG card: prefer a meaningful caption, else transcript excerpt. */
function igPreview(p: Post): { body: string; hasTranscript: boolean } {
  const { caption, transcript } = splitTranscript(p.text)
  const hasTranscript = !!transcript || /\bTranscript:/i.test(p.text)
  if (caption && hasWords(caption)) return { body: caption, hasTranscript }
  if (transcript) return { body: transcript, hasTranscript }
  return { body: caption, hasTranscript }
}

export const openLabel = (p: Post, url: string) =>
  p.src === "hn" && p.hn === url ? "Open on HN" : p.src === "rd" && (!p.rd || p.rd === url) ? "Open on Reddit" : p.src === "ig" ? "Open on Instagram" : p.src === "yt" ? "Open on YouTube" : p.src === "nl" && url === gmailUrl(p) ? "Open in Gmail" : "Open page"

/** When it was added and where it is filed (or HN points/comments, or IG reel/transcript info). */
function Added({ p, short, interactive, hasTranscript, className = "" }: { p: Post; short?: boolean; interactive?: boolean; hasTranscript?: boolean; className?: string }) {
  if (p.src === "hn") {
    const url = postUrl(p)
    const linkComments = interactive && p.hn && p.hn !== url
    return (
      <p className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground tnum ${className}`}>
        {p.pts ? (
          <span className="inline-flex items-center gap-0.5 rounded-md bg-[#fff2e8] px-1.5 py-0.5 font-mono text-[11.5px] font-medium whitespace-nowrap text-[#b94709]">
            <span aria-hidden className="text-[9.5px]">▲</span>
            {p.pts}
          </span>
        ) : null}
        {p.cmts ? (
          linkComments ? (
            <a href={p.hn} target="_blank" rel="noreferrer" className="font-mono text-[11.5px] whitespace-nowrap underline decoration-[#d0ccc2] underline-offset-2 hover:text-foreground hover:decoration-foreground">
              {p.cmts} comments
            </a>
          ) : (
            <span className="font-mono text-[11.5px] whitespace-nowrap">{p.cmts} comments</span>
          )
        ) : null}
        {p.cmts && p.date ? <span aria-hidden>·</span> : null}
        {p.date ? (
          <time dateTime={p.date} className="font-mono text-[11.5px] whitespace-nowrap">
            {short ? shortDate(p.date) : fmtDate(p.date)}
          </time>
        ) : null}
      </p>
    )
  }
  if (p.src === "rd") {
    const url = postUrl(p)
    const threadUrl = p.rd || url
    const linkComments = interactive && threadUrl && threadUrl !== url
    return (
      <p className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground tnum ${className}`}>
        {p.pts ? (
          <span className="inline-flex items-center gap-0.5 rounded-md bg-[#fff1ec] px-1.5 py-0.5 font-mono text-[11.5px] font-medium whitespace-nowrap text-[#c93800]">
            <span aria-hidden className="text-[9.5px]">▲</span>
            {p.pts}
          </span>
        ) : null}
        {p.cmts ? (
          linkComments ? (
            <a href={threadUrl} target="_blank" rel="noreferrer" className="font-mono text-[11.5px] whitespace-nowrap underline decoration-[#d0ccc2] underline-offset-2 hover:text-foreground hover:decoration-foreground">
              {p.cmts} comments
            </a>
          ) : (
            <span className="font-mono text-[11.5px] whitespace-nowrap">{p.cmts} comments</span>
          )
        ) : null}
        {p.cmts && p.date ? <span aria-hidden>·</span> : null}
        {p.date ? (
          <time dateTime={p.date} className="font-mono text-[11.5px] whitespace-nowrap">
            {short ? shortDate(p.date) : fmtDate(p.date)}
          </time>
        ) : null}
      </p>
    )
  }
  if (p.src === "yt") {
    return (
      <p className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground ${className}`}>
        {p.pltype ? (
          <span className="inline-flex shrink-0 items-center rounded-md bg-[#fdeceb] px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-[#a31616]">{p.pltype}</span>
        ) : null}
        {p.vids ? (
          <span className="inline-flex shrink-0 items-center rounded-md bg-[#f1efe8] px-1.5 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap text-[#4a463f] tnum">{p.vids}</span>
        ) : null}
      </p>
    )
  }
  if (p.src === "nl") {
    return (
      <p className={`flex min-w-0 items-baseline gap-x-1.5 text-muted-foreground ${className}`}>
        {p.date && (
          <time dateTime={p.date} className="shrink-0 font-mono text-[11.5px] whitespace-nowrap tnum">
            received {short ? shortDate(p.date) : fmtDate(p.date)}
          </time>
        )}
      </p>
    )
  }
  if (p.src === "ig") {
    return (
      <p className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground ${className}`}>
        {p.date && (
          <time dateTime={p.date} className="shrink-0 font-mono text-[11.5px] whitespace-nowrap tnum">
            saved {short ? shortDate(p.date) : fmtDate(p.date)}
          </time>
        )}
        {hasTranscript ? (
          <span className="inline-flex shrink-0 items-center rounded-md bg-[#f1efe8] px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-[#4a463f]">Transcript</span>
        ) : p.video ? (
          <span className="inline-flex shrink-0 items-center rounded-md bg-[#f1efe8] px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-[#4a463f]">Reel</span>
        ) : null}
      </p>
    )
  }
  const folder = folderText(p.folder)
  return (
    <p className={`flex min-w-0 items-baseline gap-x-1.5 text-muted-foreground ${className}`}>
      {p.date && (
        <time dateTime={p.date} className="shrink-0 font-mono text-[11.5px] whitespace-nowrap tnum">
          added {short ? shortDate(p.date) : fmtDate(p.date)}
        </time>
      )}
      {p.date && folder && (
        <span aria-hidden className="shrink-0">
          ·
        </span>
      )}
      {folder && (
        <span className="min-w-0 truncate text-[12.5px]" title={folder}>
          <span className="sr-only">in folder </span>
          {folder}
        </span>
      )}
    </p>
  )
}

/** List view: the roomy page/link/reel card, with the same frame and footer as a post card. */
export function LinkListCard({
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
  const url = postUrl(p)
  const img = p.imgs?.[0]
  const ig = p.src === "ig" ? igPreview(p) : null
  const bodyText = ig ? ig.body : p.text
  const showGist = !!p.gist && !sameText(p.gist, p.title) && (summaries || bodyText.trim().length < 40)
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
      {/* Title and description on the left, the picture on the right; on a phone the description
          takes the full width under them. */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4">
        <div className="min-w-0">
          <p className="flex min-w-0 items-center gap-1.5 text-[12.5px] leading-5 text-muted-foreground">
            <SourceIcon src={p.src} className="size-3.5 shrink-0 text-[#66625b]" />
            <span className={`truncate ${monoWho(p) ? "font-mono text-[12px]" : ""}`}>{hl(whoOf(p), re, "d")}</span>
          </p>
          <h2 id={`${id}-n`} className="mt-1 text-[17px] leading-[1.35] font-semibold [overflow-wrap:anywhere]">
            {hl(p.title ?? p.handle, re, "n")}
          </h2>
        </div>
        {img && (
          <div className="relative mt-1 h-[72px] w-[96px] overflow-hidden rounded-lg border border-[var(--card-line)] bg-[var(--soft)] sm:row-span-3 sm:h-[90px] sm:w-[136px]">
            <img src={thumbUrl(img)} alt="" loading="lazy" decoding="async" className="block size-full object-cover" />
            {p.video && (
              <span aria-hidden className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-0.5 rounded bg-black/75 px-1.5 py-0.5 text-[10.5px] font-medium text-white">
                <Play className="size-2.5 fill-current" />
                {p.src === "ig" ? "Reel" : "Video"}
              </span>
            )}
          </div>
        )}
        {bodyText && (
          <div className={`mt-2.5 text-[15.5px] leading-[1.55] text-[#333] ${img ? "col-span-2 sm:col-span-1" : "col-span-2"}`}>
            <Clamped text={bodyText} re={re} lines={3} clipped={!!p.more && !ig?.hasTranscript} plain />
          </div>
        )}
        {showGist && (
          <p className={`text-[14px] leading-snug text-muted-foreground [text-wrap:pretty] ${bodyText ? "mt-2" : "mt-2.5"} ${img ? "col-span-2 sm:col-span-1" : "col-span-2"}`}>{hl(p.gist ?? "", re, "g")}</p>
        )}
      </div>

      <Added p={p} interactive hasTranscript={ig?.hasTranscript} className="mt-3 text-[13px] leading-6" />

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
          <IconBtn label="Show details" onClick={() => onOpen(p)}>
            <PanelRight />
          </IconBtn>
          {url && (
            <>
              <IconBtn label={openLabel(p, url)} asChild>
                <a href={url} target="_blank" rel="noreferrer">
                  <ExternalLink />
                </a>
              </IconBtn>
              <CopyBtn url={url} />
            </>
          )}
        </div>
      </footer>
    </article>
  )
}

/**
 * Grid and shelf: the picture on top when the page has one, then source icon + domain/handle,
 * title, a few lines and the added line. The whole card is one button (stretched over it).
 */
export function LinkCompactCard({ p, idx, total, re, onOpen, shelf, active }: { p: Post; idx?: number; total?: number; re: RegExp | null; onOpen: (p: Post) => void; shelf?: boolean; active?: boolean }) {
  const id = `${shelf ? "s" : "p"}${p.id}`
  const H = shelf ? "h3" : "h2"
  const img = p.imgs?.[0]
  const ig = p.src === "ig" ? igPreview(p) : null
  const rawBody = ig ? ig.body : p.text
  const body = rawBody || (!sameText(p.gist, p.title) ? p.gist ?? "" : "")
  // A shelf card with a picture is the picture, the title and the added line; without, it fills with lines.
  const lines = shelf ? (img ? 0 : 4) : 3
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
      {img && (
        <div className={`relative shrink-0 overflow-hidden border-b border-[var(--card-line)] bg-[var(--soft)] ${shelf ? "h-[128px]" : "aspect-[1.91/1]"}`}>
          <img src={thumbUrl(img)} alt="" loading="lazy" decoding="async" className="block size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
          {p.video && (
            <Mark>
              <Play className="size-3 fill-current" /> {p.src === "ig" ? "Reel" : "Video"}
            </Mark>
          )}
        </div>
      )}
      <div className={`flex min-h-0 flex-1 flex-col ${shelf ? "px-3.5 pt-3 pb-3" : "px-4 pt-3.5 pb-3.5"}`}>
        <p className="flex min-w-0 items-center gap-1.5 text-[12px] leading-5 text-muted-foreground">
          <SourceIcon src={p.src} className="size-3 shrink-0 text-[#66625b]" />
          <span className={`truncate ${monoWho(p) ? "font-mono text-[11.5px]" : ""}`}>{hl(whoOf(p), re, "d")}</span>
        </p>
        <H id={`${id}-t`} className={`mt-0.5 font-semibold text-foreground ${shelf ? "text-[14px] leading-[1.35]" : "text-[15px] leading-[1.35]"}`}>
          <button type="button" onClick={() => onOpen(p)} className="block w-full cursor-pointer text-left outline-none after:absolute after:inset-0 after:rounded-xl after:content-['']">
            <span className={`[overflow-wrap:anywhere] ${shelf && !img ? "line-clamp-3" : "line-clamp-2"}`}>{hl(p.title ?? p.handle, re, "n")}</span>
          </button>
        </H>
        {lines > 0 && body && (
          <div className={`mt-1.5 text-[#4a4a4a] ${shelf ? "text-[13.5px] leading-[1.5]" : "text-[14px] leading-[1.5]"}`}>
            <Clamped text={body} re={re} lines={lines} clipped={!!p.more && !ig?.hasTranscript && body === p.text} plain />
          </div>
        )}
        <Added p={p} short hasTranscript={ig?.hasTranscript} className={`text-[12.5px] leading-5 ${shelf ? "mt-auto pt-2.5" : "mt-3"}`} />
      </div>
    </article>
  )
}

/** A newsletter's whole text (media/nl/<message id>.txt), fetched when its panel opens; null while loading. */
function useNlText(p: Post) {
  const [got, setGot] = useState<{ id: string; text: string } | null>(null)
  useEffect(() => {
    if (p.src !== "nl") return
    let gone = false
    const file = p.id.slice(3).replace(/[^A-Za-z0-9]/g, "")
    fetch(`${import.meta.env.BASE_URL}media/nl/${file}.txt`)
      .then((r) => (r.ok ? r.text() : ""))
      .then((t) => !gone && setGot({ id: p.id, text: t }))
      .catch(() => !gone && setGot({ id: p.id, text: "" }))
    return () => {
      gone = true
    }
  }, [p.id, p.src])
  return got && got.id === p.id ? got.text : null
}

const LINKY = /\[([^\]\n]{1,300})\]\((https?:\/\/[^)\s]+)\)|(https?:\/\/[^\s<>()[\]"']+)/g

/** Text with its links clickable: markdown [label](url) shows the label, a bare link its address. */
function linkify(s: string, re: RegExp | null, key: string): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  for (const m of s.matchAll(LINKY)) {
    const at = m.index ?? 0
    const bare = m[3]
    const raw = m[2] ?? bare ?? ""
    const url = bare ? raw.replace(/[.,;:!?*_]+$/, "") : raw
    if (at > last) out.push(...hl(s.slice(last, at), re, `${key}-${at}`))
    const label = m[1] ?? url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")
    out.push(
      <a key={`${key}-a${at}`} href={url} target="_blank" rel="noreferrer" className="underline decoration-[#c4c0b6] underline-offset-2 [overflow-wrap:anywhere] hover:decoration-foreground">
        {m[1] ? label : label.length > 64 ? `${label.slice(0, 61)}…` : label}
      </a>,
    )
    last = at + m[0].length - (bare ? raw.length - url.length : 0)
  }
  if (last < s.length) out.push(...hl(s.slice(last), re, `${key}-${last}`))
  return out
}

/** A newsletter's text, paragraph by paragraph, without markdown's bold marks. */
function NlText({ text, re }: { text: string; re: RegExp | null }) {
  const paras = text
    .replace(/\*\*|__/g, "")
    .split(/\n\s*\n/)
    .map((x) => x.trim())
    .filter(Boolean)
  return (
    <div className="mt-5 space-y-3.5 text-[16px] leading-[1.65] text-[#222] [overflow-wrap:anywhere]">
      {paras.map((x, i) => (
        <p key={i} className="whitespace-pre-line">
          {linkify(x, re, `n${i}`)}
        </p>
      ))}
    </div>
  )
}

/** The side panel's body for Chrome, HN, Instagram, YouTube, and newsletter items (with separated IG transcripts). */
export function LinkBody({ p, text, re, filed, onImage }: { p: Post; text: string; re: RegExp | null; filed: ReactNode; onImage: (b: Box) => void }) {
  const url = postUrl(p)
  const isIg = p.src === "ig"
  const nl = p.src === "nl"
  const nlText = useNlText(p)
  const gm = nl ? gmailUrl(p) : ""
  const { caption, transcript } = isIg ? splitTranscript(text) : { caption: text, transcript: "" }
  const [copiedTr, setCopiedTr] = useState(false)
  const showGist = !!p.gist && !sameText(p.gist, p.title)

  return (
    <article className="px-5 pt-5 pb-16 sm:px-8 sm:pt-6">
      {p.imgs && (
        <MediaGrid
          imgs={p.imgs}
          by={isIg ? `@${p.handle}` : p.handle}
          alt={p.title || `Picture from ${p.handle}`}
          video={!!p.video}
          small={isIg}
          tall={!isIg}
          onOpen={(i, from) => onImage({ imgs: p.imgs!, i, by: isIg ? `@${p.handle}` : p.handle, alt: p.title || `Picture from ${p.handle}`, from })}
        />
      )}
      {nl ? (
        nlText === null ? (
          <div className="mt-5">
            <p className="text-[16px] leading-[1.65] whitespace-pre-line text-[#222] [overflow-wrap:anywhere]">{hl(caption, re, "d")}</p>
            <p className="mt-3 text-[13px] text-muted-foreground">Loading the whole email…</p>
          </div>
        ) : nlText ? (
          <NlText text={nlText} re={re} />
        ) : (
          <p className="mt-5 text-[15px] leading-[1.6] text-muted-foreground">{caption || "The email has no text."}</p>
        )
      ) : caption ? (
        <p className="mt-5 text-[16px] leading-[1.65] whitespace-pre-line text-[#222] [overflow-wrap:anywhere]">{hl(caption, re, "d")}</p>
      ) : !transcript ? (
        <p className="mt-5 text-[15px] leading-[1.6] text-muted-foreground">{isIg ? "No caption or transcript was saved." : "The page gives no description."}</p>
      ) : null}

      {showGist && <p className="mt-3 text-[14px] leading-snug text-muted-foreground">{hl(p.gist ?? "", re, "g")}</p>}

      {transcript && (
        <section aria-labelledby="tr-h" className="mt-6 rounded-xl border border-[var(--card-line)] bg-[#fafafa] px-4 py-4 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <h3 id="tr-h" className="text-[12.5px] font-medium tracking-[0.01em] text-muted-foreground">
              Transcript
            </h3>
            <button
              type="button"
              onClick={async () => {
                await copyText(transcript)
                setCopiedTr(true)
                setTimeout(() => setCopiedTr(false), 1600)
              }}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[12.5px] text-[#555] hover:bg-[#ededed] hover:text-foreground"
            >
              {copiedTr ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
              {copiedTr ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="mt-2.5 text-[15px] leading-[1.7] text-[#222] whitespace-pre-line [overflow-wrap:anywhere]">{hl(transcript, re, "tr")}</p>
        </section>
      )}

      {url && (
        <div className="mt-6 flex flex-wrap gap-2">
          <Button variant="outline" asChild className="h-10 gap-1.5 rounded-full px-4 text-[14px] font-medium shadow-none">
            <a href={url} target="_blank" rel="noreferrer">
              <ExternalLink className="size-4" aria-hidden />
              {openLabel(p, url)}
            </a>
          </Button>
          {gm && gm !== url && (
            <Button variant="ghost" asChild className="h-10 gap-1.5 rounded-full px-4 text-[14px] font-medium text-[#333] hover:bg-[#f0f0f0]">
              <a href={gm} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" aria-hidden />
                Open in Gmail
              </a>
            </Button>
          )}
          {p.src === "hn" && p.hn && p.hn !== url && (
            <Button variant="ghost" asChild className="h-10 gap-1.5 rounded-full px-4 text-[14px] font-medium text-[#333] hover:bg-[#f0f0f0]">
              <a href={p.hn} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" aria-hidden />
                HN discussion{p.cmts ? ` (${p.cmts})` : ""}
              </a>
            </Button>
          )}
          {p.src === "rd" && p.rd && p.rd !== url && (
            <Button variant="ghost" asChild className="h-10 gap-1.5 rounded-full px-4 text-[14px] font-medium text-[#333] hover:bg-[#f0f0f0]">
              <a href={p.rd} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" aria-hidden />
                Reddit thread{p.cmts ? ` (${p.cmts})` : ""}
              </a>
            </Button>
          )}
        </div>
      )}
      {filed}
    </article>
  )
}
