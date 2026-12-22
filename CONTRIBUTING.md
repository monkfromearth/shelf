# Contributing to Shelf

Contributions from both humans and AI coding agents are welcome. Before opening a pull request, read [`AGENTS.md`](./AGENTS.md) so your change respects the repository invariants.

## Development setup

```bash
pnpm install
pnpm dev
```

## Before opening a PR

Run the full verification suite locally:

```bash
pnpm check
python3 pipeline/validate.py --dir demo
```

Make sure:
- **No personal data or secrets** are included (`data/`, `.env`, `public/data.json`, and `public/media/` must stay untracked).
- **Node-safe pure modules** (`src/order.ts`, `src/search.ts`) remain free of browser globals.
- **New source connectors** follow [`docs/workflows/add-a-source.md`](./docs/workflows/add-a-source.md), update `schemas/data.schema.json`, and add unit tests in `tests/`.
- **UI changes** keep WCAG AA contrast, keyboard navigation (`j`/`k`/`o`/`Enter`/`Cmd+K`/`Esc`), and zero horizontal overflow on both mobile (`390px`) and desktop (`1440px`).

## Pull request guidelines

- Keep PRs focused on one topic (a connector, a ranking improvement, or a UI refinement).
- Describe what changed, why, and which verification checks you ran.
- If a PR was authored or assisted by an AI agent, ensure you personally reviewed the diff and ran `pnpm check`.
