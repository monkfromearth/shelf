# DESIGN.md

Visual and interaction specification for **Shelf**. Read this before modifying components, CSS, icons, or layouts so AI agents and contributors preserve the app's visual craft.

## Aesthetic direction

**Warm editorial paper-and-ink** — inspired by tactile reading tools and archival indexes. Calm, high-density without clutter, zero neon gradients, zero heavy drop shadows. Saved artifacts (pure white cards) lift softly off a warm stone canvas.

## Color tokens (`src/index.css`)

| Role | Hex | Usage | Contrast note |
|---|---|---|---|
| Canvas (`--page`) | `#f6f5f0` | Main viewport background | Light warm stone |
| Sidebar (`--sidebar`) | `#efede6` | Left navigation rail & mobile drawer | Distinct tactile rail |
| Surface (`--card`) | `#ffffff` | Cards, command palette, docked reader | Pure white artifacts |
| Primary ink (`--foreground`) | `#181715` | Headings, body text, active pills | > 15:1 on white & canvas |
| Muted ink (`--muted-foreground`) | `#66625b` | Dates, counts, handles, sublabels | ≥ 5.2:1 WCAG AA on white, canvas, & sidebar |
| Hairline (`--card-line`) | `#e5e2da` | 1px card & panel borders | Quiet structural framing |
| Hover line (`--card-hover`) | `#cbc6ba` | Card & control hover border | Clear affordance without loud color |
| Soft surface (`--soft`) | `#eeece5` | Media frames, inline code, pill tracks | Warm neutral fill |
| Signature amber | `#d87528` | Shelf mark leaning volume, reading progress bar, subtle sparkle | Used sparingly as the sole brand accent |
| Search highlight (`<mark>`) | `#f5e2a8` | Matched query terms (ink `#181715`) | Soft highlighter warmth |

## Source-native micro-accents (`src/icons.tsx`)

Keep source icons monochrome at rest (`#55524b` / `#66625b`) so mixed streams stay serene. Apply color only as whisper-quiet domain cues:
- **6-Source Bento Deck hover bloom & share bar**: X `#181715`, LinkedIn `#0a66c2`, GitHub `#24292f`, Chrome `#1a73e8`, Hacker News `#d4550d`, Instagram `#c13584`.
- **GitHub cards**: 8px colored `LangDot` next to primary language (authentic GitHub language hues).
- **Hacker News cards**: warm score pill `bg-[#fff2e8] text-[#b94709]` with `▲` glyph.
- **Instagram cards**: dark-glass `Reel` badge over thumbnails + subtle warm-stone `Transcript` pill (`bg-[#f1efe8] text-[#4a463f]`).

## Typography

- **UI & Reading**: self-hosted `Inter Variable` (`@fontsource-variable/inter`), `font-feature-settings: "cv11", "ss01"`.
- **Display headings**: semibold with tight negative tracking (`tracking-[-0.02em]` to `tracking-[-0.03em]`).
- **Metadata**: monospace (`font-mono text-[11px]`–`text-[12px]`) + `tabular-nums` (`.tnum`) for counts, dates, domains, HN scores, and GitHub stats.
- **Section eyebrows**: `11.5px`, semibold, uppercase, `tracking-[0.04em]`–`tracking-[0.05em]`.

## Elevation & motion

- Cards use `var(--card-shadow)` at rest and `var(--card-shadow-hover)` on hover (`transition-[border-color,box-shadow]`).
- Active cards linked to the docked split-pane reader show `border-foreground ring-1 ring-foreground/15` (or a `3px` left ink bar in `CompactRow`).
- Respect `prefers-reduced-motion: reduce` globally.

## Layout & responsive breakpoints

- **Mobile (`< 768px`)**: slim search header + menu button; horizontal edge-to-edge swipeable source/subtopic strips; 2×3 source deck on Browse; slide-over `PostSheet`. Zero horizontal page overflow at `390px`.
- **Tablet / Compact Desktop (`768px`–`1279px`)**: sticky translucent frosted header (`bg-[#f6f5f0]/90 backdrop-blur-md`), collapsible `264px` sidebar (`>= 1024px`), slide-over `PostSheet`.
- **Wide Desktop (`>= 1280px`)**: opening any item in List, Compact, or Grid views docks `PostPane` (`460px`–`540px`) on the right beside the live feed — no dimming modal backdrop.

## Accessibility rules

- One consistent focus ring (`2px solid #181715`, `outline-offset: 2px`) via `:focus-visible`.
- Touch targets on mobile must be `>= 40px` (`min-h-10` / `size-10`).
- Every icon-only button requires an explicit `aria-label`; never leave dangling `aria-labelledby` IDs.
