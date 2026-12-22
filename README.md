<p align="center">
  <img src="./public/favicon.svg" alt="Shelf mark" width="72" height="72" />
</p>

<h1 align="center">Shelf</h1>

<p align="center">
  <strong>Local-first, zero-backend personal knowledge shelf</strong> for your saves across X, LinkedIn, GitHub stars, Chrome bookmarks, Hacker News favorites, and Instagram reels — with instant hybrid keyword + in-browser semantic search.
</p>

<p align="center">
  <a href="https://monkfromearth.github.io/shelf/"><img src="https://img.shields.io/badge/Docs-GitHub%20Pages-181715?style=flat-square" alt="Documentation" /></a>
  <a href="https://monkfromearth.github.io/shelf/demo/"><img src="https://img.shields.io/badge/Live%20Demo-Try%20Shelf-d87528?style=flat-square" alt="Live Demo" /></a>
  <a href="./AGENTS.md"><img src="https://img.shields.io/badge/Agent--Native-AGENTS.md-3b3759?style=flat-square" alt="AGENTS.md" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-66625b?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/React%2019-Vite%208%20%C2%B7%20TS-3178c6?style=flat-square" alt="React 19 · Vite 8 · TypeScript" />
</p>

<p align="center">
  <img src="./docs/assets/browse-desktop.png" alt="Shelf Browse home with 6-source bento deck and recently saved cards" width="100%" />
</p>

---

## Highlights

- **Six sources, one calm editorial UI** — Unifies X posts & articles, LinkedIn saves, GitHub starred repos (with language color dots & cleaned README excerpts), Chrome bookmarks (with folder hierarchy), Hacker News favorites (`▲` scores & direct discussions), and Instagram reels (separated, copyable transcripts).
- **Zero backend, zero lock-in** — Compiles your library into plain static files (`dist/`). No database, no cloud sync fees, no runtime CDN calls — self-hosted Inter font, ONNX runtime, and int8 vectors.
- **Hybrid lexical + local semantic search** — Merges instant word-start IDF matching with `Snowflake/snowflake-arctic-embed-xs` (q8 ONNX, 384d int8 vectors) running in a browser Web Worker via Reciprocal Rank Fusion (`k = 60`).
- **CSLS-corrected Related items** — Precomputes 6 nearest neighbors per save using Cross-Domain Similarity Local Scaling to eliminate embedding hubs.
- **Built for daily reading & keyboard triage** — Editorial Browse home (6-source bento deck, Rediscover spotlight, topic directory), `List · Compact · Grid` views, docked desktop split-pane reader (`≥ 1280px`), `⌘K` / `/` command palette, and full `j`/`k`/`o`/`Enter`/`Esc` navigation.
- **Agent-native repository** — Ships with [`AGENTS.md`](./AGENTS.md), [`CLAUDE.md`](./CLAUDE.md), [`.github/copilot-instructions.md`](./.github/copilot-instructions.md), Draft 2020-12 [`schemas/data.schema.json`](./schemas/data.schema.json), and runnable workflows in [`docs/workflows/`](./docs/workflows/).

---

## Interface

<table>
  <tr>
    <td width="65%" valign="top">
      <img src="./docs/assets/split-pane-desktop.png" alt="Compact scan view with docked split-pane reader and Instagram transcript" width="100%" />
      <br /><sub><strong>Compact scan view + docked split-pane reader</strong> — triage all 6 sources side-by-side with <code>j</code>/<code>k</code>, GitHub language dots, HN <code>▲</code> badges, and copyable Instagram transcripts.</sub>
    </td>
    <td width="35%" valign="top">
      <img src="./docs/assets/mobile-browse.png" alt="Shelf mobile Browse view" width="100%" />
      <br /><sub><strong>Mobile-first ergonomics</strong> — responsive 2×3 source deck, swipeable shelves, and slide-over reader sheet.</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <img src="./docs/assets/cmdk-desktop.png" alt="Shelf Cmd+K command menu with source icons" width="100%" />
      <br /><sub><strong>Keyboard-first command palette (<code>⌘K</code> / <code>/</code>)</strong> — jump to any source, topic, subtopic, person, tag, or run hybrid keyword + local semantic search.</sub>
    </td>
  </tr>
</table>

---

## Quickstart (60 seconds)

Requires **Node.js ≥ 22.6** and **pnpm**.

```bash
git clone https://github.com/monkfromearth/shelf.git
cd shelf
pnpm install
pnpm dev
```

On first run, `pnpm dev` automatically seeds gitignored `public/` with the **100% synthetic 6-source demo dataset** (`demo/`), so you can explore Browse, Compact split-pane reading, IG transcripts, GitHub READMEs, HN favorites, and `⌘K` immediately.

Run the full verification suite:

```bash
pnpm check
python3 pipeline/validate.py --dir demo
```

---

