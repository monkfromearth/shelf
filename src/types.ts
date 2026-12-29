// Shape of data.json, written by pipeline/export.py.
// An X Article: the body (markdown) is in articles.json under the post id, or "<id>:q" when quoted.
export type Article = { title: string; preview: string; cover?: string }
// av: 1 when the author's avatar exists at media/a/<handle lowercased>.webp (96px).
export type Quote = { author: string; handle: string; url: string; text: string; imgs?: string[]; art?: Article; av?: 1 }
// A LinkedIn saved post has src "li", id "li:<activity id>", handle = the profile key (only for the
// picture at media/la/<key>.webp, never shown), the author's headline, its own url, and card when
// it shares a link or document (title t, site s; LinkedIn's list gives no link for it).
// A GitHub starred repo has src "gh", id "gh:<repo id>", author = handle = the owner login, title = the
// repo name, date = the day it was starred, text = the description; its README excerpt (markdown) is
// in articles.json under the id. kind is "resource".
// A Chrome bookmark has src "cr", id "cr:<Chrome guid>", author = the site's name (or the domain),
// handle = the domain, title = the bookmark's name, date = the day it was added, text = the page's
// description, folder = the user's folder path ("Development/Databases"), imgs = [the page's picture];
// url is absent for a link that is not a web page. kind is one of the X kinds.
// A Gmail newsletter has src "nl", id "nl:<message id>", author = the sender's name, handle = the
// sender's address, title = the subject, date = the day it arrived, text = a short preview (the whole
// text is media/nl/<message id>.txt, loaded when it is opened), url = the issue's own web page when
// available, gm = optional Gmail thread id.
// A YouTube playlist has src "yt", id "yt:<listId>", author = handle = channel name (or "Your playlist"),
// title = playlist title, date = day first synced, url = playlist URL, vids = "29 lessons", pltype = "Course"|"Podcast".
// A Reddit save has src "rd", id "rd:<reddit id>", handle = "r/<subreddit>", author = "u/<user>",
// title = post title (or "Comment on: ..."), date = day posted, url = external link or Reddit permalink,
// rd = Reddit permalink (when url is external), pts = upvotes, cmts = comment count.
export type Src = "li" | "gh" | "cr" | "hn" | "ig" | "nl" | "yt" | "rd"
export type Post = {
  id: string
  src?: Src // absent: an X post
  url?: string // X: only when it is not https://x.com/<handle>/status/<id>
  author: string
  handle: string
  headline?: string
  card?: { t: string; s?: string; u?: string; d?: string }
  av?: 1 // avatar at media/a/<handle lowercased>.webp (X), media/la/<handle>.webp (LinkedIn), media/ga/<owner lowercased>.webp (GitHub)
  date: string // YYYY-MM-DD, the post's own date
  text: string
  more?: 1 // text cut here; the whole text is in text.json
  cat: string
  sub?: string
  kind?: string
  gist?: string
  tags?: string[]
  imgs?: string[]
  video?: 1
  quote?: Quote
  art?: Article
  // GitHub only
  title?: string // repo name
  lang?: string
  stars?: number
  forks?: number
  topics?: string[]
  pushed?: string // YYYY-MM-DD, last push
  archived?: 1
  home?: string // homepage
  org?: 1 // owner is an organisation (square picture)
  // Chrome only
  folder?: string // the user's bookmark folder path
  // Hacker News only
  hn?: string // HN discussion URL
  pts?: number
  cmts?: number
  // Newsletters only
  gm?: string // optional Gmail thread id: https://mail.google.com/mail/u/0/#all/<gm>
  // YouTube playlists only
  vids?: string // e.g. "29 lessons", "875 videos"
  pltype?: string // "Course", "Podcast" (omitted for plain Playlist)
  // Reddit only
  rd?: string // Reddit discussion permalink (when url is an external link)
}
export type Sources = { x: number; li: number; gh?: number; cr?: number; hn?: number; ig?: number; yt?: number; rd?: number; nl?: number }
export type Topic = { slug: string; label: string; count: number; subs: { label: string; count: number }[] }
export type Data = {
  updatedAt: string
  labelled: number
  sources?: Sources
  kinds: string[]
  taxonomy: Topic[]
  months: { m: string; n: number }[]
  earlier: number
  posts: Post[]
}
