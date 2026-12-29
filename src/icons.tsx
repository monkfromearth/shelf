import { useId } from "react"
import { srcOf } from "./order"
import type { Src } from "./types"

export type SourceKey = "x" | Src

/**
 * Bespoke Shelf app mark: three volumes resting on a clean architectural ledge, the right volume
 * leaning in signature warm amber-terracotta inside an obsidian squircle.
 */
export function ShelfMark({ className = "size-7 shrink-0" }: { className?: string }) {
  const uid = useId()
  const bg = `shelf-bg-${uid}`
  const amb = `shelf-amb-${uid}`
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden className={className}>
      <defs>
        <linearGradient id={bg} x1="10" y1="4" x2="54" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#292723" />
          <stop offset="1" stopColor="#141311" />
        </linearGradient>
        <linearGradient id={amb} x1="39" y1="18" x2="50" y2="43" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#f2b05e" />
          <stop offset="1" stopColor="#d87528" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${bg})`} />
      <rect x="1" y="1" width="62" height="62" rx="15" stroke="#ffffff" strokeOpacity="0.12" strokeWidth="1.5" />
      <rect x="14.5" y="16" width="8.5" height="26" rx="2.5" fill="#ffffff" />
      <rect x="26" y="21" width="8.5" height="21" rx="2.5" fill="#f6f4ee" fillOpacity="0.78" />
      <rect x="38.5" y="18" width="8.5" height="24" rx="2.5" fill={`url(#${amb})`} transform="rotate(-13 42.75 30)" />
      <rect x="12" y="45.5" width="40" height="4.5" rx="2.25" fill="#f6f4ee" />
    </svg>
  )
}

/**
 * Minimal monochrome SVG glyphs for the nine sources (X, LinkedIn, GitHub, Chrome, Hacker News,
 * Instagram, YouTube, Reddit, Newsletters). Optically balanced inside a 24x24 box and driven by currentColor so they stay quiet
 * everywhere they appear.
 */
export function SourceIcon({ src, className = "size-4 shrink-0" }: { src?: Src | "x" | string; className?: string }) {
  const key = src && src !== "x" ? src : "x"
  switch (key) {
    case "li":
      return (
        <svg viewBox="-1.8 -1.8 27.6 27.6" fill="currentColor" aria-hidden className={className}>
          <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
        </svg>
      )
    case "gh":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
          <path d="M12 1.75C6.34 1.75 1.75 6.34 1.75 12c0 4.53 2.94 8.37 7.01 9.73.51.09.7-.22.7-.49 0-.24-.01-1.05-.01-1.91-2.85.62-3.45-1.21-3.45-1.21-.47-1.18-1.14-1.5-1.14-1.5-.93-.63.07-.62.07-.62 1.03.07 1.57 1.06 1.57 1.06.92 1.57 2.4 1.12 2.99.85.09-.66.36-1.12.65-1.37-2.28-.26-4.67-1.14-4.67-5.07 0-1.12.4-2.03 1.06-2.75-.11-.26-.46-1.3.1-2.71 0 0 .86-.28 2.82 1.05a9.8 9.8 0 0 1 2.56-.34c.87 0 1.75.12 2.56.34 1.96-1.33 2.82-1.05 2.82-1.05.56 1.41.21 2.45.1 2.71.66.72 1.06 1.63 1.06 2.75 0 3.94-2.4 4.81-4.68 5.06.37.32.7.94.7 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.71.49A10.25 10.25 0 0 0 22.25 12c0-5.66-4.59-10.25-10.25-10.25Z" />
        </svg>
      )
    case "cr":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
          <circle cx="12" cy="12" r="9.5" />
          <circle cx="12" cy="12" r="3.6" />
          <path d="M12 8.4h8.79M15.12 13.8l-4.4 7.61M8.88 13.8 4.49 6.19" />
        </svg>
      )
    case "hn":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M5.75 2.5h12.5A3.25 3.25 0 0 1 21.5 5.75v12.5a3.25 3.25 0 0 1-3.25 3.25H5.75a3.25 3.25 0 0 1-3.25-3.25V5.75A3.25 3.25 0 0 1 5.75 2.5Zm1.45 4 3.75 6.6v4.6h2.1v-4.6l3.75-6.6h-2.15L12 11.4 9.35 6.5H7.2Z"
          />
        </svg>
      )
    case "nl":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
          <rect x="2.6" y="4.6" width="18.8" height="14.8" rx="2.6" />
          <path d="m3.4 6.4 7.4 6.1a1.9 1.9 0 0 0 2.4 0l7.4-6.1" />
        </svg>
      )
    case "yt":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
          <path d="M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.5A3.02 3.02 0 0 0 .5 6.19 31.6 31.6 0 0 0 0 12a31.6 31.6 0 0 0 .5 5.81 3.02 3.02 0 0 0 2.12 2.14c1.88.5 9.38.5 9.38.5s7.5 0 9.38-.5a3.02 3.02 0 0 0 2.12-2.14A31.6 31.6 0 0 0 24 12a31.6 31.6 0 0 0-.5-5.81ZM9.55 15.57V8.43L15.82 12l-6.27 3.57Z" />
        </svg>
      )
    case "rd":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2Zm5.8 11.33c.02.16.03.32.03.49 0 2.49-2.89 4.51-6.46 4.51-3.56 0-6.45-2.02-6.45-4.51 0-.17.01-.33.03-.49a1.48 1.48 0 0 1-.82-1.33c0-.82.66-1.48 1.48-1.48.4 0 .76.16 1.02.41 1.01-.72 2.4-1.18 3.94-1.24l.75-3.53a.45.45 0 0 1 .54-.35l2.48.53a1.06 1.06 0 1 1-.16.88l-2.11-.45-.65 3.06c1.5.08 2.86.54 3.85 1.25.27-.25.62-.4 1.02-.4.82 0 1.48.66 1.48 1.48 0 .58-.34 1.09-.82 1.33ZM9.44 12.6a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm5.12 0a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm-.24 3.55c-.76.76-2.21.82-2.64.82h-.01c-.43 0-1.88-.06-2.64-.82a.36.36 0 0 1 .51-.51c.48.48 1.5.65 2.13.65h.01c.63 0 1.65-.17 2.13-.65a.36.36 0 0 1 .51.51Z" />
        </svg>
      )
    case "ig":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
          <rect x="2.6" y="2.6" width="18.8" height="18.8" rx="5.2" />
          <circle cx="12" cy="12" r="4.1" />
          <circle cx="17.3" cy="6.7" r="1.25" fill="currentColor" stroke="none" />
        </svg>
      )
    default:
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      )
  }
}

