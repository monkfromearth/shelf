import { useEffect, useState } from "react"

/** Fetch a JSON file co-located with the built site (`data.json`, `text.json`, `articles.json`). */
export function useSiteData<T>(file = "data.json") {
  const [state, setState] = useState<{ data?: T; error?: string }>({})
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}${file}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status} ${r.statusText}`))))
      .then((data: T) => setState({ data }))
      .catch((e: Error) => setState({ error: e.message }))
  }, [file])
  return state
}