## Set Up With Your Own Data (Agent-First)

Hand Shelf straight to your coding agent (Claude Code, Codex, Cursor, Antigravity):

> *"Read `AGENTS.md` and follow `docs/workflows/setup-for-your-data.md` to import my GitHub stars, Chrome bookmarks, and Hacker News favorites, categorize them into a taxonomy tailored to my saves, generate local semantic embeddings, and verify with `pnpm check`."*

Or run the pipeline manually (Python 3.10+ stdlib only; optional `Pillow` for WebP thumbnails):

```bash
cp .env.example .env

# 1. Ingest one or more sources into data/*.jsonl (gitignored)
python3 pipeline/sources/github_stars.py
python3 pipeline/sources/hacker_news.py --user <your-hn-username>
python3 pipeline/sources/chrome_bookmarks.py --since 2025-01-01 --fetch-meta
python3 pipeline/sources/import_jsonl.py --source ig --input /path/to/ig-export.jsonl

# 2. Optional: resumable LLM categorization (Gemini or OpenAI-compatible)
python3 pipeline/categorise.py

# 3. Export static bundle and validate against schemas/data.schema.json
python3 pipeline/export.py
python3 pipeline/validate.py --dir public

# 4. Optional: build local int8 embeddings + CSLS Related + browser ONNX assets
pnpm embed

# 5. Launch or build static dist/
pnpm dev
pnpm build
```

---

## Architecture

```mermaid
flowchart LR
  S["6 Sources<br/>(X · LinkedIn · GitHub · Chrome · HN · IG)"] --> J["data/*.jsonl<br/>(gitignored)"]
  J --> C["pipeline/categorise.py<br/>(Gemini / OpenAI-compatible)"]
  C --> E["pipeline/export.py<br/>(data · text · articles · WebP)"]
  E --> V["pipeline/embed.mjs<br/>(arctic-embed-xs int8 + CSLS)"]
  V --> B["Static Vite Bundle<br/>(React 19 + Web Worker RRF)"]
```

---

## Supported Sources

| Source | Code | Connector | Rendered metadata |
|---|---|---|---|
| ![X](https://img.shields.io/badge/X-181715?style=flat-square&logo=x&logoColor=white) | `x` | `pipeline/sources/import_jsonl.py --source x` | Posts, quotes, media grids, X Article markdown, profiles |
| ![LinkedIn](https://img.shields.io/badge/LinkedIn-0A66C2?style=flat-square&logo=linkedin&logoColor=white) | `li` | `pipeline/sources/import_jsonl.py --source li` | Saved posts, author headlines, link/doc cards, profiles |
| ![GitHub](https://img.shields.io/badge/GitHub-24292F?style=flat-square&logo=github&logoColor=white) | `gh` | `pipeline/sources/github_stars.py` | `owner/repo`, language dots, stars/forks, topics, README excerpts |
| ![Chrome](https://img.shields.io/badge/Chrome-1A73E8?style=flat-square&logo=googlechrome&logoColor=white) | `cr` | `pipeline/sources/chrome_bookmarks.py` | Domain, title, meta description, preserved bookmark folder paths |
| ![Hacker News](https://img.shields.io/badge/Hacker%20News-D4550D?style=flat-square&logo=ycombinator&logoColor=white) | `hn` | `pipeline/sources/hacker_news.py` | Domain, warm `▲` score badge, direct HN discussion links, Ask/Show HN |
| ![Instagram](https://img.shields.io/badge/Instagram-C13584?style=flat-square&logo=instagram&logoColor=white) | `ig` | `pipeline/sources/import_jsonl.py --source ig` | `@handle`, `Reel` badges, separated copyable `Transcript` cards |

Want to add Reddit, YouTube, Readwise, Raindrop, or Pocket? Follow [`docs/workflows/add-a-source.md`](./docs/workflows/add-a-source.md).

---

## Documentation & Deployment

- **Documentation & Live Demo**: [monkfromearth.github.io/shelf](https://monkfromearth.github.io/shelf/) (deployed via [`.github/workflows/pages.yml`](./.github/workflows/pages.yml) from `docs-site/` + synthetic demo at `/demo/`)
- **Agent specification**: [`AGENTS.md`](./AGENTS.md)
- **Architecture deep dive**: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)
- **Pipeline reference**: [`pipeline/README.md`](./pipeline/README.md)
- **Data schema**: [`schemas/data.schema.json`](./schemas/data.schema.json)
- **Subpath deployment**: `SHELF_BASE_PATH=/shelf/ pnpm build`
- **Privacy note**: Personal bookmarks are sensitive — if you host your own data, deploy `dist/` behind authentication or a private Tailscale network.

## Contributing & License

Contributions from humans and AI agents are welcome — see [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`SECURITY.md`](./SECURITY.md). Licensed under the [MIT License](./LICENSE).
