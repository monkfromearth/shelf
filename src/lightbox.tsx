import { useCallback, useState, type KeyboardEvent } from "react"
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { fullUrl, thumbUrl } from "./lib"
import type { Box } from "./post"

/** Full-screen image viewer: a Radix Dialog (focus trap, Esc closes, focus goes back to the image). */
export function Lightbox({ box, onClose }: { box: Box; onClose: () => void }) {
  const { imgs, by } = box
  const [i, setI] = useState(box.i)
  const n = imgs.length
  const many = n > 1
  const step = useCallback((d: number) => setI((x) => (x + d + n) % n), [n])
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") step(1)
    if (e.key === "ArrowLeft") step(-1)
  }
  const title = many ? `Image ${i + 1} of ${n} from ${by}` : `Image from ${by}`
  const alt = !many && box.alt ? box.alt : title
  const btn = "size-10 rounded-full text-[#3a3a3a] hover:bg-[#ededed] hover:text-foreground"

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        onKeyDown={onKey}
        onCloseAutoFocus={(e) => {
          // Opened from code, not a Radix trigger: send focus back to the image that opened it.
          e.preventDefault()
          box.from?.focus({ preventScroll: true })
        }}
        className="top-0 left-0 flex h-dvh max-h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-white p-0 shadow-none sm:max-w-none"
      >
        <div className="flex items-center justify-between gap-2 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-4">
          <DialogTitle className="truncate px-2 text-[13px] font-normal text-muted-foreground tnum">{title}</DialogTitle>
          <div className="flex shrink-0 items-center gap-1">
            <Button variant="ghost" size="icon" asChild className={btn}>
              <a href={fullUrl(imgs[i])} target="_blank" rel="noreferrer" aria-label="Open the full-size image in a new tab">
                <Maximize2 />
              </a>
            </Button>
            <DialogClose asChild>
              <Button variant="ghost" size="icon" aria-label="Close" className={btn}>
                <X />
              </Button>
            </DialogClose>
          </div>
        </div>
        <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-16">
          <img
            key={imgs[i]}
            src={fullUrl(imgs[i])}
            alt={alt}
            className="max-h-full max-w-full rounded-md object-contain"
            style={{ backgroundImage: `url(${thumbUrl(imgs[i])})`, backgroundSize: "contain", backgroundRepeat: "no-repeat", backgroundPosition: "center" }}
          />
          {many && (
            <>
              <Button variant="outline" size="icon" aria-label="Previous image" onClick={() => step(-1)} className={`${btn} absolute top-1/2 left-2 -translate-y-1/2 border-[#dcdcdc] bg-white/90 shadow-none sm:left-4`}>
                <ChevronLeft />
              </Button>
              <Button variant="outline" size="icon" aria-label="Next image" onClick={() => step(1)} className={`${btn} absolute top-1/2 right-2 -translate-y-1/2 border-[#dcdcdc] bg-white/90 shadow-none sm:right-4`}>
                <ChevronRight />
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
