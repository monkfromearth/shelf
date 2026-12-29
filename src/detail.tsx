import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { ChevronDown, ChevronUp, ExternalLink, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { SourceIcon } from "./icons"
import { authorKey, byLine, fmtDate, isCr, isGh, isHn, isIg, isLi, isNl, isRd, isYt, nf, postUrl, siteName } from "./lib"
import { LinkBody, folderText, monoWho, openLabel, whoOf } from "./link"
import { ArticleBlock, CopyBtn, Face, IconBtn, MediaGrid, RichText, hl, trimEnd, type Box } from "./post"
import { RepoBody, RepoName } from "./repo"
import type { Post, Topic } from "./types"

type More = {
  authorN: number
  onAuthor: (key: string) => void
  onTag: (tag: string) => void
  related?: Post[]
  onRelated: (p: Post) => void
}

export type ReaderProps = More & {
  p: Post | null
  pos: number
  total: number
  full?: string
  body?: string
  qbody?: string
  loaded: boolean
  re: RegExp | null
  topic?: Topic
  onMove: (d: number) => void
  onClose: () => void
  onTopic: (slug: string, sub?: string) => void
  onImage: (b: Box) => void
}

/**
 * Slide-over Sheet reader (used on mobile, tablet, and Browse home where shelves scroll sideways).
 */
export function PostSheet(props: ReaderProps) {
  const { p, onMove, onClose } = props
  const last = useRef<Post | null>(null)
  if (p) last.current = p
  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if ((e.target as HTMLElement).closest("input, textarea")) return
    if (e.key === "j" || e.key === "k") {
      e.preventDefault()
      onMove(e.key === "j" ? 1 : -1)
    } else if (e.key === "o" && p) {
      const u = postUrl(p)
      if (u) window.open(u, "_blank", "noopener,noreferrer")
    }
  }
  return (
    <Sheet open={!!p} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        showCloseButton={false}
        onKeyDown={onKey}
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          document.getElementById("post-body")?.focus({ preventScroll: true })
        }}
        onCloseAutoFocus={(e) => {
          const q = last.current
          const el = q && (document.getElementById(`p${q.id}`) ?? document.getElementById(`s${q.id}`))
          if (el) {
            e.preventDefault()
            const btn = el.querySelector<HTMLElement>("h2 button, h3 button")
            ;(btn ?? el).focus({ preventScroll: true })
          }
        }}
        className="w-full gap-0 border-l border-[var(--card-line)] bg-white p-0 shadow-none sm:max-w-[560px]"
      >
        {p && <Body {...props} p={p} inSheet />}
      </SheetContent>
    </Sheet>
  )
}

/**
 * Docked right-hand reading pane for wide desktop (>= 1280px) list/compact/grid views. Keeps the
 * feed interactive beside the article so you can click or j/k through saves without a modal dimming
 * backdrop.
 */
export function PostPane(props: ReaderProps) {
  if (!props.p) return null
  return (
    <aside
      aria-label="Reading pane"
      className="sticky top-16 flex h-[calc(100dvh-4rem)] w-[460px] shrink-0 flex-col border-l border-[var(--card-line)] bg-white 2xl:w-[540px]"
    >
      <Body {...props} p={props.p} inSheet={false} />
    </aside>
  )
}

function TitleSlot({ inSheet, className, children }: { inSheet: boolean; className?: string; children: ReactNode }) {
  return inSheet ? <SheetTitle className={className}>{children}</SheetTitle> : <h2 className={className}>{children}</h2>
}

function DescSlot({ inSheet, className, children }: { inSheet: boolean; className?: string; children: ReactNode }) {
  return inSheet ? <SheetDescription className={className}>{children}</SheetDescription> : <p className={className}>{children}</p>
}

