/**
 * Marks search matches with the highlight registry of the browser. The letters stay untouched,
 * so neither React nor the safe rendering of messages is involved.
 */
const limit = 2000
const registry = () => (typeof CSS !== 'undefined' && 'highlights' in CSS ? CSS.highlights : null)
/** Keeps the length, because positions in the folded text must fit the original. */
const fold = (s: string) =>
  Array.from({ length: s.length }, (_, i) => {
    const low = s[i].toLowerCase()
    return low.length === 1 ? low : s[i]
  }).join('')

/** Every match in the visible text, also across bold words and code. */
export function matches(root: Element, query: string, max = limit) {
  const q = fold(query.normalize('NFC').trim())
  const found: Range[] = []
  if (!q) return found
  const nodes: { node: Text; start: number }[] = []
  let text = ''
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) {
    const node = walk.currentNode as Text
    // Names of buttons and languages do not belong to the message.
    if (node.parentElement?.closest('.mdCodeBar, .copyState')) continue
    nodes.push({ node, start: text.length })
    text += node.data
  }
  const all = fold(text)
  let n = 0
  for (let at = all.indexOf(q); at >= 0 && found.length < max; at = all.indexOf(q, at + q.length)) {
    const end = at + q.length
    while (n + 1 < nodes.length && nodes[n + 1].start <= at) n++
    let last = n
    while (last + 1 < nodes.length && nodes[last + 1].start < end) last++
    const range = new Range()
    range.setStart(nodes[n].node, at - nodes[n].start)
    range.setEnd(nodes[last].node, end - nodes[last].start)
    found.push(range)
  }
  return found
}

/** Several chats can be open side by side and share the names used in chats.css. */
function group(name: string) {
  const list = registry()
  if (!list) return null
  const known = list.get(name)
  if (known) return known
  const fresh = new Highlight()
  list.set(name, fresh)
  return fresh
}
/** Returns the function that removes the marks again. */
export function mark(box: Element, query: string, current?: string) {
  const all = group('chat-hit')
  const now = group('chat-hit-now')
  const added: [Highlight, Range][] = []
  let left = limit
  for (const row of box.querySelectorAll('.letter')) {
    const here = row.id === 'letter-' + current
    for (const body of row.querySelectorAll('.md'))
      for (const range of matches(body, query, left)) {
        left--
        const target = here ? now : all
        target?.add(range)
        if (target) added.push([target, range])
      }
  }
  return () => {
    for (const [target, range] of added) target.delete(range)
  }
}
