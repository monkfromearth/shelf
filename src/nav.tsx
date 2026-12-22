import type { MouseEvent, ReactNode } from "react"
import { Layers, LayoutDashboard, Users } from "lucide-react"
import { SourceIcon } from "./icons"
import { nf, type SourceRow } from "./lib"
import type { Topic } from "./types"

/** Where the reader is, as the sidebar sees it. */
export type Place = { browse: boolean; people?: boolean; all: boolean; f: string; t: string; s: string }

export type NavProps = {
  place: Place
  topics: Topic[]
  topicCounts: Map<string, number>
  total: number
  sources: SourceRow[] | null
  sourceCounts?: Map<string, number>
  subs: { label: string; n: number }[]
  href: (patch: Record<string, string>) => string
  onBrowse: () => void
  onAll: () => void
  onPeople: () => void
  onSource: (f: string) => void
  onTopic: (slug: string) => void
  onSub: (s: string) => void
  /** Bigger rows for a finger (the phone's menu sheet). */
  touch?: boolean
  footer?: ReactNode
}

/**
 * The quiet left sidebar: Browse, All, People, the six sources with minimal icons, then the topics
 * as a plain list with muted counts. The selected topic opens its subtopics in place.
 */
export function Nav({ place, topics, topicCounts, total, sources, sourceCounts, subs, href, onBrowse, onAll, onPeople, onSource, onTopic, onSub, touch, footer }: NavProps) {
  const h = touch ? "min-h-11" : "min-h-8"
  const row = (on: boolean) =>
    `flex w-full items-center gap-2.5 rounded-lg px-2.5 ${h} text-[14px] leading-5 transition-colors ${
      on ? "bg-white font-medium text-foreground shadow-[0_1px_2px_rgba(24,22,18,0.06)] ring-1 ring-[#e2dfd6]" : "text-[#383631] hover:bg-[#e6e3da]/70"
    }`
  // A link that keeps the hash in step but moves through the app's own router.
  const link = (patch: Record<string, string>, on: boolean, run: () => void, children: ReactNode, cls = row(on)) => (
    <a
      href={href(patch)}
      aria-current={on ? "page" : undefined}
      onClick={(e: MouseEvent) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
        e.preventDefault()
        run()
      }}
      className={cls}
    >
      {children}
    </a>
  )
  const count = (n: number) => <span className="ml-auto pl-2 font-mono text-[11.5px] font-normal text-muted-foreground tnum">{nf.format(n)}</span>
  const group = (label: string) => <h2 className="px-2.5 pt-5 pb-1.5 text-[11.5px] font-semibold tracking-[0.04em] text-muted-foreground uppercase">{label}</h2>
  const onlySource = !place.browse && !place.people && !place.t && !!place.f

  return (
    <nav aria-label="Shelf" className="text-[14px]">
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-px">
        <li>
          {link({}, place.browse, onBrowse, <>
            <LayoutDashboard className="size-4 text-[#555]" aria-hidden />
            Browse
          </>)}
        </li>
        <li>
          {link({ a: "1" }, place.all && !place.t && !place.f, onAll, <>
            <Layers className="size-4 text-[#555]" aria-hidden />
            All
            {count(total)}
          </>)}
        </li>
        <li>
          {link({ w: "people" }, !!place.people, onPeople, <>
            <Users className="size-4 text-[#555]" aria-hidden />
            People
          </>)}
        </li>
      </ul>

      {sources && (
        <>
          {group("Sources")}
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-px">
            {sources.map((s) => {
              const active = onlySource && place.f === s.f
              const filtered = !onlySource && place.f === s.f
              const n = sourceCounts ? (sourceCounts.get(s.f) ?? 0) : s.n
              return (
                <li key={s.f}>
                  {link(
                    { f: s.f },
                    active,
                    () => onSource(s.f),
                    <>
                      <SourceIcon src={s.f} className={`size-4 shrink-0 ${active || filtered ? "text-foreground" : "text-[#555]"}`} />
                      <span className="min-w-0 truncate">{s.label}</span>
                      {count(n)}
                    </>,
                    row(active) + (filtered ? " font-medium text-foreground" : ""),
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}

      {group("Topics")}
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-px">
        {topics.map((t) => {
          const on = place.t === t.slug
          return (
            <li key={t.slug}>
              {link({ t: t.slug }, on && !place.s, () => onTopic(t.slug), <>
                <span className="min-w-0 truncate">{t.label}</span>
                {count(topicCounts.get(t.slug) ?? 0)}
              </>, row(on && !place.s) + (on && place.s ? " font-medium" : ""))}
              {on && subs.length > 0 && (
                <ul aria-label={`${t.label} subtopics`} className="mt-px mb-1.5 ml-3 grid grid-cols-[minmax(0,1fr)] gap-px border-l border-[#e2e2e2] pl-2">
                  {subs.map((x) => {
                    const son = place.s === x.label
                    return (
                      <li key={x.label}>
                        {link({ t: t.slug, s: x.label }, son, () => onSub(x.label), <>
                          <span className="min-w-0">{x.label}</span>
                          {count(x.n)}
                        </>, `flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 ${h} text-[13px] leading-[1.3] transition-colors ${son ? "bg-white font-medium text-foreground shadow-[0_1px_2px_rgba(24,22,18,0.06)] ring-1 ring-[#e2dfd6]" : "text-[#49463f] hover:bg-[#e6e3da]/70"}`)}
                      </li>
                    )
                  })}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
      {footer}
    </nav>
  )
}
