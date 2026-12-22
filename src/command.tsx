import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react"
import { Hash, Layers, LayoutDashboard, Search, Tag, Users } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { SourceIcon } from "./icons"
import { nf, type SourceRow } from "./lib"
import { personSub, type Person } from "./people"
import { Face } from "./post"
import type { Topic } from "./types"

type Item = { id: string; group: string; label: string; hint?: string; n?: number; icon?: "browse" | "all" | "topic" | "search" | "person" | "people" | "tag"; src?: string; who?: Person; run: () => void }

/**
 * Command menu (Cmd/Ctrl+K or "/"): type to jump to a topic or subtopic, a person or a tag, switch a
 * source, or press Enter to search every post for what you typed. Arrow keys move, Enter runs, Esc closes.
 * Built on the kit's Dialog with its own filtering, so no new package.
 */
export function CommandMenu({
  open,
  onOpenChange,
  topics,
  total,
  sources,
  src,
  onBrowse,
  onAll,
  onSource,
  onTopic,
  onSearch,
  people,
  tags,
  onPerson,
  onPeople,
  onTag,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  topics: Topic[]
  total: number
  sources: SourceRow[] | null
  src: string
  onBrowse: () => void
  onAll: () => void
  onSource: (f: string) => void
  onTopic: (slug: string, sub?: string) => void
  onSearch: (q: string) => void
  people: Person[]
  tags: [string, number][]
  onPerson: (key: string) => void
  onPeople: () => void
  onTag: (tag: string) => void
}) {
  const [q, setQ] = useState("")
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (open) {
      setQ("")
      setActive(0)
    }
  }, [open])

  const base = useMemo<Item[]>(() => {
    const out: Item[] = [
      { id: "browse", group: "Go to", label: "Browse", icon: "browse", run: onBrowse },
      { id: "all", group: "Go to", label: "All", n: total, icon: "all", run: onAll },
      { id: "people", group: "Go to", label: "People", icon: "people", run: onPeople },
    ]
    if (sources) {
      for (const s of sources)
        out.push({ id: `src-${s.f}`, group: "Source", label: src === s.f ? `Show every source (now ${s.label} only)` : `${s.label} only`, n: src === s.f ? undefined : s.n, src: s.f, run: () => onSource(src === s.f ? "" : s.f) })
    }
    for (const t of topics) out.push({ id: `t-${t.slug}`, group: "Topics", label: t.label, n: t.count, icon: "topic", run: () => onTopic(t.slug) })
    for (const t of topics)
      for (const s of t.subs) out.push({ id: `s-${t.slug}-${s.label}`, group: "Subtopics", label: s.label, hint: t.label, n: s.count, icon: "topic", run: () => onTopic(t.slug, s.label) })
    // People and tags saved at least twice (the rest are one-offs; the search finds them).
    for (const x of people) if (x.n >= 2) out.push({ id: `u-${x.key}`, group: "People", label: x.name, hint: personSub(x), n: x.n, icon: "person", who: x, run: () => onPerson(x.key) })
    for (const [t, n] of tags) if (n >= 2) out.push({ id: `g-${t}`, group: "Tags", label: t, n, icon: "tag", run: () => onTag(t) })
    return out
  }, [topics, total, sources, src, onBrowse, onAll, onSource, onTopic, people, tags, onPerson, onPeople, onTag])

  const items = useMemo<Item[]>(() => {
    const s = q.trim().toLowerCase()
    if (!s) return base.filter((i) => i.group !== "Subtopics" && i.group !== "People" && i.group !== "Tags")
    // Rank: the label starts with it, then a word in it does, then it appears anywhere (label or topic).
    const wordRe = new RegExp(`\\b${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`)
    const score = (i: Item) => {
      const l = i.label.toLowerCase()
      if (l.startsWith(s)) return 0
      if (wordRe.test(l)) return 1
      if (l.includes(s)) return 2
      if (i.hint?.toLowerCase().includes(s)) return i.group === "People" ? 1 : 3
      return 9
    }
    const hits = base
      .map((i) => [i, score(i)] as const)
      .filter(([, k]) => k < 9)
      .sort((a, b) => a[1] - b[1])
      .map(([i]) => i)
    // Keep groups together in their usual order, at most 8 from each (people and tags are many).
    const order = ["Go to", "Source", "Topics", "Subtopics", "People", "Tags"]
    const per = new Map<string, number>()
    const kept = hits.filter((i) => {
      const k = (per.get(i.group) ?? 0) + 1
      per.set(i.group, k)
      return k <= 8
    })
    kept.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group))
    const search: Item = { id: "search", group: "Search", label: `Search for "${q.trim()}"`, icon: "search", run: () => onSearch(q.trim()) }
    return [search, ...kept.slice(0, 40)]
  }, [q, base, onSearch])

  useEffect(() => setActive(0), [q])
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" })
  }, [active])

  const run = (i: Item | undefined) => {
    if (!i) return
    onOpenChange(false)
    i.run()
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setActive((a) => Math.min(items.length - 1, a + 1))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActive((a) => Math.max(0, a - 1))
    } else if (e.key === "Home" && e.ctrlKey) {
      setActive(0)
    } else if (e.key === "Enter") {
      e.preventDefault()
      run(items[active])
    }
  }

  const icon = (i: Item) => {
    const c = "size-4 shrink-0 text-[#66625b]"
    if (i.src)
      return (
        <span className="grid size-6 shrink-0 place-items-center rounded-md bg-[#f2f0e9] text-[#35332e]">
          <SourceIcon src={i.src} className="size-3.5" />
        </span>
      )
    if (i.icon === "browse") return <LayoutDashboard className={c} aria-hidden />
    if (i.icon === "all") return <Layers className={c} aria-hidden />
    if (i.icon === "search") return <Search className={c} aria-hidden />
    if (i.icon === "topic") return <Hash className={c} aria-hidden />
    if (i.who) return <Face name={i.who.name} handle={i.who.handle} av={i.who.av} src={i.who.src} size="xs" />
    if (i.icon === "people") return <Users className={c} aria-hidden />
    if (i.icon === "tag") return <Tag className={c} aria-hidden />
    return <span className="size-4 shrink-0" aria-hidden />
  }

  let lastGroup = ""
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[12vh] flex max-h-[min(560px,76dvh)] w-[calc(100vw-24px)] max-w-[580px] translate-y-0 flex-col gap-0 overflow-hidden rounded-2xl border-[var(--card-line)] bg-white p-0 shadow-[0_24px_64px_rgba(24,22,18,0.22),0_0_0_1px_rgba(24,22,18,0.06)] sm:max-w-[580px]"
      >
        <DialogTitle className="sr-only">Command menu</DialogTitle>
        <DialogDescription className="sr-only">Jump to a topic, a person or a tag, switch a source, or search everything.</DialogDescription>
        <div className="flex items-center gap-2.5 border-b border-[var(--card-line)] bg-[#fbfaf7] px-4">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Jump to a topic, person or tag, or search"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmd-list"
            aria-activedescendant={items[active] ? `cmd-${active}` : undefined}
            aria-autocomplete="list"
            aria-label="Jump to a topic, person or tag, or search"
            className="cmd-input h-14 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground focus-visible:outline-none"
          />
          <kbd className="hidden rounded border border-[var(--card-line)] bg-white px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground sm:inline">Esc</kbd>
        </div>
        <div ref={listRef} id="cmd-list" role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto p-2">
          {items.length === 0 && <p className="px-3 py-6 text-center text-[14px] text-muted-foreground">Nothing matches.</p>}
          {items.map((it, i) => {
            const head = it.group !== lastGroup && it.group !== "Search"
            lastGroup = it.group
            return (
              <div key={it.id}>
                {head && (
                  <div role="presentation" className="px-3 pt-3 pb-1 text-[11px] font-semibold tracking-[0.04em] text-muted-foreground uppercase">
                    {it.group}
                  </div>
                )}
                <div
                  id={`cmd-${i}`}
                  data-idx={i}
                  role="option"
                  aria-selected={i === active}
                  onMouseMove={() => i !== active && setActive(i)}
                  onClick={() => run(it)}
                  className={`flex min-h-10 cursor-pointer items-center gap-3 rounded-xl px-3 text-[14px] transition-colors ${i === active ? "bg-[#f2efe7] text-foreground" : "text-[#2c2a26]"}`}
                >
                  {icon(it)}
                  <span className="min-w-0 flex-1 truncate">
                    {it.label}
                    {it.hint && <span className="text-muted-foreground">{it.group === "People" ? ` ${it.hint}` : ` in ${it.hint}`}</span>}
                  </span>
                  {it.n !== undefined && <span className="shrink-0 font-mono text-[12px] text-muted-foreground tnum">{nf.format(it.n)}</span>}
                </div>
              </div>
            )
          })}
        </div>
        <div aria-hidden className="hidden items-center gap-4 border-t border-[var(--card-line)] bg-[#fbfaf7] px-4 py-2.5 font-mono text-[11px] text-muted-foreground sm:flex">
          <span>
            <kbd className="font-sans">↑</kbd> <kbd className="font-sans">↓</kbd> to move
          </span>
          <span>
            <kbd className="font-sans">Enter</kbd> to open
          </span>
          <span>
            <kbd className="font-sans">Esc</kbd> to close
          </span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
