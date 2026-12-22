// Pure, Node-safe helper for splitting Instagram captions from `Transcript:` blocks.
// Imported by both `src/link.tsx` and `tests/transcript.test.ts`.

/** Split an Instagram save's text into caption and transcript when "Transcript:" is present. */
export function splitTranscript(text: string): { caption: string; transcript: string } {
  const m = /(?:^|\n\s*\n)Transcript:\s*\n?/i.exec(text)
  if (!m) return { caption: text.trim(), transcript: "" }
  return {
    caption: text.slice(0, m.index).trim(),
    transcript: text.slice(m.index + m[0].length).trim(),
  }
}