export function PostSourceIcon({ p, className = "size-3.5 shrink-0" }: { p: { src?: Src }; className?: string }) {
  return <SourceIcon src={srcOf(p)} className={className} />
}

/** Whisper-quiet brand-inspired accent palette per source (used on hover & subtle indicators). */
export const SOURCE_ACCENT: Record<string, { bar: string; badge: string; text: string }> = {
  x: { bar: "#181715", badge: "group-hover:bg-[#181715] group-hover:text-white", text: "#181715" },
  li: { bar: "#0a66c2", badge: "group-hover:bg-[#0a66c2] group-hover:text-white", text: "#0a66c2" },
  gh: { bar: "#3b3759", badge: "group-hover:bg-[#24292f] group-hover:text-white", text: "#24292f" },
  cr: { bar: "#1a73e8", badge: "group-hover:bg-[#1a73e8] group-hover:text-white", text: "#1a73e8" },
  hn: { bar: "#d4550d", badge: "group-hover:bg-[#d4550d] group-hover:text-white", text: "#c44d0a" },
  ig: { bar: "#c13584", badge: "group-hover:bg-[#c13584] group-hover:text-white", text: "#b02e76" },
  yt: { bar: "#cc0000", badge: "group-hover:bg-[#cc0000] group-hover:text-white", text: "#b80000" },
  rd: { bar: "#ff4500", badge: "group-hover:bg-[#ff4500] group-hover:text-white", text: "#c93800" },
  nl: { bar: "#d93025", badge: "group-hover:bg-[#d93025] group-hover:text-white", text: "#c5221f" },
}

const LANG_COLORS: Record<string, string> = {
  python: "#3572A5",
  typescript: "#3178c6",
  javascript: "#d6b62e",
  rust: "#ce7648",
  go: "#009dc4",
  "c++": "#e34673",
  c: "#555555",
  cuda: "#3a7d3a",
  shell: "#5ca632",
  swift: "#e84a31",
  "jupyter notebook": "#DA5B0B",
  html: "#e34c26",
  css: "#563d7c",
  java: "#b07219",
  kotlin: "#8d63e0",
  zig: "#d98245",
  nix: "#6666d6",
  ruby: "#701516",
  lua: "#000080",
  mdx: "#c98b2c",
  markdown: "#083fa1",
}

/** GitHub-style dot color for a repo's primary programming language. */
export function langColor(lang?: string): string {
  if (!lang) return "#8c877d"
  return LANG_COLORS[lang.toLowerCase()] ?? "#8c877d"
}

export function LangDot({ lang }: { lang?: string }) {
  if (!lang) return null
  return <span aria-hidden className="inline-block size-2 shrink-0 rounded-full" style={{ backgroundColor: langColor(lang) }} />
}
