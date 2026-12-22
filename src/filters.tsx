import { useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { ArrowDownUp, LayoutGrid, List, Rows3, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { SourceIcon } from "./icons"
import { fmtMonth, nf, type SourceRow } from "./lib"

const plural = (k: number) => `${nf.format(k)} saved`

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="grid gap-2">
      <span aria-hidden className="text-[13px] font-medium text-[#333]">
        {label}
      </span>
      {children}
    </div>
  )
}

const ALL = "__all"

/* ---------- Kind: a soft toggle group ---------- */

export function KindToggle({ kinds, counts, value, onChange }: { kinds: string[]; counts: Map<string, number>; value: string; onChange: (k: string) => void }) {
  const chip =
    "h-10 rounded-md px-2.5 text-[13px] font-normal text-[#4a4a4a] hover:bg-[#efefef] hover:text-foreground data-[state=on]:bg-[#e8e8e8] data-[state=on]:font-semibold data-[state=on]:text-foreground md:h-8"
  return (
    <ToggleGroup
      type="single"
      spacing={1}
      value={value || ALL}
      onValueChange={(v) => onChange(!v || v === ALL ? "" : v)}
      aria-label="Kind of post"
      className="w-full flex-wrap justify-start"
    >
      <ToggleGroupItem value={ALL} className={chip}>
        All
      </ToggleGroupItem>
      {kinds.map((k) => (
        <ToggleGroupItem key={k} value={k} className={chip}>
          {k}
          <span className="text-[12px] font-normal text-[#5e5e5e] tnum">{nf.format(counts.get(k) ?? 0)}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/* ---------- Source: All, X, LinkedIn, GitHub, Chrome, HN, Instagram ---------- */

export function SourceToggle({ sources, counts, all, value, onChange }: { sources: SourceRow[]; counts: Map<string, number>; all: number; value: string; onChange: (f: string) => void }) {
  const chip =
    "h-10 gap-1.5 rounded-md px-2.5 text-[13px] font-normal text-[#4a4a4a] hover:bg-[#efefef] hover:text-foreground data-[state=on]:bg-[#e8e8e8] data-[state=on]:font-semibold data-[state=on]:text-foreground md:h-8"
  const n = (k: number) => <span className="text-[12px] font-normal text-[#5e5e5e] tnum">{nf.format(k)}</span>
  return (
    <ToggleGroup
      type="single"
      spacing={1}
      value={value || ALL}
      onValueChange={(v) => onChange(!v || v === ALL ? "" : v)}
      aria-label="Source"
      className="w-full flex-wrap justify-start"
    >
      <ToggleGroupItem value={ALL} className={chip}>
        All {n(all)}
      </ToggleGroupItem>
      {sources.map((s) => (
        <ToggleGroupItem key={s.f} value={s.f} className={chip}>
          <SourceIcon src={s.f} className="size-3.5 shrink-0" />
          {s.label} {n(counts.get(s.f) ?? 0)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/* ---------- Inline source switcher for list/topic/search views ---------- */

export function SourceStrip({
  sources,
  counts,
  all,
  value,
  onChange,
}: {
  sources: SourceRow[]
  counts: Map<string, number>
  all: number
  value: string
  onChange: (f: string) => void
}) {
  const visible = sources.filter((s) => (counts.get(s.f) ?? 0) > 0 || value === s.f)
  if (visible.length < 2 && !value) return null
  const pill = (on: boolean) =>
    `inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[13px] transition-all md:h-8 md:px-2.5 md:text-[12.5px] ${
      on
        ? "border-foreground bg-foreground font-medium text-white shadow-[0_1px_2px_rgba(24,22,18,0.12)]"
        : "border-[var(--card-line)] bg-white text-[#333] shadow-[var(--card-shadow)] hover:border-[var(--card-hover)]"
    }`
  return (
    <div role="group" aria-label="Filter by source" className="no-bar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 py-0.5 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
      <button type="button" aria-pressed={!value} onClick={() => onChange("")} className={pill(!value)}>
        <span>All</span>
        <span className={`font-mono text-[11px] tnum ${!value ? "text-white/75" : "text-muted-foreground"}`}>{nf.format(all)}</span>
      </button>
      {visible.map((s) => {
        const on = value === s.f
        return (
          <button key={s.f} type="button" aria-pressed={on} onClick={() => onChange(on ? "" : s.f)} className={pill(on)}>
            <SourceIcon src={s.f} className={`size-3.5 shrink-0 ${on ? "text-white" : "text-[#555]"}`} />
            <span>{s.label}</span>
            <span className={`font-mono text-[11px] tnum ${on ? "text-white/75" : "text-muted-foreground"}`}>{nf.format(counts.get(s.f) ?? 0)}</span>
          </button>
        )
      })}
    </div>
  )
}

/* ---------- Inline subtopic pills inside a Topic view ---------- */

export function SubtopicStrip({
  subs,
  value,
  onChange,
}: {
  subs: { label: string; n: number }[]
  value: string
  onChange: (s: string) => void
}) {
  if (!subs.length) return null
  return (
    <div role="group" aria-label="Subtopics" className="no-bar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 py-0.5 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
      {subs.map((s) => {
        const on = value === s.label
        return (
          <button
            key={s.label}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(s.label)}
            className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12.5px] whitespace-nowrap transition-all ${
              on
                ? "border-foreground bg-foreground font-medium text-white"
                : "border-[var(--card-line)] bg-white/80 text-[#3a3833] hover:border-[var(--card-hover)] hover:bg-white hover:text-foreground"
            }`}
          >
            <span>{s.label}</span>
            <span className={`font-mono text-[11px] tnum ${on ? "text-white/75" : "text-muted-foreground"}`}>{nf.format(s.n)}</span>
          </button>
        )
      })}
    </div>
  )
}

/* ---------- Month: a bar chart on desktop ---------- */

type MonthProps = { months: string[]; counts: Map<string, number>; value: string; firstMonth: string; onPick: (m: string) => void }

function OlderButton({ counts, value, firstMonth, onPick, className = "" }: Omit<MonthProps, "months"> & { className?: string }) {
  const earlier = counts.get("earlier") ?? 0
  if (!earlier) return null
  const on = value === "earlier"
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onPick(on ? "" : "earlier")}
      className={`inline-flex min-h-10 cursor-pointer items-center text-[13px] hover:underline md:min-h-7 ${on ? "font-semibold text-foreground" : "text-muted-foreground"} ${className}`}
    >
      Older, before {fmtMonth(firstMonth)}: {nf.format(earlier)}
    </button>
  )
}

/** One tab stop for the whole chart; Left and Right move between months (roving focus). */
export function MonthChart({ months, counts, value, firstMonth, onPick }: MonthProps) {
  const [hover, setHover] = useState("")
  const [cursor, setCursor] = useState(() => Math.max(0, value ? months.indexOf(value) : months.length - 1))
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const max = Math.max(1, ...months.map((m) => counts.get(m) ?? 0))
  const n = (m: string) => counts.get(m) ?? 0
  const peak = months.reduce((a, m) => (n(m) > n(a) ? m : a), months[0])
  const focus = hover || value
  const onKey = (e: KeyboardEvent) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : e.key === "Home" ? -months.length : e.key === "End" ? months.length : 0
    if (!d) return
    e.preventDefault()
    const next = Math.min(months.length - 1, Math.max(0, cursor + d))
    setCursor(next)
    refs.current[next]?.focus()
  }

  return (
    <div className="min-w-0">
      <div className="flex h-5 items-baseline justify-between gap-3 text-[13px]" aria-hidden>
        <span className="truncate">
          {focus ? (
            <>
              <span className="font-semibold">{fmtMonth(focus, firstMonth)}</span>
              <span className="text-muted-foreground">, {plural(n(focus))}</span>
            </>
          ) : (
            <span className="text-muted-foreground">
              {n(peak) ? `Saved per month, most in ${fmtMonth(peak)} (${nf.format(n(peak))})` : "Nothing saved in these months"}
            </span>
          )}
        </span>
      </div>
      <div role="group" aria-label="Posts per month" className="mt-1.5 flex h-10 items-end gap-[3px]" onMouseLeave={() => setHover("")} onKeyDown={onKey}>
        {months.map((m, i) => {
          const k = n(m)
          const on = value === m
          return (
            <button
              key={m}
              ref={(el) => {
                refs.current[i] = el
              }}
              type="button"
              tabIndex={i === cursor ? 0 : -1}
              aria-label={`${fmtMonth(m)}, ${plural(k)}`}
              aria-pressed={on}
              onClick={() => {
                setCursor(i)
                onPick(on ? "" : m)
              }}
              onMouseEnter={() => setHover(m)}
              onFocus={() => {
                setCursor(i)
                setHover(m)
              }}
              onBlur={() => setHover("")}
              className="group flex h-full min-w-0 flex-1 cursor-pointer items-end rounded-[2px] focus-visible:outline-offset-1"
            >
              <span
                className={`block w-full rounded-t-[2px] ${on ? "bg-foreground" : value ? "bg-[#d6d6d6] group-hover:bg-[#8f8f8f]" : "bg-[#b8b8b8] group-hover:bg-[#666]"}`}
                style={{ height: `${k ? Math.max(4, (k / max) * 100) : 0}%` }}
              />
            </button>
          )
        })}
      </div>
      <div aria-hidden className="mt-1 flex h-5 gap-[3px] border-t border-[var(--card-line)] pt-1 text-[11px] leading-4 text-muted-foreground">
        {months.map((m, i) => {
          const [y, mo] = m.split("-")
          // Every quarter gets a label: Jan, Apr, Jul, Oct.
          const show = (Number(mo) - 1) % 3 === 0 && i < months.length - 1
          return (
            <span key={m} className="relative min-w-0 flex-1">
              {show && (
                <span className="absolute left-0 whitespace-nowrap">
                  {fmtMonth(m).slice(0, 3)} {i < 3 || mo === "01" ? y : ""}
                </span>
              )}
            </span>
          )
        })}
      </div>
      <div className="mt-1 flex items-center justify-between gap-3">
        <OlderButton counts={counts} value={value} firstMonth={firstMonth} onPick={onPick} />
        {value && (
          <button type="button" onClick={() => onPick("")} className="inline-flex min-h-7 cursor-pointer items-center text-[13px] text-muted-foreground underline underline-offset-2 hover:text-foreground">
            All months
          </button>
        )}
      </div>
    </div>
  )
}

/* ---------- Month on the phone: the same bars as rows, two columns, newest first ---------- */

export function MonthList({ months, counts, value, firstMonth, onPick }: MonthProps) {
  const max = Math.max(1, ...months.map((m) => counts.get(m) ?? 0))
  return (
    <div>
      <div role="group" aria-label="Posts per month" className="grid grid-cols-2 gap-x-3">
        {[...months].reverse().map((m) => {
          const k = counts.get(m) ?? 0
          const on = value === m
          return (
            <button
              key={m}
              type="button"
              aria-pressed={on}
              aria-label={`${fmtMonth(m)}, ${plural(k)}`}
              onClick={() => onPick(on ? "" : m)}
              className={`grid min-h-10 cursor-pointer grid-cols-[64px_minmax(0,1fr)_32px] items-center gap-2 rounded-md px-1.5 text-left text-[13px] ${on ? "bg-[#e8e8e8] font-semibold" : ""}`}
            >
              <span className="tnum whitespace-nowrap">{fmtMonth(m)}</span>
              <span aria-hidden className="block h-1.5 rounded-full bg-[#ececec]">
                <span className={`block h-full rounded-full ${on ? "bg-foreground" : "bg-[#a9a9a9]"}`} style={{ width: `${k ? Math.max(4, (k / max) * 100) : 0}%` }} />
              </span>
              <span className="text-right text-muted-foreground tnum">{nf.format(k)}</span>
            </button>
          )
        })}
      </div>
      <OlderButton counts={counts} value={value} firstMonth={firstMonth} onPick={onPick} className="mt-1 px-1.5" />
    </div>
  )
}

/* ---------- Sort: newest saved, oldest saved, newest posted ---------- */

export const SORTS = [
  { value: "", label: "Newest saved" },
  { value: "old", label: "Oldest saved" },
  { value: "posted", label: "Newest posted" },
]
/** While searching, "" is the best match (words + meaning) and "new" the newest saved. */
const SEARCH_SORTS = [{ value: "", label: "Best match" }, { value: "new", label: "Newest saved" }, ...SORTS.slice(1)]

export function SortMenu({ value, onChange, compact, searching }: { value: string; onChange: (v: string) => void; compact?: boolean; searching?: boolean }) {
  const sorts = searching ? SEARCH_SORTS : SORTS
  const cur = sorts.find((s) => s.value === value) ?? (value === "new" ? SORTS[0] : sorts[0])
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className={`h-9 shrink-0 gap-1.5 rounded-lg px-2.5 text-[13.5px] font-normal text-[#3a3a3a] hover:bg-[#f0f0f0] ${compact ? "size-10 px-0" : ""}`} aria-label={`Sort: ${cur.label}`}>
          <ArrowDownUp className="size-4" aria-hidden />
          {!compact && cur.label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuLabel className="text-[12.5px] font-normal text-muted-foreground">Sort by</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={cur.value || "_"} onValueChange={(v) => onChange(v === "_" ? "" : v)}>
          {sorts.map((s) => (
            <DropdownMenuRadioItem key={s.label} value={s.value || "_"} className="text-[14px]">
              {s.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/* ---------- View: List, Compact, or Grid ---------- */

export type LayoutMode = "list" | "compact" | "grid"

export function ViewSwitch({ value, onChange, compact }: { value: LayoutMode; onChange: (v: LayoutMode) => void; compact?: boolean }) {
  // Phone: one button cycling list -> compact -> grid to leave room for the title.
  if (compact) {
    const next: LayoutMode = value === "list" ? "compact" : value === "compact" ? "grid" : "list"
    const label = value === "list" ? "List view, switch to compact" : value === "compact" ? "Compact view, switch to grid" : "Grid view, switch to list"
    return (
      <Button
        variant="ghost"
        className="size-10 shrink-0 rounded-lg px-0 text-[#3a3833] hover:bg-[#e8e5dc]"
        aria-label={label}
        onClick={() => onChange(next)}
      >
        {value === "grid" ? <LayoutGrid className="size-4" aria-hidden /> : value === "compact" ? <List className="size-4" aria-hidden /> : <Rows3 className="size-4" aria-hidden />}
      </Button>
    )
  }
  const item =
    "h-8 w-8 rounded-md px-0 text-[#66625b] hover:bg-transparent hover:text-foreground data-[state=on]:bg-white data-[state=on]:text-foreground data-[state=on]:shadow-[0_1px_2px_rgba(24,22,18,0.08),0_0_0_1px_#dedbd2]"
  return (
    <ToggleGroup type="single" value={value} onValueChange={(v) => v && onChange(v as LayoutMode)} aria-label="View" className="shrink-0 gap-0.5 rounded-lg bg-[#e9e6dd] p-0.5">
      <ToggleGroupItem value="list" aria-label="List view" title="List" className={item}>
        <Rows3 className="size-4" aria-hidden />
      </ToggleGroupItem>
      <ToggleGroupItem value="compact" aria-label="Compact view" title="Compact" className={item}>
        <List className="size-4" aria-hidden />
      </ToggleGroupItem>
      <ToggleGroupItem value="grid" aria-label="Grid view" title="Grid" className={item}>
        <LayoutGrid className="size-4" aria-hidden />
      </ToggleGroupItem>
    </ToggleGroup>
  )
}

/* ---------- The Filters panel: source, kind, time, summaries (popover on desktop, sheet on phone) ---------- */

export type FilterProps = {
  sources: SourceRow[] | null // null: one source only, no Source filter
  sourceCounts: Map<string, number>
  sourceAll: number
  src: string
  onSource: (f: string) => void
  kinds: string[]
  kindCounts: Map<string, number>
  kind: string
  onKind: (k: string) => void
  months: string[]
  monthCounts: Map<string, number>
  month: string
  firstMonth: string
  onMonth: (m: string) => void
  summaries: boolean
  onSummaries: (v: boolean) => void
  phone?: boolean
}

export function FiltersBody(f: FilterProps) {
  return (
    <div className="grid gap-6">
      {f.sources && (
        <Field label="Source">
          <SourceToggle sources={f.sources} counts={f.sourceCounts} all={f.sourceAll} value={f.src} onChange={f.onSource} />
        </Field>
      )}
      {f.kinds.length > 0 && (
        <Field label="Kind">
          <KindToggle kinds={f.kinds} counts={f.kindCounts} value={f.kind} onChange={f.onKind} />
        </Field>
      )}
      <Field label="Posted">
        {f.phone ? (
          <MonthList months={f.months} counts={f.monthCounts} value={f.month} firstMonth={f.firstMonth} onPick={f.onMonth} />
        ) : (
          <MonthChart months={f.months} counts={f.monthCounts} value={f.month} firstMonth={f.firstMonth} onPick={f.onMonth} />
        )}
      </Field>
      <div className="flex min-h-11 items-center justify-between gap-3 border-t border-[var(--card-line)] pt-4">
        <label htmlFor="f-sum" className="text-[13.5px] font-medium">
          Show summaries
          <span className="block text-[12.5px] font-normal text-muted-foreground">A one-line gist on every card in the list</span>
        </label>
        <Switch id="f-sum" checked={f.summaries} onCheckedChange={f.onSummaries} />
      </div>
    </div>
  )
}

/* ---------- Active filters as removable chips ---------- */

export type Chip = { key: string; label: string; icon?: ReactNode; onRemove: () => void }

export function ActiveChips({ chips, onClear }: { chips: Chip[]; onClear: () => void }) {
  if (!chips.length) return null
  return (
    <div role="group" aria-label="Active filters" className="flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          onClick={c.onRemove}
          aria-label={`Remove filter: ${c.label}`}
          className="inline-flex h-8 max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-[#dcdcdc] bg-white pr-2 pl-3 text-[13px] text-[#2b2b2b] hover:border-[#bdbdbd] hover:bg-[#fafafa]"
        >
          {c.icon}
          <span className="truncate">{c.label}</span>
          <X className="size-3.5 shrink-0 text-[#6b6b6b]" aria-hidden />
        </button>
      ))}
      <button type="button" onClick={onClear} className="inline-flex h-8 cursor-pointer items-center px-1.5 text-[13px] text-muted-foreground underline underline-offset-2 hover:text-foreground">
        Clear all
      </button>
    </div>
  )
}
