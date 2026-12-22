import { useMemo, useState, type MouseEvent } from "react"
import { ExternalLink } from "lucide-react"
import { SourceIcon } from "./icons"
import { authorKey, nf } from "./lib"
import { Face } from "./post"
import type { Post, Src } from "./types"

/** Someone the user saves from: an X account, LinkedIn author, or Instagram creator, with how many of their items kept. */
export type Person = { key: string; name: string; handle: string; src?: Src; av?: 1; n: number }

/** Every author with their count (any source), and the people (X, LinkedIn, Instagram) most saved first. */
export function usePeople(posts: Post[]) {
  return useMemo(() => {
    const all = new Map<string, Person>()
    for (const p of posts) {
      const k = authorKey(p)
      const cur = all.get(k)
      if (cur) {
        cur.n++
        if (!cur.av && p.av) cur.av = 1
      } else all.set(k, { key: k, name: p.src === "gh" ? p.handle : p.author || p.handle, handle: p.handle, src: p.src, av: p.av, n: 1 })
    }
    const people = [...all.values()].filter((x) => (x.src ?? "x") === "x" || x.src === "li" || x.src === "ig").sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
    return { all, people }
  }, [posts])
}

/** Tags with their counts, most used first. */
export function useTags(posts: Post[]) {
  return useMemo(() => {
    const c = new Map<string, number>()
    for (const p of posts) for (const t of p.tags ?? []) c.set(t, (c.get(t) ?? 0) + 1)
    return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [posts])
}

/** "@handle" on X/Instagram, "LinkedIn" on LinkedIn. */
export const personSub = (x: Person) =>
  (x.src ?? "x") === "x" || x.src === "ig"
    ? x.handle.toLowerCase() !== x.name.toLowerCase()
      ? `@${x.handle}`
      : x.src === "ig"
        ? "Instagram"
        : ""
    : x.src === "li"
      ? "LinkedIn"
      : ""

const nav = (run: () => void) => (e: MouseEvent) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
  e.preventDefault()
  run()
}

/** One person as a quiet row: picture, name, handle, count. */
export function PersonLink({ x, href, onPick, wide }: { x: Person; href: string; onPick: (k: string) => void; wide?: boolean }) {
  const sub = personSub(x)
  return (
    <a
      href={href}
      onClick={nav(() => onPick(x.key))}
      aria-label={`${x.name}${sub ? `, ${sub}` : ""}, ${nf.format(x.n)} saved`}
      className={`flex min-h-14 min-w-0 items-center gap-3 rounded-2xl border border-[var(--card-line)] bg-white px-3.5 py-2.5 shadow-[var(--card-shadow)] transition-[border-color,box-shadow] hover:border-[var(--card-hover)] hover:shadow-[var(--card-shadow-hover)] ${wide ? "w-full" : "w-[236px] shrink-0 snap-start sm:w-[252px]"}`}
    >
      <Face name={x.name} handle={x.handle} av={x.av} src={x.src} />
      <span className="min-w-0 flex-1 leading-5">
        <span className="block truncate text-[14.5px] font-semibold">{x.name}</span>
        <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <SourceIcon src={x.src} className="size-3 shrink-0 text-[#737373]" />
          <span className="truncate">{sub || (x.src === "li" ? "LinkedIn" : x.src === "ig" ? "Instagram" : "X")}</span>
        </span>
      </span>
      <span className="shrink-0 font-mono text-[12px] text-muted-foreground tnum">{nf.format(x.n)}</span>
    </a>
  )
}

/** The People page: everyone saved twice or more, most saved first, with a name filter. */
export function PeoplePage({ people, href, onPick }: { people: Person[]; href: (patch: Record<string, string>) => string; onPick: (k: string) => void }) {
  const [q, setQ] = useState("")
  const [limit, setLimit] = useState(60)
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    const base = people.filter((x) => x.n >= 2)
    return s ? base.filter((x) => x.name.toLowerCase().includes(s) || x.handle.toLowerCase().includes(s)) : base
  }, [people, q])
  return (
    <div className="mx-auto max-w-[960px] pt-2 pb-24">
      <label className="block max-w-[360px]">
        <span className="sr-only">Find a person</span>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find a person"
          className="h-10 w-full rounded-lg border border-[#e2e2e2] bg-white px-3 text-[15px] outline-none placeholder:text-[#6b6b6b] focus-visible:border-foreground"
        />
      </label>
      <p className="mt-3 text-[13px] text-muted-foreground" aria-live="polite">
        {q.trim() ? `${nf.format(list.length)} ${list.length === 1 ? "match" : "matches"}` : "Everyone saved twice or more, most saved first"}
      </p>
      <ul className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {list.slice(0, limit).map((x) => (
          <li key={x.key} className="flex min-w-0">
            <PersonLink x={x} href={href({ u: x.key })} onPick={onPick} wide />
          </li>
        ))}
      </ul>
      {list.length > limit && (
        <button type="button" onClick={() => setLimit((n) => n + 120)} className="mt-6 min-h-10 cursor-pointer text-[14px] text-[#333] underline underline-offset-2 hover:text-foreground">
          Show more people
        </button>
      )}
    </div>
  )
}


/** Their profile on X, LinkedIn, or Instagram. */
export const profileUrl = (x: Person) =>
  (x.src ?? "x") === "x" ? `https://x.com/${x.handle}` : x.src === "li" ? `https://www.linkedin.com/in/${x.handle}/` : x.src === "ig" ? `https://www.instagram.com/${x.handle}/` : ""

/** The top of a person's page: picture, handle, how many saved, and a link to their profile. */
export function PersonHead({ x }: { x: Person }) {
  const sub = personSub(x)
  const url = profileUrl(x)
  const site = x.src === "li" ? "LinkedIn" : x.src === "ig" ? "Instagram" : "X"
  return (
    <div className="mx-auto mb-6 flex max-w-[640px] items-center gap-3.5 rounded-2xl border border-[var(--card-line)] bg-white px-4 py-3.5 shadow-[var(--card-shadow)]">
      <Face name={x.name} handle={x.handle} av={x.av} src={x.src} size="lg" />
      <p className="min-w-0 flex-1 text-[14px] leading-5 text-muted-foreground">
        {sub && sub !== "LinkedIn" && sub !== "Instagram" && <span className="block truncate font-medium text-foreground">{sub}</span>}
        <span className="inline-flex items-center gap-1.5">
          <SourceIcon src={x.src} className="size-3.5 shrink-0 text-[#6b6b6b]" />
          <span>
            {nf.format(x.n)} saved from them{x.src === "li" ? " on LinkedIn" : x.src === "ig" ? " on Instagram" : ""}
          </span>
        </span>
      </p>
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#dcdcdc] px-3 text-[13.5px] font-medium hover:bg-[#f4f4f4]"
        >
          Open on {site}
          <ExternalLink className="size-4 text-[#555]" aria-hidden />
        </a>
      )}
    </div>
  )
}

/** "People ›" before a person's name in the title: the way back to everyone. */
export function PeopleHead({ href, onPeople }: { href: string; onPeople: () => void }) {
  return (
    <a href={href} onClick={nav(onPeople)} className="shrink-0 text-[13px] text-[#5c5c5c] hover:text-foreground hover:underline md:text-[14px]">
      People<span aria-hidden> ›</span>
    </a>
  )
}
