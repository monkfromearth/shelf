# Security & Privacy Policy

## Privacy model

Shelf is designed to be **local-first and static**:

- The frontend makes **zero third-party network calls** at runtime (fonts, ONNX runtime, and embedding weights are self-hosted in `dist/`).
- Optional LLM categorization (`pipeline/categorise.py`) only sends item metadata to the provider you explicitly configure (`GEMINI_API_KEY` or `OPENAI_API_KEY`).
- Personal data directories (`data/`, `public/data.json`, `public/text.json`, `public/articles.json`, `public/media/`) and `.env` are gitignored by default.
- If you publish your own compiled `dist/` bundle containing personal bookmarks, serve it behind authentication or a private network (such as Tailscale) rather than a public URL.

## Reporting a vulnerability

If you discover a security issue (for example, an XSS vector in `src/markdown.tsx` or `src/post.tsx`, unsafe URL handling, or path traversal in `pipeline/`), please report it privately via GitHub Security Advisories on this repository instead of opening a public issue.
