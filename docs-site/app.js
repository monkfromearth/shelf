// Copy buttons for code & agent-prompt blocks + scroll-spy active TOC highlight.
document.querySelectorAll("[data-copy]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const sel = btn.getAttribute("data-copy")
    const target = sel ? document.querySelector(sel) : btn.parentElement?.querySelector("code, .prompt-text")
    if (!target) return
    const text = target.textContent?.trim() ?? ""
    try {
      await navigator.clipboard.writeText(text)
      const prev = btn.textContent
      btn.textContent = "Copied"
      setTimeout(() => (btn.textContent = prev), 1500)
    } catch {
      /* clipboard blocked */
    }
  })
})

const links = [...document.querySelectorAll(".nav-list a[href^='#']")]
const sections = links.map((a) => document.querySelector(a.getAttribute("href"))).filter(Boolean)
if (sections.length && "IntersectionObserver" in window) {
  const io = new IntersectionObserver(
    (entries) => {
      const visible = entries.find((e) => e.isIntersecting)
      if (!visible) return
      const id = `#${visible.target.id}`
      links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === id))
    },
    { rootMargin: "-15% 0px -75% 0px" },
  )
  sections.forEach((s) => io.observe(s))
}
