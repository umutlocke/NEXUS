import { useEffect, useState } from 'react'
import type { Fact, Texts } from '../shared/graph'
const batch = 200
const mark = (f: Fact) => f.text + (f.cut ? ' …' : '')

/** Loads the full texts of the facts on screen. Until then the shortened text is shown. */
export function useTexts(shown: Fact[]) {
  const [texts, keep] = useState<Partial<Texts>>({})
  const missing = shown.filter((f) => f.cut && !(f.id in texts)).slice(0, batch)
  const key = missing.map((f) => f.id).join('\n')
  useEffect(() => {
    if (!key) return
    let live = true
    const ids = key.split('\n')
    window.nexus
      .graphTexts(ids)
      .then((found) => {
        if (!live) return
        // Only what is visible stays in memory. Removed entries are remembered as missing.
        const visible = new Set(shown.map((f) => f.id))
        keep((old) =>
          Object.fromEntries([
            ...Object.entries(old).filter(([id]) => visible.has(id)),
            ...ids.map((id) => [id, found[id]]),
          ]),
        )
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [key])
  return (f: Fact) => texts[f.id] ?? mark(f)
}

/** All facts with their full text, for the export. */
export async function complete(facts: Fact[]): Promise<Fact[]> {
  const cut = facts.filter((f) => f.cut)
  const texts: Texts = {}
  for (let i = 0; i < cut.length; i += batch)
    Object.assign(texts, await window.nexus.graphTexts(cut.slice(i, i + batch).map((f) => f.id)))
  return facts.map(({ cut, ...f }) =>
    cut ? { ...f, text: texts[f.id] ?? f.text + ' … (Rest inzwischen gelöscht)' } : f,
  )
}
