import assert from "node:assert/strict"
import test from "node:test"

// Keep pure logic check in sync with splitTranscript in src/link.tsx.
function splitTranscript(text: string): { caption: string; transcript: string } {
  const m = /(?:^|\n\s*\n)Transcript:\s*\n?/i.exec(text)
  if (!m) return { caption: text.trim(), transcript: "" }
  return {
    caption: text.slice(0, m.index).trim(),
    transcript: text.slice(m.index + m[0].length).trim(),
  }
}

test("splitTranscript separates caption and transcript blocks", () => {
  const res = splitTranscript("Great reel #ai\n\nTranscript:\nLine one.\n\nLine two.")
  assert.equal(res.caption, "Great reel #ai")
  assert.equal(res.transcript, "Line one.\n\nLine two.")
})

test("splitTranscript handles transcript-only and caption-only inputs", () => {
  assert.deepEqual(splitTranscript("Transcript:\nOnly spoken words"), { caption: "", transcript: "Only spoken words" })
  assert.deepEqual(splitTranscript("Plain caption without transcript"), { caption: "Plain caption without transcript", transcript: "" })
})