function Body({
  p,
  pos,
  total,
  full,
  body,
  qbody,
  loaded,
  re,
  topic,
  onMove,
  onClose,
  onTopic,
  onImage,
  authorN,
  onAuthor,
  onTag,
  related,
  onRelated,
  inSheet,
}: Omit<ReaderProps, "p"> & { p: Post; inSheet: boolean }) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
    setProgress(0)
  }, [p.id])
  const onBodyScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const max = el.scrollHeight - el.clientHeight
    setProgress(max > 40 ? Math.min(100, Math.round((el.scrollTop / max) * 100)) : 0)
  }

  const url = postUrl(p)
  const li = isLi(p)
  const by = byLine(p)
  const gh = isGh(p)
  const cr = isCr(p)
  const hn = isHn(p)
  const ig = isIg(p)
  const nl = isNl(p)
  const yt = isYt(p)
  const rd = isRd(p)
  const link = cr || hn || ig || nl || yt || rd
  const site = siteName(p)
  const text = full ?? (p.more ? trimEnd(p.text) + "…" : p.text)
  const sameName = li || !p.author || p.author.toLowerCase() === p.handle.toLowerCase()
  const empty = !gh && !link && !p.text && !p.imgs && !p.quote && !p.art && !p.card

  const closeBtn = (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Close"
      onClick={inSheet ? undefined : onClose}
      className="size-10 rounded-full text-[#444] hover:bg-[#f0eee7] md:size-9"
    >
      <X />
    </Button>
  )

  const filed = (
    <>
      <dl className="mt-8 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 border-t border-[var(--card-line)] pt-5 text-[13.5px]">
        {topic && (
          <>
            <dt className="py-1 text-muted-foreground">Topic</dt>
            <dd className="flex min-w-0 flex-wrap items-center gap-x-1.5">
              <span className="inline-flex min-w-0 items-center gap-x-1.5">
                <button type="button" onClick={() => onTopic(topic.slug)} className="min-h-8 cursor-pointer text-left underline decoration-[#c4c0b6] underline-offset-2 hover:decoration-foreground">
                  {topic.label}
                </button>
                {p.sub && (
                  <span aria-hidden className="text-muted-foreground">
                    ›
                  </span>
                )}
              </span>
              {p.sub && (
                <span className="inline-flex min-w-0 items-center">
                  <button type="button" onClick={() => onTopic(p.cat, p.sub)} className="min-h-8 cursor-pointer text-left underline decoration-[#c4c0b6] underline-offset-2 hover:decoration-foreground">
                    {p.sub}
                  </button>
                </span>
              )}
            </dd>
          </>
        )}
        {cr && p.folder && (
          <>
            <dt className="py-1 text-muted-foreground">Folder</dt>
            <dd className="py-1 [overflow-wrap:anywhere]">{hl(folderText(p.folder), re, "f")}</dd>
          </>
        )}
        {p.kind && !gh && (
          <>
            <dt className="py-1 text-muted-foreground">Kind</dt>
            <dd className="py-1">{p.kind}</dd>
          </>
        )}
        <dt className="py-1 text-muted-foreground">Source</dt>
        <dd className="inline-flex items-center gap-1.5 py-1">
          <SourceIcon src={p.src} className="size-3.5 shrink-0 text-[#555]" />
          <span>{site}</span>
        </dd>
        {hn && p.hn && (
          <>
            <dt className="py-1 text-muted-foreground">Discussion</dt>
            <dd className="py-1">
              <a href={p.hn} target="_blank" rel="noreferrer" className="underline decoration-[#c4c0b6] underline-offset-2 hover:decoration-foreground">
                Hacker News{[p.pts ? `${p.pts} pts` : "", p.cmts ? `${p.cmts} comments` : ""].filter(Boolean).length ? ` · ${[p.pts ? `${p.pts} pts` : "", p.cmts ? `${p.cmts} comments` : ""].filter(Boolean).join(" · ")}` : ""}
              </a>
            </dd>
          </>
        )}
        {authorN > 1 && (
          <>
            <dt className="py-1 text-muted-foreground">From</dt>
            <dd className="min-w-0">
              <button type="button" onClick={() => onAuthor(authorKey(p))} className="min-h-8 cursor-pointer text-left underline decoration-[#c4c0b6] underline-offset-2 hover:decoration-foreground [overflow-wrap:anywhere]">
                {fromLabel(p)} · {nf.format(authorN)} saved from them
              </button>
            </dd>
          </>
        )}
        {p.tags && p.tags.length > 0 && (
          <>
            <dt className="py-1 text-muted-foreground">Tags</dt>
            <dd className="flex min-w-0 flex-wrap gap-1.5 py-0.5">
              {p.tags.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onTag(t)}
                  aria-label={`Everything tagged ${t}`}
                  className="inline-flex min-h-8 cursor-pointer items-center rounded-full border border-[var(--card-line)] bg-[#faf9f5] px-2.5 text-[12.5px] text-[#3a3833] hover:border-[var(--card-hover)] hover:text-foreground"
                >
                  {t}
                </button>
              ))}
            </dd>
          </>
        )}
      </dl>
      <Related items={related} onOpen={onRelated} />
    </>
  )

  return (
    <>
      <div className="relative flex h-14 shrink-0 items-center gap-1 border-b border-[var(--card-line)] bg-[#fbfaf7] px-2 pt-[env(safe-area-inset-top)] sm:px-3">
        <IconBtn label="Previous post (k)" onClick={() => onMove(-1)} disabled={pos <= 0}>
          <ChevronUp />
        </IconBtn>
        <IconBtn label="Next post (j)" onClick={() => onMove(1)} disabled={pos < 0 || pos >= total - 1}>
          <ChevronDown />
        </IconBtn>
        {pos >= 0 && total > 1 && (
          <span className="px-0.5 font-mono text-[12px] whitespace-nowrap text-muted-foreground tnum sm:px-1">
            {nf.format(pos + 1)} / {nf.format(total)}
          </span>
        )}
        <div className="ml-auto flex items-center gap-0.5">
          {url && (
            <Button variant="ghost" asChild className="h-9 gap-1 rounded-full px-2 text-[13.5px] font-medium text-[#333] hover:bg-[#f0eee7] sm:gap-1.5 sm:px-3">
              <a href={url} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" aria-hidden />
                {link ? (
                  openLabel(p, url)
                ) : (
                  <>
                    Open<span className="max-sm:sr-only"> on {site}</span>
                  </>
                )}
              </a>
            </Button>
          )}
          {url && <CopyBtn url={url} />}
          {inSheet ? <SheetClose asChild>{closeBtn}</SheetClose> : closeBtn}
        </div>
        {progress > 0 && (
          <span
            aria-hidden
            className="pointer-events-none absolute right-0 -bottom-px left-0 h-[2px] origin-left bg-[#d87528] transition-[transform] duration-75"
            style={{ transform: `scaleX(${progress / 100})` }}
          />
        )}
      </div>

      <div ref={scrollRef} id="post-body" tabIndex={-1} onScroll={onBodyScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none">
        {link ? (
          <>
            <header className="px-5 pt-6 sm:px-7 sm:pt-7">
              <p className="flex min-w-0 items-center gap-1.5 text-[13px] leading-5 text-muted-foreground">
                <SourceIcon src={p.src} className="size-3.5 shrink-0 text-[#66625b]" />
                <span className={`truncate ${monoWho(p) ? "font-mono text-[12.5px]" : ""}`}>{hl(whoOf(p), re, "dm")}</span>
              </p>
              <TitleSlot inSheet={inSheet} className="mt-1.5 text-[19px] leading-[1.35] font-semibold tracking-[-0.01em] [overflow-wrap:anywhere]">
                {hl(p.title ?? p.handle, re, "n")}
              </TitleSlot>
              <DescSlot inSheet={inSheet} className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-5 text-muted-foreground tnum">
                {hn ? (
                  <>
                    {p.pts ? (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-[#fff2e8] px-1.5 py-0.5 font-mono text-[11.5px] font-medium text-[#b94709]">
                        <span aria-hidden className="text-[9.5px]">▲</span>
                        {p.pts}
                      </span>
                    ) : null}
                    {p.cmts ? <span className="font-mono text-[12px]">{p.cmts} comments</span> : null}
                    {p.date ? <time dateTime={p.date} className="font-mono text-[12px]">{fmtDate(p.date)}</time> : !p.pts && !p.cmts ? "Hacker News" : null}
                  </>
                ) : rd ? (
                  <>
                    {p.pts ? (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-[#fff1ec] px-1.5 py-0.5 font-mono text-[11.5px] font-medium text-[#c93800]">
                        <span aria-hidden className="text-[9.5px]">▲</span>
                        {p.pts}
                      </span>
                    ) : null}
                    {p.cmts ? <span className="font-mono text-[12px]">{p.cmts} comments</span> : null}
                    {p.date ? <time dateTime={p.date} className="font-mono text-[12px]">{fmtDate(p.date)}</time> : !p.pts && !p.cmts ? "Reddit" : null}
                    {p.author && p.author !== p.handle ? ` · ${p.author}` : ""}
                  </>
                ) : yt ? (
                  <>
                    {p.pltype ? <span className="inline-flex items-center rounded-md bg-[#fdeceb] px-1.5 py-0.5 text-[11.5px] font-medium text-[#a31616]">{p.pltype}</span> : null}
                    {p.vids ? <span className="font-mono text-[12px]">{p.vids}</span> : null}
                    {p.date ? <time dateTime={p.date} className="font-mono text-[12px]">Synced {fmtDate(p.date)}</time> : !p.vids ? "YouTube playlist" : null}
                  </>
                ) : nl ? (
                  <>{p.date ? <>Received <time dateTime={p.date} className="font-mono text-[12px]">{fmtDate(p.date)}</time></> : "Newsletter"}</>
                ) : ig ? (
                  <>
                    {p.date ? <>Saved <time dateTime={p.date} className="font-mono text-[12px]">{fmtDate(p.date)}</time></> : "Instagram"}
                    {p.author && p.author.toLowerCase() !== p.handle.toLowerCase() ? ` · ${p.author}` : ""}
                  </>
                ) : (
                  <>
                    {p.date ? <>Added <time dateTime={p.date} className="font-mono text-[12px]">{fmtDate(p.date)}</time></> : "Chrome bookmark"}
                    {p.author && p.author !== p.handle ? `, ${p.author}` : ""}
                  </>
                )}
              </DescSlot>
            </header>
            <LinkBody p={p} text={text} re={re} filed={filed} onImage={onImage} />
          </>
        ) : gh ? (
          <>
            <header className="flex items-center gap-3 px-5 pt-6 sm:px-7 sm:pt-7">
              <Face name={p.author} handle={p.handle} av={p.av} src="gh" size="lg" square={!!p.org} />
              <div className="min-w-0 flex-1">
                <TitleSlot inSheet={inSheet} className="text-[17px] leading-6">
                  <RepoName p={p} re={re} />
                </TitleSlot>
                <DescSlot inSheet={inSheet} className="font-mono text-[12.5px] leading-5 text-muted-foreground tnum">
                  {p.date ? <>Starred <time dateTime={p.date}>{fmtDate(p.date)}</time></> : "GitHub"}
                </DescSlot>
              </div>
            </header>
            <RepoBody p={p} readme={body} loaded={loaded} re={re} filed={filed} />
          </>
        ) : (
          <article className="px-5 pt-6 pb-16 sm:px-7 sm:pt-7">
            <header className="flex items-center gap-3">
              <Face name={p.author} handle={p.handle} av={p.av} src={p.src} size="lg" />
              <div className="min-w-0 flex-1">
                <TitleSlot inSheet={inSheet} className="truncate text-[16px] leading-6 font-semibold">
                  {p.author || `@${p.handle}`}
                </TitleSlot>
                <DescSlot inSheet={inSheet} className="truncate text-[13.5px] leading-5 text-muted-foreground">
                  {li ? p.headline || "LinkedIn" : sameName ? "" : `@${p.handle}`}
                  {!li && !sameName && p.date ? " · " : ""}
                  {!li && p.date && <time dateTime={p.date} className="font-mono text-[12px]">{fmtDate(p.date)}</time>}
                </DescSlot>
                {li && p.date && <p className="font-mono text-[12px] text-muted-foreground tnum">{fmtDate(p.date)}</p>}
              </div>
            </header>

            {p.gist && <p className="mt-5 rounded-xl bg-[#f7f6f1] px-3.5 py-2.5 text-[14px] leading-snug text-[#4a463f]">{hl(p.gist, re, "g")}</p>}

            {text && (
              <div className="mt-4 text-[16px] leading-[1.65] whitespace-pre-line [overflow-wrap:anywhere]">
                <RichText text={text} re={re} li={li} />
              </div>
            )}
            {empty && <p className="mt-4 text-[15px] text-muted-foreground">The text of this post was not saved. Open it on {site} to read it.</p>}

            {p.imgs && <MediaGrid imgs={p.imgs} by={by} alt={p.gist} video={!!p.video} tall onOpen={(i, from) => onImage({ imgs: p.imgs!, i, by, alt: p.gist, from })} />}
            {p.video && !p.imgs && <p className="mt-3 text-[13.5px] text-muted-foreground">This post has a video. Open it on {site} to watch.</p>}

            {p.card && (
              p.card.u ? (
                <a
                  href={p.card.u}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-5 block rounded-xl border border-[var(--card-line)] bg-[#faf9f5] px-4 py-3 text-[14.5px] leading-5 transition-colors hover:border-[#bdbdbd]"
                >
                  <p className="font-medium [overflow-wrap:anywhere]">{hl(p.card.t, re, "ct")}</p>
                  {p.card.d && <p className="mt-1 text-[13.5px] leading-5 text-[#4a4a4a]">{hl(p.card.d, re, "cd")}</p>}
                  {p.card.s && <p className="mt-1 truncate text-[13px] text-muted-foreground">{hl(p.card.s, re, "cs")}</p>}
                </a>
              ) : (
                <div className="mt-5 rounded-xl border border-[var(--card-line)] bg-[#faf9f5] px-4 py-3 text-[14.5px] leading-5">
                  <p className="font-medium [overflow-wrap:anywhere]">{hl(p.card.t, re, "ct")}</p>
                  {p.card.d && <p className="mt-1 text-[13.5px] leading-5 text-[#4a4a4a]">{hl(p.card.d, re, "cd")}</p>}
                  {p.card.s && <p className="mt-1 truncate text-[13px] text-muted-foreground">{hl(p.card.s, re, "cs")}</p>}
                </div>
              )
            )}

            {p.art && <ArticleBlock a={p.art} body={body} open re={re} handle={p.handle} onImage={onImage} />}

            {p.quote && (
              <div className="mt-6 rounded-xl border border-[var(--card-line)] bg-[#faf9f5] px-4 pt-3.5 pb-4">
                <div className="flex min-w-0 items-center gap-2 text-[14px] leading-5">
                  <Face name={p.quote.author} handle={p.quote.handle} av={p.quote.av} size="sm" />
                  {p.quote.url ? (
                    <a href={p.quote.url} target="_blank" rel="noreferrer" className="min-w-0 shrink truncate font-semibold hover:underline">
                      {hl(p.quote.author, re, "qa")}
                    </a>
                  ) : (
                    <span className="min-w-0 shrink truncate font-semibold">{hl(p.quote.author, re, "qa")}</span>
                  )}
                  {p.quote.handle && <span className="min-w-0 shrink-[2] truncate text-muted-foreground">@{hl(p.quote.handle, re, "qh")}</span>}
                </div>
                {p.quote.text && (
                  <div className="mt-2 text-[15px] leading-[1.6] whitespace-pre-line [overflow-wrap:anywhere]">
                    <RichText text={p.quote.text} re={re} />
                  </div>
                )}
                {p.quote.art && <ArticleBlock a={p.quote.art} body={qbody} open re={re} small handle={p.quote.handle} onImage={onImage} />}
                {p.quote.imgs && <MediaGrid imgs={p.quote.imgs} by={`@${p.quote.handle}`} small onOpen={(i, from) => onImage({ imgs: p.quote!.imgs!, i, by: `@${p.quote!.handle}`, from })} />}
              </div>
            )}

            {filed}
          </article>
        )}
      </div>
      {!inSheet && (
        <div aria-hidden className="flex shrink-0 items-center gap-4 border-t border-[var(--card-line)] bg-[#fbfaf7] px-5 py-2 font-mono text-[11px] text-muted-foreground">
          <span>j / k next</span>
          <span>o open</span>
          <span className="ml-auto">Esc close</span>
        </div>
      )}
    </>
  )
}

const fromLabel = (p: Post) => (p.src === "li" || p.src === "nl" || p.src === "yt" ? p.author : p.src === "gh" ? p.handle : p.src === "cr" || p.src === "hn" || p.src === "rd" ? p.handle : `@${p.handle}`)

function Related({ items, onOpen }: { items?: Post[]; onOpen: (p: Post) => void }) {
  if (items && !items.length) return null
  return (
    <section aria-labelledby="related-h" className="mt-8 border-t border-[var(--card-line)] pt-5">
      <h3 id="related-h" className="text-[12.5px] font-semibold tracking-[0.03em] text-muted-foreground uppercase">
        Related
      </h3>
      {/* grid-cols-1 (minmax(0, 1fr)): prevents a long non-wrapping byline from causing horizontal overflow on mobile. */}
      {!items ? (
        <p className="mt-3 text-[13.5px] text-muted-foreground">Finding related items</p>
      ) : (
        <ul className="mt-2 grid grid-cols-1 gap-1">
          {items.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => onOpen(r)} className="flex w-[calc(100%+1rem)] -mx-2 cursor-pointer items-start gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-[#f5f3ec]">
                <Face name={r.author} handle={r.handle} av={r.av} src={r.src} size="sm" square={!!r.org} className="mt-0.5" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[14px] leading-[1.4] font-medium text-foreground">{relTitle(r)}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                    <SourceIcon src={r.src} className="size-3 shrink-0 text-[#73706a]" />
                    <span className="truncate">
                      {byLine(r)}
                      {r.date ? ` · ${fmtDate(r.date)}` : ""}
                    </span>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

const relTitle = (r: Post) => (r.src === "gh" ? `${r.title}: ${r.gist ?? r.text}` : r.src === "cr" || r.src === "hn" || r.src === "ig" || r.src === "nl" || r.src === "yt" || r.src === "rd" ? (r.title ?? r.gist ?? r.handle) : r.gist || r.art?.title || r.text.slice(0, 120))
