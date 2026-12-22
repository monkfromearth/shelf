import assert from "node:assert/strict"
import test from "node:test"
import { splitTranscript } from "../src/transcript.ts"

test("splitTranscript separates caption and transcript blocks", () => {
  const res = splitTranscript("Great reel #ai\n\nTranscript:\nLine one.\n\nLine two.")
  assert.equal(res.caption, "Great reel #ai")
  assert.equal(res.transcript, "Line one.\n\nLine two.")
})

test("splitTranscript handles transcript-only and caption-only inputs", () => {
  assert.deepEqual(splitTranscript("Transcript:\nOnly spoken words"), { caption: "", transcript: "Only spoken words" })
  assert.deepEqual(splitTranscript("Plain caption without transcript"), { caption: "Plain caption without transcript", transcript: "" })
})
