import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
export const MOD = mac ? "⌘" : "Ctrl"

const KEYS: [string[], string][] = [
  [[`${MOD} K`, "/"], "Jump to a topic or search"],
  [["j", "k"], "Next, previous post (also inside an open post)"],
  [["Enter"], "Open the post beside the list"],
  [["o"], "Open the post on its site, or the bookmarked page"],
  [["Esc"], "Close, clear the search"],
  [["?"], "This list"],
]

/** The keyboard shortcuts, in a small dialog opened by "?" or the header button. */
export function KeysDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[340px] gap-3 rounded-xl border-[var(--card-line)] p-5 shadow-none sm:max-w-[340px]">
        <DialogHeader>
          <DialogTitle className="text-[16px]">Keyboard shortcuts</DialogTitle>
          <DialogDescription className="text-[13px]">Work anywhere except while typing in a box.</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2.5 text-[14px]">
          {KEYS.map(([ks, v]) => (
            <div key={v} className="contents">
              <dt className="flex gap-1">
                {ks.map((k) => (
                  <kbd key={k} className="min-w-7 rounded-md border border-[var(--card-line)] bg-[var(--page)] px-1.5 py-0.5 text-center font-sans text-[12.5px]">
                    {k}
                  </kbd>
                ))}
              </dt>
              <dd className="text-[#333]">{v}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  )
}
