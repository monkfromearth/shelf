import type { ReactNode } from "react"
import { RichText } from "./post"

// A small markdown renderer for X Article bodies (jina markdown). It builds React elements only,
// never raw HTML, and links only to http(s) URLs.

const safe = (u: string) => (/^https?:\/\//i.test(u) ? u : undefined)

// Groups: 1 linked image (2 src), 3 image (4 src), 5 link (6 label, 7 url), 8 strong (9 or 10),
// 11 code (12), 13 emphasis (14 or 15). Underscore forms need a non-word edge (snake_case stays).
const INLINE =
  /(\[!\[[^\]]*\]\(([^)\s]+)[^)]*\)\]\([^)]*\))|(!\[[^\]]*\]\(([^)\s]+)[^)]*\))|(\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\))|(\*\*(?!\s)([^*\n]+?)\*\*|(?<![\w_])__(?!\s)([^_\n]+?)__(?!_))|(`([^`]+)`)|((?<![\w*])\*(?![\s*])([^*\n]+?)\*(?![\w*])|(?<![\w_])_(?![\s_])([^_\n]+?)_(?![\w_]))/g

const LIT = "\uE000"
// Plain text: drop escapes, then any emphasis marks left unpaired by jina's markup (runs of ** or __,
// or a lone _ at a word edge), then put the real underscores back.
const unescape = (s: string) =>
  s
    .replace(/\\([\\`*_{}[\]()#+\-.!>|~])/g, "$1")
    .replace(/\*{2,}|_{2,}/g, "")
    .replace(/(?<!\w)_(?=\S)|(?<=\S)_(?!\w)/g, "")
    .replaceAll(LIT, "_")

function Inline({ text: raw, re }: { text: string; re: RegExp | null }) {
  // jina escapes emphasis marks (\_how\_); treat them as marks so "_\_how\__" reads as emphasised "how".
  // An escaped underscore inside a word (needs\_review) is a real underscore: kept as LIT until shown.
  const text = raw.replace(/(?<=[\p{L}\p{N}])\\_(?=[\p{L}\p{N}])/gu, LIT).replace(/\\([_*])/g, "$1")
  const out: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(INLINE)) {
    const i = m.index ?? 0
    if (i > last) out.push(<RichText key={`t${i}`} text={unescape(text.slice(last, i))} re={re} />)
    const src = safe((m[2] ?? m[4] ?? "").replaceAll(LIT, "_"))
    if (m[1] || m[3]) {
      if (src) out.push(<img key={`i${i}`} src={src} alt="" loading="lazy" decoding="async" className="my-3 block h-auto max-w-full rounded-md" />)
    } else if (m[5]) {
      const href = safe(m[7].replaceAll(LIT, "_"))
      out.push(
        href ? (
          <a key={`a${i}`} href={href} target="_blank" rel="noreferrer" className="underline decoration-[#c4c4c4] underline-offset-2 hover:decoration-foreground">
            <Inline text={m[6]} re={re} />
          </a>
        ) : (
          <Inline key={`a${i}`} text={m[6]} re={re} />
        ),
      )
    } else if (m[8]) {
      out.push(
        <strong key={`b${i}`} className="font-semibold">
          <Inline text={m[9] ?? m[10]} re={re} />
        </strong>,
      )
    } else if (m[11]) {
      out.push(
        <code key={`c${i}`} className="rounded bg-[var(--soft)] px-1 text-[0.9em]">
          {m[12].replaceAll(LIT, "_")}
        </code>,
      )
    } else if (m[13]) {
      out.push(
        <em key={`e${i}`}>
          <Inline text={m[14] ?? m[15]} re={re} />
        </em>,
      )
    }
    last = i + m[0].length
  }
  if (last < text.length) out.push(<RichText key="end" text={unescape(text.slice(last))} re={re} />)
  return <>{out}</>
}

const LIST = /^\s*([-*+]|\d+[.)])\s+/
const TABLE_SEP = /^\s*\|?\s*:?-{2,}/

export function Markdown({ src, re }: { src: string; re: RegExp | null }) {
  const lines = src.split("\n")
  const blocks: ReactNode[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    const k = `k${i}`
    if (!line.trim()) {
      i++
      continue
    }
    if (line.startsWith("```")) {
      const code: string[] = []
      i++
      while (i < lines.length && !lines[i].startsWith("```")) code.push(lines[i++])
      i++
      blocks.push(
        <pre key={k} className="my-4 overflow-x-auto rounded-md bg-[var(--soft)] p-3 text-[13px] leading-[1.5]">
          <code>{code.join("\n")}</code>
        </pre>,
      )
      continue
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line)
    if (h) {
      blocks.push(
        <h4 key={k} className={`mt-6 mb-2 font-sans font-bold ${h[1].length <= 2 ? "text-[19px]" : "text-[17px]"}`}>
          <Inline text={h[2]} re={re} />
        </h4>,
      )
      i++
      continue
    }
    if (LIST.test(line)) {
      const ordered = /^\s*\d/.test(line)
      const items: string[] = []
      while (i < lines.length && (LIST.test(lines[i]) || (lines[i].trim() && /^\s{2,}/.test(lines[i]) && items.length))) {
        if (LIST.test(lines[i])) items.push(lines[i].replace(LIST, ""))
        else items[items.length - 1] += ` ${lines[i].trim()}`
        i++
      }
      const Tag = ordered ? "ol" : "ul"
      blocks.push(
        <Tag key={k} className={`my-3 grid gap-1.5 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}>
          {items.map((t, j) => (
            <li key={j}>
              <Inline text={t} re={re} />
            </li>
          ))}
        </Tag>,
      )
      continue
    }
    if (line.startsWith(">")) {
      const q: string[] = []
      while (i < lines.length && lines[i].startsWith(">")) q.push(lines[i++].replace(/^>\s?/, ""))
      blocks.push(
        <blockquote key={k} className="my-4 border-l border-[#cfcfcf] pl-4 text-[#444]">
          <Inline text={q.join("\n")} re={re} />
        </blockquote>,
      )
      continue
    }
    if (line.trim().startsWith("|")) {
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        if (!TABLE_SEP.test(lines[i].replace(/^\s*\|/, ""))) rows.push(lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()))
        i++
      }
      blocks.push(
        <div key={k} className="my-4 overflow-x-auto">
          <table className="w-full border-collapse text-[13.5px]">
            <tbody>
              {rows.map((r, j) => (
                <tr key={j} className="border-b border-[var(--hair)]">
                  {r.map((c, n) => (
                    <td key={n} className={`py-1.5 pr-4 align-top ${j === 0 ? "font-medium" : ""}`}>
                      <Inline text={c} re={re} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
      continue
    }
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !/^(```|#{1,6}\s|>|\s*\|)/.test(lines[i]) && !LIST.test(lines[i])) para.push(lines[i++])
    if (!para.length) para.push(lines[i++])
    blocks.push(
      <p key={k} className="my-3 whitespace-pre-line">
        <Inline text={para.join("\n")} re={re} />
      </p>,
    )
  }
  return <div className="max-w-[65ch] text-[15.5px] leading-[1.65] [overflow-wrap:anywhere]">{blocks}</div>
}
